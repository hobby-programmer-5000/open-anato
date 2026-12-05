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
import { ATMOSPHERE_PRESETS, populatePhotorealStudioFloor } from '../src/engine/AnatomicalStudioEnvironment';
import { buildAnatomicalRigFromBodyGltf } from '../src/engine/AnatomicalRigBuilder';
import { createNeutralDofMap } from '../src/data/articulationDb';
import { UI_STRINGS } from '../src/i18n/uiStrings';
import { LANG_OPTIONS } from '../src/i18n/types';
import type { StudioAtmosphere } from '../src/types/anatomy';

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
});
