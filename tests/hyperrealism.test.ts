import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  attachTissueAttributes,
  buildTissueFragmentChunks,
  createSharedHyperrealUniforms,
  deterministicMeshSeed,
  patchStaticTissueMaterial,
  type TissueShaderKind,
} from '../src/engine/AnatomicalTissueShader';
import {
  createSharedWrapUniforms,
  patchMuscleMaterialWithBiomechanicalDQS,
  WRAP_SLOT,
} from '../src/engine/AnatomicalMuscleShader';
import { ATMOSPHERE_PRESETS, populatePhotorealStudioFloor, setStudioFloorBackdrop } from '../src/engine/AnatomicalStudioEnvironment';
import { computeOptimalPixelRatio } from '../src/engine/AnatomicalPostProcessor';
import { buildAnatomicalRigFromBodyGltf } from '../src/engine/AnatomicalRigBuilder';
import { createNeutralDofMap } from '../src/data/articulationDb';
import { UI_STRINGS } from '../src/i18n/uiStrings';
import { LANG_OPTIONS } from '../src/i18n/types';
import type { CroquisBackdrop, StudioAtmosphere } from '../src/types/anatomy';

function countBalancedDelimiters(src: string): { braces: number; parens: number } {
  let braces = 0;
  let parens = 0;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{') braces++;
    else if (ch === '}') braces--;
    else if (ch === '(') parens++;
    else if (ch === ')') parens--;
  }
  return { braces, parens };
}

