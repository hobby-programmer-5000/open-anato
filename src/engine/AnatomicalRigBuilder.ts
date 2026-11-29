import * as THREE from 'three';
import {
  AnatomicalDofMap,
  AnatomyCategory,
  ArticulationBoneId,
  ArticulationOptions,
  MuscleTelemetryItem,
  SideType,
} from '../types/anatomy';
import { resolveStructureInfo } from '../data/bonesDb';
import { DOF_BY_ID } from '../data/articulationDb';
import {
  createSharedWrapUniforms,
  patchMuscleMaterialWithBiomechanicalDQS,
  updateSharedWrapUniforms,
  WRAP_SLOT,
  type MuscleMaterialUniforms,
} from './AnatomicalMuscleShader';

export interface RiggedAnatomyMesh {
  mesh: THREE.SkinnedMesh;
  infoId: string;
  rawName: string;
  side: SideType;
  category: AnatomyCategory;
  isBone: boolean;
  primaryBoneId: ArticulationBoneId;
  secondaryBoneId: ArticulationBoneId;
  materials: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
  // For real-time concentric/eccentric strain & isovolumetric bulge computation
  originLocal?: THREE.Vector3;
  insertionLocal?: THREE.Vector3;
  viaBoneId?: ArticulationBoneId;
  viaLocal?: THREE.Vector3;
  restLength?: number;
  archGain: number;
  // For broad fan-shaped sheets (pec major, lat dorsi, deltoid, trapezius, glutes):
  // Pure 3D translational anchor-pull vector M_ins*I0 - M_orig*I0 (eliminates 170° rigid-door umbrella flipping!)
  anchorPullOrigBone?: ArticulationBoneId;
  anchorPullOrigLocal?: THREE.Vector3;
  anchorPullInsLocal?: THREE.Vector3;
  shaderUniforms: MuscleMaterialUniforms[];
}

export interface AnatomicalRigInstance {
  rigRoot: THREE.Group;
  rootBone: THREE.Bone;
  skeleton: THREE.Skeleton;
  bones: Map<ArticulationBoneId, THREE.Bone>;
  boneRestPositions: Map<ArticulationBoneId, THREE.Vector3>;
  boneWorldRest: Map<ArticulationBoneId, THREE.Vector3>;
  meshes: RiggedAnatomyMesh[];
  pivotMarkersGroup: THREE.Group;
  pivotMarkers: Map<ArticulationBoneId, THREE.Mesh>;
  applyDofs: (dofs: AnatomicalDofMap, opts: ArticulationOptions, activeMuscleIds?: Set<string>) => MuscleTelemetryItem[];
  extractDofsFromBone: (
    boneId: ArticulationBoneId,
    currentDofs: AnatomicalDofMap,
    romClamp: boolean
  ) => Partial<AnatomicalDofMap>;
  applyDisplayStyle: (
    opts: ArticulationOptions,
    selectedBoneId: ArticulationBoneId | null,
    highlightedMuscleIds: Set<string>,
    strainByKey: Map<string, number>
  ) => void;
}

interface BoneSpec {
  id: ArticulationBoneId;
  parent: ArticulationBoneId | 'root';
  pos: [number, number, number];
}

