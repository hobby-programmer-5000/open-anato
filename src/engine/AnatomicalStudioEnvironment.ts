import * as THREE from 'three';
import type { CroquisBackdrop, StudioAtmosphere } from '../types/anatomy';

export type StudioFloorBackdrop = 'anatomy' | CroquisBackdrop;

export interface AtmosphereLightPreset {
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  keyColor: number;
  keyIntensity: number;
  keyPos: [number, number, number];
  fillColor: number;
  fillIntensity: number;
  fillPos: [number, number, number];
  rimColor: number;
  rimIntensity: number;
  rimPos: [number, number, number];
  envIntensity: number;
  exposure: number;
  shadowOpacity: number;
}

export const ATMOSPHERE_PRESETS: Record<StudioAtmosphere, AtmosphereLightPreset> = {
  // Clinical surgical & wet-specimen studio: crisp neutral-warm key, cool slate fill, balanced wet specular catchlights
  surgical: {
    hemiSky: 0xdbeafe,
    hemiGround: 0x161e2e,
    hemiIntensity: 0.48,
    keyColor: 0xfff8f0,
    keyIntensity: 2.15,
    keyPos: [2.35, 3.35, 3.25],
    fillColor: 0xc7d9f2,
    fillIntensity: 0.78,
    fillPos: [-2.85, 1.85, 2.05],
    rimColor: 0xfde8ef,
    rimIntensity: 1.08,
    rimPos: [-0.35, 2.65, -3.35],
    envIntensity: 0.62,
    exposure: 1.04,
    shadowOpacity: 0.44,
  },
  // Classic anatomical museum / La Specola écorché chiaroscuro: warm directional key, deep gallery falloff
  museum: {
    hemiSky: 0xf5e6d3,
    hemiGround: 0x120f0d,
    hemiIntensity: 0.34,
    keyColor: 0xffedd5,
    keyIntensity: 2.55,
    keyPos: [2.65, 3.15, 2.55],
    fillColor: 0x94a3b8,
    fillIntensity: 0.42,
    fillPos: [-2.9, 1.55, 1.6],
    rimColor: 0xfed7aa,
    rimIntensity: 1.18,
    rimPos: [-0.8, 2.55, -3.15],
    envIntensity: 0.46,
    exposure: 1.06,
    shadowOpacity: 0.54,
  },
  // North-light portrait & figure-drawing atelier: diffused cool skylight + warm wooden studio bounce
  daylight: {
    hemiSky: 0xe0f2fe,
    hemiGround: 0x292524,
    hemiIntensity: 0.62,
    keyColor: 0xffffff,
    keyIntensity: 1.95,
    keyPos: [2.05, 3.65, 3.45],
    fillColor: 0xe2e8f0,
    fillIntensity: 0.92,
    fillPos: [-2.65, 2.15, 2.25],
    rimColor: 0xe0f2fe,
    rimIntensity: 0.88,
    rimPos: [0.25, 2.75, -3.2],
    envIntensity: 0.72,
    exposure: 1.02,
    shadowOpacity: 0.36,
  },
};

const SOFTBOX_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const SOFTBOX_FRAG = /* glsl */ `
uniform vec3 uColor;
uniform float uIntensity;
varying vec2 vUv;
void main() {
  vec2 d = abs(vUv - 0.5) * 2.0;
  float edge = 1.0 - smoothstep(0.35, 1.0, max(d.x, d.y));
  float radial = exp(-1.65 * dot(d, d));
  float falloff = mix(edge, radial, 0.55);
  gl_FragColor = vec4(uColor * (uIntensity * falloff), 1.0);
}
`;

const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const DOME_FRAG = /* glsl */ `
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uNadir;
varying vec3 vDir;
void main() {
  float y = clamp(vDir.y, -1.0, 1.0);
  vec3 col = y >= 0.0
    ? mix(uHorizon, uZenith, pow(y, 0.65))
    : mix(uHorizon, uNadir, pow(-y, 0.55));
  gl_FragColor = vec4(col, 1.0);
}
`;

/**
 * Generates a physically calibrated HDRI PMREM environment with soft-edged studio softboxes
 * so wet epimysium clearcoats, hyaline cartilage, cortical bone, and skin SSS exhibit
 * authentic photography studio catchlights instead of sharp cubic RoomEnvironment blocks.
 */
