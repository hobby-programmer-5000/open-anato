import * as THREE from 'three';
import type { ArticulationBoneId } from '../../types/anatomy';
import type {
  AnatomicalSkeletonBundle,
  BodyContactPoint,
  BoneSpec,
  SpineChainMilestone,
} from './rigTypes';

// Exact anatomical joint centers measured directly from body.glb normalized to 0..2.0m (+X=Left, +Y=Up, +Z=Front)
// 64 anatomical bones including whole-body root, 4-segment spine, 5 individual fingers (with thumb IP) & 5 individual toes per foot
export const BONE_SPECS: BoneSpec[] = [
  { id: 'body_root', parent: 'root', pos: [0, 1.000, -0.040] },
  { id: 'pelvis', parent: 'body_root', pos: [0, 1.078, -0.045] },
  { id: 'lumbar_lower', parent: 'pelvis', pos: [0, 1.147, -0.038] },
  { id: 'lumbar_upper', parent: 'lumbar_lower', pos: [0, 1.225, -0.038] },
  { id: 'thoracic_lower', parent: 'lumbar_upper', pos: [0, 1.331, -0.047] },
  { id: 'thoracic_upper', parent: 'thoracic_lower', pos: [0, 1.500, -0.075] },
  { id: 'cervical_lower', parent: 'thoracic_upper', pos: [0, 1.690, -0.055] },
  { id: 'cervical_upper', parent: 'cervical_lower', pos: [0, 1.750, -0.042] },
  { id: 'head', parent: 'cervical_upper', pos: [0, 1.806, -0.029] },
  { id: 'mandible', parent: 'head', pos: [0, 1.842, 0.005] },

  // Left Upper Limb (s = +1)
  { id: 'clavicle_l', parent: 'thoracic_upper', pos: [0.022, 1.630, 0.052] },
  { id: 'scapula_l', parent: 'clavicle_l', pos: [0.168, 1.645, -0.045] },
  { id: 'shoulder_l', parent: 'scapula_l', pos: [0.200, 1.612, -0.038] },
  { id: 'elbow_l', parent: 'shoulder_l', pos: [0.268, 1.280, -0.038] },
  { id: 'forearm_radius_l', parent: 'elbow_l', pos: [0.2818, 1.2666, -0.0393] },
  { id: 'wrist_l', parent: 'forearm_radius_l', pos: [0.305, 0.992, 0.017] },
  { id: 'thumb_cmc_l', parent: 'wrist_l', pos: [0.335, 0.985, 0.028] },
  { id: 'thumb_mcp_l', parent: 'thumb_cmc_l', pos: [0.368, 0.948, 0.050] },
  { id: 'thumb_ip_l', parent: 'thumb_mcp_l', pos: [0.382, 0.916, 0.068] },
  { id: 'finger_index_mcp_l', parent: 'wrist_l', pos: [0.348, 0.896, 0.040] },
  { id: 'finger_index_pip_l', parent: 'finger_index_mcp_l', pos: [0.362, 0.856, 0.060] },
  { id: 'finger_middle_mcp_l', parent: 'wrist_l', pos: [0.323, 0.896, 0.040] },
  { id: 'finger_middle_pip_l', parent: 'finger_middle_mcp_l', pos: [0.330, 0.854, 0.068] },
  { id: 'finger_ring_mcp_l', parent: 'wrist_l', pos: [0.301, 0.900, 0.040] },
  { id: 'finger_ring_pip_l', parent: 'finger_ring_mcp_l', pos: [0.302, 0.860, 0.066] },
  { id: 'finger_pinky_mcp_l', parent: 'wrist_l', pos: [0.284, 0.908, 0.040] },
  { id: 'finger_pinky_pip_l', parent: 'finger_pinky_mcp_l', pos: [0.282, 0.874, 0.064] },

  // Right Upper Limb (s = -1)
  { id: 'clavicle_r', parent: 'thoracic_upper', pos: [-0.022, 1.630, 0.052] },
  { id: 'scapula_r', parent: 'clavicle_r', pos: [-0.168, 1.645, -0.045] },
  { id: 'shoulder_r', parent: 'scapula_r', pos: [-0.200, 1.612, -0.038] },
  { id: 'elbow_r', parent: 'shoulder_r', pos: [-0.268, 1.280, -0.038] },
  { id: 'forearm_radius_r', parent: 'elbow_r', pos: [-0.2818, 1.2666, -0.0393] },
  { id: 'wrist_r', parent: 'forearm_radius_r', pos: [-0.305, 0.992, 0.017] },
  { id: 'thumb_cmc_r', parent: 'wrist_r', pos: [-0.335, 0.985, 0.028] },
  { id: 'thumb_mcp_r', parent: 'thumb_cmc_r', pos: [-0.368, 0.948, 0.050] },
  { id: 'thumb_ip_r', parent: 'thumb_mcp_r', pos: [-0.382, 0.916, 0.068] },
  { id: 'finger_index_mcp_r', parent: 'wrist_r', pos: [-0.348, 0.896, 0.040] },
  { id: 'finger_index_pip_r', parent: 'finger_index_mcp_r', pos: [-0.362, 0.856, 0.060] },
  { id: 'finger_middle_mcp_r', parent: 'wrist_r', pos: [-0.323, 0.896, 0.040] },
  { id: 'finger_middle_pip_r', parent: 'finger_middle_mcp_r', pos: [-0.330, 0.854, 0.068] },
  { id: 'finger_ring_mcp_r', parent: 'wrist_r', pos: [-0.301, 0.900, 0.040] },
  { id: 'finger_ring_pip_r', parent: 'finger_ring_mcp_r', pos: [-0.302, 0.860, 0.066] },
  { id: 'finger_pinky_mcp_r', parent: 'wrist_r', pos: [-0.284, 0.908, 0.040] },
  { id: 'finger_pinky_pip_r', parent: 'finger_pinky_mcp_r', pos: [-0.282, 0.874, 0.064] },

  // Left Lower Limb (5 individual MTP toe joints measured from body.glb!)
  { id: 'hip_l', parent: 'pelvis', pos: [0.102, 1.005, -0.028] },
  { id: 'patella_l', parent: 'hip_l', pos: [0.095, 0.502, -0.032] },
  { id: 'knee_l', parent: 'hip_l', pos: [0.095, 0.502, -0.032] },
  { id: 'ankle_l', parent: 'knee_l', pos: [0.088, 0.075, -0.045] },
  { id: 'subtalar_l', parent: 'ankle_l', pos: [0.090, 0.045, -0.055] },
  { id: 'toe_big_l', parent: 'subtalar_l', pos: [0.087, 0.014, 0.090] },
  { id: 'toe_2_l', parent: 'subtalar_l', pos: [0.113, 0.013, 0.093] },
  { id: 'toe_3_l', parent: 'subtalar_l', pos: [0.130, 0.012, 0.086] },
  { id: 'toe_4_l', parent: 'subtalar_l', pos: [0.145, 0.010, 0.076] },
  { id: 'toe_5_l', parent: 'subtalar_l', pos: [0.160, 0.008, 0.061] },

  // Right Lower Limb
  { id: 'hip_r', parent: 'pelvis', pos: [-0.102, 1.005, -0.028] },
  { id: 'patella_r', parent: 'hip_r', pos: [-0.095, 0.502, -0.032] },
  { id: 'knee_r', parent: 'hip_r', pos: [-0.095, 0.502, -0.032] },
  { id: 'ankle_r', parent: 'knee_r', pos: [-0.088, 0.075, -0.045] },
  { id: 'subtalar_r', parent: 'ankle_r', pos: [-0.090, 0.045, -0.055] },
  { id: 'toe_big_r', parent: 'subtalar_r', pos: [-0.087, 0.014, 0.090] },
  { id: 'toe_2_r', parent: 'subtalar_r', pos: [-0.113, 0.013, 0.093] },
  { id: 'toe_3_r', parent: 'subtalar_r', pos: [-0.130, 0.012, 0.086] },
  { id: 'toe_4_r', parent: 'subtalar_r', pos: [-0.145, 0.010, 0.076] },
  { id: 'toe_5_r', parent: 'subtalar_r', pos: [-0.160, 0.008, 0.061] },
];

