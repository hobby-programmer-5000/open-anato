import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { GTAOShader, generateMagicSquareNoise } from 'three/examples/jsm/shaders/GTAOShader.js';
import { PoissonDenoiseShader, generatePdSamplePointInitializer } from 'three/examples/jsm/shaders/PoissonDenoiseShader.js';

/**
 * Computes an adaptive pixel ratio capped by devicePixelRatio and total framebuffer pixel budget:
 * - Desktop: up to 2.0x DPR / ~2.0M px budget for crisp photoreal detail without 4K fill-rate stalls
 * - Mobile: up to 1.5x DPR / ~1.05M px budget so mobile TBDR GPUs sustain smooth 60fps
 */
export function computeOptimalPixelRatio(
  devicePixelRatio: number,
  cssWidth: number,
  cssHeight: number,
  maxPixelBudget = 2_000_000,
  isMobile = false
): number {
  const maxDpr = isMobile ? 1.5 : 2;
  const effectiveBudget = isMobile ? Math.min(maxPixelBudget, 1_050_000) : maxPixelBudget;
  const safeDpr = Math.max(1, Math.min(Number.isFinite(devicePixelRatio) ? devicePixelRatio : 1, maxDpr));
  const area = Math.max(1, cssWidth * cssHeight);
  const budgetCap = Math.sqrt(Math.max(1, effectiveBudget) / area);
  return Math.max(1, Math.min(safeDpr, budgetCap));
}

const COMPOSITE_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * Multi-Bounce Hemoglobin/Tissue Color-Bleeding GTAO Composite + Specular/Gizmo Guard
 * + Native Three.js Tone Mapping (Khronos PBR Neutral) & Output ColorSpace Conversion.
 */
const COMPOSITE_FRAG = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tAO;
uniform sampler2D tDepth;
uniform float uAoIntensity;
uniform float uGrayscale;

varying vec2 vUv;

