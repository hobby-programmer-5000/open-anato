import * as THREE from 'three';
import type {
  AnatomicalDofMap,
  ArticulationBoneId,
  ArticulationOptions,
  MuscleTelemetryItem,
} from '../../types/anatomy';
import { DOF_BY_ID } from '../../data/articulationDb';
import { updateSharedWrapUniforms, type SharedWrapUniforms } from '../AnatomicalMuscleShader';
import { RADIOULNAR_AXIS_L, RADIOULNAR_AXIS_R, createBodyContactPoints } from './rigBoneSpecs';
import type {
  AnatomicalSkeletonBundle,
  RiggedAnatomyMesh,
  RigKinematicsController,
} from './rigTypes';

const FINGER_SPECS: ReadonlyArray<readonly [string, number]> = [
  ['index', 1.0],
  ['middle', 0.25],
  ['ring', -0.45],
  ['pinky', -1.15],
];

const TOE_SPECS_L: ReadonlyArray<readonly [ArticulationBoneId, number]> = [
  ['toe_2_l', 0.08],
  ['toe_3_l', 0.35],
  ['toe_4_l', 0.68],
  ['toe_5_l', 1.05],
];

const TOE_SPECS_R: ReadonlyArray<readonly [ArticulationBoneId, number]> = [
  ['toe_2_r', 0.08],
  ['toe_3_r', 0.35],
  ['toe_4_r', 0.68],
  ['toe_5_r', 1.05],
];