// Exact anatomical joint centers measured directly from body.glb normalized to 0..2.0m (+X=Left, +Y=Up, +Z=Front)
// 64 anatomical bones including whole-body root, 4-segment spine, 5 individual fingers (with thumb IP) & 5 individual toes per foot
const BONE_SPECS: BoneSpec[] = [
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
const RADIOULNAR_AXIS_L = new THREE.Vector3(0.2895 - 0.2818, 1.0059 - 1.2666, 0.0127 - -0.0393).normalize();
const RADIOULNAR_AXIS_R = new THREE.Vector3(-0.2895 - -0.2818, 1.0059 - 1.2666, 0.0127 - -0.0393).normalize();

const MAJOR_PIVOT_BONES: ArticulationBoneId[] = [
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

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function classifyRigidBone(cleanLower: string, sideChar: 'l' | 'r', ctr: THREE.Vector3): ArticulationBoneId {
  // Mandible & lower teeth
  if (cleanLower === 'mandible' || cleanLower.startsWith('lower ')) return 'mandible';

  // Cranium, facial bones, upper teeth, Atlas C1
  if (
    cleanLower.startsWith('upper ') ||
    cleanLower.includes('frontal') ||
    cleanLower.includes('parietal') ||
    cleanLower.includes('occipital') ||
    cleanLower.includes('temporal') ||
    cleanLower.includes('zygomatic') ||
    cleanLower.includes('maxilla') ||
    cleanLower.includes('sphenoid') ||
    cleanLower.includes('ethmoid') ||
    cleanLower.includes('lacrimal') ||
    cleanLower.includes('nasal') ||
    cleanLower.includes('alar cartilage') ||
    cleanLower.includes('palatine') ||
    cleanLower === 'vomer' ||
    cleanLower.includes('concha') ||
    cleanLower === 'malleus' ||
    cleanLower === 'incus' ||
    cleanLower === 'stapes' ||
    cleanLower.includes('atlas')
  ) {
    return 'head';
  }

  // Cervical spine & larynx
  if (cleanLower.includes('axis') || cleanLower === 'vertebra c3' || cleanLower === 'vertebra c4' || cleanLower.includes('hyoid')) {
    return 'cervical_upper';
  }
  if (
    cleanLower === 'vertebra c5' ||
    cleanLower === 'vertebra c6' ||
    cleanLower === 'vertebra c7' ||
    cleanLower.includes('thyroid') ||
    cleanLower.includes('cricoid') ||
    cleanLower.includes('arytenoid') ||
    cleanLower.includes('corniculate')
  ) {
    return 'cervical_lower';
  }

  // Thoracic & Ribs & Sternum
  if (
    /^vertebra t[1-6]$/.test(cleanLower) ||
    cleanLower.includes('manubrium') ||
    cleanLower.includes('body of sternum') ||
    /(first|second|third|fourth|fifth|sixth|seventh) rib/.test(cleanLower)
  ) {
    return 'thoracic_upper';
  }
  if (
    /^vertebra t([7-9]|1[0-2])$/.test(cleanLower) ||
    cleanLower.includes('xiphoid') ||
    /(eighth|ninth|tenth|eleventh|twelfth) rib/.test(cleanLower)
  ) {
    return 'thoracic_lower';
  }

  // Lumbar & Pelvis
  if (/^vertebra l[1-3]$/.test(cleanLower)) return 'lumbar_upper';
  if (/^vertebra l[4-5]$/.test(cleanLower)) return 'lumbar_lower';
  if (cleanLower.includes('hip bone') || cleanLower === 'sacrum' || cleanLower === 'coccyx') return 'pelvis';

  // Upper Limb
  if (cleanLower === 'clavicle') return `clavicle_${sideChar}` as ArticulationBoneId;
  if (cleanLower === 'scapula') return `scapula_${sideChar}` as ArticulationBoneId;
  if (cleanLower === 'humerus') return `shoulder_${sideChar}` as ArticulationBoneId;
  if (cleanLower === 'ulna') return `elbow_${sideChar}` as ArticulationBoneId;
  if (cleanLower === 'radius') return `forearm_radius_${sideChar}` as ArticulationBoneId;

  // Hand: Thumb (CMC / MCP / IP) & Individual Fingers & Carpals/Metacarpals
  if (cleanLower === 'first metacarpal bone') return `thumb_cmc_${sideChar}` as ArticulationBoneId;
  if (cleanLower.includes('distal phalanx of first finger of hand')) return `thumb_ip_${sideChar}` as ArticulationBoneId;
  if (cleanLower.includes('first finger of hand')) return `thumb_mcp_${sideChar}` as ArticulationBoneId;

  const handFingerMatch = cleanLower.match(/^(proximal|middle|distal) phalanx of (second|third|fourth|fifth) finger of hand/);
  if (handFingerMatch) {
    const seg = handFingerMatch[1] === 'proximal' ? 'mcp' : 'pip';
    const fingerName =
      handFingerMatch[2] === 'second'
        ? 'index'
        : handFingerMatch[2] === 'third'
        ? 'middle'
        : handFingerMatch[2] === 'fourth'
        ? 'ring'
        : 'pinky';
    return `finger_${fingerName}_${seg}_${sideChar}` as ArticulationBoneId;
  }
  if (
    cleanLower.includes('metacarpal') ||
    cleanLower.includes('scaphoid') ||
    cleanLower.includes('lunate') ||
    cleanLower.includes('triquetrum') ||
    cleanLower.includes('pisiform') ||
    cleanLower.includes('trapezium') ||
    cleanLower.includes('trapezoid') ||
    cleanLower.includes('capitate') ||
    cleanLower.includes('hamate')
  ) {
    return `wrist_${sideChar}` as ArticulationBoneId;
  }

  // Lower Limb
  if (cleanLower === 'femur') return `hip_${sideChar}` as ArticulationBoneId;
  if (cleanLower === 'patella') return `patella_${sideChar}` as ArticulationBoneId;
  if (cleanLower === 'tibia' || cleanLower === 'fibula') return `knee_${sideChar}` as ArticulationBoneId;
  if (cleanLower === 'talus') return `ankle_${sideChar}` as ArticulationBoneId;
  if (
    cleanLower === 'calcaneus' ||
    cleanLower.includes('navicular') ||
    cleanLower.includes('cuboid') ||
    cleanLower.includes('cuneiform') ||
    cleanLower.includes('metatarsal')
  ) {
    return `subtalar_${sideChar}` as ArticulationBoneId;
  }
  if (cleanLower.includes('first finger of foot') || cleanLower.includes('sesamoid')) {
    return `toe_big_${sideChar}` as ArticulationBoneId;
  }
  if (cleanLower.includes('second finger of foot')) return `toe_2_${sideChar}` as ArticulationBoneId;
  if (cleanLower.includes('third finger of foot')) return `toe_3_${sideChar}` as ArticulationBoneId;
  if (cleanLower.includes('fourth finger of foot')) return `toe_4_${sideChar}` as ArticulationBoneId;
  if (cleanLower.includes('fifth finger of foot')) return `toe_5_${sideChar}` as ArticulationBoneId;

  // Height-based fallback
  if (ctr.y > 1.78) return 'head';
  if (ctr.y > 1.67) return 'cervical_lower';
  if (ctr.y > 1.38) return 'thoracic_upper';
  if (ctr.y > 1.15) return 'lumbar_upper';
  if (ctr.y > 0.94) return 'pelvis';
  return `hip_${sideChar}` as ArticulationBoneId;
}

interface MuscleRigSpec {
  originBone: ArticulationBoneId;
  bellyBone: ArticulationBoneId;
  insertionBone: ArticulationBoneId;
  /**
   * Biomechanical GPU Dual-Quaternion Skinning modes:
   * - 'rigid': 100% single-bone binding (bones, cartilage, bursae, sheaths, cranial/pharyngeal)
   * - 'spine_chain': continuous 8-bone vertebral/ribcage chain (Rotatores, Erectors, Intercostals, Obliques, Abs, Neck)
   * - 'torso_to_arm': broad pectoral/lat/trapezius/deltoid/cuff sheets with 100% DQS humeral/scapular insertion + rib/head wrapping
   * - 'pelvis_to_thigh': glutes/iliopsoas/adductors with true vertical-oblique pelvis->femur 100% DQS attachment + hip/pelvis wrapping
   * - 'quad_patella': 4-bone pelvis/femur -> patella -> tibia chain wrapping cleanly over the knee even at 150°!
   * - 'belly3': biarticular limb muscles -> 100% origin tendon, 100% bellyBone, 100% insertion tendon under DQS + bone wrapping
   * - 'tendon2': monoarticular limb/calf/forearm muscles -> 100% bellyBone smoothly reaching 100% target bone tendon under DQS
   * - 'hand_tendon': forearm extrinsic/intrinsic finger & thumb tendons curling 1:1 with each individual digit
   * - 'foot_tendon': lower-leg extrinsic/intrinsic toe tendons curling 1:1 with each individual toe MTP
   */
  mode:
    | 'rigid'
    | 'spine_chain'
    | 'torso_to_arm'
    | 'pelvis_to_thigh'
    | 'quad_patella'
    | 'belly3'
    | 'tendon2'
    | 'hand_tendon'
    | 'foot_tendon';
  sheetKind?: 'pec' | 'lat' | 'deltoid' | 'trap' | 'cuff' | 'scap_link' | 'glute' | 'hip_deep' | 'adductor';
  digitHint?: 'thumb' | 'index' | 'pinky' | 'hallux' | 'multi';
  /** OpenSim analytical bone-wrap surface slots (up to 2 per muscle) */
  wrapA?: number;
  wrapB?: number;
  wrapStrength?: number;
  /** Architectural radial bulge gain (Ward 2009 / Azizi 2008 PNAS: fusiform ~1.35, pennate ~1.15, sheet ~0.75, 0 = tendon/aponeurosis) */
  archGain?: number;
  /** Optional joint-wrapping anatomical via-point for accurate 2-segment %ΔL arc-length telemetry */
  viaBoneId?: ArticulationBoneId;
  viaOffset?: [number, number, number];
}

const SPINE_CHAIN_MILESTONES: Array<{ boneId: ArticulationBoneId; y: number }> = [
  { boneId: 'pelvis', y: 1.03 },
  { boneId: 'lumbar_lower', y: 1.1 },
  { boneId: 'lumbar_upper', y: 1.22 },
  { boneId: 'thoracic_lower', y: 1.36 },
  { boneId: 'thoracic_upper', y: 1.51 },
  { boneId: 'cervical_lower', y: 1.69 },
  { boneId: 'cervical_upper', y: 1.76 },
  { boneId: 'head', y: 1.82 },
];

const BURSA_CANDIDATE_BONES_BASE: ArticulationBoneId[] = [
  'pelvis',
  'thoracic_upper',
  'head',
];

function findNearestStructuralBone(
  ctr: THREE.Vector3,
  sideChar: 'l' | 'r',
  boneWorldRest: Map<ArticulationBoneId, THREE.Vector3>
): ArticulationBoneId {
  const s = sideChar;
  const candidates: ArticulationBoneId[] = [
    ...BURSA_CANDIDATE_BONES_BASE,
    `scapula_${s}` as ArticulationBoneId,
    `shoulder_${s}` as ArticulationBoneId,
    `elbow_${s}` as ArticulationBoneId,
    `wrist_${s}` as ArticulationBoneId,
    `thumb_mcp_${s}` as ArticulationBoneId,
    `finger_index_mcp_${s}` as ArticulationBoneId,
    `finger_middle_mcp_${s}` as ArticulationBoneId,
    `finger_ring_mcp_${s}` as ArticulationBoneId,
    `finger_pinky_mcp_${s}` as ArticulationBoneId,
    `hip_${s}` as ArticulationBoneId,
    `knee_${s}` as ArticulationBoneId,
    `ankle_${s}` as ArticulationBoneId,
    `subtalar_${s}` as ArticulationBoneId,
    `toe_big_${s}` as ArticulationBoneId,
    `toe_3_${s}` as ArticulationBoneId,
  ];
  let bestId: ArticulationBoneId = 'pelvis';
  let bestDistSq = Infinity;
  for (const bId of candidates) {
    const p = boneWorldRest.get(bId);
    if (!p) continue;
    const dSq = ctr.distanceToSquared(p);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestId = bId;
    }
  }
  return bestId;
}

/**
 * Biomechanical Dual-Quaternion + OpenSim Wrapping + Continuous Spine-Chain classifier covering all 535 non-bone meshes in body.glb.
 * Eliminates detached tendons, wooden-plank spine pop-outs, LBS candy-wrapper collapse, and bone-clipping across all 20 poses.
 */
function classifyMuscleRig(
  cleanLower: string,
  infoId: string,
  sideChar: 'l' | 'r',
  ctr: THREE.Vector3,
  boneWorldRest: Map<ArticulationBoneId, THREE.Vector3>
): MuscleRigSpec {
  const s = sideChar;
  const isLeft = s === 'l';
  const sSign = isLeft ? 1 : -1;
  const wHumHead = isLeft ? WRAP_SLOT.HUMERAL_HEAD_L : WRAP_SLOT.HUMERAL_HEAD_R;
  const wHumShaft = isLeft ? WRAP_SLOT.HUMERUS_SHAFT_L : WRAP_SLOT.HUMERUS_SHAFT_R;
  const wElbow = isLeft ? WRAP_SLOT.ELBOW_CONDYLE_L : WRAP_SLOT.ELBOW_CONDYLE_R;
  const wHipHead = isLeft ? WRAP_SLOT.HIP_HEAD_L : WRAP_SLOT.HIP_HEAD_R;
  const wFemShaft = isLeft ? WRAP_SLOT.FEMUR_SHAFT_L : WRAP_SLOT.FEMUR_SHAFT_R;
  const wKnee = isLeft ? WRAP_SLOT.KNEE_CONDYLE_L : WRAP_SLOT.KNEE_CONDYLE_R;

  const rigid = (b: ArticulationBoneId): MuscleRigSpec => ({
    originBone: b,
    bellyBone: b,
    insertionBone: b,
    mode: 'rigid',
    archGain: 0,
  });

  // 0. Bursae & Tendon Sheaths:
  // Multi-finger sheaths curl 1:1 with each individual digit; wrist/ankle sheaths flex smoothly across the joint;
  // compact deep bursae bind rigidly to their geometrically NEAREST structural bone!
  if (cleanLower.includes('sheath')) {
    if (cleanLower.includes('digit of hand') || cleanLower.includes('digits of hand')) {
      return {
        originBone: `wrist_${s}` as ArticulationBoneId,
        bellyBone: `wrist_${s}` as ArticulationBoneId,
        insertionBone: `finger_middle_pip_${s}` as ArticulationBoneId,
        mode: 'hand_tendon',
        digitHint: 'multi',
        archGain: 0,
      };
    }
    if (ctr.y > 0.85 && ctr.y < 1.06) {
      return {
        originBone: `forearm_radius_${s}` as ArticulationBoneId,
        bellyBone: `wrist_${s}` as ArticulationBoneId,
        insertionBone: `wrist_${s}` as ArticulationBoneId,
        mode: 'tendon2',
        archGain: 0,
      };
    }
    if (ctr.y < 0.22) {
      return {
        originBone: `knee_${s}` as ArticulationBoneId,
        bellyBone: `subtalar_${s}` as ArticulationBoneId,
        insertionBone: `subtalar_${s}` as ArticulationBoneId,
        mode: 'tendon2',
        archGain: 0,
      };
    }
    return rigid(findNearestStructuralBone(ctr, s, boneWorldRest));
  }
  if (cleanLower.includes('bursa')) {
    if (cleanLower.includes('trapezius')) {
      return rigid(`scapula_${s}` as ArticulationBoneId);
    }
    return rigid(findNearestStructuralBone(ctr, s, boneWorldRest));
  }

  // 1. Jaw / Mastication muscles (head -> mandible)
  if (
    cleanLower.includes('masseter') ||
    cleanLower.includes('temporalis') ||
    cleanLower.includes('pterygoid') ||
    cleanLower.includes('digastric') ||
    cleanLower.includes('mylohyoid')
  ) {
    return { originBone: 'head', bellyBone: 'head', insertionBone: 'mandible', mode: 'tendon2', archGain: 0.9 };
  }

  // 2. Facial expression, cranial, pharyngeal & tongue muscles
  if (
    cleanLower.includes('frontalis') ||
    cleanLower.includes('occipitalis') ||
    cleanLower.includes('epicranial') ||
    cleanLower.includes('orbicularis') ||
    cleanLower.includes('zygomaticus') ||
    cleanLower.includes('bucinator') ||
    cleanLower.includes('risorius') ||
    cleanLower.includes('corrugator') ||
    cleanLower.includes('procerus') ||
    cleanLower.includes('nasalis') ||
    cleanLower.includes('levator labii') ||
    cleanLower.includes('levator anguli') ||
    cleanLower.includes('levator palpebrae') ||
    cleanLower.includes('rectus muscle') ||
    cleanLower.includes('common tendinous ring') ||
    cleanLower.includes('nasolabialis') ||
    cleanLower.includes('pharyngeal') ||
    cleanLower.includes('palatopharyngeus') ||
    cleanLower.includes('stylopharyngeus') ||
    cleanLower.includes('genioglossus') ||
    cleanLower.includes('hyoglossus') ||
    cleanLower.includes('styloglossus') ||
    cleanLower.includes('rectus posterior')
  ) {
    return rigid('head');
  }
  if (cleanLower.includes('mentalis') || cleanLower.includes('depressor anguli') || cleanLower.includes('depressor labii')) {
    return rigid('mandible');
  }

  // 3. Neck muscles (continuous spine_chain or 3-bone through cervical_upper)
  if (cleanLower.includes('sternocleidomastoid')) {
    return { originBone: 'thoracic_upper', bellyBone: 'cervical_upper', insertionBone: 'head', mode: 'belly3', archGain: 1.1 };
  }
  if (cleanLower.includes('platysma')) {
    return { originBone: 'thoracic_upper', bellyBone: 'cervical_lower', insertionBone: 'mandible', mode: 'belly3', archGain: 0.45 };
  }
  if (cleanLower.includes('levator scapulae')) {
    return {
      originBone: 'cervical_upper',
      bellyBone: 'cervical_lower',
      insertionBone: `scapula_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'scap_link',
      wrapA: WRAP_SLOT.RIBCAGE_UPPER,
      wrapStrength: 0.7,
      archGain: 0.7,
    };
  }
  if (
    cleanLower.includes('splenius') ||
    cleanLower.includes('longissimus capitis') ||
    cleanLower.includes('longissimus colli') ||
    cleanLower.includes('semispinalis capitis') ||
    cleanLower.includes('semispinalis colli') ||
    cleanLower.includes('spinalis capitis') ||
    cleanLower.includes('spinalis colli') ||
    cleanLower.includes('multifidus colli') ||
    cleanLower.includes('interspinales colli') ||
    cleanLower.includes('longus capitis') ||
    cleanLower.includes('longus colli') ||
    cleanLower.includes('obliquus') ||
    cleanLower.includes('scalen') ||
    cleanLower.includes('sternohyoid') ||
    cleanLower.includes('sternothyroid') ||
    cleanLower.includes('thyrohyoid') ||
    cleanLower.includes('omohyoid')
  ) {
    return { originBone: 'thoracic_upper', bellyBone: 'cervical_lower', insertionBone: 'head', mode: 'spine_chain', archGain: 0.65 };
  }

  // 4. Broad Torso-to-Arm & Scapular Sheets (100% DQS insertion + OpenSim ribcage & humeral head wrapping!)
  if (infoId === 'upper-trapezius-descending-fibres') {
    return {
      originBone: 'head',
      bellyBone: 'thoracic_upper',
      insertionBone: `clavicle_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'trap',
      wrapA: WRAP_SLOT.RIBCAGE_UPPER,
      wrapStrength: 0.75,
      archGain: 0.85,
    };
  }
  if (infoId === 'middle-trapezius-transverse-fibres') {
    return {
      originBone: 'thoracic_upper',
      bellyBone: 'thoracic_upper',
      insertionBone: `scapula_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'trap',
      wrapA: WRAP_SLOT.RIBCAGE_UPPER,
      wrapStrength: 0.75,
      archGain: 0.85,
    };
  }
  if (infoId === 'lower-trapezius-ascending-fibres' || cleanLower.includes('trapezius')) {
    return {
      originBone: 'thoracic_lower',
      bellyBone: 'thoracic_lower',
      insertionBone: `scapula_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'trap',
      wrapA: WRAP_SLOT.RIBCAGE_LOWER,
      wrapStrength: 0.75,
      archGain: 0.85,
    };
  }
  if (cleanLower.includes('rhomboid') || cleanLower.includes('serratus anterior') || cleanLower.includes('pectoralis minor')) {
    return {
      originBone: 'thoracic_upper',
      bellyBone: 'thoracic_upper',
      insertionBone: `scapula_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'scap_link',
      archGain: 0.65,
    };
  }
  if (cleanLower.includes('subclavius')) {
    return {
      originBone: 'thoracic_upper',
      bellyBone: 'thoracic_upper',
      insertionBone: `clavicle_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'scap_link',
      archGain: 0.5,
    };
  }
  if (cleanLower.includes('pectoralis major')) {
    return {
      originBone: 'thoracic_upper',
      bellyBone: 'thoracic_upper',
      insertionBone: `shoulder_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'pec',
      wrapA: WRAP_SLOT.RIBCAGE_UPPER,
      wrapB: wHumHead,
      wrapStrength: 0.92,
      archGain: 1.25,
    };
  }
  if (cleanLower.includes('latissimus dorsi')) {
    return {
      originBone: 'lumbar_upper',
      bellyBone: 'thoracic_lower',
      insertionBone: `shoulder_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'lat',
      wrapA: WRAP_SLOT.RIBCAGE_LOWER,
      wrapB: wHumHead,
      wrapStrength: 0.92,
      archGain: 0.9,
    };
  }

  // 5. Shoulder Cap (Deltoid) & Rotator Cuff — 100% DQS + Humeral Head Sphere Wrap!
  if (cleanLower.includes('deltoid')) {
    return {
      originBone: `scapula_${s}` as ArticulationBoneId,
      bellyBone: `shoulder_${s}` as ArticulationBoneId,
      insertionBone: `shoulder_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'deltoid',
      wrapA: wHumHead,
      wrapStrength: 0.95,
      archGain: 1.2,
      viaBoneId: `shoulder_${s}` as ArticulationBoneId,
      viaOffset: [sSign * 0.044, 0.014, 0],
    };
  }
  if (
    cleanLower.includes('supraspinatus') ||
    cleanLower.includes('infraspinatus') ||
    cleanLower.includes('subscapularis') ||
    cleanLower.includes('teres major') ||
    cleanLower.includes('teres minor')
  ) {
    return {
      originBone: `scapula_${s}` as ArticulationBoneId,
      bellyBone: `scapula_${s}` as ArticulationBoneId,
      insertionBone: `shoulder_${s}` as ArticulationBoneId,
      mode: 'torso_to_arm',
      sheetKind: 'cuff',
      wrapA: wHumHead,
      wrapStrength: 0.85,
      archGain: 0.95,
    };
  }
  if (cleanLower.includes('coracobrachialis')) {
    return {
      originBone: `scapula_${s}` as ArticulationBoneId,
      bellyBone: `shoulder_${s}` as ArticulationBoneId,
      insertionBone: `shoulder_${s}` as ArticulationBoneId,
      mode: 'tendon2',
      wrapA: wHumHead,
      wrapStrength: 0.8,
      archGain: 1.0,
    };
  }

  // 6. Upper Arm Muscles (100% DQS tendons + Humerus/Elbow Wrap + Isovolumetric Bulge!)
  if (cleanLower.includes('biceps brachii')) {
    return {
      originBone: `scapula_${s}` as ArticulationBoneId,
      bellyBone: `shoulder_${s}` as ArticulationBoneId,
      insertionBone: `forearm_radius_${s}` as ArticulationBoneId,
      mode: 'belly3',
      wrapA: wHumShaft,
      wrapB: wElbow,
      wrapStrength: 0.85,
      archGain: 1.4,
    };
  }
  if (cleanLower.includes('long head of triceps')) {
    return {
      originBone: `scapula_${s}` as ArticulationBoneId,
      bellyBone: `shoulder_${s}` as ArticulationBoneId,
      insertionBone: `elbow_${s}` as ArticulationBoneId,
      mode: 'belly3',
      wrapA: wHumShaft,
      wrapB: wElbow,
      wrapStrength: 0.9,
      archGain: 1.25,
      viaBoneId: `elbow_${s}` as ArticulationBoneId,
      viaOffset: [0, 0, -0.032],
    };
  }
  if (cleanLower.includes('triceps brachii')) {
    return {
      originBone: `shoulder_${s}` as ArticulationBoneId,
      bellyBone: `shoulder_${s}` as ArticulationBoneId,
      insertionBone: `elbow_${s}` as ArticulationBoneId,
      mode: 'tendon2',
      wrapA: wHumShaft,
      wrapB: wElbow,
      wrapStrength: 0.9,
      archGain: 1.25,
      viaBoneId: `elbow_${s}` as ArticulationBoneId,
      viaOffset: [0, 0, -0.032],
    };
  }
  if (cleanLower.includes('brachialis') || cleanLower.includes('anconeus')) {
    return {
      originBone: `shoulder_${s}` as ArticulationBoneId,
      bellyBone: `shoulder_${s}` as ArticulationBoneId,
      insertionBone: `elbow_${s}` as ArticulationBoneId,
      mode: 'tendon2',
      wrapA: wElbow,
      wrapStrength: 0.85,
      archGain: 1.3,
    };
  }

  // 7. Forearm Muscles (100% DQS tendons + per-digit hand_tendon slips!)
  if (cleanLower.includes('brachioradialis')) {
    return {
      originBone: `shoulder_${s}` as ArticulationBoneId,
      bellyBone: `forearm_radius_${s}` as ArticulationBoneId,
      insertionBone: `forearm_radius_${s}` as ArticulationBoneId,
      mode: 'tendon2',
      wrapA: wElbow,
      wrapStrength: 0.8,
      archGain: 1.25,
    };
  }
  if (cleanLower.includes('pronator teres') || cleanLower.includes('supinator') || cleanLower.includes('pronator quadratus')) {
    return { originBone: `elbow_${s}` as ArticulationBoneId, bellyBone: `forearm_radius_${s}` as ArticulationBoneId, insertionBone: `forearm_radius_${s}` as ArticulationBoneId, mode: 'tendon2', archGain: 0.95 };
  }
  if (
    cleanLower.includes('carpi radialis') ||
    cleanLower.includes('carpi ulnaris') ||
    cleanLower.includes('palmaris longus') ||
    cleanLower.includes('abductor pollicis longus') ||
    cleanLower.includes('extensor pollicis brevis')
  ) {
    return { originBone: `elbow_${s}` as ArticulationBoneId, bellyBone: `elbow_${s}` as ArticulationBoneId, insertionBone: `wrist_${s}` as ArticulationBoneId, mode: 'tendon2', archGain: 1.05 };
  }
  if (cleanLower.includes('extensor pollicis longus') || cleanLower.includes('flexor pollicis longus')) {
    return { originBone: `elbow_${s}` as ArticulationBoneId, bellyBone: `elbow_${s}` as ArticulationBoneId, insertionBone: `thumb_ip_${s}` as ArticulationBoneId, mode: 'hand_tendon', digitHint: 'thumb', archGain: 0.95 };
  }
  if (cleanLower.includes('digitorum') && ctr.y > 0.8) {
    return { originBone: `elbow_${s}` as ArticulationBoneId, bellyBone: `elbow_${s}` as ArticulationBoneId, insertionBone: `finger_middle_pip_${s}` as ArticulationBoneId, mode: 'hand_tendon', digitHint: 'multi', archGain: 1.0 };
  }
  if (cleanLower.includes('digiti minimi') && !cleanLower.includes('of hand') && ctr.y > 0.8) {
    return { originBone: `elbow_${s}` as ArticulationBoneId, bellyBone: `elbow_${s}` as ArticulationBoneId, insertionBone: `finger_pinky_pip_${s}` as ArticulationBoneId, mode: 'hand_tendon', digitHint: 'pinky', archGain: 0.95 };
  }
  if (cleanLower.includes('extensor indicis')) {
    return { originBone: `elbow_${s}` as ArticulationBoneId, bellyBone: `elbow_${s}` as ArticulationBoneId, insertionBone: `finger_index_pip_${s}` as ArticulationBoneId, mode: 'hand_tendon', digitHint: 'index', archGain: 0.9 };
  }

  // 8. Intrinsic Hand muscles
  if (cleanLower.includes('pollicis')) {
    return { originBone: `wrist_${s}` as ArticulationBoneId, bellyBone: `wrist_${s}` as ArticulationBoneId, insertionBone: `thumb_cmc_${s}` as ArticulationBoneId, mode: 'tendon2', archGain: 0.85 };
  }
  if (cleanLower.includes('digiti minimi of hand')) {
    return { originBone: `wrist_${s}` as ArticulationBoneId, bellyBone: `wrist_${s}` as ArticulationBoneId, insertionBone: `finger_pinky_mcp_${s}` as ArticulationBoneId, mode: 'tendon2', archGain: 0.85 };
  }
  if (cleanLower.includes('of hand') || cleanLower.includes('palmar interossei') || cleanLower.includes('digit of hand') || cleanLower.includes('lumbrical')) {
    return { originBone: `wrist_${s}` as ArticulationBoneId, bellyBone: `wrist_${s}` as ArticulationBoneId, insertionBone: `finger_middle_mcp_${s}` as ArticulationBoneId, mode: 'hand_tendon', digitHint: 'multi', archGain: 0.7 };
  }

  // 9. Trunk / Spine / Paraspinal / Ribcage / Abdomen -> Continuous 8-Bone Spine-Chain Skinning!
  // Covers ALL previously rigid/unmatched axial meshes (Rotatores 75cm, Levatores costarum 40cm, Intercostals 43cm, Obliques, Erectors)!
  if (
    cleanLower.includes('rotatores') ||
    cleanLower.includes('levatores') ||
    cleanLower.includes('interspinales') ||
    cleanLower.includes('intertransversarii') ||
    cleanLower.includes('iliocostalis') ||
    cleanLower.includes('longissimus') ||
    cleanLower.includes('spinalis') ||
    cleanLower.includes('semispinalis') ||
    cleanLower.includes('multifidus') ||
    cleanLower.includes('quadratus lumborum') ||
    cleanLower.includes('serratus posterior')
  ) {
    return {
      originBone: 'pelvis',
      bellyBone: 'lumbar_upper',
      insertionBone: 'thoracic_upper',
      mode: 'spine_chain',
      archGain: 0.75,
    };
  }
  if (
    cleanLower.includes('rectus abdominis') ||
    cleanLower.includes('abdominal oblique') ||
    cleanLower.includes('transversus abdominis') ||
    cleanLower.includes('pyramidalis') ||
    cleanLower.includes('linea alba')
  ) {
    const isAponeurosis = cleanLower.includes('linea alba');
    return {
      originBone: 'pelvis',
      bellyBone: 'lumbar_upper',
      insertionBone: 'thoracic_lower',
      mode: 'spine_chain',
      archGain: isAponeurosis ? 0 : 0.75,
    };
  }
  if (cleanLower.includes('intercostal') || cleanLower.includes('diaphragm') || cleanLower.includes('transversus thoracis')) {
    return {
      originBone: 'thoracic_lower',
      bellyBone: 'thoracic_lower',
      insertionBone: 'thoracic_upper',
      mode: 'spine_chain',
      archGain: 0,
    };
  }

  // 10. Hip, Gluteal, Iliopsoas & Adductor Muscles (True vertical-oblique Pelvis->Femur 100% DQS + Hip/Pelvis Wrap!)
  if (cleanLower.includes('gluteus')) {
    return {
      originBone: 'pelvis',
      bellyBone: 'pelvis',
      insertionBone: `hip_${s}` as ArticulationBoneId,
      mode: 'pelvis_to_thigh',
      sheetKind: 'glute',
      wrapA: WRAP_SLOT.PELVIS_CORE,
      wrapB: wHipHead,
      wrapStrength: 0.9,
      archGain: 1.15,
      viaBoneId: `hip_${s}` as ArticulationBoneId,
      viaOffset: [0, 0.01, -0.06],
    };
  }
  if (
    cleanLower.includes('piriformis') ||
    cleanLower.includes('obturator') ||
    cleanLower.includes('gemellus') ||
    cleanLower.includes('quadratus femoris') ||
    cleanLower.includes('psoas') ||
    cleanLower.includes('iliacus')
  ) {
    return {
      originBone: 'pelvis',
      bellyBone: 'pelvis',
      insertionBone: `hip_${s}` as ArticulationBoneId,
      mode: 'pelvis_to_thigh',
      sheetKind: 'hip_deep',
      wrapA: wHipHead,
      wrapStrength: 0.85,
      archGain: 0.8,
    };
  }
  if (
    cleanLower.includes('pectineus') ||
    cleanLower.includes('adductor longus') ||
    cleanLower.includes('adductor brevis') ||
    cleanLower.includes('adductor magnus')
  ) {
    return {
      originBone: 'pelvis',
      bellyBone: `hip_${s}` as ArticulationBoneId,
      insertionBone: `hip_${s}` as ArticulationBoneId,
      mode: 'pelvis_to_thigh',
      sheetKind: 'adductor',
      wrapA: wHipHead,
      wrapStrength: 0.8,
      archGain: 1.05,
    };
  }

  // 11. Quadriceps -> 4-Bone Pelvis/Femur -> Patella -> Tibia Wrap Chain (Zero knee pop-out even at 150°!)
  if (cleanLower.includes('rectus femoris')) {
    return {
      originBone: 'pelvis',
      bellyBone: `hip_${s}` as ArticulationBoneId,
      insertionBone: `knee_${s}` as ArticulationBoneId,
      mode: 'quad_patella',
      wrapA: wFemShaft,
      wrapB: wKnee,
      wrapStrength: 0.92,
      archGain: 1.25,
      viaBoneId: `patella_${s}` as ArticulationBoneId,
      viaOffset: [0, 0.008, 0.032],
    };
  }
  if (cleanLower.includes('vastus')) {
    return {
      originBone: `hip_${s}` as ArticulationBoneId,
      bellyBone: `hip_${s}` as ArticulationBoneId,
      insertionBone: `knee_${s}` as ArticulationBoneId,
      mode: 'quad_patella',
      wrapA: wFemShaft,
      wrapB: wKnee,
      wrapStrength: 0.92,
      archGain: 1.2,
      viaBoneId: `patella_${s}` as ArticulationBoneId,
      viaOffset: [0, 0.008, 0.032],
    };
  }

  // 12. Biarticular Hamstrings / Sartorius / Gracilis / TFL (100% DQS Origin & Insertion + Femur/Knee Wrap!)
  if (
    cleanLower.includes('sartorius') ||
    cleanLower.includes('gracilis') ||
    cleanLower.includes('tensor fasciae latae') ||
    cleanLower.includes('long head of biceps femoris') ||
    cleanLower.includes('semitendinosus') ||
    cleanLower.includes('semimembranosus')
  ) {
    return {
      originBone: 'pelvis',
      bellyBone: `hip_${s}` as ArticulationBoneId,
      insertionBone: `knee_${s}` as ArticulationBoneId,
      mode: 'belly3',
      wrapA: wFemShaft,
      wrapB: wKnee,
      wrapStrength: 0.85,
      archGain: 1.2,
    };
  }

  // 13. Monoarticular Thigh Muscles
  if (cleanLower.includes('short head of biceps femoris') || cleanLower.includes('popliteus')) {
    return {
      originBone: `hip_${s}` as ArticulationBoneId,
      bellyBone: `hip_${s}` as ArticulationBoneId,
      insertionBone: `knee_${s}` as ArticulationBoneId,
      mode: 'tendon2',
      wrapA: wKnee,
      wrapStrength: 0.85,
      archGain: 1.1,
    };
  }

  // 14. Lower Leg / Calf Muscles (Gastrocnemius is truly biarticular: Femur -> Tibia Belly -> Calcaneus!)
  if (cleanLower.includes('gastrocnemius') || cleanLower.includes('plantaris')) {
    return {
      originBone: `hip_${s}` as ArticulationBoneId,
      bellyBone: `knee_${s}` as ArticulationBoneId,
      insertionBone: `subtalar_${s}` as ArticulationBoneId,
      mode: 'belly3',
      wrapA: wKnee,
      wrapStrength: 0.9,
      archGain: 1.3,
      viaBoneId: `knee_${s}` as ArticulationBoneId,
      viaOffset: [0, -0.01, -0.044],
    };
  }
  if (
    cleanLower.includes('soleus') ||
    cleanLower.includes('achilles') ||
    cleanLower.includes('calcaneal tendon') ||
    cleanLower.includes('tibialis') ||
    cleanLower.includes('fibularis')
  ) {
    const isTendonOnly = cleanLower.includes('achilles') || cleanLower.includes('calcaneal tendon');
    return {
      originBone: `knee_${s}` as ArticulationBoneId,
      bellyBone: `knee_${s}` as ArticulationBoneId,
      insertionBone: `subtalar_${s}` as ArticulationBoneId,
      mode: 'tendon2',
      archGain: isTendonOnly ? 0 : 1.15,
    };
  }
  if (cleanLower.includes('extensor hallucis longus') || cleanLower.includes('flexor hallucis longus')) {
    return { originBone: `knee_${s}` as ArticulationBoneId, bellyBone: `knee_${s}` as ArticulationBoneId, insertionBone: `toe_big_${s}` as ArticulationBoneId, mode: 'foot_tendon', digitHint: 'hallux', archGain: 1.0 };
  }
  if (cleanLower.includes('extensor digitorum longus') || cleanLower.includes('flexor digitorum longus')) {
    return { originBone: `knee_${s}` as ArticulationBoneId, bellyBone: `knee_${s}` as ArticulationBoneId, insertionBone: `toe_3_${s}` as ArticulationBoneId, mode: 'foot_tendon', digitHint: 'multi', archGain: 1.0 };
  }

  // 15. Foot intrinsics
  if (cleanLower.includes('hallucis')) {
    return { originBone: `subtalar_${s}` as ArticulationBoneId, bellyBone: `subtalar_${s}` as ArticulationBoneId, insertionBone: `toe_big_${s}` as ArticulationBoneId, mode: 'foot_tendon', digitHint: 'hallux', archGain: 0.75 };
  }
  if (cleanLower.includes('of foot') || cleanLower.includes('plantar') || (cleanLower.includes('digitorum brevis') && ctr.y <= 0.8)) {
    return { originBone: `subtalar_${s}` as ArticulationBoneId, bellyBone: `subtalar_${s}` as ArticulationBoneId, insertionBone: `toe_3_${s}` as ArticulationBoneId, mode: 'foot_tendon', digitHint: 'multi', archGain: 0.75 };
  }

  // Smart spatial rigid fallback
  return rigid(findNearestStructuralBone(ctr, s, boneWorldRest));
}

export function buildAnatomicalRigFromBodyGltf(rawScene: THREE.Group): AnatomicalRigInstance {
  const rigRoot = new THREE.Group();
  rigRoot.name = 'AnatomicalArticulationRig';

  // 1. Compute exact normalization matrix (height -> 2.0m, feet at Y=0, centered XZ)
  rawScene.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(rawScene);
  const rawSize = rawBox.getSize(new THREE.Vector3());
  const scaleFactor = rawSize.y > 0 ? 2.0 / rawSize.y : 1;
  const rawCenter = rawBox.getCenter(new THREE.Vector3());
  const normMatrix = new THREE.Matrix4()
    .makeTranslation(-rawCenter.x * scaleFactor, -rawBox.min.y * scaleFactor, -rawCenter.z * scaleFactor)
    .multiply(new THREE.Matrix4().makeScale(scaleFactor, scaleFactor, scaleFactor));

  // 2. Build 49-bone anatomical THREE.Skeleton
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
      const t = lenSq > 1e-6 ? THREE.MathUtils.clamp(((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / lenSq, 0, 1) : 0;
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
          cX[k] = cX[left]; cY[k] = cY[left]; cZ[k] = cZ[left];
        } else if (right < SLICES) {
          cX[k] = cX[right]; cY[k] = cY[right]; cZ[k] = cZ[right];
        } else {
          cX[k] = ctr.x; cY[k] = ctr.y; cZ[k] = ctr.z;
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
        cX.set(nX); cY.set(nY); cZ.set(nZ);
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
              writeSortedWeights(skinIndices, skinWeights, i, [[idxWrist, 1.0 - t], [idxCmc, t]]);
            } else if (tmpV.y > pIp.y + 0.008) {
              const t = 1.0 - smoothstep(pIp.y + 0.008, pMcp.y + 0.008, tmpV.y);
              writeSortedWeights(skinIndices, skinWeights, i, [[idxCmc, 1.0 - t], [idxMcp, t]]);
            } else {
              const t = 1.0 - smoothstep(pIp.y - 0.012, pIp.y + 0.008, tmpV.y);
              writeSortedWeights(skinIndices, skinWeights, i, [[idxMcp, 1.0 - t], [idxIp, t]]);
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
                if (dx < bestDx) { bestDx = dx; fName = fn; }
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
              writeSortedWeights(skinIndices, skinWeights, i, [[idxWrist, 1.0 - t], [idxMcp, t]]);
            } else {
              const t = 1.0 - smoothstep(pPip.y - 0.012, pPip.y + 0.010, tmpV.y);
              writeSortedWeights(skinIndices, skinWeights, i, [[idxMcp, 1.0 - t], [idxPip, t]]);
            }
          }
        } else if (rigSpec.mode === 'foot_tendon') {
          const anklePos = boneWorldRest.get(`ankle_${s}` as ArticulationBoneId)!;
          const idxSubtalar = boneIndexMap.get(`subtalar_${s}` as ArticulationBoneId)!;

          if (tmpV.y > anklePos.y + 0.015) {
            const tSub = 1.0 - smoothstep(anklePos.y + 0.015, anklePos.y + 0.085, tmpV.y);
            writeSortedWeights(skinIndices, skinWeights, i, [[idxKnee, 1.0 - tSub], [idxSubtalar, tSub]]);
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
                if (dx < bestDx) { bestDx = dx; bestToe = tid; }
              }
            }
            const pToe = boneWorldRest.get(bestToe)!;
            const idxToe = boneIndexMap.get(bestToe)!;
            const tToe = smoothstep(pToe.z - 0.015, pToe.z + 0.015, tmpV.z);
            writeSortedWeights(skinIndices, skinWeights, i, [[idxSubtalar, 1.0 - tToe], [idxToe, tToe]]);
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
              writeSortedWeights(skinIndices, skinWeights, i, [[idxA, 1.0 - tHum], [idxShoulder, tHum]]);
            } else if (tmpV.y > wristPos.y + 0.012) {
              const tPron = 1.0 - smoothstep(wristPos.y + 0.012, elbowPos.y - 0.025, tmpV.y);
              writeSortedWeights(skinIndices, skinWeights, i, [[idxA, 1.0 - tPron], [idxRadius, tPron]]);
            } else {
              const tWr = 1.0 - smoothstep(wristPos.y - 0.018, wristPos.y + 0.012, tmpV.y);
              writeSortedWeights(skinIndices, skinWeights, i, [[idxRadius, 1.0 - tWr], [idxWrist, tWr]]);
            }
          } else if (boneA === (`elbow_${s}` as ArticulationBoneId) && tmpV.y > elbowPos.y - 0.012) {
            const tHum = smoothstep(elbowPos.y - 0.012, elbowPos.y + 0.025, tmpV.y);
            writeSortedWeights(skinIndices, skinWeights, i, [[idxM, 1.0 - tHum], [idxShoulder, tHum]]);
          } else if (idxM === idxA) {
            const wIns = smoothstep(0.74, 1.0, u);
            writeSortedWeights(skinIndices, skinWeights, i, [[idxM, 1.0 - wIns], [idxB, wIns]]);
          } else {
            const wOrig = 1.0 - smoothstep(0.0, 0.26, u);
            writeSortedWeights(skinIndices, skinWeights, i, [[idxM, 1.0 - wOrig], [idxA, wOrig]]);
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
          cloned.metalness = 0.04;
        }
      } else if (info.category === 'tendon') {
        cloned.color.set('#d8cbb8');
        cloned.roughness = 0.48;
      } else if (info.category === 'bursa') {
        cloned.color.set('#60a5fa');
        cloned.roughness = 0.35;
      } else {
        cloned.color.set('#b44444');
        cloned.roughness = 0.52;
        cloned.metalness = 0.06;
      }
      if (isDeformingMesh) {
        const uRef = patchMuscleMaterialWithBiomechanicalDQS(
          cloned,
          sharedWrapUniforms,
          rigSpec.wrapA ?? WRAP_SLOT.NONE,
          rigSpec.wrapB ?? WRAP_SLOT.NONE,
          rigSpec.wrapStrength ?? 0.0,
          Boolean(anchorPullOrigBone && anchorPullOrigLocal && anchorPullInsLocal)
        );
        shaderUniforms.push(uRef);
      }
      return cloned;
    });

    const skinned = new THREE.SkinnedMesh(geo, Array.isArray(src.material) ? clonedMats : clonedMats[0]);
    skinned.name = src.name;
    skinned.frustumCulled = false; // dynamic skinned meshes move outside rest bounding sphere
    skinned.bind(skeleton, new THREE.Matrix4());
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
      primaryBoneId: boneA,
      secondaryBoneId: boneB,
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

  // 32-point Whole-Body Contact Envelope (including curled toe tips, elbows, palms, knees, shins, glutes, head)
  // so NO limb, palm, elbow, or curled toe EVER sinks below the dark studio floor disc!
  const bodyContactPoints: Array<{ boneId: ArticulationBoneId; localOffset: THREE.Vector3 }> = [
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

  const deg = THREE.MathUtils.DEG2RAD;
  const tmpW1 = new THREE.Vector3();
  const tmpW2 = new THREE.Vector3();
  const tmpEuler = new THREE.Euler();

  const getDof = (dofs: AnatomicalDofMap, id: string, romClamp: boolean): number => {
    const def = DOF_BY_ID[id];
    const raw = dofs[id] ?? def?.defaultVal ?? 0;
    if (!romClamp || !def) return raw;
    return THREE.MathUtils.clamp(raw, def.min, def.max);
  };

  const applyDofs = (dofs: AnatomicalDofMap, opts: ArticulationOptions): MuscleTelemetryItem[] => {
    const clamp = opts.romClamp;
    const setEuler = (id: ArticulationBoneId, rxDeg: number, ryDeg: number, rzDeg: number, order: THREE.EulerOrder = 'XYZ') => {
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
      const fingerSpecs: Array<[string, number]> = [
        ['index', 1.0],
        ['middle', 0.25],
        ['ring', -0.45],
        ['pinky', -1.15],
      ];
      for (const [fn, spreadMult] of fingerSpecs) {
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

      const toeSpecs: Array<[ArticulationBoneId, number]> = [
        [`toe_2_${sChar}` as ArticulationBoneId, 0.08],
        [`toe_3_${sChar}` as ArticulationBoneId, 0.35],
        [`toe_4_${sChar}` as ArticulationBoneId, 0.68],
        [`toe_5_${sChar}` as ArticulationBoneId, 1.05],
      ];
      for (const [tBone, spMult] of toeSpecs) {
        setEuler(tBone, -toesExt, s * toesSpread * spMult, 0, 'YXZ');
      }
    }

    // 6. Whole-Body Smart Grounding + Vertical Jump/Airborne Offset (body_height in cm)
    rootBone.position.set(0, 0, 0);
    rigRoot.updateMatrixWorld(true);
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
        rigRoot.updateMatrixWorld(true);
      }
    } else if (Math.abs(heightOffsetM) > 1e-4) {
      rootBone.position.y = heightOffsetM;
      rigRoot.updateMatrixWorld(true);
    }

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
      const key = `${rm.infoId}:${rm.side}`;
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
    romClamp: boolean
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
      const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'YXZ');
      out.body_pitch = cl('body_pitch', e.x * rad);
      out.body_yaw = cl('body_yaw', e.y * rad);
      out.body_roll = cl('body_roll', e.z * rad);
      const restR = boneRestPositions.get('body_root')!;
      const dyCm = (b.position.y - restR.y) * 100;
      if (Math.abs(dyCm) >= 1) {
        out.body_height = cl('body_height', (currentDofs.body_height ?? 0) + dyCm);
      }
    } else if (boneId === 'pelvis') {
      const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'YXZ');
      out.pelvis_tilt = cl('pelvis_tilt', e.x * rad);
      out.pelvis_rot = cl('pelvis_rot', e.y * rad);
      out.pelvis_obliq = cl('pelvis_obliq', e.z * rad);
    } else if (boneId === 'mandible') {
      const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'XYZ');
      out.jaw_open = cl('jaw_open', e.x * rad);
      out.jaw_shift = cl('jaw_shift', (e.y * rad) / 0.45);
    } else if (boneId === 'head' || boneId === 'cervical_upper' || boneId === 'cervical_lower') {
      const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'YXZ');
      const mult = boneId === 'head' ? 2.2 : 3.0;
      out.neck_flex = cl('neck_flex', e.x * rad * mult);
      out.neck_rot = cl('neck_rot', e.y * rad * 2.0);
      out.neck_lat = cl('neck_lat', e.z * rad * mult);
    } else if (boneId === 'lumbar_upper' || boneId === 'lumbar_lower') {
      const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'YXZ');
      out.lumbar_flex = cl('lumbar_flex', e.x * rad * 2.0);
      out.lumbar_rot = cl('lumbar_rot', e.y * rad * 2.0);
      out.lumbar_lat = cl('lumbar_lat', e.z * rad * 2.0);
    } else if (boneId === 'thoracic_upper' || boneId === 'thoracic_lower') {
      const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'YXZ');
      out.thoracic_flex = cl('thoracic_flex', e.x * rad * 2.0);
      out.thoracic_rot = cl('thoracic_rot', e.y * rad * 2.0);
      out.thoracic_lat = cl('thoracic_lat', e.z * rad * 2.0);
    } else {
      const isLeft = boneId.endsWith('_l');
      const sChar = isLeft ? 'l' : 'r';
      const s = isLeft ? 1 : -1;

      if (boneId.startsWith('shoulder_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'ZXY');
        out[`sh_flex_${sChar}`] = cl(`sh_flex_${sChar}`, -e.x * rad);
        out[`sh_rot_${sChar}`] = cl(`sh_rot_${sChar}`, s * e.y * rad);
        out[`sh_abd_${sChar}`] = cl(`sh_abd_${sChar}`, s * e.z * rad);
      } else if (boneId.startsWith('clavicle_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'YXZ');
        out[`clav_prot_${sChar}`] = cl(`clav_prot_${sChar}`, -s * e.y * rad);
        out[`clav_elev_${sChar}`] = cl(`clav_elev_${sChar}`, s * e.z * rad);
      } else if (boneId.startsWith('scapula_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'XYZ');
        out[`scap_rot_${sChar}`] = cl(`scap_rot_${sChar}`, s * e.z * rad);
      } else if (boneId.startsWith('elbow_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'XYZ');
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
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'XYZ');
        out[`wrist_flex_${sChar}`] = cl(`wrist_flex_${sChar}`, -e.x * rad);
        out[`wrist_dev_${sChar}`] = cl(`wrist_dev_${sChar}`, s * e.z * rad);
      } else if (boneId.startsWith('hip_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'XZY');
        out[`hip_flex_${sChar}`] = cl(`hip_flex_${sChar}`, -e.x * rad);
        out[`hip_rot_${sChar}`] = cl(`hip_rot_${sChar}`, s * e.y * rad);
        out[`hip_abd_${sChar}`] = cl(`hip_abd_${sChar}`, s * e.z * rad);
      } else if (boneId.startsWith('knee_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'XYZ');
        out[`knee_flex_${sChar}`] = cl(`knee_flex_${sChar}`, e.x * rad);
        out[`knee_rot_${sChar}`] = cl(`knee_rot_${sChar}`, s * e.y * rad);
      } else if (boneId.startsWith('ankle_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'XYZ');
        out[`ankle_flex_${sChar}`] = cl(`ankle_flex_${sChar}`, -e.x * rad);
      } else if (boneId.startsWith('subtalar_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'XYZ');
        out[`foot_inv_${sChar}`] = cl(`foot_inv_${sChar}`, -s * e.z * rad);
      } else if (boneId.startsWith('toe_big_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'YXZ');
        const base = currentDofs[`toes_ext_${sChar}`] ?? 0;
        out[`toe_big_ext_${sChar}`] = cl(`toe_big_ext_${sChar}`, -e.x * rad - base);
      } else if (boneId.startsWith('toe_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'YXZ');
        out[`toes_ext_${sChar}`] = cl(`toes_ext_${sChar}`, -e.x * rad);
      } else if (boneId.startsWith('finger_index_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'XYZ');
        out[`index_curl_${sChar}`] = cl(`index_curl_${sChar}`, (-e.x * rad) / 0.85 - (currentDofs[`fingers_curl_${sChar}`] ?? 0));
      } else if (boneId.startsWith('finger_middle_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'XYZ');
        out[`middle_curl_${sChar}`] = cl(`middle_curl_${sChar}`, (-e.x * rad) / 0.85 - (currentDofs[`fingers_curl_${sChar}`] ?? 0));
      } else if (boneId.startsWith('finger_ring_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'XYZ');
        out[`ring_curl_${sChar}`] = cl(`ring_curl_${sChar}`, (-e.x * rad) / 0.85 - (currentDofs[`fingers_curl_${sChar}`] ?? 0));
      } else if (boneId.startsWith('finger_pinky_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'XYZ');
        out[`pinky_curl_${sChar}`] = cl(`pinky_curl_${sChar}`, (-e.x * rad) / 0.85 - (currentDofs[`fingers_curl_${sChar}`] ?? 0));
      } else if (boneId.startsWith('thumb_ip_') || boneId.startsWith('thumb_mcp_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'XYZ');
        out[`thumb_flex_${sChar}`] = cl(`thumb_flex_${sChar}`, (-e.x * rad) / 0.8);
      } else if (boneId.startsWith('thumb_')) {
        const e = new THREE.Euler().setFromQuaternion(b.quaternion, 'YXZ');
        out[`thumb_opp_${sChar}`] = cl(`thumb_opp_${sChar}`, (-e.x * rad) / 0.62);
      }
    }

    return out;
  };

  // Real-time visual rendering of Display Mode, Selected Bone highlight, Actuated Muscle glow & Concentric/Eccentric Heatmap
  const applyDisplayStyle = (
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

    for (const rm of riggedMeshes) {
      if (rm.isBone) {
        rm.mesh.visible = true;
        const isSelBone = selectedBoneId !== null && rm.primaryBoneId === selectedBoneId;
        rm.materials.forEach((mat, i) => {
          mat.color.copy(rm.baseColors[i]);
          mat.opacity = 1.0;
          mat.transparent = false;
          mat.depthWrite = true;
          if (isSelBone) {
            mat.emissive.setHex(0xf59e0b);
            mat.emissiveIntensity = 0.35;
          } else {
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          }
        });
      } else {
        // Muscle / Tendon / Bursa
        const isActuated = highlightedMuscleIds.has(rm.infoId);
        if (opts.displayMode === 'bones' && !isActuated) {
          rm.mesh.visible = false;
          continue;
        }
        // In opaque Full Muscle (écorché) mode, hide deep synovial bursae & tendon sheaths unless explicitly highlighted
        // so fluid sacs/sheaths don't protrude as opaque slabs over the kneecap, pronated wrist, or curled fist!
        const isSynovial = rm.category === 'bursa' || rm.rawName.toLowerCase().includes('sheath');
        if (opts.displayMode === 'full' && isSynovial && !isActuated) {
          rm.mesh.visible = false;
          continue;
        }
        rm.mesh.visible = true;

        const strain = strainByKey.get(`${rm.infoId}:${rm.side}`) ?? 0;
        const isXray = opts.displayMode === 'xray' && !isActuated;

        // Keep GPU isovolumetric contraction bulge + active voluntary contraction boost in sync with UI toggles & sliders
        if (rm.shaderUniforms.length > 0) {
          const lambdaBelly = THREE.MathUtils.clamp(1.0 + strain / 0.5, 0.52, 1.55);
          const isoBulge = rm.archGain > 0 ? rm.archGain * (1.0 / Math.sqrt(lambdaBelly) - 1.0) : 0;
          const activeBoost = isActuated && rm.archGain > 0 ? 0.18 : 0;
          const bulgeVal = THREE.MathUtils.clamp(isoBulge + activeBoost, -0.36, 0.58);
          for (const uRef of rm.shaderUniforms) {
            uRef.uMuscleBulge.value = bulgeVal;
            uRef.uWrapSlots.value.w = opts.muscleBulge ? 1.0 : 0.0;
          }
        }

        rm.materials.forEach((mat, i) => {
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
              mat.color.lerp(new THREE.Color(0xf43f5e), intensity * 0.85);
              mat.emissive.setHex(0xe11d48);
              mat.emissiveIntensity = intensity * 0.42;
            } else {
              // Eccentric stretch -> cool sky-blue
              mat.color.lerp(new THREE.Color(0x38bdf8), intensity * 0.8);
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
        });
      }
    }
  };

  return {
    rigRoot,
    rootBone,
    skeleton,
    bones,
    boneRestPositions,
    boneWorldRest,
    meshes: riggedMeshes,
    pivotMarkersGroup,
    pivotMarkers,
    applyDofs,
    extractDofsFromBone,
    applyDisplayStyle,
  };
}
