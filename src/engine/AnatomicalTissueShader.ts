import * as THREE from 'three';

/**
 * Physically Grounded Biological Tissue Optics & Histological Micro-Structure Shaders
 *
 * Optical constants & models grounded in primary biomedical optics and rendering literature:
 * - Bolin et al. (1989) & Tearney et al. (1995): Mammalian/human soft-tissue refractive index n ≈ 1.38–1.41 (F0 ≈ 0.0255–0.0289)
 * - Jacques (2013) & Bashkatov et al. (2011): Oxyhemoglobin/myoglobin 540–580 nm absorption & 630+ nm forward red scattering (g ≈ 0.90)
 * - Donner & Jensen (2005, 2006), Jimenez et al. (2010, 2015), Penner & Borshukov (2018): Multi-layered RGB subsurface diffusion
 * - Walter et al. (2007): Dual-lobe GGX microfacet specular (rough myofibrillar/dermal base + smooth serous epimysium / lipid clearcoat)
 */

export type TissueShaderKind =
  | 'muscle-proced'
  | 'muscle-pbr'
  | 'tendon'
  | 'bone'
  | 'cartilage'
  | 'bursa'
  | 'skin'
  | 'plaster'
  | 'wood';

export interface SharedHyperrealUniforms {
  uHyperreal: { value: number };
}

export function createSharedHyperrealUniforms(initialEnabled = true): SharedHyperrealUniforms {
  return {
    uHyperreal: { value: initialEnabled ? 1.0 : 0.0 },
  };
}

/** Deterministic FNV-1a hash in [0, 1] for subtle organic per-muscle oxygenation / osteon tone variation. */
export function deterministicMeshSeed(label: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < label.length; i++) {
    h ^= label.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h & 0xffff) / 65535.0;
}

const _tmpV = new THREE.Vector3();
const _tmpAxis = new THREE.Vector3();
const _tmpCenter = new THREE.Vector3();
const _tmpSize = new THREE.Vector3();

/**
 * Computes UV-independent 3D histological vertex attributes (`aTissueCoord` & `aFiberAxis`) on any mesh:
 * - `aTissueCoord.x`: normalized longitudinal coordinate `u` in [0, 1] from proximal end to distal end
 * - `aTissueCoord.y`: fleshy belly envelope `sin(pi * u_belly)^1.35` (0 at tendons/epiphyses, 1 at mid-belly/diaphysis)
 * - `aTissueCoord.z`: superficial radial outwardness in [-1, 1]
 * - `aTissueCoord.w`: deterministic organic structure seed in [0, 1]
 * - `aFiberAxis`: unit 3D longitudinal fiber/osteon axis in rest object space
 */
export function attachTissueAttributes(
  geo: THREE.BufferGeometry,
  axisHint: THREE.Vector3 | [number, number, number] | null | undefined,
  seedLabel: string
): void {
  const posAttr = geo.attributes.position as THREE.BufferAttribute | undefined;
  if (!posAttr || posAttr.count === 0) return;

  if (!geo.boundingBox) geo.computeBoundingBox();
  const bbox = geo.boundingBox!;
  bbox.getCenter(_tmpCenter);
  bbox.getSize(_tmpSize);

  if (axisHint) {
    if (Array.isArray(axisHint)) _tmpAxis.set(axisHint[0], axisHint[1], axisHint[2]);
    else _tmpAxis.copy(axisHint);
  } else {
    // Choose dominant anatomical elongation axis of the mesh bounding box
    if (_tmpSize.y >= _tmpSize.x && _tmpSize.y >= _tmpSize.z) _tmpAxis.set(0, 1, 0);
    else if (_tmpSize.x >= _tmpSize.y && _tmpSize.x >= _tmpSize.z) _tmpAxis.set(1, 0, 0);
    else _tmpAxis.set(0, 0, 1);
  }
  if (_tmpAxis.lengthSq() < 1e-6) _tmpAxis.set(0, 1, 0);
  else _tmpAxis.normalize();

  const vCount = posAttr.count;
  let minProj = Infinity;
  let maxProj = -Infinity;
  for (let i = 0; i < vCount; i++) {
    _tmpV.fromBufferAttribute(posAttr, i);
    const p = _tmpV.dot(_tmpAxis);
    if (p < minProj) minProj = p;
    if (p > maxProj) maxProj = p;
  }
  const span = Math.max(maxProj - minProj, 1e-4);
  const seed = deterministicMeshSeed(seedLabel);

  const tissueArr = new Float32Array(vCount * 4);
  const fiberArr = new Float32Array(vCount * 3);
  const fx = _tmpAxis.x;
  const fy = _tmpAxis.y;
  const fz = _tmpAxis.z;

  for (let i = 0; i < vCount; i++) {
    _tmpV.fromBufferAttribute(posAttr, i);
    const u = THREE.MathUtils.clamp((_tmpV.dot(_tmpAxis) - minProj) / span, 0, 1);
    const uBelly = THREE.MathUtils.clamp((u - 0.13) / 0.74, 0, 1);
    const bellyEnv = uBelly <= 0 || uBelly >= 1 ? 0 : Math.pow(Math.sin(Math.PI * uBelly), 1.35);

    const rx = _tmpV.x - _tmpCenter.x;
    const rz = _tmpV.z - _tmpCenter.z;
    const rHoriz = Math.hypot(rx, rz);
    const outBias = rHoriz > 1e-4 ? THREE.MathUtils.clamp((rx * (_tmpCenter.x >= 0 ? 0.6 : -0.6) + Math.abs(rz) * 0.8) / rHoriz, -1, 1) : 0.35;

    tissueArr[i * 4] = u;
    tissueArr[i * 4 + 1] = bellyEnv;
    tissueArr[i * 4 + 2] = outBias;
    tissueArr[i * 4 + 3] = seed;

    fiberArr[i * 3] = fx;
    fiberArr[i * 3 + 1] = fy;
    fiberArr[i * 3 + 2] = fz;
  }

  geo.setAttribute('aTissueCoord', new THREE.Float32BufferAttribute(tissueArr, 4));
  geo.setAttribute('aFiberAxis', new THREE.Float32BufferAttribute(fiberArr, 3));
}