// Exact biomechanical radioulnar axis measured directly from Draco-decoded Radius head -> Distal Ulna head in body.glb
// Keeps distal radioulnar spacing constant at 3.05 cm (0.00 mm dislocation) across full -85°..+85° supination/pronation!
export const RADIOULNAR_AXIS_L: THREE.Vector3 = new THREE.Vector3(
  0.2895 - 0.2818,
  1.0059 - 1.2666,
  0.0127 - -0.0393
).normalize();
export const RADIOULNAR_AXIS_R: THREE.Vector3 = new THREE.Vector3(
  -0.2895 - -0.2818,
  1.0059 - 1.2666,
  0.0127 - -0.0393
).normalize();

export const MAJOR_PIVOT_BONES: ArticulationBoneId[] = [
  'body_root',
  'pelvis',
  'lumbar_upper',
  'thoracic_upper',
  'head',
  'mandible',
  'clavicle_l',
  'shoulder_l',
  'elbow_l',
  'forearm_radius_l',
  'wrist_l',
  'finger_middle_mcp_l',
  'clavicle_r',
  'shoulder_r',
  'elbow_r',
  'forearm_radius_r',
  'wrist_r',
  'finger_middle_mcp_r',
  'hip_l',
  'knee_l',
  'ankle_l',
  'toe_big_l',
  'hip_r',
  'knee_r',
  'ankle_r',
  'toe_big_r',
];