export function buildStudioEnvironmentPMREM(
  pmremGenerator: THREE.PMREMGenerator,
  atmosphere: StudioAtmosphere
): THREE.WebGLRenderTarget {
  const envScene = new THREE.Scene();

  const domePalettes: Record<StudioAtmosphere, { zenith: number; horizon: number; nadir: number }> = {
    surgical: { zenith: 0x2c3b52, horizon: 0x161f2e, nadir: 0x090d14 },
    museum: { zenith: 0x2b211a, horizon: 0x171210, nadir: 0x070606 },
    daylight: { zenith: 0x4b6584, horizon: 0x273446, nadir: 0x161412 },
  };
  const pal = domePalettes[atmosphere];

  const domeGeo = new THREE.SphereGeometry(18, 32, 24);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uZenith: { value: new THREE.Color(pal.zenith) },
      uHorizon: { value: new THREE.Color(pal.horizon) },
      uNadir: { value: new THREE.Color(pal.nadir) },
    },
    vertexShader: DOME_VERT,
    fragmentShader: DOME_FRAG,
  });
  const dome = new THREE.Mesh(domeGeo, domeMat);
  envScene.add(dome);

  const panels: Array<{
    size: [number, number];
    pos: [number, number, number];
    lookAt: [number, number, number];
    color: number;
    intensity: number;
  }> =
    atmosphere === 'museum'
      ? [
          { size: [5.6, 5.6], pos: [5.5, 6.2, 4.8], lookAt: [0, 1.0, 0], color: 0xffe4c4, intensity: 7.2 },
          { size: [6.4, 3.6], pos: [0, 8.8, 1.2], lookAt: [0, 1.0, 0], color: 0xfef3c7, intensity: 3.4 },
          { size: [4.8, 5.8], pos: [-6.8, 3.2, 2.5], lookAt: [0, 1.0, 0], color: 0x93c5fd, intensity: 1.4 },
          { size: [3.2, 6.8], pos: [-1.5, 4.5, -7.2], lookAt: [0, 1.1, 0], color: 0xfdba74, intensity: 4.8 },
        ]
      : atmosphere === 'daylight'
      ? [
          { size: [8.5, 6.5], pos: [4.8, 6.8, 6.2], lookAt: [0, 1.0, 0], color: 0xf8fafc, intensity: 6.4 },
          { size: [9.0, 7.0], pos: [0, 9.5, 0.5], lookAt: [0, 1.0, 0], color: 0xe0f2fe, intensity: 4.8 },
          { size: [6.5, 5.5], pos: [-6.5, 4.0, 3.5], lookAt: [0, 1.0, 0], color: 0xdbeafe, intensity: 2.8 },
          { size: [4.5, 6.0], pos: [0.5, 4.8, -7.2], lookAt: [0, 1.1, 0], color: 0xf1f5f9, intensity: 3.6 },
        ]
      : [
          // Surgical softbox array: large overhead octabox + warm-neutral key strip + cool fill + rim strip
          { size: [7.2, 5.4], pos: [0.0, 9.2, 1.4], lookAt: [0, 1.0, 0], color: 0xf8fafc, intensity: 5.2 },
          { size: [5.8, 6.2], pos: [5.6, 5.4, 5.6], lookAt: [0, 1.0, 0], color: 0xfff7ed, intensity: 6.8 },
          { size: [5.6, 5.2], pos: [-6.6, 3.6, 3.2], lookAt: [0, 1.0, 0], color: 0xbfdbfe, intensity: 2.4 },
          { size: [3.4, 6.6], pos: [-0.8, 4.8, -7.4], lookAt: [0, 1.1, 0], color: 0xffe4e6, intensity: 4.6 },
          { size: [7.5, 7.5], pos: [0, -5.5, 0], lookAt: [0, 1.0, 0], color: 0x1e293b, intensity: 0.85 },
        ];

  const geos: THREE.BufferGeometry[] = [domeGeo];
  const mats: THREE.Material[] = [domeMat];

  for (const p of panels) {
    const g = new THREE.PlaneGeometry(p.size[0], p.size[1]);
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      uniforms: {
        uColor: { value: new THREE.Color(p.color) },
        uIntensity: { value: p.intensity },
      },
      vertexShader: SOFTBOX_VERT,
      fragmentShader: SOFTBOX_FRAG,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(p.pos[0], p.pos[1], p.pos[2]);
    mesh.lookAt(p.lookAt[0], p.lookAt[1], p.lookAt[2]);
    envScene.add(mesh);
    geos.push(g);
    mats.push(m);
  }

  const rt = pmremGenerator.fromScene(envScene, 0.025);
  for (const g of geos) g.dispose();
  for (const m of mats) m.dispose();
  return rt;
}