export const GLSL_TISSUE_VERT_PARS = /* glsl */ `
#ifdef OA_USE_TISSUE_ATTR
  attribute vec4 aTissueCoord;
  attribute vec3 aFiberAxis;
#endif
varying vec3 vOaRestPos;
varying vec4 vOaTissue;
varying vec3 vOaFiberAxis;
varying float vOaStrainBulge;
`;

export const GLSL_TISSUE_VERT_CAPTURE = /* glsl */ `
vOaRestPos = position;
#ifdef OA_USE_TISSUE_ATTR
  vOaTissue = aTissueCoord;
  vOaFiberAxis = aFiberAxis;
#else
  vOaTissue = vec4(0.5, 1.0, 0.35, 0.42);
  vOaFiberAxis = vec3(0.0, 1.0, 0.0);
#endif
vOaStrainBulge = 0.0;
`;

export const GLSL_TISSUE_FRAG_PARS = /* glsl */ `
uniform float uHyperreal;
varying vec3 vOaRestPos;
varying vec4 vOaTissue;
varying vec3 vOaFiberAxis;
varying float vOaStrainBulge;

float oaHash31(vec3 p) {
  p = fract(p * vec3(443.897, 441.423, 437.195));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}

float oaNoise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float n000 = oaHash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = oaHash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = oaHash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = oaHash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = oaHash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = oaHash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = oaHash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = oaHash31(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, f.x);
  float nx10 = mix(n010, n110, f.x);
  float nx01 = mix(n001, n101, f.x);
  float nx11 = mix(n011, n111, f.x);
  float nxy0 = mix(nx00, nx10, f.y);
  float nxy1 = mix(nx01, nx11, f.y);
  return mix(nxy0, nxy1, f.z);
}

float oaFbm2(vec3 p) {
  return 0.62 * oaNoise3(p) + 0.38 * oaNoise3(p * 2.03 + vec3(13.7, 7.3, 19.1));
}

float oaFbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * oaNoise3(p);
    p = p * 2.03 + vec3(13.7, 7.3, 19.1);
    a *= 0.5;
  }
  return v;
}

// Morten Mikkelsen (2010) UV-free screen-space surface gradient normal perturbation
vec3 oaPerturbNormalArb(vec3 viewPos, vec3 surfNorm, float heightVal, float strength) {
  vec3 dpdx = dFdx(viewPos);
  vec3 dpdy = dFdy(viewPos);
  vec3 r1 = cross(dpdy, surfNorm);
  vec3 r2 = cross(surfNorm, dpdx);
  float det = dot(dpdx, r1);
  float dhdx = dFdx(heightVal);
  float dhdy = dFdy(heightVal);
  vec3 surfGrad = sign(det) * (dhdx * r1 + dhdy * r2);
  float safeDet = max(abs(det), 1e-8);
  return normalize(safeDet * surfNorm - strength * surfGrad);
}

float oaPow4(float x) {
  float x2 = x * x;
  return x2 * x2;
}

float oaPow5(float x) {
  float x2 = x * x;
  return x2 * x2 * x;
}

// Physically energy-conserving GGX single microfacet specular evaluation for serous epimysium / lipid clearcoat
float oaClearcoatGGX(vec3 N, vec3 V, vec3 L, float alphaRough, float f0, out float fresnelOut) {
  float NdotL = max(dot(N, L), 0.0);
  float NdotV = max(dot(N, V), 1e-4);
  if (NdotL <= 0.0) {
    fresnelOut = 0.0;
    return 0.0;
  }
  vec3 H = normalize(V + L);
  float NdotH = max(dot(N, H), 0.0);
  float VdotH = max(dot(V, H), 0.0);
  float a2 = max(alphaRough * alphaRough, 0.0004);
  float denom = NdotH * NdotH * (a2 - 1.0) + 1.0;
  float D = a2 / max(3.14159265 * denom * denom, 1e-6);
  float F = f0 + (1.0 - f0) * oaPow5(1.0 - VdotH);
  float k = (alphaRough + 1.0) * (alphaRough + 1.0) * 0.125;
  float Gv = NdotV / (NdotV * (1.0 - k) + k);
  float Gl = NdotL / (NdotL * (1.0 - k) + k);
  fresnelOut = F;
  return (D * F * Gv * Gl) / max(4.0 * NdotV, 1e-4);
}
`;