export const SPINE_CHAIN_MILESTONES: SpineChainMilestone[] = [
  { boneId: 'pelvis', y: 1.03 },
  { boneId: 'lumbar_lower', y: 1.1 },
  { boneId: 'lumbar_upper', y: 1.22 },
  { boneId: 'thoracic_lower', y: 1.36 },
  { boneId: 'thoracic_upper', y: 1.51 },
  { boneId: 'cervical_lower', y: 1.69 },
  { boneId: 'cervical_upper', y: 1.76 },
  { boneId: 'head', y: 1.82 },
];

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Whole-Body Contact Envelope (including curled toe tips, elbows, palms, knees, shins, glutes, head)
// so NO limb, palm, elbow, or curled toe EVER sinks below the dark studio floor disc!
export function createBodyContactPoints(): BodyContactPoint[] {
  return [
    // Feet (heels, forefoot, big & 3rd & 5th toe tips including curled tips, dorsal insteps for kneeling)
    { boneId: 'subtalar_l', localOffset: new THREE.Vector3(0, -0.044, -0.045) },
    { boneId: 'toe_big_l', localOffset: new THREE.Vector3(0, -0.015, 0.046) },
    { boneId: 'toe_3_l', localOffset: new THREE.Vector3(0, -0.013, 0.046) },
    { boneId: 'toe_5_l', localOffset: new THREE.Vector3(0.01, -0.010, 0.036) },
    { boneId: 'ankle_l', localOffset: new THREE.Vector3(0, -0.025, 0.062) },
    { boneId: 'subtalar_r', localOffset: new THREE.Vector3(0, -0.044, -0.045) },
    { boneId: 'toe_big_r', localOffset: new THREE.Vector3(0, -0.015, 0.046) },
    { boneId: 'toe_3_r', localOffset: new THREE.Vector3(0, -0.013, 0.046) },
    { boneId: 'toe_5_r', localOffset: new THREE.Vector3(-0.01, -0.010, 0.036) },
    { boneId: 'ankle_r', localOffset: new THREE.Vector3(0, -0.025, 0.062) },
    // Knees (anterior patella/tibial tuberosity for kneeling & crawling)
    { boneId: 'knee_l', localOffset: new THREE.Vector3(0, -0.01, 0.064) },
    { boneId: 'knee_r', localOffset: new THREE.Vector3(0, -0.01, 0.064) },
    // Pelvis / Glutes / Hips (sitting, lying supine, lying prone, side-lying)
    { boneId: 'pelvis', localOffset: new THREE.Vector3(0, -0.11, -0.105) },
    { boneId: 'pelvis', localOffset: new THREE.Vector3(0, -0.04, 0.112) },
    { boneId: 'hip_l', localOffset: new THREE.Vector3(0.102, -0.03, 0) },
    { boneId: 'hip_r', localOffset: new THREE.Vector3(-0.102, -0.03, 0) },
    // Thorax / Shoulders (supine upper back, prone chest, side-lying shoulders)
    { boneId: 'thoracic_upper', localOffset: new THREE.Vector3(0, 0.04, -0.125) },
    { boneId: 'thoracic_upper', localOffset: new THREE.Vector3(0, 0.02, 0.132) },
    { boneId: 'shoulder_l', localOffset: new THREE.Vector3(0.072, 0, 0) },
    { boneId: 'shoulder_r', localOffset: new THREE.Vector3(-0.072, 0, 0) },
    // Elbows (olecranon + lateral/medial epicondyle radius for side-lying/prone) & Hands/Palms/Fingertips
    { boneId: 'elbow_l', localOffset: new THREE.Vector3(0, -0.035, -0.042) },
    { boneId: 'elbow_l', localOffset: new THREE.Vector3(0.042, 0, 0) },
    { boneId: 'elbow_r', localOffset: new THREE.Vector3(0, -0.035, -0.042) },
    { boneId: 'elbow_r', localOffset: new THREE.Vector3(-0.042, 0, 0) },
    { boneId: 'wrist_l', localOffset: new THREE.Vector3(0, -0.055, 0.032) },
    { boneId: 'wrist_r', localOffset: new THREE.Vector3(0, -0.055, 0.032) },
    { boneId: 'finger_middle_pip_l', localOffset: new THREE.Vector3(0, -0.055, 0.015) },
    { boneId: 'finger_middle_pip_r', localOffset: new THREE.Vector3(0, -0.055, 0.015) },
    // Head (occiput for supine, forehead for prone, crown for handstand)
    { boneId: 'head', localOffset: new THREE.Vector3(0, 0.08, -0.112) },
    { boneId: 'head', localOffset: new THREE.Vector3(0, 0.08, 0.112) },
    { boneId: 'head', localOffset: new THREE.Vector3(0, 0.205, 0) },
  ];
}

