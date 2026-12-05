import * as THREE from 'three';
import type {
  AnatomyCategory,
  ArticulationBoneId,
  ArticulationOptions,
  SideType,
} from '../../types/anatomy';
import { resolveStructureInfo } from '../../data/bonesDb';
import {
  createSharedWrapUniforms,
  patchMuscleMaterialWithBiomechanicalDQS,
  updateSharedWrapUniforms,
  WRAP_SLOT,
  type MuscleMaterialUniforms,
} from '../AnatomicalMuscleShader';
import {
  attachTissueAttributes,
  createSharedHyperrealUniforms,
  patchStaticTissueMaterial,
  type SharedHyperrealUniforms,
} from '../AnatomicalTissueShader';
import { SPINE_CHAIN_MILESTONES, smoothstep } from './rigBoneSpecs';
import { classifyMuscleRig, classifyRigidBone } from './rigClassifier';
import type {
  AnatomicalRigInstance,
  AnatomicalSkeletonBundle,
  MuscleRigSpec,
  RiggedAnatomyMesh,
  RigSkinningResult,
} from './rigTypes';

export function buildRiggedAnatomyMeshes(
  rawScene: THREE.Group,
  rigRoot: THREE.Group,
  skeletonBundle: AnatomicalSkeletonBundle,
  sharedHyperreal: SharedHyperrealUniforms = createSharedHyperrealUniforms(true)
): RigSkinningResult {
  const { skeleton, bones, boneIndexMap, boneWorldRest } = skeletonBundle;

  // 1. Compute exact normalization matrix (height -> 2.0m, feet at Y=0, centered XZ)
  rawScene.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(rawScene);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const scaleFactor = rawSize.y > 0 ? 2.0 / rawSize.y : 1;
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const normMatrix = new THREE.Matrix4()
    .makeTranslation(-rawCenter.x * scaleFactor, -rawBox.min.y * scaleFactor, -rawCenter.z * scaleFactor)
    .multiply(new THREE.Matrix4().makeScale(scaleFactor, scaleFactor, scaleFactor));

  // 4. Convert all 826 meshes from body.glb into GPU Dual-Quaternion + Biomechanical Muscle SkinnedMeshes
  const sharedWrapUniforms = createSharedWrapUniforms();

  const sourceMeshes: THREE.Mesh[] = [];
  rawScene.traverse((obj) => {
    if (obj instanceof THREE.Mesh) sourceMeshes.push(obj);
  });

  const riggedMeshes: RiggedAnatomyMesh[] = [];
  const meshContainer = new THREE.Group();
  rigRoot.add(meshContainer);

  const tmpV = new THREE.Vector3();
  const tmpAxis = new THREE.Vector3();
  const tmpW3 = new THREE.Vector3();
  const tmpRad = new THREE.Vector3();
  const tmpBonePt = new THREE.Vector3();
  const tmpOutDir = new THREE.Vector3();

  // Precompute spine chain bone indices for continuous multi-vertebra interpolation
  const spineChainIdx = SPINE_CHAIN_MILESTONES.map((m) => ({
    idx: boneIndexMap.get(m.boneId) ?? 1,
    y: m.y,
  }));

  const sampleSpineChain = (y: number): Array<[number, number]> => {
    if (y <= spineChainIdx[0].y) return [[spineChainIdx[0].idx, 1.0]];
    const last = spineChainIdx.length - 1;
    if (y >= spineChainIdx[last].y) return [[spineChainIdx[last].idx, 1.0]];
    for (let k = 0; k < last; k++) {
      const a = spineChainIdx[k];
      const b = spineChainIdx[k + 1];
      if (y <= b.y) {
        const t = smoothstep(a.y, b.y, y);
        return [
          [a.idx, 1.0 - t],
          [b.idx, t],
        ];
      }
    }
    return [[spineChainIdx[last].idx, 1.0]];
  };

  // Guarantees normalized weights summing to 1.0 AND slot 0 = dominant anchor bone for DQS shortest-path hemisphere alignment!
  const writeSortedWeights = (
    indices: Uint16Array,
    weights: Float32Array,
    vertIdx: number,
    pairs: Array<[number, number]>
  ) => {
    // Merge duplicate bone indices
    const merged: Array<[number, number]> = [];
    for (const [bIdx, w] of pairs) {
      if (w <= 1e-5) continue;
      const existing = merged.find((e) => e[0] === bIdx);
      if (existing) existing[1] += w;
      else merged.push([bIdx, w]);
    }
    if (merged.length === 0) {
      indices[vertIdx * 4] = 1;
      weights[vertIdx * 4] = 1.0;
      return;
    }
    merged.sort((a, b) => b[1] - a[1]);
    const count = Math.min(merged.length, 4);
    let sum = 0;
    for (let k = 0; k < count; k++) sum += merged[k][1];
    const inv = sum > 1e-6 ? 1.0 / sum : 1.0;
    for (let k = 0; k < count; k++) {
      indices[vertIdx * 4 + k] = merged[k][0];
      weights[vertIdx * 4 + k] = merged[k][1] * inv;
    }
  };

  // Returns the nearest point on the underlying skeletal bone shaft/spine axis so contracting muscle bulges superficially OUTWARD away from bone
  const getHostBoneAxisPoint = (
    p: THREE.Vector3,
    bellyBone: ArticulationBoneId,
    s: 'l' | 'r',
    out: THREE.Vector3
  ): THREE.Vector3 => {
    const projectSeg = (aId: ArticulationBoneId, bId: ArticulationBoneId) => {
      const a = boneWorldRest.get(aId)!;
      const b = boneWorldRest.get(bId)!;
      const abx = b.x - a.x;
      const aby = b.y - a.y;
      const abz = b.z - a.z;
      const lenSq = abx * abx + aby * aby + abz * abz;
      const t =
        lenSq > 1e-6
          ? THREE.MathUtils.clamp(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / lenSq, 0, 1)
          : 0;
      return out.set(a.x + abx * t, a.y + aby * t, a.z + abz * t);
    };
    if (bellyBone.startsWith('shoulder_') || bellyBone.startsWith('scapula_')) {
      return projectSeg(`shoulder_${s}` as ArticulationBoneId, `elbow_${s}` as ArticulationBoneId);
    }
    if (bellyBone.startsWith('elbow_') || bellyBone.startsWith('forearm_radius_')) {
      return projectSeg(`elbow_${s}` as ArticulationBoneId, `wrist_${s}` as ArticulationBoneId);
    }
    if (bellyBone.startsWith('hip_') || bellyBone.startsWith('patella_')) {
      return projectSeg(`hip_${s}` as ArticulationBoneId, `knee_${s}` as ArticulationBoneId);
    }
    if (bellyBone.startsWith('knee_') || bellyBone.startsWith('ankle_')) {
      return projectSeg(`knee_${s}` as ArticulationBoneId, `ankle_${s}` as ArticulationBoneId);
    }
    if (bellyBone.startsWith('cervical_') || bellyBone === 'head') {
      return out.set(0, p.y, -0.035);
    }
    // Trunk / ribcage / pelvis -> central spinal core
    return out.set(0, p.y, -0.015);
  };

  for (const src of sourceMeshes) {
    const rawMats = Array.isArray(src.material) ? src.material : [src.material];
    const matName = (rawMats[0]?.name || '').toLowerCase();
    const isBoneMat = matName.includes('bone');

    // Clone geometry & bake exact world+normalization transform into rest vertices
    const geo = src.geometry.clone();
    const worldM = new THREE.Matrix4().multiplyMatrices(normMatrix, src.matrixWorld);
    geo.applyMatrix4(worldM);
    geo.computeBoundingBox();

    const bbox = geo.boundingBox!;
    const ctr = bbox.getCenter(new THREE.Vector3());
    const side: SideType = ctr.x > 0.018 ? 'left' : ctr.x < -0.018 ? 'right' : 'center';
    const sideChar: 'l' | 'r' = ctr.x >= 0 ? 'l' : 'r';

    const cleanName = (src.name || 'Unnamed')
      .replace(/\.\d+$/, '')
      .replace(/([a-zA-Z_)])\d{3}$/, '$1')
      .replace(/_/g, ' ')
      .replace(/^\(|\)$/g, '')
      .trim();
    const cleanLower = cleanName.toLowerCase();

    const defaultCategory: AnatomyCategory = isBoneMat ? 'bone' : 'muscle';
    const info = resolveStructureInfo(src.name || 'Unnamed', defaultCategory);
    const treatAsRigidBone = isBoneMat || info.category === 'bone' || info.category === 'cartilage';

    let rigSpec: MuscleRigSpec;
    if (treatAsRigidBone) {
      const b = classifyRigidBone(cleanLower, sideChar, ctr);
      rigSpec = { originBone: b, bellyBone: b, insertionBone: b, mode: 'rigid', archGain: 0 };
    } else {
      rigSpec = classifyMuscleRig(cleanLower, info.id, sideChar, ctr, boneWorldRest);
    }

    const boneA = rigSpec.originBone;
    const boneM = rigSpec.bellyBone;
    const boneB = rigSpec.insertionBone;

    const idxA = boneIndexMap.get(boneA) ?? 1;
    const idxM = boneIndexMap.get(boneM) ?? idxA;
    const idxB = boneIndexMap.get(boneB) ?? idxM;

    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const vCount = posAttr.count;
    const skinIndices = new Uint16Array(vCount * 4);
    const skinWeights = new Float32Array(vCount * 4);

    const isDeformingMesh = !treatAsRigidBone && rigSpec.mode !== 'rigid';
    // Translational Anchor-Pull ONLY for the 4 giant 170° ball-and-socket fan sheets (pec, lat, deltoid, glute);
    // scapular links, trapezius, rotator cuff & deep hip muscles use smooth native DQS!
    const useAnchorPull =
      isDeformingMesh &&
      (rigSpec.sheetKind === 'pec' ||
        rigSpec.sheetKind === 'lat' ||
        rigSpec.sheetKind === 'deltoid' ||
        rigSpec.sheetKind === 'glute');
    const bulgeOutArr = isDeformingMesh ? new Float32Array(vCount * 4) : null;
    const bulgeSymArr = isDeformingMesh ? new Float32Array(vCount * 4) : null;

    let originLocal: THREE.Vector3 | undefined;
    let insertionLocal: THREE.Vector3 | undefined;
    let viaBoneId: ArticulationBoneId | undefined;
    let viaLocal: THREE.Vector3 | undefined;
    let restLength: number | undefined;
    let anchorPullOrigBone: ArticulationBoneId | undefined;
    let anchorPullOrigLocal: THREE.Vector3 | undefined;
    let anchorPullInsLocal: THREE.Vector3 | undefined;
    const archGain = info.category === 'muscle' ? (rigSpec.archGain ?? 0.9) : 0;

    if (rigSpec.mode === 'rigid' || (idxA === idxB && idxA === idxM && rigSpec.mode !== 'spine_chain')) {
      // 100% rigid binding (zero distortion on bones/cartilage/bursae/tendon sheaths)
      for (let i = 0; i < vCount; i++) {
        skinIndices[i * 4] = idxM;
        skinWeights[i * 4] = 1.0;
      }
    } else {
      // Anatomical Origin -> Insertion projection axis (used for curved centerline slicing & real-time %ΔL anchors)
      const pA = boneWorldRest.get(boneA)!;
      const pB = boneWorldRest.get(boneB)!;
      if (rigSpec.mode === 'spine_chain') {
        tmpAxis.set(0, 1, 0);
      } else if (rigSpec.mode === 'pelvis_to_thigh') {
        // True oblique iliac/pelvis -> lateral femoral shaft axis (measured from gluteMax/adductors!)
        tmpAxis.set(sideChar === 'l' ? 0.35 : -0.35, -0.92, 0.15).normalize();
      } else if (rigSpec.sheetKind === 'deltoid') {
        // Superior acromion/clavicle -> lateral humeral deltoid tuberosity
        tmpAxis.set(sideChar === 'l' ? 0.35 : -0.35, -0.93, 0.05).normalize();
      } else if (rigSpec.sheetKind === 'pec') {
        tmpAxis.set(sideChar === 'l' ? 0.94 : -0.94, 0.22, -0.25).normalize();
      } else if (rigSpec.sheetKind === 'lat') {
        tmpAxis.set(sideChar === 'l' ? 0.58 : -0.58, 0.80, 0.14).normalize();
      } else {
        tmpAxis.copy(pB).sub(pA);
        if (tmpAxis.lengthSq() < 1e-6) tmpAxis.set(0, -1, 0);
        else tmpAxis.normalize();
      }

      let minProj = Infinity;
      let maxProj = -Infinity;
      for (let i = 0; i < vCount; i++) {
        tmpV.fromBufferAttribute(posAttr, i);
        const proj = tmpV.dot(tmpAxis);
        if (proj < minProj) minProj = proj;
        if (proj > maxProj) maxProj = proj;
      }
      const span = Math.max(maxProj - minProj, 1e-4);

      // Compute smoothed 14-slice curved 3D anatomical centerline C(u) for physically accurate isovolumetric bulging!
      const SLICES = 14;
      const sliceSumX = new Float64Array(SLICES);
      const sliceSumY = new Float64Array(SLICES);
      const sliceSumZ = new Float64Array(SLICES);
      const sliceCnt = new Int32Array(SLICES);
      const uPerVert = new Float32Array(vCount);

      for (let i = 0; i < vCount; i++) {
        tmpV.fromBufferAttribute(posAttr, i);
        const u = THREE.MathUtils.clamp((tmpV.dot(tmpAxis) - minProj) / span, 0, 1);
        uPerVert[i] = u;
        const bi = Math.min(SLICES - 1, Math.floor(u * SLICES));
        sliceSumX[bi] += tmpV.x;
        sliceSumY[bi] += tmpV.y;
        sliceSumZ[bi] += tmpV.z;
        sliceCnt[bi]++;
      }

      const cX = new Float64Array(SLICES);
      const cY = new Float64Array(SLICES);
      const cZ = new Float64Array(SLICES);
      for (let k = 0; k < SLICES; k++) {
        if (sliceCnt[k] > 0) {
          cX[k] = sliceSumX[k] / sliceCnt[k];
          cY[k] = sliceSumY[k] / sliceCnt[k];
          cZ[k] = sliceSumZ[k] / sliceCnt[k];
        }
      }
      // Fill any empty bins from nearest populated slice
      for (let k = 0; k < SLICES; k++) {
        if (sliceCnt[k] > 0) continue;
        let left = k - 1;
        while (left >= 0 && sliceCnt[left] === 0) left--;
        let right = k + 1;
        while (right < SLICES && sliceCnt[right] === 0) right++;
        if (left >= 0 && right < SLICES) {
          const f = (k - left) / (right - left);
          cX[k] = cX[left] * (1 - f) + cX[right] * f;
          cY[k] = cY[left] * (1 - f) + cY[right] * f;
          cZ[k] = cZ[left] * (1 - f) + cZ[right] * f;
        } else if (left >= 0) {
          cX[k] = cX[left];
          cY[k] = cY[left];
          cZ[k] = cZ[left];
        } else if (right < SLICES) {
          cX[k] = cX[right];
          cY[k] = cY[right];
          cZ[k] = cZ[right];
        } else {
          cX[k] = ctr.x;
          cY[k] = ctr.y;
          cZ[k] = ctr.z;
        }
      }
      // 2-pass Gaussian smooth along the curved centerline
      for (let pass = 0; pass < 2; pass++) {
        const nX = Float64Array.from(cX);
        const nY = Float64Array.from(cY);
        const nZ = Float64Array.from(cZ);
        for (let k = 1; k < SLICES - 1; k++) {
          nX[k] = 0.25 * cX[k - 1] + 0.5 * cX[k] + 0.25 * cX[k + 1];
          nY[k] = 0.25 * cY[k - 1] + 0.5 * cY[k] + 0.25 * cY[k + 1];
          nZ[k] = 0.25 * cZ[k - 1] + 0.5 * cZ[k] + 0.25 * cZ[k + 1];
        }
        cX.set(nX);
        cY.set(nY);
        cZ.set(nZ);
      }

      const origSum = new THREE.Vector3();
      let origCnt = 0;
      const insSum = new THREE.Vector3();
      let insCnt = 0;
      const pullSum = new THREE.Vector3();
      let pullCnt = 0;

      const s = sideChar;
      const idxPelvis = boneIndexMap.get('pelvis')!;
      const idxThorUpper = boneIndexMap.get('thoracic_upper')!;
      const idxScap = boneIndexMap.get(`scapula_${s}` as ArticulationBoneId)!;
      const idxShoulder = boneIndexMap.get(`shoulder_${s}` as ArticulationBoneId)!;
      const idxHip = boneIndexMap.get(`hip_${s}` as ArticulationBoneId)!;
      const idxPatella = boneIndexMap.get(`patella_${s}` as ArticulationBoneId)!;
      const idxKnee = boneIndexMap.get(`knee_${s}` as ArticulationBoneId)!;

      for (let i = 0; i < vCount; i++) {
        tmpV.fromBufferAttribute(posAttr, i);
        const u = uPerVert[i];
        const absX = Math.abs(tmpV.x);
        let pullW = 0;

        // --- A. Biomechanical DQS Bone Weights + Translational Anchor-Pull for Broad Sheets ---
        if (rigSpec.mode === 'spine_chain') {
          writeSortedWeights(skinIndices, skinWeights, i, sampleSpineChain(tmpV.y));
        } else if (rigSpec.mode === 'torso_to_arm') {
          // Pure origin/spine DQS + smooth translational pullW toward moving humeral/scapular insertion footprint
          // Completely eliminates 170° rigid-door armpit winging in Overhead Reach, Handstand, Warrior II & Child's Pose!
          if (rigSpec.sheetKind === 'pec') {
            pullW = smoothstep(0.105, 0.215, absX);
            writeSortedWeights(skinIndices, skinWeights, i, [[idxThorUpper, 1.0]]);
          } else if (rigSpec.sheetKind === 'lat') {
            const wLatX = smoothstep(0.115, 0.205, absX);
            const wLatY = smoothstep(1.36, 1.53, tmpV.y);
            pullW = wLatX * wLatY;
            writeSortedWeights(skinIndices, skinWeights, i, sampleSpineChain(tmpV.y));
          } else if (rigSpec.sheetKind === 'deltoid') {
            pullW = THREE.MathUtils.clamp(1.0 - smoothstep(1.495, 1.625, tmpV.y), 0, 1);
            writeSortedWeights(skinIndices, skinWeights, i, [[idxScap, 1.0]]);
          } else if (rigSpec.sheetKind === 'trap') {
            const wScap = smoothstep(0.055, 0.175, absX);
            const spinePairs = sampleSpineChain(tmpV.y);
            const pairs: Array<[number, number]> = spinePairs.map(([bi, bw]) => [bi, bw * (1.0 - wScap)]);
            pairs.push([idxB, wScap]);
            writeSortedWeights(skinIndices, skinWeights, i, pairs);
          } else if (rigSpec.sheetKind === 'cuff') {
            const wArm = smoothstep(0.155, 0.215, absX);
            writeSortedWeights(skinIndices, skinWeights, i, [
              [idxScap, 1.0 - wArm],
              [idxShoulder, wArm],
            ]);
          } else {
            // 'scap_link': rhomboids, serratus anterior, pec minor, levator scapulae, subclavius -> smooth native DQS
            const wScap = smoothstep(0.22, 0.88, u);
            const spinePairs = sampleSpineChain(tmpV.y);
            const pairs: Array<[number, number]> = spinePairs.map(([bi, bw]) => [bi, bw * (1.0 - wScap)]);
            pairs.push([idxB, wScap]);
            writeSortedWeights(skinIndices, skinWeights, i, pairs);
          }
        } else if (rigSpec.mode === 'pelvis_to_thigh') {
          if (rigSpec.sheetKind === 'glute') {
            const wFemY = 1.0 - smoothstep(0.875, 1.035, tmpV.y);
            const wFemX = smoothstep(0.050, 0.140, absX);
            pullW = THREE.MathUtils.clamp(wFemY * (0.45 + 0.55 * wFemX), 0, 1);
            writeSortedWeights(skinIndices, skinWeights, i, [[idxPelvis, 1.0]]);
          } else if (rigSpec.sheetKind === 'hip_deep') {
            const wFem = 1.0 - smoothstep(0.935, 1.025, tmpV.y);
            if (tmpV.y > 1.06) {
              writeSortedWeights(skinIndices, skinWeights, i, sampleSpineChain(tmpV.y));
            } else {
              writeSortedWeights(skinIndices, skinWeights, i, [
                [idxPelvis, 1.0 - wFem],
                [idxHip, wFem],
              ]);
            }
          } else {
            // Adductors & pectineus: pubic origin -> 100% femoral shaft smooth native DQS
            const wFem = 1.0 - smoothstep(0.870, 0.985, tmpV.y);
            writeSortedWeights(skinIndices, skinWeights, i, [
              [idxPelvis, 1.0 - wFem],
              [idxHip, wFem],
            ]);
          }
        } else if (rigSpec.mode === 'quad_patella') {
          // 4-bone articulated knee wrap: Pelvis (rectus femoris only) -> Femur Belly -> Patella -> 100% Tibia!
          const hasPelvis = boneA === 'pelvis';
          if (hasPelvis && tmpV.y > 0.945) {
            const wPel = smoothstep(0.945, 1.035, tmpV.y);
            writeSortedWeights(skinIndices, skinWeights, i, [
              [idxHip, 1.0 - wPel],
              [idxPelvis, wPel],
            ]);
          } else if (tmpV.y > 0.555) {
            writeSortedWeights(skinIndices, skinWeights, i, [[idxHip, 1.0]]);
          } else if (tmpV.y > 0.505) {
            const wPat = 1.0 - smoothstep(0.505, 0.555, tmpV.y);
            writeSortedWeights(skinIndices, skinWeights, i, [
              [idxHip, 1.0 - wPat],
              [idxPatella, wPat],
            ]);
          } else {
            const wTib = 1.0 - smoothstep(0.455, 0.505, tmpV.y);
            writeSortedWeights(skinIndices, skinWeights, i, [
              [idxPatella, 1.0 - wTib],
              [idxKnee, wTib],
            ]);
          }
        } else if (rigSpec.mode === 'belly3') {
          // True 100%-attached biarticular DQS skinning: 100% origin tendon -> 100% bellyBone -> 100% insertion tendon!
          const wOrig = 1.0 - smoothstep(0.0, 0.20, u);
          const wIns = smoothstep(0.80, 1.0, u);
          const wBelly = Math.max(0, 1.0 - wOrig - wIns);
          writeSortedWeights(skinIndices, skinWeights, i, [
            [idxM, wBelly],
            [idxA, wOrig],
            [idxB, wIns],
          ]);
        } else if (rigSpec.mode === 'hand_tendon') {
          const elbowPos = boneWorldRest.get(`elbow_${s}` as ArticulationBoneId)!;
          const wristPos = boneWorldRest.get(`wrist_${s}` as ArticulationBoneId)!;
          const idxElbow = boneIndexMap.get(`elbow_${s}` as ArticulationBoneId)!;
          const idxWrist = boneIndexMap.get(`wrist_${s}` as ArticulationBoneId)!;

          const idxRadius = boneIndexMap.get(`forearm_radius_${s}` as ArticulationBoneId)!;

          if (tmpV.y > elbowPos.y - 0.015) {
            // Smooth humeral epicondyle transition above elbow crease (eliminates jagged elbow crease on 138° curl!)
            const tHum = smoothstep(elbowPos.y - 0.015, elbowPos.y + 0.025, tmpV.y);
            writeSortedWeights(skinIndices, skinWeights, i, [
              [idxElbow, 1.0 - tHum],
              [idxShoulder, tHum],
            ]);
          } else if (tmpV.y > wristPos.y + 0.015) {
            const tPron = 1.0 - smoothstep(wristPos.y + 0.015, elbowPos.y - 0.025, tmpV.y);
            writeSortedWeights(skinIndices, skinWeights, i, [
              [idxElbow, 1.0 - tPron],
              [idxRadius, tPron],
            ]);
          } else if (tmpV.y > wristPos.y - 0.012) {
            const tW = 1.0 - smoothstep(wristPos.y - 0.012, wristPos.y + 0.015, tmpV.y);
            writeSortedWeights(skinIndices, skinWeights, i, [
              [idxRadius, 1.0 - tW],
              [idxWrist, tW],
            ]);
          } else if (rigSpec.digitHint === 'thumb') {
            const pCmc = boneWorldRest.get(`thumb_cmc_${s}` as ArticulationBoneId)!;
            const pMcp = boneWorldRest.get(`thumb_mcp_${s}` as ArticulationBoneId)!;
            const pIp = boneWorldRest.get(`thumb_ip_${s}` as ArticulationBoneId)!;
            const idxCmc = boneIndexMap.get(`thumb_cmc_${s}` as ArticulationBoneId)!;
            const idxMcp = boneIndexMap.get(`thumb_mcp_${s}` as ArticulationBoneId)!;
            const idxIp = boneIndexMap.get(`thumb_ip_${s}` as ArticulationBoneId)!;
            if (tmpV.y > pMcp.y + 0.008) {
              const t = 1.0 - smoothstep(pMcp.y + 0.008, pCmc.y, tmpV.y);
              writeSortedWeights(skinIndices, skinWeights, i, [
                [idxWrist, 1.0 - t],
                [idxCmc, t],
              ]);
            } else if (tmpV.y > pIp.y + 0.008) {
              const t = 1.0 - smoothstep(pIp.y + 0.008, pMcp.y + 0.008, tmpV.y);
              writeSortedWeights(skinIndices, skinWeights, i, [
                [idxCmc, 1.0 - t],
                [idxMcp, t],
              ]);
            } else {
              const t = 1.0 - smoothstep(pIp.y - 0.012, pIp.y + 0.008, tmpV.y);
              writeSortedWeights(skinIndices, skinWeights, i, [
                [idxMcp, 1.0 - t],
                [idxIp, t],
              ]);
            }
          } else {
            let fName: 'index' | 'middle' | 'ring' | 'pinky' = 'middle';
            if (rigSpec.digitHint === 'index') fName = 'index';
            else if (rigSpec.digitHint === 'pinky') fName = 'pinky';
            else {
              const fingers: Array<'index' | 'middle' | 'ring' | 'pinky'> = ['index', 'middle', 'ring', 'pinky'];
              let bestDx = Infinity;
              for (const fn of fingers) {
                const fp = boneWorldRest.get(`finger_${fn}_mcp_${s}` as ArticulationBoneId)!;
                const dx = Math.abs(tmpV.x - fp.x);
                if (dx < bestDx) {
                  bestDx = dx;
                  fName = fn;
                }
              }
            }
            const pMcp = boneWorldRest.get(`finger_${fName}_mcp_${s}` as ArticulationBoneId)!;
            const pPip = boneWorldRest.get(`finger_${fName}_pip_${s}` as ArticulationBoneId)!;
            const idxMcp = boneIndexMap.get(`finger_${fName}_mcp_${s}` as ArticulationBoneId)!;
            const idxPip = boneIndexMap.get(`finger_${fName}_pip_${s}` as ArticulationBoneId)!;

            if (tmpV.y > pMcp.y + 0.010) {
              writeSortedWeights(skinIndices, skinWeights, i, [[idxWrist, 1.0]]);
            } else if (tmpV.y > pPip.y + 0.010) {
              const t = 1.0 - smoothstep(pMcp.y - 0.012, pMcp.y + 0.010, tmpV.y);
              writeSortedWeights(skinIndices, skinWeights, i, [
                [idxWrist, 1.0 - t],
                [idxMcp, t],
              ]);
            } else {
              const t = 1.0 - smoothstep(pPip.y - 0.012, pPip.y + 0.010, tmpV.y);
              writeSortedWeights(skinIndices, skinWeights, i, [
                [idxMcp, 1.0 - t],
                [idxPip, t],
              ]);
            }
          }
        } else if (rigSpec.mode === 'foot_tendon') {
          const anklePos = boneWorldRest.get(`ankle_${s}` as ArticulationBoneId)!;
          const idxSubtalar = boneIndexMap.get(`subtalar_${s}` as ArticulationBoneId)!;

          if (tmpV.y > anklePos.y + 0.015) {
            const tSub = 1.0 - smoothstep(anklePos.y + 0.015, anklePos.y + 0.085, tmpV.y);
            writeSortedWeights(skinIndices, skinWeights, i, [
              [idxKnee, 1.0 - tSub],
              [idxSubtalar, tSub],
            ]);
          } else {
            let bestToe: ArticulationBoneId = `toe_big_${s}` as ArticulationBoneId;
            if (rigSpec.digitHint !== 'hallux') {
              const toeIds: ArticulationBoneId[] = (
                boneA === (`subtalar_${s}` as ArticulationBoneId)
                  ? [`toe_big_${s}`, `toe_2_${s}`, `toe_3_${s}`, `toe_4_${s}`, `toe_5_${s}`]
                  : [`toe_2_${s}`, `toe_3_${s}`, `toe_4_${s}`, `toe_5_${s}`]
              ) as ArticulationBoneId[];
              let bestDx = Infinity;
              for (const tid of toeIds) {
                const tp = boneWorldRest.get(tid)!;
                const dx = Math.abs(tmpV.x - tp.x);
                if (dx < bestDx) {
                  bestDx = dx;
                  bestToe = tid;
                }
              }
            }
            const pToe = boneWorldRest.get(bestToe)!;
            const idxToe = boneIndexMap.get(bestToe)!;
            const tToe = smoothstep(pToe.z - 0.015, pToe.z + 0.015, tmpV.z);
            writeSortedWeights(skinIndices, skinWeights, i, [
              [idxSubtalar, 1.0 - tToe],
              [idxToe, tToe],
            ]);
          }
        } else {
          // 'tendon2': Under DQS, belly hugs bellyBone 100% and smoothly reaches 100% attachment at target bone tendon!
          // Forearm wrist flexors/extensors distribute pronation twist smoothly along the full forearm shaft (elbow -> radius -> wrist)!
          const elbowPos = boneWorldRest.get(`elbow_${s}` as ArticulationBoneId)!;
          const wristPos = boneWorldRest.get(`wrist_${s}` as ArticulationBoneId)!;
          const idxRadius = boneIndexMap.get(`forearm_radius_${s}` as ArticulationBoneId)!;
          const idxWrist = boneIndexMap.get(`wrist_${s}` as ArticulationBoneId)!;
          if (boneA === (`elbow_${s}` as ArticulationBoneId) && boneB === (`wrist_${s}` as ArticulationBoneId)) {
            if (tmpV.y > elbowPos.y - 0.012) {
              const tHum = smoothstep(elbowPos.y - 0.012, elbowPos.y + 0.025, tmpV.y);
              writeSortedWeights(skinIndices, skinWeights, i, [
                [idxA, 1.0 - tHum],
                [idxShoulder, tHum],
              ]);
            } else if (tmpV.y > wristPos.y + 0.012) {
              const tPron = 1.0 - smoothstep(wristPos.y + 0.012, elbowPos.y - 0.025, tmpV.y);
              writeSortedWeights(skinIndices, skinWeights, i, [
                [idxA, 1.0 - tPron],
                [idxRadius, tPron],
              ]);
            } else {
              const tWr = 1.0 - smoothstep(wristPos.y - 0.018, wristPos.y + 0.012, tmpV.y);
              writeSortedWeights(skinIndices, skinWeights, i, [
                [idxRadius, 1.0 - tWr],
                [idxWrist, tWr],
              ]);
            }
          } else if (boneA === (`elbow_${s}` as ArticulationBoneId) && tmpV.y > elbowPos.y - 0.012) {
            const tHum = smoothstep(elbowPos.y - 0.012, elbowPos.y + 0.025, tmpV.y);
            writeSortedWeights(skinIndices, skinWeights, i, [
              [idxM, 1.0 - tHum],
              [idxShoulder, tHum],
            ]);
          } else if (idxM === idxA) {
            const wIns = smoothstep(0.74, 1.0, u);
            writeSortedWeights(skinIndices, skinWeights, i, [
              [idxM, 1.0 - wIns],
              [idxB, wIns],
            ]);
          } else {
            const wOrig = 1.0 - smoothstep(0.0, 0.26, u);
            writeSortedWeights(skinIndices, skinWeights, i, [
              [idxM, 1.0 - wOrig],
              [idxA, wOrig],
            ]);
          }
        }

        // --- B. Curved 3D Centerline Isovolumetric Bulge Attributes (Scheepers 1997 / Zajac 1989 / Azizi 2008 / Blemker 2005) ---
        if (bulgeOutArr && bulgeSymArr) {
          const sf = u * (SLICES - 1);
          const s0 = Math.min(SLICES - 2, Math.floor(sf));
          const st = sf - s0;
          const cx = cX[s0] * (1 - st) + cX[s0 + 1] * st;
          const cy = cY[s0] * (1 - st) + cY[s0 + 1] * st;
          const cz = cZ[s0] * (1 - st) + cZ[s0 + 1] * st;

          tmpRad.set(tmpV.x - cx, tmpV.y - cy, tmpV.z - cz);
          const rLen = tmpRad.length();
          if (rLen > 0.042) tmpRad.multiplyScalar(0.042 / rLen); // clamp wide sheet radial excursion safely

          // Zajac (1989) MTU separation: 0% bulge on inextensible proximal/distal tendons, smooth peak at fleshy belly!
          const uBelly = THREE.MathUtils.clamp((u - 0.12) / 0.76, 0, 1);
          const bellyEnv = archGain > 0 ? Math.pow(Math.sin(Math.PI * uBelly), 1.4) : 0;

          // Outward superficial bias (Blemker 2005): bone blocks deep expansion, so constant-volume expansion concentrates superficially!
          tmpW3.set(cx, cy, cz);
          getHostBoneAxisPoint(tmpW3, boneM, s, tmpBonePt);
          tmpOutDir.copy(tmpW3).sub(tmpBonePt);
          if (tmpOutDir.lengthSq() > 1e-6) tmpOutDir.normalize();
          else tmpOutDir.set(0, 0, 1);

          const outDot = rLen > 1e-5 ? tmpRad.dot(tmpOutDir) / Math.min(rLen, 0.042) : 0;
          if (outDot >= 0) {
            const amp = 1.0 + 0.92 * outDot;
            const lift = 0.015 * outDot;
            bulgeOutArr[i * 4] = tmpRad.x * amp + tmpOutDir.x * lift;
            bulgeOutArr[i * 4 + 1] = tmpRad.y * amp + tmpOutDir.y * lift;
            bulgeOutArr[i * 4 + 2] = tmpRad.z * amp + tmpOutDir.z * lift;
          } else {
            // Deep side facing the underlying bone: dampen radial push so belly NEVER clips inward into bone
            bulgeOutArr[i * 4] = tmpRad.x * 0.18;
            bulgeOutArr[i * 4 + 1] = tmpRad.y * 0.18;
            bulgeOutArr[i * 4 + 2] = tmpRad.z * 0.18;
          }
          bulgeOutArr[i * 4 + 3] = bellyEnv;

          // Symmetric radial vector (xyz) for eccentric thinning + translational pullWeight (w) for broad sheets!
          bulgeSymArr[i * 4] = tmpRad.x;
          bulgeSymArr[i * 4 + 1] = tmpRad.y;
          bulgeSymArr[i * 4 + 2] = tmpRad.z;
          bulgeSymArr[i * 4 + 3] = pullW;
        }

        if (u <= 0.14) {
          origSum.add(tmpV);
          origCnt++;
        } else if (u >= 0.86) {
          insSum.add(tmpV);
          insCnt++;
        }
        if (pullW >= 0.78) {
          pullSum.add(tmpV);
          pullCnt++;
        }
      }

      // Compute exact Origin & Insertion (plus optional Joint-Wrap Via-Point!) world anchor centroids
      if (origCnt > 0 && insCnt > 0 && info.category === 'muscle') {
        const origW = origSum.divideScalar(origCnt);
        const insW = insSum.divideScalar(insCnt);

        // Short head of biceps brachii terminates at Y=1.319 (above elbow Y=1.280) where it merges into the common biceps tendon;
        // bind its biomechanical insertion anchor to the shared radial tuberosity below forearm_radius so BOTH heads shorten on elbow flexion!
        if (cleanLower.includes('short head of biceps brachii')) {
          insW.set(pB.x + (sideChar === 'l' ? -0.008 : 0.008), pB.y - 0.032, pB.z + 0.012);
        }

        if (rigSpec.viaBoneId && rigSpec.viaOffset) {
          const pViaBone = boneWorldRest.get(rigSpec.viaBoneId);
          if (pViaBone) {
            viaBoneId = rigSpec.viaBoneId;
            viaLocal = new THREE.Vector3(...rigSpec.viaOffset);
            const viaW = pViaBone.clone().add(viaLocal);
            const wrappedLen = origW.distanceTo(viaW) + viaW.distanceTo(insW);
            if (wrappedLen > 0.03) {
              originLocal = origW.clone().sub(pA);
              insertionLocal = insW.clone().sub(pB);
              restLength = wrappedLen;
            }
          }
        }
        if (!restLength) {
          const len = origW.distanceTo(insW);
          if (len > 0.025) {
            originLocal = origW.clone().sub(pA);
            insertionLocal = insW.clone().sub(pB);
            restLength = len;
          }
        }

        // Compute exact Translational Anchor-Pull reference coordinates for broad fan sheets!
        if (useAnchorPull) {
          const pullAnchorW = pullCnt > 0 ? pullSum.divideScalar(pullCnt) : insW.clone();
          if (rigSpec.mode === 'pelvis_to_thigh') {
            anchorPullOrigBone = 'pelvis';
          } else if (rigSpec.sheetKind === 'deltoid' || rigSpec.sheetKind === 'cuff') {
            anchorPullOrigBone = `scapula_${s}` as ArticulationBoneId;
          } else {
            anchorPullOrigBone = 'thoracic_upper';
          }
          const pOrigRef = boneWorldRest.get(anchorPullOrigBone)!;
          anchorPullOrigLocal = pullAnchorW.clone().sub(pOrigRef);
          anchorPullInsLocal = pullAnchorW.clone().sub(pB);
        }
      }
    }

    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
    if (bulgeOutArr && bulgeSymArr) {
      geo.setAttribute('aBulgeOut', new THREE.Float32BufferAttribute(bulgeOutArr, 4));
      geo.setAttribute('aBulgeSym', new THREE.Float32BufferAttribute(bulgeSymArr, 4));
    }
    attachTissueAttributes(geo, isDeformingMesh ? tmpAxis : null, src.name || info.id);

    const isSynovial = info.category === 'bursa' || (src.name || '').toLowerCase().includes('sheath');
    const shaderUniforms: MuscleMaterialUniforms[] = [];
    const clonedMats = rawMats.map((m) => {
      const cloned = m.clone() as THREE.MeshStandardMaterial;
      if (treatAsRigidBone) {
        if (info.category === 'cartilage') {
          cloned.color.set('#9ec5d8');
          cloned.roughness = 0.42;
        } else {
          cloned.color.set('#e8e1d1');
          cloned.roughness = 0.56;
          cloned.metalness = 0.03;
        }
      } else if (info.category === 'tendon') {
        cloned.color.set('#d8cbb8');
        cloned.roughness = 0.44;
      } else if (info.category === 'bursa') {
        cloned.color.set('#60a5fa');
        cloned.roughness = 0.35;
      } else {
        cloned.color.set('#a8383b');
        cloned.roughness = 0.48;
        cloned.metalness = 0.03;
      }
      if (isDeformingMesh) {
        const uRef = patchMuscleMaterialWithBiomechanicalDQS(
          cloned,
          sharedWrapUniforms,
          rigSpec.wrapA ?? WRAP_SLOT.NONE,
          rigSpec.wrapB ?? WRAP_SLOT.NONE,
          rigSpec.wrapStrength ?? 0.0,
          Boolean(anchorPullOrigBone && anchorPullOrigLocal && anchorPullInsLocal),
          info.category === 'tendon' ? 'tendon' : 'muscle-proced',
          sharedHyperreal
        );
        shaderUniforms.push(uRef);
      } else {
        const rigidKind =
          info.category === 'cartilage'
            ? 'cartilage'
            : info.category === 'bursa'
            ? 'bursa'
            : info.category === 'tendon'
            ? 'tendon'
            : 'bone';
        patchStaticTissueMaterial(cloned, rigidKind, sharedHyperreal, true);
      }
      return cloned;
    });

    const skinned = new THREE.SkinnedMesh(geo, Array.isArray(src.material) ? clonedMats : clonedMats[0]);
    skinned.name = src.name;
    skinned.frustumCulled = false; // dynamic skinned meshes move outside rest bounding sphere
    skinned.castShadow = !isSynovial;
    skinned.receiveShadow = true;
    skinned.bind(skeleton, new THREE.Matrix4());
    let restBoundingSphere: THREE.Sphere | undefined;
    if (treatAsRigidBone) {
      geo.computeBoundingSphere();
      if (geo.boundingSphere) {
        restBoundingSphere = geo.boundingSphere.clone();
        skinned.boundingSphere = geo.boundingSphere.clone();
      }
    }
    skinned.userData.articulationBoneId = treatAsRigidBone ? boneA : boneB;
    skinned.userData.articulationInfoId = info.id;
    skinned.userData.articulationIsBone = treatAsRigidBone;
    meshContainer.add(skinned);

    riggedMeshes.push({
      mesh: skinned,
      infoId: info.id,
      rawName: src.name,
      side,
      category: info.category,
      isBone: treatAsRigidBone,
      isSynovial,
      telemetryKey: `${info.id}:${side}`,
      primaryBoneId: boneA,
      primaryBoneIndex: idxA,
      secondaryBoneId: boneB,
      restBoundingSphere,
      materials: clonedMats,
      baseColors: clonedMats.map((cm) => cm.color.clone()),
      originLocal,
      insertionLocal,
      viaBoneId,
      viaLocal,
      restLength,
      archGain,
      anchorPullOrigBone,
      anchorPullOrigLocal,
      anchorPullInsLocal,
      shaderUniforms,
    });
  }

  // Initialize OpenSim bone-wrap uniforms in anatomical rest pose
  rigRoot.updateMatrixWorld(true);
  updateSharedWrapUniforms(sharedWrapUniforms, bones);

  return {
    meshes: riggedMeshes,
    sharedWrapUniforms,
  };
}

