export type AtlasMode = 'pbr-muscles' | 'full-dissection' | 'pose-studio' | 'articulation';

export type AnatomyCategory = 'muscle' | 'bone' | 'tendon' | 'cartilage' | 'bursa' | 'other';

export type SideType = 'left' | 'right' | 'center';

export type MannequinGender = 'male' | 'female';

export type MannequinShader = 'skin' | 'plaster' | 'wood' | 'cel' | 'wire';

export type StudioAtmosphere = 'surgical' | 'museum' | 'daylight';

export type CroquisBackdrop = 'neutral' | 'paper' | 'charcoal';

export type PoseCategory =
  | '일상 · 스탠딩'
  | '앉기 · 눕기 · 무릎'
  | '액션 · 파쿠르 · 히어로'
  | '전투 · 검술 · 무기'
  | '격투 · 발차기 · 피격'
  | '스포츠 · 운동 · 댄스'
  | '감정 · 제스처 · 연기'
  | '크리처 · 특수';

export interface PoseItem {
  id: string; // matches filename in /poses/animations/{id}.glb
  ko: string;
  en: string;
  category: PoseCategory;
  bestFrame: number; // 0..1 recommended dramatic freeze frame
  tags: string[];
}

export interface PoseTweaks {
  headYaw: number; // degrees -60..60
  headPitch: number; // degrees -40..40
  spineTwist: number; // degrees -45..45
  spineBend: number; // degrees -35..45
  armsRaise: number; // degrees -40..60
}

export interface StudioLighting {
  azimuth: number; // 0..360 deg
  elevation: number; // -25..85 deg
  contrast: number; // 0..1 (higher = harder dramatic shadows)
}

export type GuideOverlayType = 'none' | 'thirds' | 'heads' | 'diagonal';

export interface AnatomyStructureInfo {
  id: string;
  koNew: string;
  koOld: string;
  en: string;
  latin?: string;
  group: string;
  category: AnatomyCategory;
  origin: string;
  insertion: string;
  actions: string[];
  innervation?: string;
  landmarks?: string[];
  visualNote: string;
  clinicalOrExercise?: string;
  /** Left-side Origin -> Insertion unit direction hint [dx, dy, dz] (+X=Left, +Y=Up, +Z=Anterior) */
  pullAxis?: [number, number, number];
  relatedJoints?: string[];
  aliases?: string[];
}

export interface SceneItem {
  uid: string;
  infoId: string;
  meshName: string;
  side: SideType;
  category: AnatomyCategory;
  info: AnatomyStructureInfo;
  focusTarget?: [number, number, number];
  focusDirection?: [number, number, number];
  muscleGroupKey?: string;
}

export interface JointAnchor {
  id: string;
  label: string;
  koLabel: string;
  position: [number, number, number];
  jointType: 'ball-and-socket' | 'hinge' | 'condyloid';
  jointTypeKo: string;
  axis: [number, number, number];
}

export interface KinesiologyPreset {
  id: string;
  titleKo: string;
  titleEn: string;
  jointKo: string;
  jointTypeKo: string;
  jointGeometry: 'ball-and-socket' | 'hinge' | 'condyloid' | 'gliding';
  jointAnchorIds: string[];
  planeKo: string;
  rom: string;
  agonists: string[];
  synergists: string[];
  antagonists: string[];
  mechanism: string;
  surfaceChangeNote: string;
  cameraPreset: {
    position: [number, number, number];
    target: [number, number, number];
  };
  rotationAxis?: [number, number, number];
}

export interface StudyNote {
  id: string;
  structureId: string;
  structureName: string;
  folder: string;
  content: string;
  bookmarked: boolean;
  updatedAt: string;
}

export type CameraPresetKey = 'front' | 'back' | 'left' | 'right' | 'top' | 'iso';

export type LeftTabKey = 'explore' | 'kinesiology' | 'quiz' | 'notes';

// ===================== ANATOMICAL ARTICULATION LAB TYPES =====================

export type ArticulationRegion = 'all' | 'axial' | 'upper' | 'lower';

export type ArticulationDisplayMode = 'bones' | 'xray' | 'full';