export function createAnatomicalSkeleton(rigRoot: THREE.Group): AnatomicalSkeletonBundle {
  // 2. Build 64-bone (+root) anatomical THREE.Skeleton
  const rootBone = new THREE.Bone();
  rootBone.name = 'root';
  rootBone.position.set(0, 0, 0);
  rigRoot.add(rootBone);

  const bones = new Map<ArticulationBoneId, THREE.Bone>();
  const boneIndexMap = new Map<ArticulationBoneId, number>();
  const boneRestPositions = new Map<ArticulationBoneId, THREE.Vector3>();
  const boneWorldRest = new Map<ArticulationBoneId, THREE.Vector3>();
  const boneArray: THREE.Bone[] = [rootBone];

  for (const spec of BONE_SPECS) {
    const b = new THREE.Bone();
    b.name = spec.id;
    const worldPos = new THREE.Vector3(...spec.pos);
    boneWorldRest.set(spec.id, worldPos);

    if (spec.parent === 'root') {
      b.position.copy(worldPos);
      rootBone.add(b);
    } else {
      const parentWorld = boneWorldRest.get(spec.parent)!;
      b.position.copy(worldPos).sub(parentWorld);
      bones.get(spec.parent)!.add(b);
    }
    boneRestPositions.set(spec.id, b.position.clone());
    bones.set(spec.id, b);
    boneIndexMap.set(spec.id, boneArray.length);
    boneArray.push(b);
  }

  rigRoot.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneArray);
  skeleton.calculateInverses();

  // 3. Build interactive 3D Joint Pivot Markers (attached directly to each major THREE.Bone so they move with the skeleton!)
  const pivotMarkersGroup = new THREE.Group();
  const pivotMarkers = new Map<ArticulationBoneId, THREE.Mesh>();
  const pivotGeo = new THREE.SphereGeometry(0.022, 16, 12);
  for (const bId of MAJOR_PIVOT_BONES) {
    const b = bones.get(bId);
    if (!b) continue;
    const mat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.78,
      depthTest: false,
    });
    const dot = new THREE.Mesh(pivotGeo, mat);
    dot.renderOrder = 35;
    dot.userData.articulationBoneId = bId;
    dot.userData.isPivotMarker = true;
    b.add(dot);
    pivotMarkers.set(bId, dot);
  }

  return {
    rootBone,
    skeleton,
    bones,
    boneIndexMap,
    boneRestPositions,
    boneWorldRest,
    pivotMarkersGroup,
    pivotMarkers,
  };
}