const COLOR_CONCENTRIC_HEAT = new THREE.Color(0xf43f5e);
const COLOR_ECCENTRIC_HEAT = new THREE.Color(0x38bdf8);

// Real-time visual rendering of Display Mode, Selected Bone highlight, Actuated Muscle glow & Concentric/Eccentric Heatmap
export function createApplyDisplayStyle(
  pivotMarkers: Map<ArticulationBoneId, THREE.Mesh>,
  riggedMeshes: RiggedAnatomyMesh[]
): AnatomicalRigInstance['applyDisplayStyle'] {
  let prevSelectedBoneId: ArticulationBoneId | null | undefined = undefined;

  return (
    opts: ArticulationOptions,
    selectedBoneId: ArticulationBoneId | null,
    highlightedMuscleIds: Set<string>,
    strainByKey: Map<string, number>
  ) => {
    // Pivot markers visibility & active highlight
    pivotMarkers.forEach((dot, bId) => {
      dot.visible = opts.showJointPivots;
      const mat = dot.material as THREE.MeshBasicMaterial;
      if (bId === selectedBoneId) {
        mat.color.setHex(0xfbbf24);
        dot.scale.setScalar(1.45);
      } else {
        mat.color.setHex(0x38bdf8);
        dot.scale.setScalar(1.0);
      }
    });

    const boneSelectionChanged = prevSelectedBoneId !== selectedBoneId;
    prevSelectedBoneId = selectedBoneId;

    for (const rm of riggedMeshes) {
      if (rm.isBone) {
        rm.mesh.visible = true;
        if (!boneSelectionChanged) continue;
        const isSelBone = selectedBoneId !== null && rm.primaryBoneId === selectedBoneId;
        for (let i = 0; i < rm.materials.length; i++) {
          const mat = rm.materials[i];
          mat.color.copy(rm.baseColors[i]);
          mat.opacity = 1.0;
          if (mat.transparent) {
            mat.transparent = false;
            mat.needsUpdate = true;
          }
          mat.depthWrite = true;
          if (isSelBone) {
            mat.emissive.setHex(0xf59e0b);
            mat.emissiveIntensity = 0.35;
          } else {
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          }
        }
      } else {
        // Muscle / Tendon / Bursa
        const isActuated = highlightedMuscleIds.has(rm.infoId);
        if (opts.displayMode === 'bones' && !isActuated) {
          rm.mesh.visible = false;
          continue;
        }
        // In opaque Full Muscle (écorché) mode, hide deep synovial bursae & tendon sheaths unless explicitly highlighted
        // so fluid sacs/sheaths don't protrude as opaque slabs over the kneecap, pronated wrist, or curled fist!
        if (opts.displayMode === 'full' && rm.isSynovial && !isActuated) {
          rm.mesh.visible = false;
          continue;
        }
        rm.mesh.visible = true;

        const strain = rm.lastStrain !== undefined ? rm.lastStrain : (strainByKey.get(rm.telemetryKey) ?? 0);
        const isXray = opts.displayMode === 'xray' && !isActuated;
        rm.mesh.castShadow = !rm.isSynovial && !isXray;

        // Keep GPU isovolumetric contraction bulge + active voluntary contraction boost in sync with UI toggles & sliders
        if (rm.shaderUniforms.length > 0) {
          const lambdaBelly = THREE.MathUtils.clamp(1.0 + strain / 0.5, 0.52, 1.55);
          const isoBulge = rm.archGain > 0 ? rm.archGain * (1.0 / Math.sqrt(lambdaBelly) - 1.0) : 0;
          const activeBoost = isActuated && rm.archGain > 0 ? 0.18 : 0;
          const bulgeVal = THREE.MathUtils.clamp(isoBulge + activeBoost, -0.36, 0.58);
          for (let u = 0; u < rm.shaderUniforms.length; u++) {
            const uRef = rm.shaderUniforms[u];
            uRef.uMuscleBulge.value = bulgeVal;
            uRef.uWrapSlots.value.w = opts.muscleBulge ? 1.0 : 0.0;
          }
        }

        for (let i = 0; i < rm.materials.length; i++) {
          const mat = rm.materials[i];
          const prevTransparent = mat.transparent;
          mat.color.copy(rm.baseColors[i]);
          mat.emissive.setHex(0x000000);
          mat.emissiveIntensity = 0;

          if (isActuated) {
            mat.color.setHex(0xf43f5e);
            mat.emissive.setHex(0xe11d48);
            mat.emissiveIntensity = 0.55;
            mat.opacity = 0.96;
            mat.transparent = false;
            mat.depthWrite = true;
          } else if (opts.muscleHeatmap && rm.category === 'muscle' && Math.abs(strain) > 0.025) {
            const intensity = THREE.MathUtils.clamp((Math.abs(strain) - 0.025) / 0.22, 0.15, 1.0);
            if (strain < 0) {
              // Concentric shortening -> vibrant crimson/amber
              mat.color.lerp(COLOR_CONCENTRIC_HEAT, intensity * 0.85);
              mat.emissive.setHex(0xe11d48);
              mat.emissiveIntensity = intensity * 0.42;
            } else {
              // Eccentric stretch -> cool sky-blue
              mat.color.lerp(COLOR_ECCENTRIC_HEAT, intensity * 0.8);
              mat.emissive.setHex(0x0284c7);
              mat.emissiveIntensity = intensity * 0.34;
            }
            mat.opacity = isXray ? 0.52 + intensity * 0.35 : 0.96;
            mat.transparent = isXray;
            mat.depthWrite = !isXray;
          } else {
            mat.opacity = isXray ? 0.24 : 0.96;
            mat.transparent = isXray;
            mat.depthWrite = !isXray;
          }

          // Three.js r176 compiles `#define OPAQUE` when transparent===false; recompile only when the flag flips!
          if (mat.transparent !== prevTransparent) {
            mat.needsUpdate = true;
          }
        }
      }
    }
  };
}