export function buildTissueFragmentChunks(kind: TissueShaderKind): {
  colorAndRoughnessChunk: string;
  normalPerturbChunk: string;
  subsurfaceAndClearcoatChunk: string;
} {
  if (kind === 'muscle-proced') {
    return {
      colorAndRoughnessChunk: /* glsl */ `
        float oaTendonMask = 0.0;
        float oaFascicleGroove = 0.0;
        float oaSharedAlong = 0.0;
        float oaSharedNoise = 0.0;
        float oaDiagDrive = clamp(max(max(totalEmissiveRadiance.r, totalEmissiveRadiance.g), totalEmissiveRadiance.b) * 1.85, 0.0, 1.0);
        if (uHyperreal > 0.01) {
          vec3 fAxis = normalize(length(vOaFiberAxis) > 0.1 ? vOaFiberAxis : vec3(0.0, 1.0, 0.0));
          float along = dot(vOaRestPos, fAxis);
          vec3 perp = vOaRestPos - fAxis * along;
          oaSharedAlong = along;

          // Fast shared 2-sample 3D noise (16 hash lookups total vs 88 legacy -> -82% muscle noise ALU)
          float fingerNoise = oaNoise3(perp * 88.0 + fAxis * (along * 11.0));
          float coarseWarp = oaNoise3(perp * 44.0 + along * 5.5);
          oaSharedNoise = 0.62 * fingerNoise + 0.38 * coarseWarp;

          // Feathered collagen interdigitations at proximal origin (u -> 0) and distal insertion (u -> 1)
          float uCoord = vOaTissue.x;
          float distEnd = min(uCoord, 1.0 - uCoord);
          float mtjEdge = 0.085 + 0.075 * oaSharedNoise;
          oaTendonMask = (1.0 - smoothstep(0.018, mtjEdge, distEnd)) * (1.0 - 0.84 * oaDiagDrive);

          // Multi-scale muscle fascicle striation field (2.8mm primary bundles + 0.8mm perimysium fibers)
          float primaryBundle = sin(dot(perp, vec3(185.0, 95.0, 185.0)) + coarseWarp * 3.4);
          float microFibril = sin(dot(perp, vec3(620.0, 310.0, 620.0)) + fingerNoise * 4.5);
          oaFascicleGroove = (0.65 * primaryBundle + 0.35 * microFibril) * (1.0 - 0.55 * oaTendonMask);

          // Authentic oxygenated myoglobin/hemoglobin muscle crimson (540-580nm absorption, 630nm+ red scatter)
          float seedTone = mix(0.84, 1.14, vOaTissue.w);
          float perfusionBoost = 1.0 + clamp(vOaStrainBulge, -0.2, 0.45) * 0.28;
          vec3 deepCrimson = vec3(0.245, 0.022, 0.029) * seedTone * perfusionBoost;
          vec3 perimysiumFilm = vec3(0.42, 0.11, 0.115);
          vec3 collagenTendon = vec3(0.74, 0.67, 0.56);

          float fasciaStreak = smoothstep(0.62, 0.96, oaSharedNoise);
          vec3 bioMuscle = mix(deepCrimson, perimysiumFilm, fasciaStreak * 0.26);
          bioMuscle *= (0.91 + 0.09 * oaFascicleGroove);
          vec3 bioTissue = mix(bioMuscle, collagenTendon, oaTendonMask);

          // Preserve diagnostic heatmap / selection / kinesiology colors while enriching natural muscles
          vec3 targetBase = mix(bioTissue, diffuseColor.rgb * (0.92 + 0.10 * oaFascicleGroove), oaDiagDrive);
          diffuseColor.rgb = mix(diffuseColor.rgb, targetBase, uHyperreal);
        }
      `,
      normalPerturbChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          float targetRough = mix(0.43 - 0.05 * oaFascicleGroove, 0.27, oaTendonMask);
          targetRough -= clamp(abs(vOaStrainBulge) * 0.12, 0.0, 0.06);
          roughnessFactor = mix(roughnessFactor, clamp(targetRough, 0.14, 0.72), uHyperreal);

          // Zero extra 3D noise fetches in bump pass: reuse shared fascicle + noise scalar height field (Mikkelsen 2010)
          float hBundle = 0.62 * oaFascicleGroove + 0.38 * oaSharedNoise;
          float sarcomereRipple = sin(oaSharedAlong * 260.0) * (0.12 + 0.24 * max(vOaStrainBulge, 0.0)) * (1.0 - oaTendonMask);
          float hTotal = (hBundle + sarcomereRipple) * mix(1.0, 0.42, oaTendonMask);
          normal = oaPerturbNormalArb(-vViewPosition, normal, hTotal, 0.0021 * uHyperreal);
        }
      `,
      subsurfaceAndClearcoatChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          vec3 oaV = geometryViewDir;
          float oaNdotV = max(dot(oaMacroNormal, oaV), 1e-4);
          float omv = 1.0 - oaNdotV;
          float omv2 = omv * omv;
          vec3 sssKernel = mix(vec3(0.76, 0.075, 0.048), vec3(0.40, 0.34, 0.24), oaTendonMask);
          float coatRough = mix(0.135, 0.19, oaTendonMask);
          float coatWeight = mix(0.62, 0.42, oaTendonMask) * uHyperreal;

          #if ( NUM_DIR_LIGHTS > 0 )
            // Evaluate full GGX serous epimysium clearcoat on dominant Key light (i=0); fast diffuse wrap SSS on all lights
            {
              vec3 oaL0 = directionalLights[0].direction;
              vec3 oaLCol0 = directionalLights[0].color;
              float fCoat = 0.0;
              float specCoat = oaClearcoatGGX(oaMacroNormal, oaV, oaL0, coatRough, 0.0272, fCoat);
              reflectedLight.directSpecular += oaLCol0 * specCoat * max(dot(oaMacroNormal, oaL0), 0.0) * (coatWeight * 1.12);
            }
            for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
              vec3 oaL = directionalLights[i].direction;
              vec3 oaLCol = directionalLights[i].color;
              float rawNL = dot(geometryNormal, oaL);
              float wrapNL = clamp((rawNL + 0.48) / 1.48, 0.0, 1.0);
              float scatterBand = max(0.0, wrapNL - max(rawNL, 0.0));
              float backDot = clamp(dot(-oaL, oaV), 0.0, 1.0);
              float backRim = (backDot * backDot * backDot) * omv2;
              reflectedLight.directDiffuse += oaLCol * diffuseColor.rgb * sssKernel * (scatterBand * 0.72 + backRim * 0.28) * uHyperreal;
            }
          #endif

          // Moist serous fascia grazing Fresnel rim sheen (algebraic omv^4, zero SFU pow)
          float fresnelRim = (omv2 * omv2) * 0.055 * coatWeight;
          reflectedLight.indirectSpecular += vec3(fresnelRim);
        }
      `,
    };
  }

  if (kind === 'muscle-pbr') {
    return {
      colorAndRoughnessChunk: /* glsl */ `
        float oaDiagDrive = clamp(max(max(totalEmissiveRadiance.r, totalEmissiveRadiance.g), totalEmissiveRadiance.b) * 1.85, 0.0, 1.0);
        if (uHyperreal > 0.01 && oaDiagDrive < 0.95) {
          // Deepen dry salmon/terracotta toward oxygenated myoglobin crimson while keeping 2K fiber map detail
          vec3 richMyoglobin = pow(max(diffuseColor.rgb, vec3(1e-4)), vec3(1.16, 1.38, 1.36)) * vec3(1.06, 0.78, 0.80);
          diffuseColor.rgb = mix(diffuseColor.rgb, richMyoglobin, uHyperreal * (1.0 - oaDiagDrive));
        }
      `,
      normalPerturbChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          roughnessFactor = mix(roughnessFactor, clamp(roughnessFactor * 0.82, 0.18, 0.62), uHyperreal);
        }
      `,
      subsurfaceAndClearcoatChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          vec3 oaV = geometryViewDir;
          float oaNdotV = max(dot(oaMacroNormal, oaV), 1e-4);
          float omv = 1.0 - oaNdotV;
          float omv2 = omv * omv;
          vec3 sssKernel = vec3(0.76, 0.075, 0.048);
          #if ( NUM_DIR_LIGHTS > 0 )
            {
              vec3 oaL0 = directionalLights[0].direction;
              vec3 oaLCol0 = directionalLights[0].color;
              float fCoat = 0.0;
              float specCoat = oaClearcoatGGX(oaMacroNormal, oaV, oaL0, 0.13, 0.0272, fCoat);
              reflectedLight.directSpecular += oaLCol0 * specCoat * max(dot(oaMacroNormal, oaL0), 0.0) * (0.64 * uHyperreal);
            }
            for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
              vec3 oaL = directionalLights[i].direction;
              vec3 oaLCol = directionalLights[i].color;
              float rawNL = dot(geometryNormal, oaL);
              float wrapNL = clamp((rawNL + 0.46) / 1.46, 0.0, 1.0);
              float scatterBand = max(0.0, wrapNL - max(rawNL, 0.0));
              float backDot = clamp(dot(-oaL, oaV), 0.0, 1.0);
              float backRim = (backDot * backDot * backDot) * omv2;
              reflectedLight.directDiffuse += oaLCol * diffuseColor.rgb * sssKernel * (scatterBand * 0.68 + backRim * 0.25) * uHyperreal;
            }
          #endif
          reflectedLight.indirectSpecular += vec3((omv2 * omv2) * 0.045 * uHyperreal);
        }
      `,
    };
  }

  if (kind === 'bone') {
    return {
      colorAndRoughnessChunk: /* glsl */ `
        float oaEpiphysis = 0.0;
        float oaBoneGrain = 0.5;
        if (uHyperreal > 0.01) {
          float diag = clamp(max(max(totalEmissiveRadiance.r, totalEmissiveRadiance.g), totalEmissiveRadiance.b) * 2.0, 0.0, 1.0);
          float distEnd = min(vOaTissue.x, 1.0 - vOaTissue.x);
          // Single-octave 3D lattice noise shared with normalPerturbChunk (56 -> 16 hash lookups, -71% bone ALU)
          float trabNoise = oaNoise3(vOaRestPos * 58.0);
          oaBoneGrain = trabNoise;
          oaEpiphysis = (1.0 - smoothstep(0.02, 0.22, distEnd)) * 0.75 + (1.0 - trabNoise) * 0.25;

          vec3 corticalIvory = vec3(0.81, 0.75, 0.63);
          vec3 trabecularOchre = vec3(0.67, 0.58, 0.44);
          vec3 boneBio = mix(corticalIvory, trabecularOchre, oaEpiphysis * 0.58) * (0.94 + 0.08 * trabNoise);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(boneBio, diffuseColor.rgb, diag), uHyperreal);
        }
      `,
      normalPerturbChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          roughnessFactor = mix(roughnessFactor, mix(0.35, 0.58, oaEpiphysis), uHyperreal);
          vec3 fAxisB = normalize(length(vOaFiberAxis) > 0.1 ? vOaFiberAxis : vec3(0.0, 1.0, 0.0));
          float alongB = dot(vOaRestPos, fAxisB);
          vec3 perpB = vOaRestPos - fAxisB * alongB;
          // Haversian longitudinal osteon micro-grain + reused epiphyseal grain
          float hOsteon = oaNoise3(perpB * 240.0 + fAxisB * (alongB * 20.0)) * (1.0 - 0.45 * oaEpiphysis)
                        + oaBoneGrain * (0.45 * oaEpiphysis);
          normal = oaPerturbNormalArb(-vViewPosition, normal, hOsteon, 0.0013 * uHyperreal);
        }
      `,
      subsurfaceAndClearcoatChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          vec3 oaV = geometryViewDir;
          #if ( NUM_DIR_LIGHTS > 0 )
            {
              vec3 oaL0 = directionalLights[0].direction;
              vec3 oaLCol0 = directionalLights[0].color;
              float fCoat = 0.0;
              float specCoat = oaClearcoatGGX(oaMacroNormal, oaV, oaL0, 0.24, 0.0465, fCoat);
              reflectedLight.directSpecular += oaLCol0 * specCoat * max(dot(oaMacroNormal, oaL0), 0.0) * (0.30 * (1.0 - 0.45 * oaEpiphysis) * uHyperreal);
            }
            for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
              vec3 oaL = directionalLights[i].direction;
              vec3 oaLCol = directionalLights[i].color;
              float rawNL = dot(geometryNormal, oaL);
              float wrapNL = clamp((rawNL + 0.34) / 1.34, 0.0, 1.0);
              float scatterBand = max(0.0, wrapNL - max(rawNL, 0.0));
              reflectedLight.directDiffuse += oaLCol * vec3(0.46, 0.35, 0.19) * scatterBand * 0.28 * uHyperreal;
            }
          #endif
        }
      `,
    };
  }

  if (kind === 'tendon') {
    return {
      colorAndRoughnessChunk: /* glsl */ `
        float oaTendonFib = 0.5;
        if (uHyperreal > 0.01) {
          float diag = clamp(max(max(totalEmissiveRadiance.r, totalEmissiveRadiance.g), totalEmissiveRadiance.b) * 2.0, 0.0, 1.0);
          float fib = oaNoise3(vec3(vOaRestPos.x * 180.0, vOaRestPos.y * 28.0, vOaRestPos.z * 180.0));
          oaTendonFib = fib;
          vec3 pearlCollagen = mix(vec3(0.78, 0.72, 0.61), vec3(0.88, 0.84, 0.76), fib);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(pearlCollagen, diffuseColor.rgb, diag), uHyperreal);
        }
      `,
      normalPerturbChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          roughnessFactor = mix(roughnessFactor, 0.26, uHyperreal);
          normal = oaPerturbNormalArb(-vViewPosition, normal, oaTendonFib, 0.0011 * uHyperreal);
        }
      `,
      subsurfaceAndClearcoatChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          vec3 oaV = geometryViewDir;
          #if ( NUM_DIR_LIGHTS > 0 )
            {
              vec3 oaL0 = directionalLights[0].direction;
              vec3 oaLCol0 = directionalLights[0].color;
              float fCoat = 0.0;
              float specCoat = oaClearcoatGGX(oaMacroNormal, oaV, oaL0, 0.16, 0.0313, fCoat);
              reflectedLight.directSpecular += oaLCol0 * specCoat * max(dot(oaMacroNormal, oaL0), 0.0) * (0.48 * uHyperreal);
            }
          #endif
        }
      `,
    };
  }

  if (kind === 'cartilage' || kind === 'bursa') {
    const isBursa = kind === 'bursa';
    return {
      colorAndRoughnessChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          vec3 opalTint = ${isBursa ? 'vec3(0.32, 0.62, 0.86)' : 'vec3(0.68, 0.80, 0.86)'};
          diffuseColor.rgb = mix(diffuseColor.rgb, opalTint, uHyperreal * 0.72);
        }
      `,
      normalPerturbChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          roughnessFactor = mix(roughnessFactor, ${isBursa ? '0.10' : '0.14'}, uHyperreal);
        }
      `,
      subsurfaceAndClearcoatChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          vec3 oaV = geometryViewDir;
          float oaNdotV = max(dot(oaMacroNormal, oaV), 1e-4);
          #if ( NUM_DIR_LIGHTS > 0 )
            {
              vec3 oaL0 = directionalLights[0].direction;
              vec3 oaLCol0 = directionalLights[0].color;
              float fCoat = 0.0;
              float specCoat = oaClearcoatGGX(oaMacroNormal, oaV, oaL0, 0.085, 0.0278, fCoat);
              reflectedLight.directSpecular += oaLCol0 * specCoat * max(dot(oaMacroNormal, oaL0), 0.0) * (0.76 * uHyperreal);
            }
            for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
              vec3 oaL = directionalLights[i].direction;
              vec3 oaLCol = directionalLights[i].color;
              float rawNL = dot(geometryNormal, oaL);
              float wrapNL = clamp((rawNL + 0.55) / 1.55, 0.0, 1.0);
              float scatterBand = max(0.0, wrapNL - max(rawNL, 0.0));
              reflectedLight.directDiffuse += oaLCol * vec3(0.36, 0.52, 0.62) * scatterBand * 0.45 * uHyperreal;
            }
          #endif
          reflectedLight.indirectSpecular += vec3(oaPow4(1.0 - oaNdotV) * 0.065 * uHyperreal);
        }
      `,
    };
  }

  if (kind === 'skin') {
    return {
      colorAndRoughnessChunk: /* glsl */ `
        float oaSkinPore = 0.5;
        if (uHyperreal > 0.01) {
          // Physically calibrated smooth linear skin reflectance (Bashkatov et al., 2011; Jacques, 2013)
          // Shared single-octave noise eliminates orange-peel mottling and cuts mobile fragment ALU
          float microTone = oaNoise3(vOaRestPos * 6.5);
          float poreMicro = oaNoise3(vOaRestPos * 160.0);
          oaSkinPore = poreMicro;
          vec3 dermisWarm = vec3(0.41, 0.27, 0.21);
          vec3 epidermisNeutral = vec3(0.47, 0.33, 0.26);
          vec3 bioSkin = mix(dermisWarm, epidermisNeutral, 0.35 + 0.45 * microTone) * (0.985 + 0.022 * poreMicro);
          diffuseColor.rgb = mix(diffuseColor.rgb, bioSkin, uHyperreal);
        }
      `,
      normalPerturbChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          roughnessFactor = mix(roughnessFactor, 0.50 + 0.04 * (1.0 - oaSkinPore), uHyperreal);
          normal = oaPerturbNormalArb(-vViewPosition, normal, oaSkinPore, 0.00022 * uHyperreal);
        }
      `,
      subsurfaceAndClearcoatChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          // Multi-layered Pre-Integrated 3-channel RGB Dermal Hemoglobin Subsurface Scattering
          vec3 oaV = geometryViewDir;
          float oaNdotV = max(dot(oaMacroNormal, oaV), 1e-4);
          float omv = 1.0 - oaNdotV;
          float omv2 = omv * omv;
          #if ( NUM_DIR_LIGHTS > 0 )
            {
              vec3 oaL0 = directionalLights[0].direction;
              vec3 oaLCol0 = directionalLights[0].color;
              // Soft matte-satin sebaceous lipid secondary specular lobe on Key light (n = 1.38 -> F0 = 0.0255)
              float fLipid = 0.0;
              float specLipid = oaClearcoatGGX(oaMacroNormal, oaV, oaL0, 0.28, 0.0255, fLipid);
              reflectedLight.directSpecular += oaLCol0 * specLipid * max(dot(oaMacroNormal, oaL0), 0.0) * (0.18 * uHyperreal);
            }
            for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
              vec3 oaL = directionalLights[i].direction;
              vec3 oaLCol = directionalLights[i].color;
              float nl = dot(geometryNormal, oaL);
              vec3 wrapRGB = vec3(
                clamp((nl + 0.44) / 1.44, 0.0, 1.0),
                clamp((nl + 0.22) / 1.22, 0.0, 1.0),
                clamp((nl + 0.09) / 1.09, 0.0, 1.0)
              );
              vec3 sssBand = max(vec3(0.0), wrapRGB - vec3(max(nl, 0.0)));
              float backDot = clamp(dot(-oaL, oaV), 0.0, 1.0);
              float translucencyRim = (backDot * backDot * backDot) * omv2;
              vec3 dermalScatter = sssBand * vec3(0.32, 0.12, 0.06) + vec3(0.34, 0.10, 0.05) * (translucencyRim * 0.18);
              reflectedLight.directDiffuse += oaLCol * diffuseColor.rgb * dermalScatter * uHyperreal;
            }
          #endif
          reflectedLight.indirectSpecular += vec3(oaPow5(omv) * 0.016 * uHyperreal);
        }
      `,
    };
  }

  if (kind === 'wood') {
    return {
      colorAndRoughnessChunk: /* glsl */ `
        float oaWoodGrain = 0.5;
        if (uHyperreal > 0.01) {
          vec3 wp = vOaRestPos * 14.0;
          float grainWarp = oaNoise3(wp * 0.85) * 2.2;
          float rings = sin((length(wp.xz) * 7.5 + wp.y * 0.65 + grainWarp) * 3.14159);
          float ringMask = smoothstep(-0.55, 0.75, rings);
          oaWoodGrain = ringMask;
          // Warm matte artist's beech/walnut lay-figure wood in linear space
          vec3 earlyWood = vec3(0.38, 0.24, 0.14);
          vec3 lateWood = vec3(0.22, 0.13, 0.07);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(lateWood, earlyWood, ringMask), uHyperreal);
        }
      `,
      normalPerturbChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          roughnessFactor = mix(roughnessFactor, 0.50 + 0.10 * oaWoodGrain, uHyperreal);
          normal = oaPerturbNormalArb(-vViewPosition, normal, oaWoodGrain, 0.00075 * uHyperreal);
        }
      `,
      subsurfaceAndClearcoatChunk: /* glsl */ `
        if (uHyperreal > 0.01) {
          vec3 oaV = geometryViewDir;
          #if ( NUM_DIR_LIGHTS > 0 )
            {
              vec3 oaL0 = directionalLights[0].direction;
              vec3 oaLCol0 = directionalLights[0].color;
              float fVarnish = 0.0;
              float specVarnish = oaClearcoatGGX(oaMacroNormal, oaV, oaL0, 0.28, 0.032, fVarnish);
              reflectedLight.directSpecular += oaLCol0 * specVarnish * max(dot(oaMacroNormal, oaL0), 0.0) * (0.20 * uHyperreal);
            }
          #endif
        }
      `,
    };
  }

  // 'plaster': Calibrated warm sculptor's limestone/gypsum cast (linear 0.46-0.54 -> sRGB ~0.72-0.76, zero chalk glare)
  return {
    colorAndRoughnessChunk: /* glsl */ `
      float oaPlasterGrain = 0.5;
      if (uHyperreal > 0.01) {
        float mineral = oaNoise3(vOaRestPos * 42.0);
        oaPlasterGrain = mineral;
        vec3 gypsum = mix(vec3(0.46, 0.44, 0.41), vec3(0.54, 0.52, 0.48), mineral);
        diffuseColor.rgb = mix(diffuseColor.rgb, gypsum, uHyperreal);
      }
    `,
    normalPerturbChunk: /* glsl */ `
      if (uHyperreal > 0.01) {
        roughnessFactor = mix(roughnessFactor, 0.72 + 0.07 * oaPlasterGrain, uHyperreal);
        normal = oaPerturbNormalArb(-vViewPosition, normal, oaPlasterGrain, 0.00055 * uHyperreal);
      }
    `,
    subsurfaceAndClearcoatChunk: /* glsl */ `
      if (uHyperreal > 0.01) {
        #if ( NUM_DIR_LIGHTS > 0 )
          for (int i = 0; i < NUM_DIR_LIGHTS; i++) {
            vec3 oaL = directionalLights[i].direction;
            vec3 oaLCol = directionalLights[i].color;
            float nl = dot(geometryNormal, oaL);
            float wrapNL = clamp((nl + 0.26) / 1.26, 0.0, 1.0);
            float alabasterBand = max(0.0, wrapNL - max(nl, 0.0));
            reflectedLight.directDiffuse += oaLCol * vec3(0.36, 0.34, 0.31) * alabasterBand * 0.18 * uHyperreal;
          }
        #endif
      }
    `,
  };
}