export type ArticulationBoneId =
  | 'body_root'
  | 'pelvis'
  | 'lumbar_lower'
  | 'lumbar_upper'
  | 'thoracic_lower'
  | 'thoracic_upper'
  | 'cervical_lower'
  | 'cervical_upper'
  | 'head'
  | 'mandible'
  | 'clavicle_l'
  | 'clavicle_r'
  | 'scapula_l'
  | 'scapula_r'
  | 'shoulder_l'
  | 'shoulder_r'
  | 'elbow_l'
  | 'elbow_r'
  | 'forearm_radius_l'
  | 'forearm_radius_r'
  | 'wrist_l'
  | 'wrist_r'
  | 'thumb_cmc_l'
  | 'thumb_cmc_r'
  | 'thumb_mcp_l'
  | 'thumb_mcp_r'
  | 'thumb_ip_l'
  | 'thumb_ip_r'
  | 'finger_index_mcp_l'
  | 'finger_index_pip_l'
  | 'finger_middle_mcp_l'
  | 'finger_middle_pip_l'
  | 'finger_ring_mcp_l'
  | 'finger_ring_pip_l'
  | 'finger_pinky_mcp_l'
  | 'finger_pinky_pip_l'
  | 'finger_index_mcp_r'
  | 'finger_index_pip_r'
  | 'finger_middle_mcp_r'
  | 'finger_middle_pip_r'
  | 'finger_ring_mcp_r'
  | 'finger_ring_pip_r'
  | 'finger_pinky_mcp_r'
  | 'finger_pinky_pip_r'
  | 'hip_l'
  | 'hip_r'
  | 'patella_l'
  | 'patella_r'
  | 'knee_l'
  | 'knee_r'
  | 'ankle_l'
  | 'ankle_r'
  | 'subtalar_l'
  | 'subtalar_r'
  | 'toe_big_l'
  | 'toe_2_l'
  | 'toe_3_l'
  | 'toe_4_l'
  | 'toe_5_l'
  | 'toe_big_r'
  | 'toe_2_r'
  | 'toe_3_r'
  | 'toe_4_r'
  | 'toe_5_r';

export type AnatomicalDofMap = Record<string, number>;

export type ArticulationGizmoMode = 'rotate' | 'translate';

export interface ArticulationOptions {
  displayMode: ArticulationDisplayMode;
  symmetry: boolean;
  autoScapularRhythm: boolean;
  autoGroundFeet: boolean;
  muscleHeatmap: boolean;
  /** Analytical isovolumetric muscle belly bulge/thinning approximation + OpenSim-style bone wrapping */
  muscleBulge: boolean;
  showJointPivots: boolean;
  romClamp: boolean;
  gizmoEnabled: boolean;
  gizmoMode: ArticulationGizmoMode;
}

export interface MuscleTelemetryItem {
  infoId: string;
  side: SideType;
  strain: number; // negative = concentric shortening, positive = eccentric stretch
  restLength: number;
  currentLength: number;
}

export interface CustomArticulationPose {
  id: string;
  name: string;
  dofs: AnatomicalDofMap;
  createdAt: string;
}

export type MotionClipSource =
  | 'builtin'
  | 'nvidia-kimodo'
  | 'nvidia-gem-x'
  | 'rtmw3d'
  | 'custom';

export interface OpenAnatoMotionClip {
  schema: 'openanato-motion-v1';
  id: string;
  name: string;
  /** Optional multilingual titles for built-in or localized clips */
  localizedName?: Record<string, string>;
  description?: string;
  localizedDesc?: Record<string, string>;
  source: MotionClipSource;
  fps: number;
  /** Ordered subset (or all 74) of OpenAnato DOF IDs stored in each frame row */
  dofIds: string[];
  /** Compact frame matrix [numFrames][dofIds.length] in degrees (cm for body_height) */
  frames: number[][];
  /** Optional per-frame foot contact flags [L_heel, L_toe, R_heel, R_toe] */
  footContacts?: number[][];
  prompt?: string;
  videoRef?: string;
  license?: string;
  createdAt?: string;
}