describe('Hyperrealism tissue optics, shaders & studio environment contracts', () => {
  it('computes normalized longitudinal u, belly envelope, unit fiber axis, and deterministic seed in attachTissueAttributes', () => {
    const geo = new THREE.CylinderGeometry(0.04, 0.04, 0.36, 12, 16);
    attachTissueAttributes(geo, [0, 1, 0], 'Long head of biceps brachii');

    const tc = geo.attributes.aTissueCoord as THREE.BufferAttribute;
    const fa = geo.attributes.aFiberAxis as THREE.BufferAttribute;
    assert.ok(tc && fa, 'Expected aTissueCoord and aFiberAxis attributes');
    assert.equal(tc.count, geo.attributes.position.count);
    assert.equal(fa.count, geo.attributes.position.count);

    let minU = Infinity;
    let maxU = -Infinity;
    let maxBelly = 0;
    const seed0 = tc.getW(0);
    assert.equal(seed0, Math.fround(deterministicMeshSeed('Long head of biceps brachii')));
    assert.ok(seed0 >= 0 && seed0 <= 1);

    for (let i = 0; i < tc.count; i++) {
      const u = tc.getX(i);
      const belly = tc.getY(i);
      const outBias = tc.getZ(i);
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (belly > maxBelly) maxBelly = belly;

      assert.ok(u >= -1e-6 && u <= 1.000001, `u out of [0,1]: ${u}`);
      assert.ok(belly >= -1e-6 && belly <= 1.000001, `belly out of [0,1]: ${belly}`);
      assert.ok(outBias >= -1.000001 && outBias <= 1.000001, `outBias out of [-1,1]: ${outBias}`);
      if (u <= 0.05 || u >= 0.95) {
        assert.equal(belly, 0, `Tendon end at u=${u} must have 0 belly envelope`);
      }

      const norm = Math.hypot(fa.getX(i), fa.getY(i), fa.getZ(i));
      assert.ok(Math.abs(norm - 1.0) < 1e-5, `aFiberAxis must be unit length, got ${norm}`);
    }

    assert.ok(minU < 0.01 && maxU > 0.99, `Expected u to span [0, 1], got [${minU}, ${maxU}]`);
    assert.ok(maxBelly > 0.95, `Expected mid-belly peak > 0.95, got ${maxBelly}`);
  });

  it('patches all 9 TissueShaderKind materials cleanly onto Three.js r176 meshphysical shader chunks with balanced GLSL', () => {
    const allKinds: TissueShaderKind[] = [
      'muscle-proced',
      'muscle-pbr',
      'tendon',
      'bone',
      'cartilage',
      'bursa',
      'skin',
      'plaster',
      'wood',
    ];
    const sharedHyper = createSharedHyperrealUniforms(true);

    for (const kind of allKinds) {
      const chunks = buildTissueFragmentChunks(kind);
      assert.ok(chunks.colorAndRoughnessChunk.includes('uHyperreal'));
      assert.ok(chunks.normalPerturbChunk.includes('uHyperreal'));
      assert.ok(chunks.subsurfaceAndClearcoatChunk.includes('uHyperreal'));

      const mat = new THREE.MeshStandardMaterial();
      patchStaticTissueMaterial(mat, kind, sharedHyper, true);
      assert.equal(mat.defines?.OA_USE_TISSUE_ATTR, 1);

      const mockShader: THREE.WebGLProgramParametersWithUniforms = {
        uniforms: {},
        vertexShader: THREE.ShaderChunk.meshphysical_vert,
        fragmentShader: THREE.ShaderChunk.meshphysical_frag,
      } as unknown as THREE.WebGLProgramParametersWithUniforms;

      mat.onBeforeCompile(mockShader, {} as THREE.WebGLRenderer);
      assert.equal(mockShader.uniforms.uHyperreal, sharedHyper.uHyperreal);
      assert.ok(mockShader.vertexShader.includes('vOaRestPos = position;'));
      assert.ok(mockShader.fragmentShader.includes('vec3 oaMacroNormal = normal;'));
      assert.ok(mockShader.fragmentShader.includes('oaPerturbNormalArb'));

      const vBal = countBalancedDelimiters(mockShader.vertexShader);
      const fBal = countBalancedDelimiters(mockShader.fragmentShader);
      assert.equal(vBal.braces, 0, `[${kind}] unbalanced vertex braces: ${vBal.braces}`);
      assert.equal(vBal.parens, 0, `[${kind}] unbalanced vertex parens: ${vBal.parens}`);
      assert.equal(fBal.braces, 0, `[${kind}] unbalanced fragment braces: ${fBal.braces}`);
      assert.equal(fBal.parens, 0, `[${kind}] unbalanced fragment parens: ${fBal.parens}`);
    }
  });

  it('patches DQS muscle materials with both biomechanical vertex skinning and histological fragment optics', () => {
    const sharedWrap = createSharedWrapUniforms();
    const sharedHyper = createSharedHyperrealUniforms(true);
    const mat = new THREE.MeshStandardMaterial();
    const uRef = patchMuscleMaterialWithBiomechanicalDQS(
      mat,
      sharedWrap,
      WRAP_SLOT.RIBCAGE_UPPER,
      WRAP_SLOT.HUMERAL_HEAD_L,
      0.85,
      true,
      'muscle-proced',
      sharedHyper
    );

    const mockShader = {
      uniforms: {},
      vertexShader: THREE.ShaderChunk.meshphysical_vert,
      fragmentShader: THREE.ShaderChunk.meshphysical_frag,
    } as unknown as THREE.WebGLProgramParametersWithUniforms;

    mat.onBeforeCompile(mockShader, {} as THREE.WebGLRenderer);
    assert.equal(mockShader.uniforms.uMuscleBulge, uRef.uMuscleBulge);
    assert.equal(mockShader.uniforms.uHyperreal, sharedHyper.uHyperreal);
    assert.ok(mockShader.vertexShader.includes('vOaStrainBulge = oaBulgeAmt;'));
    assert.ok(mockShader.fragmentShader.includes('oaTendonMask'));
    assert.ok(mockShader.fragmentShader.includes('oaClearcoatGGX'));

    const vBal = countBalancedDelimiters(mockShader.vertexShader);
    const fBal = countBalancedDelimiters(mockShader.fragmentShader);
    assert.equal(vBal.braces, 0);
    assert.equal(fBal.braces, 0);
  });

  it('binds tissue attributes & shadow states on rigged meshes and validates studio atmospheres across all 5 languages', () => {
    const root = new THREE.Group();
    const boneMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.4, 0.05),
      new THREE.MeshStandardMaterial({ name: 'BoneMaterial' })
    );
    boneMesh.name = 'Humerus';
    boneMesh.position.set(0.22, 1.44, 0);
    const musMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.34, 0.05),
      new THREE.MeshStandardMaterial({ name: 'MuscleMaterial' })
    );
    musMesh.name = 'Long head of biceps brachii';
    musMesh.position.set(0.23, 1.43, 0.02);
    root.add(boneMesh, musMesh);

    const sharedHyper = createSharedHyperrealUniforms(true);
    const rig = buildAnatomicalRigFromBodyGltf(root, sharedHyper);
    assert.equal(rig.meshes.length, 2);
    for (const rm of rig.meshes) {
      assert.ok(rm.mesh.geometry.attributes.aTissueCoord, `${rm.rawName} missing aTissueCoord`);
      assert.ok(rm.mesh.geometry.attributes.aFiberAxis, `${rm.rawName} missing aFiberAxis`);
      assert.equal(rm.mesh.receiveShadow, true);
    }

    const biceps = rig.meshes.find((m) => !m.isBone)!;
    const strainMap = new Map<string, number>();
    rig.applyDofs(createNeutralDofMap(), {
      displayMode: 'full',
      symmetry: false,
      autoScapularRhythm: true,
      autoGroundFeet: true,
      muscleHeatmap: true,
      muscleBulge: true,
      showJointPivots: true,
      romClamp: true,
      gizmoEnabled: false,
      gizmoMode: 'rotate',
    });
    rig.applyDisplayStyle(
      {
        displayMode: 'full',
        symmetry: false,
        autoScapularRhythm: true,
        autoGroundFeet: true,
        muscleHeatmap: true,
        muscleBulge: true,
        showJointPivots: true,
        romClamp: true,
        gizmoEnabled: false,
        gizmoMode: 'rotate',
      },
      null,
      new Set(),
      strainMap
    );
    assert.equal(biceps.mesh.castShadow, true, 'Opaque full-mode muscle must cast shadows');

    rig.applyDisplayStyle(
      {
        displayMode: 'xray',
        symmetry: false,
        autoScapularRhythm: true,
        autoGroundFeet: true,
        muscleHeatmap: true,
        muscleBulge: true,
        showJointPivots: true,
        romClamp: true,
        gizmoEnabled: false,
        gizmoMode: 'rotate',
      },
      null,
      new Set(),
      strainMap
    );
    assert.equal(biceps.mesh.castShadow, false, 'Translucent X-ray muscle must not block shadows onto inner bones');

    const floorGrp = new THREE.Group();
    const floorHandles = populatePhotorealStudioFloor(floorGrp);
    assert.equal(floorHandles.shadowCatcher.receiveShadow, true);
    assert.equal(floorHandles.pedestalMat.uniforms.uHyperreal.value, 1.0);

    for (const atm of ['surgical', 'museum', 'daylight'] as StudioAtmosphere[]) {
      const p = ATMOSPHERE_PRESETS[atm];
      assert.ok(p.keyIntensity > 0 && p.exposure > 0.5 && p.shadowOpacity > 0 && p.shadowOpacity < 1);
      for (const opt of LANG_OPTIONS) {
        assert.ok(UI_STRINGS[opt.code].atmosphereLabels[atm].trim().length > 0);
        assert.ok(UI_STRINGS[opt.code].shaderLabels.skin.trim().length > 0);
      }
    }
  });

  it('caps framebuffer pixel budget via computeOptimalPixelRatio for desktop and mobile without dropping below 1x DPR', () => {
    // Desktop 1280x720 @ 1.4x stays native (1280*720*1.96 = 1.81M <= 2.0M)
    assert.equal(computeOptimalPixelRatio(1.4, 1280, 720), 1.4);
    // 2560x1440 @ 2x would be 14.7M px; must be clamped to stay within 2.0M px desktop budget while >= 1
    const qhd = computeOptimalPixelRatio(2, 2560, 1440);
    assert.ok(qhd >= 1 && qhd < 2, `Expected QHD DPR clamp in [1, 2), got ${qhd}`);
    // 1440x900 @ 2x -> clamped cleanly so total pixels <= 2.0M (+ float rounding epsilon)
    const laptop = computeOptimalPixelRatio(2, 1440, 900);
    assert.ok(laptop > 1 && laptop < 2, `Expected 1440x900 DPR clamp in (1, 2), got ${laptop}`);
    assert.ok(1440 * laptop * 900 * laptop <= 2_000_005);
    // 1920x1080 @ 2x (already 2.07M CSS px) clamps safely to 1.0 floor without sub-native blur
    assert.equal(computeOptimalPixelRatio(2, 1920, 1080), 1);
    // Mobile 390x844 @ 3x caps DPR <= 1.5x and total pixels <= 1.05M
    const phone = computeOptimalPixelRatio(3, 390, 844, 2_000_000, true);
    assert.ok(phone >= 1 && phone <= 1.5, `Expected mobile DPR clamp in [1, 1.5], got ${phone}`);
    assert.ok(390 * phone * 844 * phone <= 1_050_005);
    // Invalid / extreme inputs safely clamp to [1, 2] on desktop and [1, 1.5] on mobile
    assert.equal(computeOptimalPixelRatio(NaN, 1280, 720), 1);
    assert.equal(computeOptimalPixelRatio(4, 600, 400), 2);
    assert.equal(computeOptimalPixelRatio(4, 320, 568, 2_000_000, true), 1.5);
  });

  it('verifies eye-ergonomic croquis backdrops, 5-language mobile & backdrop labels, and shared-noise shader consolidation', () => {
    const floorGrp = new THREE.Group();
    const handles = populatePhotorealStudioFloor(floorGrp);

    setStudioFloorBackdrop(handles, 'paper');
    const paperAlpha = handles.pedestalMat.uniforms.uBaseAlpha.value;
    setStudioFloorBackdrop(handles, 'neutral');
    const neutralAlpha = handles.pedestalMat.uniforms.uBaseAlpha.value;
    setStudioFloorBackdrop(handles, 'charcoal');
    const charcoalAlpha = handles.pedestalMat.uniforms.uBaseAlpha.value;
    assert.ok(paperAlpha < neutralAlpha && neutralAlpha < charcoalAlpha, 'Floor pedestal alpha should step gently from paper < neutral < charcoal');

    for (const bk of ['neutral', 'paper', 'charcoal'] as CroquisBackdrop[]) {
      for (const opt of LANG_OPTIONS) {
        assert.ok(UI_STRINGS[opt.code].sectionBackdrop.trim().length > 0);
        assert.ok(UI_STRINGS[opt.code].backdropLabels[bk].trim().length > 0);
        assert.ok(UI_STRINGS[opt.code].mobilePanelLibrary.trim().length > 0);
        assert.ok(UI_STRINGS[opt.code].mobilePanelInspector.trim().length > 0);
        assert.ok(UI_STRINGS[opt.code].mobilePanelDetail.trim().length > 0);
      }
    }

    // Confirm Phase 9 shared-noise & single-key-light GGX consolidation
    const muscleChunks = buildTissueFragmentChunks('muscle-proced');
    assert.ok(muscleChunks.colorAndRoughnessChunk.includes('oaNoise3('));
    assert.ok(!muscleChunks.colorAndRoughnessChunk.includes('oaFbm3('));
    assert.ok(!muscleChunks.colorAndRoughnessChunk.includes('oaFbm2('));
    assert.ok(!muscleChunks.normalPerturbChunk.includes('oaFbm3('));
    assert.ok(muscleChunks.subsurfaceAndClearcoatChunk.includes('directionalLights[0]'));
    assert.ok(!muscleChunks.subsurfaceAndClearcoatChunk.includes('pow('));

    const boneChunks = buildTissueFragmentChunks('bone');
    assert.ok(!boneChunks.colorAndRoughnessChunk.includes('oaFbm3('));
    assert.ok(!boneChunks.normalPerturbChunk.includes('oaFbm3('));
  });
});
