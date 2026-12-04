import * as THREE from 'three';
import type {
  AnatomicalDofMap,
  AnatomyCategory,
  ArticulationBoneId,
  ArticulationOptions,
  MuscleTelemetryItem,
  SideType,
} from '../../types/anatomy';
import type { MuscleMaterialUniforms, SharedWrapUniforms } from '../AnatomicalMuscleShader';

export interface RiggedAnatomyMesh {
  mesh: THREE.SkinnedMesh;
  infoId: string;
  rawName: string;
  side: SideType;
  category: AnatomyCategory;
  isBone: boolean;
  isSynovial: boolean;
  telemetryKey: string;
  primaryBoneId: ArticulationBoneId;
  primaryBoneIndex: number;
  secondaryBoneId: ArticulationBoneId;
  restBoundingSphere?: THREE.Sphere;
  materials: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
  // For real-time concentric/eccentric strain & isovolumetric bulge computation
  originLocal?: THREE.Vector3;
  insertionLocal?: THREE.Vector3;
  viaBoneId?: ArticulationBoneId;
  viaLocal?: THREE.Vector3;
  restLength?: number;
  lastStrain?: number;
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
    romClamp: boolean,
    autoScapularRhythm?: boolean,
    dragStartBodyHeight?: number
  ) => Partial<AnatomicalDofMap>;
  syncBoneBoundingSpheres: () => void;
  applyDisplayStyle: (
    opts: ArticulationOptions,
    selectedBoneId: ArticulationBoneId | null,
    highlightedMuscleIds: Set<string>,
    strainByKey: Map<string, number>
  ) => void;
}

export interface BoneSpec {
  id: ArticulationBoneId;
  parent: ArticulationBoneId | 'root';
  pos: [number, number, number];
}

export type MuscleRigMode =
  | 'rigid'
  | 'spine_chain'
  | 'torso_to_arm'
  | 'pelvis_to_thigh'
  | 'quad_patella'
  | 'belly3'
  | 'tendon2'
  | 'hand_tendon'
  | 'foot_tendon';

export type MuscleSheetKind =
  | 'pec'
  | 'lat'
  | 'deltoid'
  | 'trap'
  | 'cuff'
  | 'scap_link'
  | 'glute'
  | 'hip_deep'
  | 'adductor';

export type MuscleDigitHint = 'thumb' | 'index' | 'pinky' | 'hallux' | 'multi';

export interface MuscleRigSpec {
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
  mode: MuscleRigMode;
  sheetKind?: MuscleSheetKind;
  digitHint?: MuscleDigitHint;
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

export interface SpineChainMilestone {
  boneId: ArticulationBoneId;
  y: number;
}

export interface BodyContactPoint {
  boneId: ArticulationBoneId;
  localOffset: THREE.Vector3;
}

export interface AnatomicalSkeletonBundle {
  rootBone: THREE.Bone;
  skeleton: THREE.Skeleton;
  bones: Map<ArticulationBoneId, THREE.Bone>;
  boneIndexMap: Map<ArticulationBoneId, number>;
  boneRestPositions: Map<ArticulationBoneId, THREE.Vector3>;
  boneWorldRest: Map<ArticulationBoneId, THREE.Vector3>;
  pivotMarkersGroup: THREE.Group;
  pivotMarkers: Map<ArticulationBoneId, THREE.Mesh>;
}

export interface RigSkinningResult {
  meshes: RiggedAnatomyMesh[];
  sharedWrapUniforms: SharedWrapUniforms;
}

export interface RigKinematicsController {
  applyDofs: AnatomicalRigInstance['applyDofs'];
  extractDofsFromBone: AnatomicalRigInstance['extractDofsFromBone'];
  syncBoneBoundingSpheres: AnatomicalRigInstance['syncBoneBoundingSpheres'];
}