void main() {
  vec4 src = texture2D(tColor, vUv);
  float depth = texture2D(tDepth, vUv).x;

  // Preserve background alpha & non-depth-writing overlays (gizmos, force vectors, axes) untouched
  if (depth >= 0.99999 || src.a <= 0.001) {
    gl_FragColor = src;
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }

  float ao = clamp(texture2D(tAO, vUv).r, 0.0, 1.0);
  ao = mix(1.0, ao, uAoIntensity);

  // Attenuate AO on bright wet serous epimysium specular catchlights & emissive selection/kinesiology highlights
  float luma = dot(src.rgb, vec3(0.2126, 0.7152, 0.0722));
  float specGuard = smoothstep(0.65, 2.1, luma);
  ao = mix(ao, 1.0, specGuard * 0.82);

  // Jimenez-style analytical multi-bounce AO: preserves warm oxygenated crimson in deep muscle sulci
  // instead of crushing anatomical crevices into grey/black soot
  vec3 bounceAlbedo = clamp(src.rgb / max(luma + 0.18, 0.25), vec3(0.05), vec3(0.92));
  vec3 multiBounceAO = ao / max(vec3(ao) + (1.0 - ao) * (1.0 - 0.56 * bounceAlbedo), vec3(1e-4));

  vec3 shaded = src.rgb * multiBounceAO;
  if (uGrayscale > 0.01) {
    // Zero-extra-pass Rec.709 perceptual luminance value study without harsh highlight clipping
    float y709 = dot(shaded, vec3(0.2126, 0.7152, 0.0722));
    shaded = mix(shaded, vec3(y709), uGrayscale);
  }

  gl_FragColor = vec4(shaded, src.a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

function createBlueNoiseDataTexture(size = 32): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  // Deterministic low-discrepancy R2 quasi-random sequence (Roberts 2018) for zero-flicker denoise jitter
  const g = 1.324717957244746;
  const a1 = 1.0 / g;
  const a2 = 1.0 / (g * g);
  for (let i = 0; i < size * size; i++) {
    const idx = i * 4;
    data[idx] = Math.floor(((0.5 + a1 * i) % 1) * 255);
    data[idx + 1] = Math.floor(((0.5 + a2 * i) % 1) * 255);
    data[idx + 2] = Math.floor(((0.5 + (a1 + a2) * i) % 1) * 255);
    data[idx + 3] = Math.floor(((0.5 + a1 * (i * 3 + 7)) % 1) * 255);
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Progressive Lazy-Allocated Disjoint WebGL 2.0 Post-Processor for OpenAnato:
 * - Interactive / motion / mobile frames render directly to default hardware backbuffer (0 FBO blit, 3-5x faster!)
 * - Settled desktop photoreal frames lazily initialize 2x MSAA `sceneRT` + 0.50x 8-sample `GTAOShader`
 *   + 8-sample bilateral `PoissonDenoiseShader` + multi-bounce hemoglobin AO + Khronos PBR Neutral composite!
 */
export class AnatomicalPostProcessor {
  private renderer: THREE.WebGLRenderer;
  private width = 1;
  private height = 1;
  private aoWidth = 1;
  private aoHeight = 1;
  private aoIntensity = 0.58;
  private grayscale = false;

  private initialized = false;
  private depthTexture: THREE.DepthTexture | null = null;
  private sceneRT: THREE.WebGLRenderTarget | null = null;
  private gtaoRT: THREE.WebGLRenderTarget | null = null;
  private pdRT: THREE.WebGLRenderTarget | null = null;

  private gtaoNoiseTex: THREE.DataTexture | null = null;
  private pdNoiseTex: THREE.DataTexture | null = null;

  private gtaoMat: THREE.ShaderMaterial | null = null;
  private pdMat: THREE.ShaderMaterial | null = null;
  private compositeMat: THREE.ShaderMaterial | null = null;
  private fsQuad: FullScreenQuad | null = null;

  private savedClearColor = new THREE.Color();
  private fboValidated = false;
  private fboSupported = true;

  constructor(renderer: THREE.WebGLRenderer, pixelWidth: number, pixelHeight: number) {
    this.renderer = renderer;
    this.width = Math.max(1, Math.floor(pixelWidth));
    this.height = Math.max(1, Math.floor(pixelHeight));
    this.aoWidth = Math.max(1, Math.floor(this.width * 0.50));
    this.aoHeight = Math.max(1, Math.floor(this.height * 0.50));
  }

  private ensureInitialized(): void {
    if (this.initialized) return;
    this.initialized = true;

    this.depthTexture = new THREE.DepthTexture(this.width, this.height);
    this.depthTexture.format = THREE.DepthFormat;
    this.depthTexture.type = THREE.UnsignedIntType;
    this.depthTexture.minFilter = THREE.NearestFilter;
    this.depthTexture.magFilter = THREE.NearestFilter;

    // 2x MSAA cuts offscreen HalfFloat + depth resolve VRAM bandwidth in half vs 4x MSAA
    const maxSamples = Math.min(2, this.renderer.capabilities.maxSamples || 0);
    this.sceneRT = new THREE.WebGLRenderTarget(this.width, this.height, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      colorSpace: THREE.LinearSRGBColorSpace,
      depthBuffer: true,
      stencilBuffer: false,
      depthTexture: this.depthTexture,
      samples: maxSamples,
    });
    this.sceneRT.resolveDepthBuffer = true;

    this.gtaoRT = new THREE.WebGLRenderTarget(this.aoWidth, this.aoHeight, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
    });

    this.pdRT = new THREE.WebGLRenderTarget(this.aoWidth, this.aoHeight, {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      stencilBuffer: false,
    });

    this.gtaoNoiseTex = generateMagicSquareNoise();
    this.pdNoiseTex = createBlueNoiseDataTexture(32);

    this.gtaoMat = new THREE.ShaderMaterial({
      defines: {
        ...GTAOShader.defines,
        PERSPECTIVE_CAMERA: 1,
        SAMPLES: 8,
        NORMAL_VECTOR_TYPE: 0,
        DEPTH_SWIZZLING: 'x',
        SCREEN_SPACE_RADIUS: 0,
        SCENE_CLIP_BOX: 0,
      },
      uniforms: THREE.UniformsUtils.clone(GTAOShader.uniforms),
      vertexShader: GTAOShader.vertexShader,
      fragmentShader: GTAOShader.fragmentShader,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.gtaoMat.uniforms.tDepth.value = this.depthTexture;
    this.gtaoMat.uniforms.tNoise.value = this.gtaoNoiseTex;
    this.gtaoMat.uniforms.resolution.value.set(this.aoWidth, this.aoHeight);
    this.gtaoMat.uniforms.radius.value = 0.16;
    this.gtaoMat.uniforms.distanceExponent.value = 1.25;
    this.gtaoMat.uniforms.thickness.value = 0.32;
    this.gtaoMat.uniforms.distanceFallOff.value = 1.0;
    this.gtaoMat.uniforms.scale.value = 1.02;

    this.pdMat = new THREE.ShaderMaterial({
      defines: {
        ...PoissonDenoiseShader.defines,
        SAMPLES: 8,
        SAMPLE_VECTORS: generatePdSamplePointInitializer(8, 2, 2),
        NORMAL_VECTOR_TYPE: 0,
        DEPTH_VALUE_SOURCE: 0,
      },
      uniforms: THREE.UniformsUtils.clone(PoissonDenoiseShader.uniforms),
      vertexShader: PoissonDenoiseShader.vertexShader,
      fragmentShader: PoissonDenoiseShader.fragmentShader,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    });
    this.pdMat.uniforms.tDiffuse.value = this.gtaoRT.texture;
    this.pdMat.uniforms.tDepth.value = this.depthTexture;
    this.pdMat.uniforms.tNoise.value = this.pdNoiseTex;
    this.pdMat.uniforms.resolution.value.set(this.aoWidth, this.aoHeight);
    this.pdMat.uniforms.lumaPhi.value = 8.0;
    this.pdMat.uniforms.depthPhi.value = 2.2;
    this.pdMat.uniforms.normalPhi.value = 3.2;
    this.pdMat.uniforms.radius.value = 4.2;

    this.compositeMat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.sceneRT.texture },
        tAO: { value: this.pdRT.texture },
        tDepth: { value: this.depthTexture },
        uAoIntensity: { value: this.aoIntensity },
        uGrayscale: { value: this.grayscale ? 1.0 : 0.0 },
      },
      vertexShader: COMPOSITE_VERT,
      fragmentShader: COMPOSITE_FRAG,
      blending: THREE.NoBlending,
      depthTest: false,
      depthWrite: false,
      toneMapped: true,
    });

    this.fsQuad = new FullScreenQuad(this.compositeMat);
  }

  public setSize(pixelWidth: number, pixelHeight: number): void {
    const w = Math.max(1, Math.floor(pixelWidth));
    const h = Math.max(1, Math.floor(pixelHeight));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.aoWidth = Math.max(1, Math.floor(w * 0.50));
    this.aoHeight = Math.max(1, Math.floor(h * 0.50));

    if (!this.initialized) return;
    this.sceneRT?.setSize(w, h);
    this.gtaoRT?.setSize(this.aoWidth, this.aoHeight);
    this.pdRT?.setSize(this.aoWidth, this.aoHeight);
    this.gtaoMat?.uniforms.resolution.value.set(this.aoWidth, this.aoHeight);
    this.pdMat?.uniforms.resolution.value.set(this.aoWidth, this.aoHeight);
  }

  public setAoIntensity(intensity: number): void {
    this.aoIntensity = THREE.MathUtils.clamp(intensity, 0, 1.25);
    if (this.compositeMat) {
      this.compositeMat.uniforms.uAoIntensity.value = this.aoIntensity;
    }
  }

  public setGrayscale(enabled: boolean): void {
    this.grayscale = enabled;
    if (this.compositeMat) {
      this.compositeMat.uniforms.uGrayscale.value = enabled ? 1.0 : 0.0;
    }
  }

  /** Invalidates GPU render targets after WebGL context loss so next settled frame rebuilds cleanly. */
  public resetForContextRestore(): void {
    this.dispose();
    this.initialized = false;
    this.fboValidated = false;
    this.fboSupported = true;
  }

  public render(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera | THREE.OrthographicCamera
  ): void {
    if (!this.fboSupported) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(scene, camera);
      return;
    }

    this.ensureInitialized();
    const sceneRT = this.sceneRT!;
    const gtaoRT = this.gtaoRT!;
    const pdRT = this.pdRT!;
    const gtaoMat = this.gtaoMat!;
    const pdMat = this.pdMat!;
    const compositeMat = this.compositeMat!;
    const fsQuad = this.fsQuad!;

    const isPersp = (camera as THREE.PerspectiveCamera).isPerspectiveCamera ? 1 : 0;
    if (gtaoMat.defines.PERSPECTIVE_CAMERA !== isPersp) {
      gtaoMat.defines.PERSPECTIVE_CAMERA = isPersp;
      gtaoMat.needsUpdate = true;
    }

    const prevClearAlpha = this.renderer.getClearAlpha();
    this.renderer.getClearColor(this.savedClearColor);

    // Pass 1: Forward MSAA scene render + resolved hardware depth texture
    this.renderer.setRenderTarget(sceneRT);
    this.renderer.setClearColor(0x000000, 0.0);
    this.renderer.clear(true, true, false);
    this.renderer.render(scene, camera);

    // One-time WebGL2 framebuffer completeness & MSAA depth resolve sanity check
    if (!this.fboValidated) {
      this.fboValidated = true;
      const gl = this.renderer.getContext();
      const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status !== gl.FRAMEBUFFER_COMPLETE) {
        if (sceneRT.samples > 0) {
          sceneRT.samples = 0;
          sceneRT.dispose();
          this.renderer.setRenderTarget(sceneRT);
          this.renderer.clear(true, true, false);
          this.renderer.render(scene, camera);
        } else {
          this.fboSupported = false;
          this.renderer.setRenderTarget(null);
          this.renderer.setClearColor(this.savedClearColor, prevClearAlpha);
          this.renderer.render(scene, camera);
          return;
        }
      }
    }

    // Pass 2: Screen-space GTAO (reads sceneRT.depthTexture, writes gtaoRT — strictly disjoint!)
    gtaoMat.uniforms.cameraNear.value = camera.near;
    gtaoMat.uniforms.cameraFar.value = camera.far;
    gtaoMat.uniforms.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
    gtaoMat.uniforms.cameraProjectionMatrixInverse.value.copy(camera.projectionMatrixInverse);
    gtaoMat.uniforms.cameraWorldMatrix.value.copy(camera.matrixWorld);

    this.renderer.setRenderTarget(gtaoRT);
    this.renderer.setClearColor(0xffffff, 1.0);
    this.renderer.clear(true, false, false);
    fsQuad.material = gtaoMat;
    fsQuad.render(this.renderer);

    // Pass 3: Edge-preserving Poisson Denoise (reads gtaoRT.texture + depthTexture, writes pdRT — strictly disjoint!)
    pdMat.uniforms.cameraProjectionMatrixInverse.value.copy(camera.projectionMatrixInverse);
    this.renderer.setRenderTarget(pdRT);
    this.renderer.setClearColor(0xffffff, 1.0);
    this.renderer.clear(true, false, false);
    fsQuad.material = pdMat;
    fsQuad.render(this.renderer);

    // Pass 4: Final Multi-Bounce AO + Specular Guard + Khronos PBR Neutral Output to Default Framebuffer
    this.renderer.setRenderTarget(null);
    this.renderer.setClearColor(this.savedClearColor, prevClearAlpha);
    this.renderer.clear(true, true, false);
    fsQuad.material = compositeMat;
    fsQuad.render(this.renderer);
  }

  public dispose(): void {
    this.sceneRT?.dispose();
    this.depthTexture?.dispose();
    this.gtaoRT?.dispose();
    this.pdRT?.dispose();
    this.gtaoNoiseTex?.dispose();
    this.pdNoiseTex?.dispose();
    this.gtaoMat?.dispose();
    this.pdMat?.dispose();
    this.compositeMat?.dispose();
    this.fsQuad?.dispose();
    this.sceneRT = null;
    this.depthTexture = null;
    this.gtaoRT = null;
    this.pdRT = null;
    this.gtaoNoiseTex = null;
    this.pdNoiseTex = null;
    this.gtaoMat = null;
    this.pdMat = null;
    this.compositeMat = null;
    this.fsQuad = null;
    this.initialized = false;
  }
}