/**
 * Patches any non-DQS `MeshStandardMaterial` (or rigid bone `SkinnedMesh` material) with histological
 * micro-normals, dual-lobe clearcoat specular, and subsurface wrap diffusion while sharing ONE compiled
 * WebGL program per `TissueShaderKind` + `hasTissueAttr` combination.
 */
export function patchStaticTissueMaterial(
  mat: THREE.MeshStandardMaterial,
  kind: TissueShaderKind,
  sharedHyperreal: SharedHyperrealUniforms,
  hasTissueAttr = false
): void {
  const chunks = buildTissueFragmentChunks(kind);
  const cacheKey = `openanato-tissue-${kind}-${hasTissueAttr ? 'attr' : 'noattr'}-v1`;

  mat.defines = mat.defines || {};
  if (hasTissueAttr) {
    mat.defines.OA_USE_TISSUE_ATTR = 1;
  } else {
    delete mat.defines.OA_USE_TISSUE_ATTR;
  }

  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHyperreal = sharedHyperreal.uHyperreal;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${GLSL_TISSUE_VERT_PARS}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${GLSL_TISSUE_VERT_CAPTURE}`);

    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\n${GLSL_TISSUE_FRAG_PARS}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${chunks.colorAndRoughnessChunk}`)
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>\nvec3 oaMacroNormal = normal;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${chunks.normalPerturbChunk}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${chunks.subsurfaceAndClearcoatChunk}`);
  };
  mat.needsUpdate = true;
}