export function createRigKinematics(
  rigRoot: THREE.Group,
  skeletonBundle: AnatomicalSkeletonBundle,
  riggedMeshes: RiggedAnatomyMesh[],
  sharedWrapUniforms: SharedWrapUniforms
): RigKinematicsController {
  const { rootBone, skeleton, bones, boneRestPositions } = skeletonBundle;
  const bodyContactPoints = createBodyContactPoints();

  const deg = THREE.MathUtils.DEG2RAD;
  const tmpW1 = new THREE.Vector3();
  const tmpW2 = new THREE.Vector3();
  const tmpW3 = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();
  const tmpMat = new THREE.Matrix4();
  let boneBoundsDirty = true;

  const syncBoneBoundingSpheres = () => {
    if (!boneBoundsDirty) return;
    boneBoundsDirty = false;
    const inverses = skeleton.boneInverses;
    for (let i = 0; i < riggedMeshes.length; i++) {
      const rm = riggedMeshes[i];
      if (!rm.isBone || !rm.restBoundingSphere) continue;
      const b = bones.get(rm.primaryBoneId);
      const inv = inverses[rm.primaryBoneIndex];
      if (!b || !inv) continue;
      tmpMat.multiplyMatrices(b.matrixWorld, inv);
      if (!rm.mesh.boundingSphere) {
        rm.mesh.boundingSphere = rm.restBoundingSphere.clone();
      } else {
        rm.mesh.boundingSphere.copy(rm.restBoundingSphere);
      }
      rm.mesh.boundingSphere.applyMatrix4(tmpMat);
    }
  };

  const getDof = (dofs: AnatomicalDofMap, id: string, romClamp: boolean): number => {
    const def = DOF_BY_ID[id];
    const raw = dofs[id] ?? def?.defaultVal ?? 0;
    if (!romClamp || !def) return raw;
    return THREE.MathUtils.clamp(raw, def.min, def.max);
  };

  const applyDofs = (dofs: AnatomicalDofMap, opts: ArticulationOptions): MuscleTelemetryItem[] => {
    const clamp = opts.romClamp;
    const setEuler = (
      id: ArticulationBoneId,
      rxDeg: number,
      ryDeg: number,
      rzDeg: number,
      order: THREE.EulerOrder = 'XYZ'
    ) => {
      const b = bones.get(id);
      if (!b) return;
      tmpEuler.set(rxDeg * deg, ryDeg * deg, rzDeg * deg, order);
      b.quaternion.setFromEuler(tmpEuler);
    };

    // 0. Whole-Body World Orientation (Standing / Supine -90° / Prone +90° / Side-Lying ±90° / Handstand 180°)
    const bodyPitch = getDof(dofs, 'body_pitch', clamp);
    const bodyRoll = getDof(dofs, 'body_roll', clamp);
    const bodyYaw = getDof(dofs, 'body_yaw', clamp);
    const bodyHeightCm = getDof(dofs, 'body_height', clamp);
    const bRoot = bones.get('body_root');
    if (bRoot) {
      const restR = boneRestPositions.get('body_root')!;
      bRoot.position.copy(restR);
      setEuler('body_root', bodyPitch, bodyYaw, bodyRoll, 'YXZ');
    }

    // 1. Pelvis (Anatomical pelvic tilt / obliquity / rotation relative to body_root)
    const pelvTilt = getDof(dofs, 'pelvis_tilt', clamp);
    const pelvObliq = getDof(dofs, 'pelvis_obliq', clamp);
    const pelvRot = getDof(dofs, 'pelvis_rot', clamp);
    setEuler('pelvis', pelvTilt, pelvRot, pelvObliq, 'YXZ');

    // 2. Independent Lumbar (L1–L5) & Thoracic (T1–T12) Spine segments!
    const lumFlex = getDof(dofs, 'lumbar_flex', clamp);
    const lumLat = getDof(dofs, 'lumbar_lat', clamp);
    const lumRot = getDof(dofs, 'lumbar_rot', clamp);
    setEuler('lumbar_lower', lumFlex * 0.52, lumRot * 0.45, lumLat * 0.50, 'YXZ');
    setEuler('lumbar_upper', lumFlex * 0.48, lumRot * 0.55, lumLat * 0.50, 'YXZ');

    const thFlex = getDof(dofs, 'thoracic_flex', clamp);
    const thLat = getDof(dofs, 'thoracic_lat', clamp);
    const thRot = getDof(dofs, 'thoracic_rot', clamp);
    setEuler('thoracic_lower', thFlex * 0.52, thRot * 0.50, thLat * 0.52, 'YXZ');
    setEuler('thoracic_upper', thFlex * 0.48, thRot * 0.50, thLat * 0.48, 'YXZ');

    // 3. Cervical Spine & Head (C1–C2 handles ~50% of axial rotation!)
    const nkFlex = getDof(dofs, 'neck_flex', clamp);
    const nkLat = getDof(dofs, 'neck_lat', clamp);
    const nkRot = getDof(dofs, 'neck_rot', clamp);
    setEuler('cervical_lower', nkFlex * 0.32, nkRot * 0.22, nkLat * 0.38, 'YXZ');
    setEuler('cervical_upper', nkFlex * 0.28, nkRot * 0.28, nkLat * 0.34, 'YXZ');
    setEuler('head', nkFlex * 0.40, nkRot * 0.50, nkLat * 0.28, 'YXZ');

    // 4. TMJ Mandible (Coupled Hinge Rotation + Anterior-Inferior Condylar Glide!)
    const jawOpen = getDof(dofs, 'jaw_open', clamp);
    const jawShift = getDof(dofs, 'jaw_shift', clamp);
    const mand = bones.get('mandible');
    if (mand) {
      const restP = boneRestPositions.get('mandible')!;
      const openRatio = jawOpen / 42;
      mand.position.set(
        restP.x + (jawShift / 12) * 0.005,
        restP.y - openRatio * 0.003,
        restP.z + openRatio * 0.0065
      );
      setEuler('mandible', jawOpen, jawShift * 0.45, 0, 'XYZ');
    }

    // 5. Bilateral Upper & Lower Limbs
    for (const sChar of ['l', 'r'] as const) {
      const s = sChar === 'l' ? 1 : -1;

      // Shoulder Girdle + Glenohumeral (with optional Auto 2:1 Scapulohumeral Rhythm!)
      const shFlex = getDof(dofs, `sh_flex_${sChar}`, clamp);
      const shAbd = getDof(dofs, `sh_abd_${sChar}`, clamp);
      const shRot = getDof(dofs, `sh_rot_${sChar}`, clamp);
      let clavElev = getDof(dofs, `clav_elev_${sChar}`, clamp);
      const clavProt = getDof(dofs, `clav_prot_${sChar}`, clamp);
      let scapRot = getDof(dofs, `scap_rot_${sChar}`, clamp);

      let ghAbd = shAbd;
      let ghFlex = shFlex;
      if (opts.autoScapularRhythm) {
        const elevMagnitude = Math.max(Math.max(0, shAbd), Math.max(0, shFlex));
        if (elevMagnitude > 30) {
          const excess = elevMagnitude - 30;
          const autoScap = Math.min(52, excess * 0.32);
          const autoClav = Math.min(24, excess * 0.16);
          scapRot = THREE.MathUtils.clamp(scapRot + autoScap, -15, 60);
          clavElev = THREE.MathUtils.clamp(clavElev + autoClav, -10, 35);
          if (shAbd > 30) {
            ghAbd = Math.max(30, shAbd - (autoScap + autoClav) * 0.72);
          } else if (shFlex > 30) {
            // Pure sagittal forward elevation (e.g. Handstand / Forward Reach): compensate lateral Z tilt so arms stay shoulder-width overhead!
            const flexDominance = THREE.MathUtils.clamp(1 - Math.max(0, shAbd) / 45, 0, 1);
            ghAbd = shAbd - (autoScap + autoClav) * 0.62 * flexDominance;
          }
          if (shFlex > 30) ghFlex = Math.max(30, shFlex - autoScap * 0.28);
        }
      }

      setEuler(`clavicle_${sChar}` as ArticulationBoneId, 0, -s * clavProt, s * clavElev, 'YXZ');
      setEuler(`scapula_${sChar}` as ArticulationBoneId, 0, 0, s * scapRot, 'XYZ');
      setEuler(`shoulder_${sChar}` as ArticulationBoneId, -ghFlex, s * shRot, s * ghAbd, 'ZXY');

      // Elbow Hinge (Ulna stays fixed on sagittal hinge axis)
      const elbowFlex = getDof(dofs, `elbow_flex_${sChar}`, clamp);
      setEuler(`elbow_${sChar}` as ArticulationBoneId, -elbowFlex, 0, 0, 'XYZ');

      // Radioulnar Pronation/Supination (Radius rotates around exact oblique axis crossing over Ulna!)
      const pron = getDof(dofs, `forearm_pron_${sChar}`, clamp);
      const pronDeltaFromRest = pron - -85; // body.glb rest = -85 (full supination)
      const radBone = bones.get(`forearm_radius_${sChar}` as ArticulationBoneId);
      if (radBone) {
        const axis = sChar === 'l' ? RADIOULNAR_AXIS_L : RADIOULNAR_AXIS_R;
        radBone.quaternion.setFromAxisAngle(axis, s * pronDeltaFromRest * deg);
      }

      // Radiocarpal Wrist
      const wristFlex = getDof(dofs, `wrist_flex_${sChar}`, clamp);
      const wristDev = getDof(dofs, `wrist_dev_${sChar}`, clamp);
      setEuler(`wrist_${sChar}` as ArticulationBoneId, -wristFlex, 0, s * wristDev, 'XYZ');

      // Thumb CMC Opposition + Independent MCP & IP Flexion
      const thumbOpp = getDof(dofs, `thumb_opp_${sChar}`, clamp);
      const thumbFlex = getDof(dofs, `thumb_flex_${sChar}`, clamp);
      setEuler(
        `thumb_cmc_${sChar}` as ArticulationBoneId,
        -thumbOpp * 0.62,
        -s * thumbOpp * 0.56,
        -s * thumbOpp * 0.50,
        'YXZ'
      );
      setEuler(
        `thumb_mcp_${sChar}` as ArticulationBoneId,
        -(thumbOpp * 0.25 + thumbFlex * 0.60),
        0,
        -s * (thumbOpp * 0.20 + thumbFlex * 0.18),
        'XYZ'
      );
      setEuler(
        `thumb_ip_${sChar}` as ArticulationBoneId,
        -thumbFlex * 0.85,
        0,
        -s * thumbFlex * 0.15,
        'XYZ'
      );

      // Individual Fingers 2–5 Curl (Master Grip + Individual Finger Control) & Spread
      const fCurl = getDof(dofs, `fingers_curl_${sChar}`, clamp);
      const fSpread = getDof(dofs, `fingers_spread_${sChar}`, clamp);
      for (const [fn, spreadMult] of FINGER_SPECS) {
        const indiv = getDof(dofs, `${fn}_curl_${sChar}`, clamp);
        const totalCurl = clamp
          ? THREE.MathUtils.clamp(fCurl + indiv, -25, 105)
          : THREE.MathUtils.clamp(fCurl + indiv, -45, 125);
        setEuler(`finger_${fn}_mcp_${sChar}` as ArticulationBoneId, -totalCurl * 0.85, 0, s * fSpread * spreadMult, 'XYZ');
        setEuler(`finger_${fn}_pip_${sChar}` as ArticulationBoneId, -Math.max(0, totalCurl) * 1.05, 0, 0, 'XYZ');
      }

      // Hip (3-DOF Ball-and-Socket — ISB Grood-Suntay XZY: Flex -> Abd -> Axial Rot, gimbal-free through 90°+ squats!)
      const hipFlex = getDof(dofs, `hip_flex_${sChar}`, clamp);
      const hipAbd = getDof(dofs, `hip_abd_${sChar}`, clamp);
      const hipRot = getDof(dofs, `hip_rot_${sChar}`, clamp);
      setEuler(`hip_${sChar}` as ArticulationBoneId, -hipFlex, s * hipRot, s * hipAbd, 'XZY');

      // Knee Hinge + Tibial Rotation + Patellar Glide
      const kneeFlex = getDof(dofs, `knee_flex_${sChar}`, clamp);
      const kneeRot = getDof(dofs, `knee_rot_${sChar}`, clamp);
      const unlockedRot = kneeRot * Math.min(1, kneeFlex / 25);
      setEuler(`knee_${sChar}` as ArticulationBoneId, kneeFlex, s * unlockedRot, 0, 'XYZ');

      const patBone = bones.get(`patella_${sChar}` as ArticulationBoneId);
      if (patBone) {
        const restP = boneRestPositions.get(`patella_${sChar}` as ArticulationBoneId)!;
        const kRad = kneeFlex * deg;
        patBone.position.set(restP.x, restP.y, restP.z - Math.sin(kRad) * 0.008);
        setEuler(`patella_${sChar}` as ArticulationBoneId, kneeFlex * 0.48, 0, 0, 'XYZ');
      }

      // Ankle (Talocrural) + Subtalar + Individual 5 MTP Toes (Hallux + Toes 2–5 + Splay!)
      const ankleFlex = getDof(dofs, `ankle_flex_${sChar}`, clamp);
      const footInv = getDof(dofs, `foot_inv_${sChar}`, clamp);
      const toesExt = getDof(dofs, `toes_ext_${sChar}`, clamp);
      const toeBigExtra = getDof(dofs, `toe_big_ext_${sChar}`, clamp);
      const toesSpread = getDof(dofs, `toes_spread_${sChar}`, clamp);

      setEuler(`ankle_${sChar}` as ArticulationBoneId, -ankleFlex, 0, 0, 'XYZ');
      setEuler(`subtalar_${sChar}` as ArticulationBoneId, 0, 0, -s * footInv, 'XYZ');

      const bigTotal = clamp
        ? THREE.MathUtils.clamp(toesExt + toeBigExtra, -50, 80)
        : THREE.MathUtils.clamp(toesExt + toeBigExtra, -70, 95);
      setEuler(`toe_big_${sChar}` as ArticulationBoneId, -bigTotal, -s * toesSpread * 0.55, 0, 'YXZ');

      const toeSpecs = sChar === 'l' ? TOE_SPECS_L : TOE_SPECS_R;
      for (const [tBone, spMult] of toeSpecs) {
        setEuler(tBone, -toesExt, s * toesSpread * spMult, 0, 'YXZ');
      }
    }

    // 6. Whole-Body Smart Grounding + Vertical Jump/Airborne Offset (body_height in cm)
    // Only update the 65-bone rootBone subtree (avoids 1,652 redundant SkinnedMesh.bindMatrixInverse.invert() calls/frame!)
    rigRoot.updateMatrix();
    rootBone.position.set(0, 0, 0);
    rootBone.updateMatrixWorld(true);
    const heightOffsetM = bodyHeightCm / 100;
    if (opts.autoGroundFeet) {
      let minY = Infinity;
      for (const cp of bodyContactPoints) {
        const b = bones.get(cp.boneId);
        if (!b) continue;
        tmpW1.copy(cp.localOffset).applyMatrix4(b.matrixWorld);
        if (tmpW1.y < minY) minY = tmpW1.y;
      }
      if (Number.isFinite(minY)) {
        rootBone.position.y = -minY + 0.004 + heightOffsetM;
        rootBone.updateMatrixWorld(true);
      }
    } else if (Math.abs(heightOffsetM) > 1e-4) {
      rootBone.position.y = heightOffsetM;
      rootBone.updateMatrixWorld(true);
    }
    boneBoundsDirty = true;

    // 7. Sync all 15 OpenSim analytical bone-wrap surfaces in rig-world space (~0.01ms)
    updateSharedWrapUniforms(sharedWrapUniforms, bones);

    // 8. Compute live real-time muscle strain telemetry (with joint-wrap via-points!) & isovolumetric contraction bulge!
    const telemetryMap = new Map<string, MuscleTelemetryItem>();
    for (const rm of riggedMeshes) {
      if (!rm.originLocal || !rm.insertionLocal || !rm.restLength) continue;
      const bA = bones.get(rm.primaryBoneId);
      const bB = bones.get(rm.secondaryBoneId);
      if (!bA || !bB) continue;

      tmpW1.copy(rm.originLocal).applyMatrix4(bA.matrixWorld);
      tmpW2.copy(rm.insertionLocal).applyMatrix4(bB.matrixWorld);
      let curLen: number;
      if (rm.viaBoneId && rm.viaLocal) {
        const bVia = bones.get(rm.viaBoneId);
        if (bVia) {
          tmpW3.copy(rm.viaLocal).applyMatrix4(bVia.matrixWorld);
          curLen = tmpW1.distanceTo(tmpW3) + tmpW3.distanceTo(tmpW2);
        } else {
          curLen = tmpW1.distanceTo(tmpW2);
        }
      } else {
        curLen = tmpW1.distanceTo(tmpW2);
      }

      const strain = (curLen - rm.restLength) / rm.restLength;
      rm.lastStrain = strain;
      const key = rm.telemetryKey;
      const prev = telemetryMap.get(key);
      if (!prev || Math.abs(strain) > Math.abs(prev.strain)) {
        telemetryMap.set(key, {
          infoId: rm.infoId,
          side: rm.side,
          strain,
          restLength: rm.restLength,
          currentLength: curLen,
        });
      }

      // Update Translational Anchor-Pull vector ΔI = M_ins*I0 - M_orig*I0 for the 4 broad ball-and-socket sheets (pec/lat/deltoid/glute)
      if (rm.anchorPullOrigBone && rm.anchorPullOrigLocal && rm.anchorPullInsLocal && rm.shaderUniforms.length > 0) {
        const bOrigRef = bones.get(rm.anchorPullOrigBone);
        if (bOrigRef) {
          tmpW1.copy(rm.anchorPullInsLocal).applyMatrix4(bB.matrixWorld);
          tmpW2.copy(rm.anchorPullOrigLocal).applyMatrix4(bOrigRef.matrixWorld);
          tmpW1.sub(tmpW2);
          const pullLen = tmpW1.length();
          if (pullLen > 0.30) tmpW1.multiplyScalar(0.30 / pullLen);
          for (const uRef of rm.shaderUniforms) {
            uRef.uAnchorPull.value.set(tmpW1.x, tmpW1.y, tmpW1.z, 1.0);
          }
        }
      }

      // Zajac (1989) belly-fraction (f_belly = 0.50) + Scheepers (1997) & Azizi (2008 PNAS) constant-volume radial scaling:
      // Inextensible tendons absorb ~0% length change, concentrating strain into the fleshy muscle belly (lambdaBelly = 1 + strain / 0.50)
      if (rm.shaderUniforms.length > 0 && rm.archGain > 0) {
        const lambdaBelly = THREE.MathUtils.clamp(1.0 + strain / 0.5, 0.52, 1.55);
        const isoBulge = rm.archGain * (1.0 / Math.sqrt(lambdaBelly) - 1.0);
        const bulgeVal = THREE.MathUtils.clamp(isoBulge, -0.36, 0.58);
        for (const uRef of rm.shaderUniforms) {
          uRef.uMuscleBulge.value = bulgeVal;
          uRef.uWrapSlots.value.w = opts.muscleBulge ? 1.0 : 0.0;
        }
      }
    }

    return Array.from(telemetryMap.values());
  };

  // Inverse extraction when user drags a bone directly with the 3D TransformControls gizmo
  const extractDofsFromBone = (
    boneId: ArticulationBoneId,
    currentDofs: AnatomicalDofMap,
    romClamp: boolean,
    autoScapularRhythm = false,
    dragStartBodyHeight?: number
  ): Partial<AnatomicalDofMap> => {
    const b = bones.get(boneId);
    if (!b) return {};
    const rad = THREE.MathUtils.RAD2DEG;
    const cl = (id: string, val: number) => {
      const def = DOF_BY_ID[id];
      const rounded = Math.round(val);
      if (!romClamp || !def) return rounded;
      return THREE.MathUtils.clamp(rounded, def.min, def.max);
    };

    const out: Partial<AnatomicalDofMap> = {};
    if (boneId === 'body_root') {
      const e = tmpEuler.setFromQuaternion(b.quaternion, 'YXZ');
      out.body_pitch = cl('body_pitch', e.x * rad);
      out.body_yaw = cl('body_yaw', e.y * rad);
      out.body_roll = cl('body_roll', e.z * rad);
      const restR = boneRestPositions.get('body_root')!;
      const dyCm = (b.position.y - restR.y) * 100;
      if (dragStartBodyHeight !== undefined) {
        if (Math.abs(dyCm) >= 0.5 || Math.abs((currentDofs.body_height ?? 0) - dragStartBodyHeight) >= 0.5) {
          out.body_height = cl('body_height', dragStartBodyHeight + dyCm);
        }
      } else if (Math.abs(dyCm) >= 1) {
        out.body_height = cl('body_height', (currentDofs.body_height ?? 0) + dyCm);
      }
    } else if (boneId === 'pelvis') {
      const e = tmpEuler.setFromQuaternion(b.quaternion, 'YXZ');
      out.pelvis_tilt = cl('pelvis_tilt', e.x * rad);
      out.pelvis_rot = cl('pelvis_rot', e.y * rad);
      out.pelvis_obliq = cl('pelvis_obliq', e.z * rad);
    } else if (boneId === 'mandible') {
      const e = tmpEuler.setFromQuaternion(b.quaternion, 'XYZ');
      out.jaw_open = cl('jaw_open', e.x * rad);
      out.jaw_shift = cl('jaw_shift', (e.y * rad) / 0.45);
    } else if (boneId === 'head' || boneId === 'cervical_upper' || boneId === 'cervical_lower') {
      const e = tmpEuler.setFromQuaternion(b.quaternion, 'YXZ');
      const flexDiv = boneId === 'head' ? 0.40 : boneId === 'cervical_upper' ? 0.28 : 0.32;
      const rotDiv = boneId === 'head' ? 0.50 : boneId === 'cervical_upper' ? 0.28 : 0.22;
      const latDiv = boneId === 'head' ? 0.28 : boneId === 'cervical_upper' ? 0.34 : 0.38;
      out.neck_flex = cl('neck_flex', (e.x * rad) / flexDiv);
      out.neck_rot = cl('neck_rot', (e.y * rad) / rotDiv);
      out.neck_lat = cl('neck_lat', (e.z * rad) / latDiv);
    } else if (boneId === 'lumbar_upper' || boneId === 'lumbar_lower') {
      const e = tmpEuler.setFromQuaternion(b.quaternion, 'YXZ');
      const flexDiv = boneId === 'lumbar_lower' ? 0.52 : 0.48;
      const rotDiv = boneId === 'lumbar_lower' ? 0.45 : 0.55;
      out.lumbar_flex = cl('lumbar_flex', (e.x * rad) / flexDiv);
      out.lumbar_rot = cl('lumbar_rot', (e.y * rad) / rotDiv);
      out.lumbar_lat = cl('lumbar_lat', (e.z * rad) / 0.50);
    } else if (boneId === 'thoracic_upper' || boneId === 'thoracic_lower') {
      const e = tmpEuler.setFromQuaternion(b.quaternion, 'YXZ');
      const flexDiv = boneId === 'thoracic_lower' ? 0.52 : 0.48;
      const latDiv = boneId === 'thoracic_lower' ? 0.52 : 0.48;
      out.thoracic_flex = cl('thoracic_flex', (e.x * rad) / flexDiv);
      out.thoracic_rot = cl('thoracic_rot', (e.y * rad) / 0.50);
      out.thoracic_lat = cl('thoracic_lat', (e.z * rad) / latDiv);
    } else {
      const isLeft = boneId.endsWith('_l');
      const sChar = isLeft ? 'l' : 'r';
      const s = isLeft ? 1 : -1;

      if (boneId.startsWith('shoulder_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'ZXY');
        const targetGhFlex = -e.x * rad;
        const targetGhAbd = s * e.z * rad;
        let estFlex = targetGhFlex;
        let estAbd = targetGhAbd;
        if (autoScapularRhythm) {
          for (let iter = 0; iter < 8; iter++) {
            const elevMag = Math.max(Math.max(0, estAbd), Math.max(0, estFlex));
            if (elevMag <= 30) break;
            const excess = elevMag - 30;
            const autoScap = Math.min(52, excess * 0.32);
            const autoClav = Math.min(24, excess * 0.16);
            const nextFlex = estFlex > 30 ? targetGhFlex + autoScap * 0.28 : targetGhFlex;
            let nextAbd = targetGhAbd;
            if (estAbd > 30) {
              nextAbd = targetGhAbd + (autoScap + autoClav) * 0.72;
            } else if (estFlex > 30) {
              const flexDom = THREE.MathUtils.clamp(1 - Math.max(0, estAbd) / 45, 0, 1);
              nextAbd = targetGhAbd + (autoScap + autoClav) * 0.62 * flexDom;
            }
            estFlex = nextFlex;
            estAbd = nextAbd;
          }
        }
        out[`sh_flex_${sChar}`] = cl(`sh_flex_${sChar}`, estFlex);
        out[`sh_rot_${sChar}`] = cl(`sh_rot_${sChar}`, s * e.y * rad);
        out[`sh_abd_${sChar}`] = cl(`sh_abd_${sChar}`, estAbd);
      } else if (boneId.startsWith('clavicle_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'YXZ');
        let autoClav = 0;
        if (autoScapularRhythm) {
          const elevMag = Math.max(
            Math.max(0, currentDofs[`sh_abd_${sChar}`] ?? 0),
            Math.max(0, currentDofs[`sh_flex_${sChar}`] ?? 0)
          );
          if (elevMag > 30) autoClav = Math.min(24, (elevMag - 30) * 0.16);
        }
        out[`clav_prot_${sChar}`] = cl(`clav_prot_${sChar}`, -s * e.y * rad);
        out[`clav_elev_${sChar}`] = cl(`clav_elev_${sChar}`, s * e.z * rad - autoClav);
      } else if (boneId.startsWith('scapula_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'XYZ');
        let autoScap = 0;
        if (autoScapularRhythm) {
          const elevMag = Math.max(
            Math.max(0, currentDofs[`sh_abd_${sChar}`] ?? 0),
            Math.max(0, currentDofs[`sh_flex_${sChar}`] ?? 0)
          );
          if (elevMag > 30) autoScap = Math.min(52, (elevMag - 30) * 0.32);
        }
        out[`scap_rot_${sChar}`] = cl(`scap_rot_${sChar}`, s * e.z * rad - autoScap);
      } else if (boneId.startsWith('elbow_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'XYZ');
        out[`elbow_flex_${sChar}`] = cl(`elbow_flex_${sChar}`, -e.x * rad);
      } else if (boneId.startsWith('forearm_radius_')) {
        const axis = isLeft ? RADIOULNAR_AXIS_L : RADIOULNAR_AXIS_R;
        const q = b.quaternion;
        const proj = q.x * axis.x + q.y * axis.y + q.z * axis.z;
        let angle = 2 * Math.atan2(proj, q.w) * rad * s;
        if (angle < -15) angle += 360;
        if (angle > 200) angle -= 360;
        out[`forearm_pron_${sChar}`] = cl(`forearm_pron_${sChar}`, angle - 85);
      } else if (boneId.startsWith('wrist_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'XYZ');
        out[`wrist_flex_${sChar}`] = cl(`wrist_flex_${sChar}`, -e.x * rad);
        out[`wrist_dev_${sChar}`] = cl(`wrist_dev_${sChar}`, s * e.z * rad);
      } else if (boneId.startsWith('hip_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'XZY');
        out[`hip_flex_${sChar}`] = cl(`hip_flex_${sChar}`, -e.x * rad);
        out[`hip_rot_${sChar}`] = cl(`hip_rot_${sChar}`, s * e.y * rad);
        out[`hip_abd_${sChar}`] = cl(`hip_abd_${sChar}`, s * e.z * rad);
      } else if (boneId.startsWith('knee_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'XYZ');
        const kFlex = cl(`knee_flex_${sChar}`, e.x * rad);
        out[`knee_flex_${sChar}`] = kFlex;
        const rotScale = kFlex >= 5 ? Math.min(1, kFlex / 25) : 0;
        out[`knee_rot_${sChar}`] = rotScale > 0 ? cl(`knee_rot_${sChar}`, (s * e.y * rad) / rotScale) : 0;
      } else if (boneId.startsWith('ankle_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'XYZ');
        out[`ankle_flex_${sChar}`] = cl(`ankle_flex_${sChar}`, -e.x * rad);
      } else if (boneId.startsWith('subtalar_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'XYZ');
        out[`foot_inv_${sChar}`] = cl(`foot_inv_${sChar}`, -s * e.z * rad);
      } else if (boneId.startsWith('toe_big_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'YXZ');
        const base = currentDofs[`toes_ext_${sChar}`] ?? 0;
        out[`toe_big_ext_${sChar}`] = cl(`toe_big_ext_${sChar}`, -e.x * rad - base);
      } else if (boneId.startsWith('toe_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'YXZ');
        out[`toes_ext_${sChar}`] = cl(`toes_ext_${sChar}`, -e.x * rad);
      } else if (boneId.startsWith('finger_index_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'XYZ');
        const mult = boneId.includes('_pip_') ? 1.05 : 0.85;
        out[`index_curl_${sChar}`] = cl(`index_curl_${sChar}`, (-e.x * rad) / mult - (currentDofs[`fingers_curl_${sChar}`] ?? 0));
      } else if (boneId.startsWith('finger_middle_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'XYZ');
        const mult = boneId.includes('_pip_') ? 1.05 : 0.85;
        out[`middle_curl_${sChar}`] = cl(`middle_curl_${sChar}`, (-e.x * rad) / mult - (currentDofs[`fingers_curl_${sChar}`] ?? 0));
      } else if (boneId.startsWith('finger_ring_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'XYZ');
        const mult = boneId.includes('_pip_') ? 1.05 : 0.85;
        out[`ring_curl_${sChar}`] = cl(`ring_curl_${sChar}`, (-e.x * rad) / mult - (currentDofs[`fingers_curl_${sChar}`] ?? 0));
      } else if (boneId.startsWith('finger_pinky_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'XYZ');
        const mult = boneId.includes('_pip_') ? 1.05 : 0.85;
        out[`pinky_curl_${sChar}`] = cl(`pinky_curl_${sChar}`, (-e.x * rad) / mult - (currentDofs[`fingers_curl_${sChar}`] ?? 0));
      } else if (boneId.startsWith('thumb_ip_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'XYZ');
        out[`thumb_flex_${sChar}`] = cl(`thumb_flex_${sChar}`, (-e.x * rad) / 0.85);
      } else if (boneId.startsWith('thumb_mcp_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'XYZ');
        const opp = currentDofs[`thumb_opp_${sChar}`] ?? 0;
        out[`thumb_flex_${sChar}`] = cl(`thumb_flex_${sChar}`, (-e.x * rad - opp * 0.25) / 0.60);
      } else if (boneId.startsWith('thumb_')) {
        const e = tmpEuler.setFromQuaternion(b.quaternion, 'YXZ');
        out[`thumb_opp_${sChar}`] = cl(`thumb_opp_${sChar}`, (-e.x * rad) / 0.62);
      }
    }

    return out;
  };

  return {
    applyDofs,
    extractDofsFromBone,
    syncBoneBoundingSpheres,
  };
}