const PEDESTAL_VERT = /* glsl */ `
varying vec2 vLocalXZ;
void main() {
  vLocalXZ = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const PEDESTAL_FRAG = /* glsl */ `
uniform float uHyperreal;
uniform vec3 uBaseInner;
uniform vec3 uBaseOuter;
uniform float uContactStrength;
uniform float uBaseAlpha;
varying vec2 vLocalXZ;
void main() {
  float r = length(vLocalXZ);
  if (r > 1.25) discard;

  // Soft studio cyclorama pedestal with analytical stance contact ambient occlusion under feet
  float outerFade = 1.0 - smoothstep(0.68, 1.25, r);
  vec2 footL = vLocalXZ - vec2(0.095, 0.02);
  vec2 footR = vLocalXZ - vec2(-0.095, 0.02);
  float contactL = exp(-dot(footL / vec2(0.16, 0.22), footL / vec2(0.16, 0.22)) * 2.1);
  float contactR = exp(-dot(footR / vec2(0.16, 0.22), footR / vec2(0.16, 0.22)) * 2.1);
  float centerContact = exp(-r * r * 5.2);
  float contactAO = clamp(max(contactL + contactR, centerContact * 0.85), 0.0, 1.0) * uHyperreal;

  vec3 baseCol = mix(uBaseInner, uBaseOuter, smoothstep(0.0, 0.95, r));
  baseCol *= (1.0 - uContactStrength * contactAO);
  float alpha = outerFade * mix(uBaseAlpha, min(uBaseAlpha + 0.24, 0.78), contactAO);
  gl_FragColor = vec4(baseCol, alpha);
}
`;

export interface StudioFloorHandles {
  shadowCatcher: THREE.Mesh;
  shadowMat: THREE.ShadowMaterial;
  pedestalMat: THREE.ShaderMaterial;
  innerRingMat: THREE.MeshBasicMaterial;
  outerRingMat: THREE.MeshBasicMaterial;
  tickMat: THREE.LineBasicMaterial;
}

export function setStudioFloorBackdrop(handles: StudioFloorHandles, mode: StudioFloorBackdrop): void {
  if (mode === 'paper') {
    handles.pedestalMat.uniforms.uBaseInner.value.setRGB(0.42, 0.39, 0.35);
    handles.pedestalMat.uniforms.uBaseOuter.value.setRGB(0.55, 0.52, 0.47);
    handles.pedestalMat.uniforms.uContactStrength.value = 0.42;
    handles.pedestalMat.uniforms.uBaseAlpha.value = 0.16;
    handles.shadowMat.color.setHex(0x2e2a25);
    handles.shadowMat.opacity = 0.24;
    handles.innerRingMat.color.setHex(0x8c8478);
    handles.innerRingMat.opacity = 0.32;
    handles.outerRingMat.color.setHex(0x9d9589);
    handles.outerRingMat.opacity = 0.24;
    handles.tickMat.color.setHex(0x9a6b5f);
    handles.tickMat.opacity = 0.42;
  } else if (mode === 'neutral') {
    handles.pedestalMat.uniforms.uBaseInner.value.setRGB(0.095, 0.102, 0.112);
    handles.pedestalMat.uniforms.uBaseOuter.value.setRGB(0.065, 0.070, 0.078);
    handles.pedestalMat.uniforms.uContactStrength.value = 0.46;
    handles.pedestalMat.uniforms.uBaseAlpha.value = 0.26;
    handles.shadowMat.color.setHex(0x111317);
    handles.shadowMat.opacity = 0.32;
    handles.innerRingMat.color.setHex(0x7c828c);
    handles.innerRingMat.opacity = 0.30;
    handles.outerRingMat.color.setHex(0x646a74);
    handles.outerRingMat.opacity = 0.24;
    handles.tickMat.color.setHex(0xb38a7a);
    handles.tickMat.opacity = 0.42;
  } else if (mode === 'charcoal') {
    handles.pedestalMat.uniforms.uBaseInner.value.setRGB(0.042, 0.045, 0.050);
    handles.pedestalMat.uniforms.uBaseOuter.value.setRGB(0.022, 0.024, 0.028);
    handles.pedestalMat.uniforms.uContactStrength.value = 0.54;
    handles.pedestalMat.uniforms.uBaseAlpha.value = 0.38;
    handles.shadowMat.color.setHex(0x07080a);
    handles.shadowMat.opacity = 0.42;
    handles.innerRingMat.color.setHex(0x525760);
    handles.innerRingMat.opacity = 0.34;
    handles.outerRingMat.color.setHex(0x3a3e45);
    handles.outerRingMat.opacity = 0.28;
    handles.tickMat.color.setHex(0xb87a7a);
    handles.tickMat.opacity = 0.44;
  } else {
    // Default deep anatomical dark slate studio floor
    handles.pedestalMat.uniforms.uBaseInner.value.setRGB(0.055, 0.075, 0.115);
    handles.pedestalMat.uniforms.uBaseOuter.value.setRGB(0.02, 0.028, 0.045);
    handles.pedestalMat.uniforms.uContactStrength.value = 0.62;
    handles.pedestalMat.uniforms.uBaseAlpha.value = 0.46;
    handles.shadowMat.color.setHex(0x02040a);
    handles.innerRingMat.color.setHex(0x334155);
    handles.innerRingMat.opacity = 0.42;
    handles.outerRingMat.color.setHex(0x1e293b);
    handles.outerRingMat.opacity = 0.38;
    handles.tickMat.color.setHex(0xf43f5e);
    handles.tickMat.opacity = 0.55;
  }
}

export function populatePhotorealStudioFloor(floorGroup: THREE.Group): StudioFloorHandles {
  const pedestalGeo = new THREE.PlaneGeometry(2.5, 2.5);
  const pedestalMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uHyperreal: { value: 1.0 },
      uBaseInner: { value: new THREE.Color(0.055, 0.075, 0.115) },
      uBaseOuter: { value: new THREE.Color(0.02, 0.028, 0.045) },
      uContactStrength: { value: 0.62 },
      uBaseAlpha: { value: 0.46 },
    },
    vertexShader: PEDESTAL_VERT,
    fragmentShader: PEDESTAL_FRAG,
  });
  const pedestal = new THREE.Mesh(pedestalGeo, pedestalMat);
  pedestal.rotation.x = -Math.PI / 2;
  pedestal.position.y = -0.001;
  pedestal.renderOrder = -4;
  floorGroup.add(pedestal);

  // Real-time PCF soft shadow catcher plane receiving posed limb & body shadows
  const shadowGeo = new THREE.PlaneGeometry(3.4, 3.4);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.ShadowMaterial({
    color: 0x02040a,
    opacity: 0.44,
    transparent: true,
    depthWrite: false,
  });
  const shadowCatcher = new THREE.Mesh(shadowGeo, shadowMat);
  shadowCatcher.position.y = 0.0005;
  shadowCatcher.receiveShadow = true;
  shadowCatcher.renderOrder = -3;
  floorGroup.add(shadowCatcher);

  // Precision anatomical scale rings
  const innerRingGeo = new THREE.RingGeometry(0.45, 0.458, 72);
  innerRingGeo.rotateX(-Math.PI / 2);
  const innerRingMat = new THREE.MeshBasicMaterial({
    color: 0x334155,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
  innerRing.position.y = 0.002;
  innerRing.renderOrder = -2;
  floorGroup.add(innerRing);

  const outerRingGeo = new THREE.RingGeometry(0.88, 0.888, 96);
  outerRingGeo.rotateX(-Math.PI / 2);
  const outerRingMat = new THREE.MeshBasicMaterial({
    color: 0x1e293b,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
  outerRing.position.y = 0.0015;
  outerRing.renderOrder = -2;
  floorGroup.add(outerRing);

  // Anterior (+Z) anatomical orientation tick
  const tickGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.003, 0.48),
    new THREE.Vector3(0, 0.003, 0.85),
  ]);
  const tickMat = new THREE.LineBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.55, depthWrite: false });
  const tick = new THREE.Line(tickGeo, tickMat);
  tick.renderOrder = -1;
  floorGroup.add(tick);

  return { shadowCatcher, shadowMat, pedestalMat, innerRingMat, outerRingMat, tickMat };
}
