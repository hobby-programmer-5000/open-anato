import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as THREE from 'three';

import {
  buildAnatomicalRigFromBodyGltf,
  type AnatomicalRigInstance,
} from '../src/engine/AnatomicalRigBuilder';
import { createBodyContactPoints } from '../src/engine/rig/rigBoneSpecs';
import { createNeutralDofMap, DOF_BY_ID } from '../src/data/articulationDb';
import type { ArticulationBoneId, ArticulationOptions } from '../src/types/anatomy';

function defaultOpts(overrides: Partial<ArticulationOptions> = {}): ArticulationOptions {
  return {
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
    ...overrides,
  };
}

/**
 * Deterministic headless synthetic anatomical scene normalized to Y in [0, 2.0], centered in X/Z,
 * exercising rigid bones, multi-segment spine chain, 2-bone/3-bone/via-point muscles,
 * all 4 translational anchor-pull broad fan sheets (pec/lat/deltoid/glute), hand/foot tendons,
 * bursae, and tendon sheaths.
 */
function buildSyntheticAnatomicalScene(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'SyntheticBodyGltf';

  const makePart = (
    name: string,
    center: [number, number, number],
    size: [number, number, number],
    isBone: boolean
  ) => {
    const geo = new THREE.BoxGeometry(size[0], size[1], size[2], 3, 6, 3);
    const mat = new THREE.MeshStandardMaterial({
      name: isBone ? 'BoneMaterial' : 'MuscleMaterial',
      color: isBone ? 0xe5dcc8 : 0xa83232,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.name = name;
    mesh.position.set(center[0], center[1], center[2]);
    root.add(mesh);
    return mesh;
  };

  // Rigid bones spanning exact Y=[0.0, 2.0] and symmetric X so normMatrix is identity
  makePart('Frontal bone', [0, 1.94, 0.02], [0.14, 0.12, 0.12], true); // max Y = 2.00
  makePart('Mandible', [0, 1.81, 0.03], [0.09, 0.05, 0.07], true);
  makePart('Thoracic vertebra T6', [0, 1.45, -0.06], [0.08, 0.12, 0.08], true);
  makePart('Lumbar vertebra L3', [0, 1.20, -0.04], [0.09, 0.10, 0.08], true);
  makePart('Sacrum', [0, 1.07, -0.05], [0.14, 0.10, 0.08], true);

  // Bilateral upper & lower limb bones
  for (const s of [1, -1] as const) {
    makePart('Clavicle', [s * 0.10, 1.63, 0.02], [0.14, 0.02, 0.02], true);
    makePart('Scapula', [s * 0.14, 1.56, -0.08], [0.10, 0.14, 0.03], true);
    makePart('Humerus', [s * 0.23, 1.44, -0.04], [0.04, 0.30, 0.04], true);
    makePart('Radius', [s * 0.29, 1.13, -0.01], [0.025, 0.26, 0.025], true);
    makePart('Ulna', [s * 0.26, 1.13, -0.03], [0.025, 0.26, 0.025], true);
    makePart('Capitate', [s * 0.31, 0.96, 0.02], [0.04, 0.04, 0.03], true);
    makePart('Proximal phalanx of index finger of hand', [s * 0.35, 0.88, 0.05], [0.015, 0.05, 0.015], true);
    makePart('Femur', [s * 0.10, 0.75, -0.03], [0.05, 0.46, 0.05], true);
    makePart('Patella', [s * 0.095, 0.502, 0.02], [0.04, 0.04, 0.02], true);
    makePart('Tibia', [s * 0.09, 0.29, -0.04], [0.045, 0.40, 0.045], true);
    makePart('Calcaneus', [s * 0.09, 0.03, -0.05], [0.05, 0.06, 0.08], true); // min Y = 0.00
    makePart('Proximal phalanx of first finger of foot', [s * 0.09, 0.015, 0.10], [0.02, 0.02, 0.04], true);
  }

  // Representative muscles exercising every rigSpec mode & shader uniform path
  // 1. belly3: Biceps brachii (L & R) + Sternocleidomastoid (L)
  makePart('Long head of biceps brachii', [0.24, 1.43, 0.00], [0.045, 0.34, 0.045], false);
  makePart('Long head of biceps brachii', [-0.24, 1.43, 0.00], [0.045, 0.34, 0.045], false);
  makePart('Sternocleidomastoid', [0.04, 1.72, 0.01], [0.03, 0.16, 0.03], false);

  // 2. tendon2 (+ viaBoneId on triceps): Brachialis, Long head of triceps brachii, Rectus femoris
  makePart('Brachialis', [0.24, 1.35, -0.01], [0.04, 0.16, 0.04], false);
  makePart('Long head of triceps brachii', [0.23, 1.44, -0.07], [0.05, 0.34, 0.05], false);
  makePart('Rectus femoris muscle', [0.10, 0.76, 0.03], [0.06, 0.44, 0.05], false);

  // 3. torso_to_arm with translational Anchor-Pull (pec, lat, deltoid, glute)
  makePart('Pectoralis major muscle', [0.11, 1.54, 0.08], [0.18, 0.14, 0.04], false);
  makePart('Latissimus dorsi muscle', [0.12, 1.38, -0.09], [0.18, 0.28, 0.04], false);
  makePart('Deltoid muscle', [0.22, 1.58, -0.03], [0.08, 0.14, 0.08], false);
  makePart('Gluteus maximus muscle', [0.10, 1.01, -0.10], [0.14, 0.18, 0.06], false);

  // 4. torso_to_arm without anchor-pull (trapezius, supraspinatus)
  makePart('Trapezius muscle', [0.08, 1.56, -0.10], [0.14, 0.26, 0.03], false);
  makePart('Supraspinatus muscle', [0.15, 1.63, -0.05], [0.10, 0.04, 0.04], false);

  // 5. spine_chain (Rectus abdominis)
  makePart('Rectus abdominis muscle', [0.04, 1.24, 0.09], [0.06, 0.36, 0.03], false);

  // 6. hand_tendon & foot_tendon
  makePart('Flexor digitorum profundus', [0.30, 1.04, 0.02], [0.04, 0.34, 0.03], false);
  makePart('Extensor hallucis longus', [0.09, 0.18, 0.02], [0.03, 0.30, 0.04], false);

  // 7. Synovial bursa & tendon sheath (displayMode visibility contract)
  makePart('Subacromial bursa', [0.20, 1.62, -0.03], [0.03, 0.02, 0.03], false);
  makePart('Tendon sheath of flexor pollicis longus', [0.33, 0.96, 0.04], [0.02, 0.06, 0.02], false);

  return root;
}

describe('AnatomicalRigBuilder biomechanical & kinematic contracts', () => {
  const buildRig = (): AnatomicalRigInstance => buildAnatomicalRigFromBodyGltf(buildSyntheticAnatomicalScene());

  it('constructs a 64-bone anatomical skeleton + rootBone (65 bones total) and 26 pivot markers', () => {
    const rig = buildRig();
    assert.equal(rig.bones.size, 64, `Expected 64 named anatomical bones, got ${rig.bones.size}`);
    assert.equal(rig.skeleton.bones.length, 65, 'Skeleton must contain rootBone + 64 anatomical bones');
    assert.equal(rig.pivotMarkers.size, 26, `Expected 26 major pivot markers, got ${rig.pivotMarkers.size}`);
    assert.ok(rig.meshes.length >= 40, `Expected >=40 rigged meshes, got ${rig.meshes.length}`);

    // Verify all skin weights per vertex are finite, sum to ~1.0, and slot 0 is the dominant DQS anchor
    for (const rm of rig.meshes) {
      const sw = rm.mesh.geometry.attributes.skinWeight as THREE.BufferAttribute;
      const si = rm.mesh.geometry.attributes.skinIndex as THREE.BufferAttribute;
      assert.ok(sw && si, `Mesh ${rm.rawName} missing skinWeight/skinIndex`);
      for (let i = 0; i < sw.count; i++) {
        const w0 = sw.getX(i);
        const w1 = sw.getY(i);
        const w2 = sw.getZ(i);
        const w3 = sw.getW(i);
        const sum = w0 + w1 + w2 + w3;
        assert.ok(Math.abs(sum - 1.0) < 1e-4, `Mesh ${rm.rawName} vertex ${i} skinWeight sum=${sum}`);
        assert.ok(
          w0 + 1e-6 >= w1 && w1 + 1e-6 >= w2 && w2 + 1e-6 >= w3,
          `Mesh ${rm.rawName} vertex ${i} skinWeight slots not descending (${w0},${w1},${w2},${w3})`
        );
      }
    }

    // Verify anchor-pull setup on the 4 broad fan sheets
    const anchorPullIds = new Set(
      rig.meshes.filter((m) => m.anchorPullOrigBone && m.anchorPullOrigLocal && m.anchorPullInsLocal).map((m) => m.infoId)
    );
    assert.ok(anchorPullIds.size >= 4, `Expected >=4 anchor-pull sheets, got ${Array.from(anchorPullIds).join(', ')}`);
  });

  it('enforces ISB Grood-Suntay XZY hip gimbal-lock immunity through 90° deep squat round-trip', () => {
    const rig = buildRig();
    const dofs = createNeutralDofMap();
    dofs.hip_flex_l = 90;
    dofs.hip_abd_l = 18;
    dofs.hip_rot_l = -14;
    dofs.hip_flex_r = 95;
    dofs.hip_abd_r = 22;
    dofs.hip_rot_r = 12;

    rig.applyDofs(dofs, defaultOpts());

    const extL = rig.extractDofsFromBone('hip_l', dofs, true);
    const extR = rig.extractDofsFromBone('hip_r', dofs, true);

    assert.equal(extL.hip_flex_l, 90);
    assert.equal(extL.hip_abd_l, 18);
    assert.equal(extL.hip_rot_l, -14);
    assert.equal(extR.hip_flex_r, 95);
    assert.equal(extR.hip_abd_r, 22);
    assert.equal(extR.hip_rot_r, 12);
  });

  it('applies 2:1 scapulohumeral rhythm when autoScapularRhythm=true and omits it when false', () => {
    const rig = buildRig();
    const dofs = createNeutralDofMap();
    dofs.sh_abd_l = 150;

    rig.applyDofs(dofs, defaultOpts({ autoScapularRhythm: false }));
    const scapOff = rig.bones.get('scapula_l')!.quaternion.clone();
    const clavOff = rig.bones.get('clavicle_l')!.quaternion.clone();
    const shOff = rig.bones.get('shoulder_l')!.quaternion.clone();

    rig.applyDofs(dofs, defaultOpts({ autoScapularRhythm: true }));
    const scapOn = rig.bones.get('scapula_l')!.quaternion.clone();
    const clavOn = rig.bones.get('clavicle_l')!.quaternion.clone();
    const shOn = rig.bones.get('shoulder_l')!.quaternion.clone();

    // Off -> scapula & clavicle stay at identity (0 deg)
    assert.ok(scapOff.angleTo(new THREE.Quaternion()) < 1e-6);
    assert.ok(clavOff.angleTo(new THREE.Quaternion()) < 1e-6);
    // On -> scapula rotates upward (~38.4°), clavicle elevates (~19.2°), GH abduction reduced accordingly
    const scapAngleDeg = THREE.MathUtils.radToDeg(scapOn.angleTo(new THREE.Quaternion()));
    const clavAngleDeg = THREE.MathUtils.radToDeg(clavOn.angleTo(new THREE.Quaternion()));
    assert.ok(scapAngleDeg > 30 && scapAngleDeg < 45, `Expected ~38.4° scapular rotation, got ${scapAngleDeg}`);
    assert.ok(clavAngleDeg > 14 && clavAngleDeg < 24, `Expected ~19.2° clavicular elevation, got ${clavAngleDeg}`);
    assert.ok(shOn.angleTo(shOff) > 0.3, 'Glenohumeral angle must be reduced when scapular rhythm is active');
  });

  it('grounds the lowest body contact point at Y >= 0 across standing, squat, supine, and handstand', () => {
    const rig = buildRig();
    const scenarios: Array<{ name: string; patch: Record<string, number> }> = [
      { name: 'standing', patch: {} },
      { name: 'deep_squat', patch: { hip_flex_l: 105, hip_flex_r: 105, knee_flex_l: 120, knee_flex_r: 120, ankle_flex_l: 25, ankle_flex_r: 25 } },
      { name: 'supine', patch: { body_pitch: -90 } },
      { name: 'handstand', patch: { body_pitch: 180, sh_flex_l: 175, sh_flex_r: 175 } },
    ];

    const contactPoints = createBodyContactPoints();
    const tmpWorld = new THREE.Vector3();
    for (const sc of scenarios) {
      const dofs = { ...createNeutralDofMap(), ...sc.patch };
      rig.applyDofs(dofs, defaultOpts({ autoGroundFeet: true }));
      assert.ok(Number.isFinite(rig.rootBone.position.y), `${sc.name}: non-finite rootBone.position.y`);
      let minContactY = Infinity;
      for (const cp of contactPoints) {
        const b = rig.bones.get(cp.boneId);
        if (!b) continue;
        tmpWorld.copy(cp.localOffset).applyMatrix4(b.matrixWorld);
        if (tmpWorld.y < minContactY) minContactY = tmpWorld.y;
      }
      assert.ok(
        Math.abs(minContactY - 0.004) < 1e-5,
        `${sc.name}: expected lowest contact point grounded at +0.004m, got ${minContactY}`
      );
    }
  });

  it('enforces ROM clamping when romClamp=true and allows extended range when romClamp=false', () => {
    const rig = buildRig();
    const maxElbow = DOF_BY_ID.elbow_flex_l.max;
    const dofs = { ...createNeutralDofMap(), elbow_flex_l: 220 };

    rig.applyDofs(dofs, defaultOpts({ romClamp: true }));
    const clampedDeg = THREE.MathUtils.radToDeg(rig.bones.get('elbow_l')!.quaternion.angleTo(new THREE.Quaternion()));
    assert.ok(Math.abs(clampedDeg - maxElbow) < 1e-3, `Expected elbow clamped to ${maxElbow}°, got ${clampedDeg}`);

    rig.applyDofs(dofs, defaultOpts({ romClamp: false }));
    const unclampedEuler = new THREE.Euler().setFromQuaternion(rig.bones.get('elbow_l')!.quaternion, 'XYZ');
    // 220 deg wraps modulo 360 to -140 deg on X, distinct from -maxElbow deg
    assert.ok(Math.abs(THREE.MathUtils.radToDeg(unclampedEuler.x) + maxElbow) > 1, `Expected unclamped angle to differ from ${maxElbow}°`);
  });

  it('reports concentric biceps shortening (strain < 0) and positive isovolumetric bulge on elbow flexion', () => {
    const rig = buildRig();
    const neutralTelemetry = rig.applyDofs(createNeutralDofMap(), defaultOpts());
    const neutralBiceps = neutralTelemetry.find((t) => t.infoId.includes('biceps') && t.side === 'left');
    assert.ok(neutralBiceps, 'Expected left biceps telemetry entry');
    assert.ok(Math.abs(neutralBiceps.strain) < 1e-4, `Neutral biceps strain should be ~0, got ${neutralBiceps.strain}`);

    const flexedDofs = { ...createNeutralDofMap(), elbow_flex_l: 120 };
    const flexedTelemetry = rig.applyDofs(flexedDofs, defaultOpts());
    const flexedBiceps = flexedTelemetry.find((t) => t.infoId.includes('biceps') && t.side === 'left');
    assert.ok(flexedBiceps, 'Expected left biceps telemetry on flexion');
    assert.ok(flexedBiceps.strain < -0.05, `Expected concentric shortening (strain < -0.05), got ${flexedBiceps.strain}`);

    const bicepsMesh = rig.meshes.find((m) => m.infoId.includes('biceps') && m.side === 'left')!;
    assert.ok(bicepsMesh.shaderUniforms.length > 0, 'Biceps should have patched shaderUniforms');
    assert.ok(bicepsMesh.shaderUniforms[0].uMuscleBulge.value > 0.05, 'Expected positive isovolumetric muscle bulge on concentric flexion');
  });

  it('enforces applyDisplayStyle visibility & opacity contracts across bones / xray / full modes', () => {
    const rig = buildRig();
    const telemetry = rig.applyDofs({ ...createNeutralDofMap(), elbow_flex_l: 110 }, defaultOpts());
    const strainMap = new Map(telemetry.map((t) => [`${t.infoId}:${t.side}`, t.strain]));

    const boneMesh = rig.meshes.find((m) => m.isBone)!;
    const bicepsMesh = rig.meshes.find((m) => m.infoId.includes('biceps') && m.side === 'left')!;
    const bursaMesh = rig.meshes.find((m) => m.category === 'bursa')!;
    const sheathMesh = rig.meshes.find((m) => m.rawName.toLowerCase().includes('sheath'))!;
    assert.ok(bursaMesh && sheathMesh, 'Synthetic fixture must include both bursa and sheath meshes');

    // 1. 'bones' mode hides non-actuated muscles, keeps actuated muscles visible
    rig.applyDisplayStyle(defaultOpts({ displayMode: 'bones' }), 'elbow_l', new Set([bicepsMesh.infoId]), strainMap);
    assert.equal(boneMesh.mesh.visible, true);
    assert.equal(bicepsMesh.mesh.visible, true);
    assert.equal(bursaMesh.mesh.visible, false);
    assert.equal(sheathMesh.mesh.visible, false);

    // 2. 'full' mode hides unhighlighted synovial bursae & tendon sheaths
    rig.applyDisplayStyle(defaultOpts({ displayMode: 'full' }), null, new Set(), strainMap);
    assert.equal(bicepsMesh.mesh.visible, true);
    assert.equal(bicepsMesh.materials[0].transparent, false);
    assert.equal(bursaMesh.mesh.visible, false);
    assert.equal(sheathMesh.mesh.visible, false);

    // 3. 'xray' mode makes muscles translucent and reveals bursae
    rig.applyDisplayStyle(defaultOpts({ displayMode: 'xray' }), null, new Set(), strainMap);
    assert.equal(bicepsMesh.mesh.visible, true);
    assert.equal(bicepsMesh.materials[0].transparent, true);
    assert.ok(bicepsMesh.materials[0].opacity < 0.95);
    assert.equal(bursaMesh.mesh.visible, true);

    // 4. Pivot marker toggle & selection highlight
    rig.applyDisplayStyle(defaultOpts({ showJointPivots: true }), 'elbow_l', new Set(), strainMap);
    assert.equal(rig.pivotMarkers.get('elbow_l')!.visible, true);
    assert.ok(Math.abs(rig.pivotMarkers.get('elbow_l')!.scale.x - 1.45) < 1e-6);
    rig.applyDisplayStyle(defaultOpts({ showJointPivots: false }), null, new Set(), strainMap);
    assert.equal(rig.pivotMarkers.get('elbow_l')!.visible, false);
  });

  it('extracts accurate round-trip DOFs across major joints (shoulder, elbow, radius pronation, knee, ankle, mandible)', () => {
    const rig = buildRig();
    const dofs = {
      ...createNeutralDofMap(),
      sh_flex_l: 45,
      sh_abd_l: 25,
      sh_rot_l: -20,
      elbow_flex_l: 80,
      forearm_pron_l: 35,
      knee_flex_l: 95,
      knee_rot_l: 10,
      ankle_flex_l: -15,
      jaw_open: 24,
    };

    rig.applyDofs(dofs, defaultOpts({ autoScapularRhythm: false }));

    const sh = rig.extractDofsFromBone('shoulder_l', dofs, true);
    assert.equal(sh.sh_flex_l, 45);
    assert.equal(sh.sh_abd_l, 25);
    assert.equal(sh.sh_rot_l, -20);

    assert.equal(rig.extractDofsFromBone('elbow_l', dofs, true).elbow_flex_l, 80);
    assert.equal(rig.extractDofsFromBone('forearm_radius_l', dofs, true).forearm_pron_l, 35);
    assert.equal(rig.extractDofsFromBone('knee_l', dofs, true).knee_flex_l, 95);
    assert.equal(rig.extractDofsFromBone('knee_l', dofs, true).knee_rot_l, 10);
    assert.equal(rig.extractDofsFromBone('ankle_l', dofs, true).ankle_flex_l, -15);
    assert.equal(rig.extractDofsFromBone('mandible', dofs, true).jaw_open, 24);
  });

  it('syncBoneBoundingSpheres updates posed rigid bone bounding spheres for accurate 3D picking', () => {
    const rig = buildRig();
    const radiusMesh = rig.meshes.find((m) => m.isBone && m.rawName === 'Radius' && m.side === 'left')!;
    assert.ok(radiusMesh, 'Expected left Radius bone mesh');

    rig.applyDofs(createNeutralDofMap(), defaultOpts());
    rig.syncBoneBoundingSpheres();
    const restCenter = radiusMesh.mesh.boundingSphere!.center.clone();

    rig.applyDofs({ ...createNeutralDofMap(), elbow_flex_l: 110, sh_flex_l: 60 }, defaultOpts());
    rig.syncBoneBoundingSpheres();
    const posedCenter = radiusMesh.mesh.boundingSphere!.center.clone();

    assert.ok(
      posedCenter.distanceTo(restCenter) > 0.2,
      `Expected posed Radius boundingSphere to track flexed bone (>0.2m), moved ${posedCenter.distanceTo(restCenter).toFixed(3)}m`
    );
  });

  it('triggers material shader recompile when transparency flips between full and xray modes', () => {
    const rig = buildRig();
    const telemetry = rig.applyDofs(createNeutralDofMap(), defaultOpts());
    const strainMap = new Map(telemetry.map((t) => [`${t.infoId}:${t.side}`, t.strain]));
    const bicepsMesh = rig.meshes.find((m) => m.infoId.includes('biceps') && m.side === 'left')!;
    const mat = bicepsMesh.materials[0];

    rig.applyDisplayStyle(defaultOpts({ displayMode: 'full' }), null, new Set(), strainMap);
    assert.equal(mat.transparent, false);
    const vFull = mat.version;

    rig.applyDisplayStyle(defaultOpts({ displayMode: 'xray' }), null, new Set(), strainMap);
    assert.equal(mat.transparent, true);
    assert.ok(mat.version > vFull, 'Expected mat.needsUpdate (version bump) when toggling transparent false -> true');
    const vXray = mat.version;

    rig.applyDisplayStyle(defaultOpts({ displayMode: 'full' }), null, new Set(), strainMap);
    assert.equal(mat.transparent, false);
    assert.ok(mat.version > vXray, 'Expected mat.needsUpdate (version bump) when toggling transparent true -> false');
  });

  it('inverts 2:1 scapulohumeral rhythm accurately on shoulder gizmo drag and prevents body_root vertical drag runaway', () => {
    const rig = buildRig();
    const dofs = { ...createNeutralDofMap(), sh_abd_l: 120, sh_flex_l: 40, sh_rot_l: -15, body_height: 20 };
    rig.applyDofs(dofs, defaultOpts({ autoScapularRhythm: true }));

    // Shoulder drag with rhythm active must recover original sh_abd_l (~120) without snap-back
    const shExt = rig.extractDofsFromBone('shoulder_l', dofs, true, true);
    assert.ok(
      Math.abs((shExt.sh_abd_l ?? 0) - 120) <= 1,
      `Expected sh_abd_l ~120° with autoScapularRhythm=true, got ${shExt.sh_abd_l}`
    );
    assert.ok(
      Math.abs((shExt.sh_flex_l ?? 0) - 40) <= 1,
      `Expected sh_flex_l ~40° with autoScapularRhythm=true, got ${shExt.sh_flex_l}`
    );

    // Direct clavicle/scapula extraction with rhythm active must subtract autoClav/autoScap (no double-add)
    const clavExt = rig.extractDofsFromBone('clavicle_l', dofs, true, true);
    assert.ok(Math.abs(clavExt.clav_elev_l ?? 99) <= 1, `Expected clav_elev_l ~0°, got ${clavExt.clav_elev_l}`);
    const scapExt = rig.extractDofsFromBone('scapula_l', dofs, true, true);
    assert.ok(Math.abs(scapExt.scap_rot_l ?? 99) <= 1, `Expected scap_rot_l ~0°, got ${scapExt.scap_rot_l}`);

    // Early-flex knee (15° flex, 12° rot) must invert rotScale cleanly without attenuation
    const kneeDofs = { ...createNeutralDofMap(), knee_flex_l: 15, knee_rot_l: 12 };
    rig.applyDofs(kneeDofs, defaultOpts());
    const kneeExt = rig.extractDofsFromBone('knee_l', kneeDofs, true, true);
    assert.ok(Math.abs((kneeExt.knee_flex_l ?? 0) - 15) <= 1);
    assert.ok(Math.abs((kneeExt.knee_rot_l ?? 0) - 12) <= 1, `Expected knee_rot_l ~12°, got ${kneeExt.knee_rot_l}`);

    // Multi-frame vertical drag on body_root must stay linear (20 -> 25 -> 30 -> 20), never quadratic
    const bRoot = rig.bones.get('body_root')!;
    const restY = bRoot.position.y;
    const dragStartH = 20;

    bRoot.position.y = restY + 0.05;
    const f1 = rig.extractDofsFromBone('body_root', dofs, true, true, dragStartH);
    assert.equal(f1.body_height, 25);

    const dofsF1 = { ...dofs, body_height: f1.body_height! };
    rig.applyDofs(dofsF1, defaultOpts());
    bRoot.position.y = restY + 0.10;
    const f2 = rig.extractDofsFromBone('body_root', dofsF1, true, true, dragStartH);
    assert.equal(f2.body_height, 30);

    // Dragging back to start returns cleanly to dragStartH (20)
    const dofsF2 = { ...dofs, body_height: f2.body_height! };
    rig.applyDofs(dofsF2, defaultOpts());
    bRoot.position.y = restY;
    const f3 = rig.extractDofsFromBone('body_root', dofsF2, true, true, dragStartH);
    assert.equal(f3.body_height, 20);
  });

  it('recovers exact inverse DOFs for multi-segment spine/neck and distal finger/thumb joints', () => {
    const rig = buildRig();
    const dofs = {
      ...createNeutralDofMap(),
      neck_flex: 25,
      neck_rot: -30,
      neck_lat: 14,
      lumbar_flex: 22,
      lumbar_rot: 16,
      thoracic_flex: 18,
      thoracic_lat: -12,
      fingers_curl_l: 40,
      index_curl_l: 20,
      thumb_opp_l: 36,
      thumb_flex_l: 48,
    };
    rig.applyDofs(dofs, defaultOpts());

    const headExt = rig.extractDofsFromBone('head', dofs, true);
    assert.ok(Math.abs((headExt.neck_flex ?? 0) - 25) <= 1);
    assert.ok(Math.abs((headExt.neck_rot ?? 0) - -30) <= 1);
    assert.ok(Math.abs((headExt.neck_lat ?? 0) - 14) <= 1);

    const lumExt = rig.extractDofsFromBone('lumbar_upper', dofs, true);
    assert.ok(Math.abs((lumExt.lumbar_flex ?? 0) - 22) <= 1);
    assert.ok(Math.abs((lumExt.lumbar_rot ?? 0) - 16) <= 1);

    const thorExt = rig.extractDofsFromBone('thoracic_upper', dofs, true);
    assert.ok(Math.abs((thorExt.thoracic_flex ?? 0) - 18) <= 1);
    assert.ok(Math.abs((thorExt.thoracic_lat ?? 0) - -12) <= 1);

    const pipExt = rig.extractDofsFromBone('finger_index_pip_l', dofs, true);
    assert.ok(Math.abs((pipExt.index_curl_l ?? 0) - 20) <= 1);

    const thumbIpExt = rig.extractDofsFromBone('thumb_ip_l', dofs, true);
    assert.ok(Math.abs((thumbIpExt.thumb_flex_l ?? 0) - 48) <= 1);
  });

  it('matches pre-refactor golden snapshot across all 64 bones, 46 meshes, skinning weights, bulge/anchor uniforms, and strain telemetry (<1e-6)', () => {
    const goldenPath = resolve(process.cwd(), 'tests', 'rigGoldenSnapshot.json');
    const golden = JSON.parse(readFileSync(goldenPath, 'utf-8')) as {
      rootPos: [number, number, number];
      bones: Record<string, { q: [number, number, number, number]; wp: [number, number, number] }>;
      meshes: Array<{
        rawName: string;
        side: string;
        primaryBoneId: string;
        secondaryBoneId: string;
        isBone: boolean;
        archGain: number;
        restLength: number | null;
        anchorPullOrigBone: string | null;
        swHash: number;
        boHash: number;
        bsHash: number;
        uBulge: number | null;
        uAnchorPull: [number, number, number, number] | null;
      }>;
      telemetry: Array<{ infoId: string; side: string; strain: number; restLength: number; currentLength: number }>;
    };

    const rig = buildRig();
    const compositeDofs = {
      ...createNeutralDofMap(),
      body_pitch: 12, body_roll: -6, body_yaw: 25, body_height: 5,
      pelvis_tilt: 14, pelvis_obliq: -7, pelvis_rot: 11,
      lumbar_flex: 18, lumbar_lat: -9, lumbar_rot: 15,
      thoracic_flex: 12, thoracic_lat: 7, thoracic_rot: -18,
      neck_flex: -10, neck_lat: 8, neck_rot: 22,
      jaw_open: 26, jaw_shift: -5,
      sh_flex_l: 125, sh_abd_l: 65, sh_rot_l: -25,
      clav_elev_l: 5, clav_prot_l: 8, scap_rot_l: 6,
      elbow_flex_l: 108, forearm_pron_l: 42, wrist_flex_l: -18, wrist_dev_l: 12,
      thumb_opp_l: 48, thumb_flex_l: 36, fingers_curl_l: 55, fingers_spread_l: 10, index_curl_l: 20,
      sh_flex_r: -22, sh_abd_r: 145, sh_rot_r: 30, elbow_flex_r: 45, forearm_pron_r: -40,
      hip_flex_l: 92, hip_abd_l: 19, hip_rot_l: -16,
      knee_flex_l: 114, knee_rot_l: 12, ankle_flex_l: 18, foot_inv_l: 14,
      toes_ext_l: 28, toe_big_ext_l: 15, toes_spread_l: 12,
      hip_flex_r: -18, hip_abd_r: 24, hip_rot_r: 20,
      knee_flex_r: 32, ankle_flex_r: -24, foot_inv_r: -10, toes_ext_r: 40,
    };

    const telemetry = rig.applyDofs(compositeDofs, defaultOpts());
    const near = (a: number, b: number, eps = 1e-6, label = '') => {
      assert.ok(Math.abs(a - b) <= eps, `${label}: got ${a}, expected ${b} (diff=${Math.abs(a - b)})`);
    };

    near(rig.rootBone.position.x, golden.rootPos[0], 1e-6, 'rootPos.x');
    near(rig.rootBone.position.y, golden.rootPos[1], 1e-6, 'rootPos.y');
    near(rig.rootBone.position.z, golden.rootPos[2], 1e-6, 'rootPos.z');

    for (const [id, exp] of Object.entries(golden.bones)) {
      const b = rig.bones.get(id as ArticulationBoneId);
      assert.ok(b, `Missing bone ${id}`);
      const wp = new THREE.Vector3();
      b.getWorldPosition(wp);
      // Compare quaternion up to sign (q and -q represent the same rotation)
      const dot = b.quaternion.x * exp.q[0] + b.quaternion.y * exp.q[1] + b.quaternion.z * exp.q[2] + b.quaternion.w * exp.q[3];
      const sign = dot < 0 ? -1 : 1;
      near(b.quaternion.x * sign, exp.q[0], 1e-6, `bone[${id}].qx`);
      near(b.quaternion.y * sign, exp.q[1], 1e-6, `bone[${id}].qy`);
      near(b.quaternion.z * sign, exp.q[2], 1e-6, `bone[${id}].qz`);
      near(b.quaternion.w * sign, exp.q[3], 1e-6, `bone[${id}].qw`);
      near(wp.x, exp.wp[0], 1e-6, `bone[${id}].wpx`);
      near(wp.y, exp.wp[1], 1e-6, `bone[${id}].wpy`);
      near(wp.z, exp.wp[2], 1e-6, `bone[${id}].wpz`);
    }

    assert.equal(rig.meshes.length, golden.meshes.length, 'Rigged mesh count mismatch');
    for (let idx = 0; idx < golden.meshes.length; idx++) {
      const rm = rig.meshes[idx];
      const exp = golden.meshes[idx];
      assert.equal(rm.rawName, exp.rawName);
      assert.equal(rm.side, exp.side);
      assert.equal(rm.primaryBoneId, exp.primaryBoneId, `${rm.rawName} primaryBoneId`);
      assert.equal(rm.secondaryBoneId, exp.secondaryBoneId, `${rm.rawName} secondaryBoneId`);
      assert.equal(rm.isBone, exp.isBone);
      near(rm.archGain, exp.archGain, 1e-6, `${rm.rawName} archGain`);
      if (exp.restLength === null) assert.equal(rm.restLength, undefined);
      else near(rm.restLength!, exp.restLength, 1e-6, `${rm.rawName} restLength`);
      assert.equal(rm.anchorPullOrigBone ?? null, exp.anchorPullOrigBone, `${rm.rawName} anchorPullOrigBone`);

      const sw = rm.mesh.geometry.attributes.skinWeight as THREE.BufferAttribute;
      const si = rm.mesh.geometry.attributes.skinIndex as THREE.BufferAttribute;
      const bo = rm.mesh.geometry.attributes.aBulgeOut as THREE.BufferAttribute | undefined;
      const bs = rm.mesh.geometry.attributes.aBulgeSym as THREE.BufferAttribute | undefined;
      let swHash = 0, boHash = 0, bsHash = 0;
      for (let i = 0; i < sw.count; i++) {
        const k = (i + 1) * 0.137;
        swHash += (si.getX(i) * sw.getX(i) + si.getY(i) * sw.getY(i) + si.getZ(i) * sw.getZ(i) + si.getW(i) * sw.getW(i)) * k;
        if (bo) boHash += (bo.getX(i) + bo.getY(i) * 2 + bo.getZ(i) * 3 + bo.getW(i) * 4) * k;
        if (bs) bsHash += (bs.getX(i) + bs.getY(i) * 2 + bs.getZ(i) * 3 + bs.getW(i) * 4) * k;
      }
      near(swHash, exp.swHash, 1e-4, `${rm.rawName} swHash`);
      near(boHash, exp.boHash, 1e-4, `${rm.rawName} boHash`);
      near(bsHash, exp.bsHash, 1e-4, `${rm.rawName} bsHash`);

      if (exp.uBulge !== null) {
        near(rm.shaderUniforms[0].uMuscleBulge.value, exp.uBulge, 1e-6, `${rm.rawName} uBulge`);
      }
      if (exp.uAnchorPull !== null) {
        const ap = rm.shaderUniforms[0].uAnchorPull.value;
        near(ap.x, exp.uAnchorPull[0], 1e-6, `${rm.rawName} uAnchorPull.x`);
        near(ap.y, exp.uAnchorPull[1], 1e-6, `${rm.rawName} uAnchorPull.y`);
        near(ap.z, exp.uAnchorPull[2], 1e-6, `${rm.rawName} uAnchorPull.z`);
        near(ap.w, exp.uAnchorPull[3], 1e-6, `${rm.rawName} uAnchorPull.w`);
      }
    }

    assert.equal(telemetry.length, golden.telemetry.length, 'Telemetry count mismatch');
    for (let idx = 0; idx < golden.telemetry.length; idx++) {
      const t = telemetry[idx];
      const exp = golden.telemetry[idx];
      assert.equal(t.infoId, exp.infoId);
      assert.equal(t.side, exp.side);
      near(t.strain, exp.strain, 1e-6, `telemetry[${t.infoId}].strain`);
      near(t.restLength, exp.restLength, 1e-6, `telemetry[${t.infoId}].restLength`);
      near(t.currentLength, exp.currentLength, 1e-6, `telemetry[${t.infoId}].currentLength`);
    }
  });
});
