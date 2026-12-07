import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import {
  AnatomicalDofMap,
  AtlasMode,
  AnatomyCategory,
  ArticulationBoneId,
  ArticulationOptions,
  CameraPresetKey,
  CroquisBackdrop,
  JointAnchor,
  KinesiologyPreset,
  MannequinGender,
  MannequinShader,
  MuscleTelemetryItem,
  OpenAnatoMotionClip,
  PoseTweaks,
  SceneItem,
  SideType,
  StudioAtmosphere,
  StudioLighting,
} from '../types/anatomy';
import { resolveStructureInfo } from '../data/bonesDb';
import { enrichJoints } from '../data/kinesiologyDb';
import { createNeutralDofMap, DOF_BY_ID } from '../data/articulationDb';
import { getMotionDuration, sampleMotionClipDofs } from '../data/articulationMotions';
import { AnatomicalRigInstance, buildAnatomicalRigFromBodyGltf } from './AnatomicalRigBuilder';
import { AnatomicalPostProcessor, computeOptimalPixelRatio } from './AnatomicalPostProcessor';
import {
  ATMOSPHERE_PRESETS,
  buildStudioEnvironmentPMREM,
  populatePhotorealStudioFloor,
  setStudioFloorBackdrop,
  type StudioFloorHandles,
} from './AnatomicalStudioEnvironment';
import {
  attachTissueAttributes,
  createSharedHyperrealUniforms,
  patchStaticTissueMaterial,
  type SharedHyperrealUniforms,
  type TissueShaderKind,
} from './AnatomicalTissueShader';
import { patchDracoForFileProtocol } from '../utils/fileProtocolBridge';

/** Resolves public asset paths relative to Vite BASE_URL so both root & GitHub Pages subpaths work consistently. */
const assetUrl = (relPath: string): string => {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relPath.replace(/^\/+/, '')}`;
};

// Patch Three.js prototypes once for BVH-accelerated raycasting on dense anatomy meshes
(THREE.BufferGeometry.prototype as unknown as { computeBoundsTree: typeof computeBoundsTree }).computeBoundsTree =
  computeBoundsTree;
(THREE.BufferGeometry.prototype as unknown as { disposeBoundsTree: typeof disposeBoundsTree }).disposeBoundsTree =
  disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

const COLOR_KINE_AGONIST = new THREE.Color('#ff2e54');
const COLOR_KINE_SYNERGIST = new THREE.Color('#f59e0b');
const COLOR_KINE_ANTAGONIST = new THREE.Color('#38bdf8');
const COLOR_QUIZ_TARGET = new THREE.Color('#facc15');
const COLOR_QUIZ_OK = new THREE.Color('#10b981');
const COLOR_QUIZ_FAIL = new THREE.Color('#ef4444');
const COLOR_SELECTED = new THREE.Color('#fb7185');

const MAT_TEX_KEYS = [
  'map',
  'normalMap',
  'roughnessMap',
  'metalnessMap',
  'emissiveMap',
  'aoMap',
  'alphaMap',
  'bumpMap',
  'displacementMap',
  'lightMap',
  'envMap',
] as const;

function disposeMaterial(
  mat: THREE.Material,
  disposedMats: Set<THREE.Material>,
  disposedTex: Set<THREE.Texture>,
  disposeTextures = true
) {
  if (disposedMats.has(mat)) return;
  disposedMats.add(mat);
  if (disposeTextures) {
    const rec = mat as unknown as Record<string, unknown>;
    for (const key of MAT_TEX_KEYS) {
      const tex = rec[key];
      if (tex instanceof THREE.Texture && !disposedTex.has(tex)) {
        disposedTex.add(tex);
        tex.dispose();
      }
    }
  }
  mat.dispose();
}

function disposeObjectTree(root: THREE.Object3D, excludeMats?: Set<THREE.Material>, disposeTextures = true) {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>(excludeMats ?? []);
  const disposedTex = new Set<THREE.Texture>();
  const disposedSkels = new Set<THREE.Skeleton>();

  root.traverse((obj) => {
    if (obj instanceof THREE.SkinnedMesh && obj.skeleton && !disposedSkels.has(obj.skeleton)) {
      disposedSkels.add(obj.skeleton);
      obj.skeleton.dispose();
    }
    const maybeGeo = (obj as { geometry?: THREE.BufferGeometry }).geometry;
    if (maybeGeo && !disposedGeos.has(maybeGeo)) {
      disposedGeos.add(maybeGeo);
      (maybeGeo as unknown as { disposeBoundsTree?: () => void }).disposeBoundsTree?.();
      maybeGeo.dispose();
    }
    const maybeMat = (obj as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(maybeMat)) {
      for (const m of maybeMat) {
        if (m) disposeMaterial(m, disposedMats, disposedTex, disposeTextures);
      }
    } else if (maybeMat) {
      disposeMaterial(maybeMat, disposedMats, disposedTex, disposeTextures);
    }
  });
}

interface RawManifestRegion {
  id: string;
  muscle: string;
  region: string;
  label: string;
  side: 'left' | 'right';
  meshNames: string[];
  focus?: {
    target: [number, number, number];
    direction: [number, number, number];
  };
  sourceName?: string;
}

interface RawManifest {
  regions: RawManifestRegion[];
  joints: Array<{ id: string; label: string; position: [number, number, number] }>;
}

interface ManagedMesh {
  uid: string;
  mesh: THREE.Mesh;
  item: SceneItem | null; // null = non-interactive context mesh (e.g. supporting bone / skin in male.glb)
  contextKind?: 'bone' | 'cartilage' | 'skin' | 'muscle';
  originalMaterials: THREE.MeshStandardMaterial[];
  baseColors: THREE.Color[];
  baseEmissives: THREE.Color[];
  baseOpacities: number[];
  baseTransparents: boolean[];
}

export interface EngineCallbacks {
  onLoadingProgress?: (mode: AtlasMode, progress: number, status: string) => void;
  onModelLoaded?: (mode: AtlasMode, items: SceneItem[], joints: JointAnchor[]) => void;
  onLoadError?: (mode: AtlasMode, message: string) => void;
  onHoverChange?: (item: SceneItem | null, screenPos: { x: number; y: number } | null) => void;
  onSelectItem?: (item: SceneItem | null) => void;
  onPoseTimeUpdate?: (normTime: number, duration: number) => void;
  onPoseLoaded?: (poseId: string, duration: number) => void;
  onArticulationBoneSelected?: (boneId: ArticulationBoneId | null) => void;
  onArticulationDofsDragged?: (partialDofs: Partial<AnatomicalDofMap>) => void;
  onArticulationTelemetry?: (items: MuscleTelemetryItem[]) => void;
  onArticulationMotionTimeUpdate?: (timeSec: number, durationSec: number, playing: boolean) => void;
  onArticulationMotionDofSnapshot?: (dofs: AnatomicalDofMap) => void;
}

export interface VisualState {
  selectedUid: string | null;
  hiddenUids: Set<string>;
  isolatedUid: string | null;
  muscleOpacity: number; // 0.05..1
  showMuscles: boolean;
  showBones: boolean;
  showTendonsAndBursae: boolean;
  showNeutralSkin: boolean;
  showForceVector: boolean;
  showJoints: boolean;
  clipMode: 'none' | 'axial' | 'sagittal';
  clipValue: number; // axial: 0..2.1, sagittal: -0.6..0.6
  activeKinesiology: KinesiologyPreset | null;
  quizHighlightUid: string | null;
  quizFeedback: { uid: string; correct: boolean } | null;
}

interface CameraTween {
  startPos: THREE.Vector3;
  endPos: THREE.Vector3;
  startTarget: THREE.Vector3;
  endTarget: THREE.Vector3;
  startZoom?: number;
  endZoom?: number;
  startTime: number;
  duration: number;
}

export class AnatomyViewportEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private perspCamera: THREE.PerspectiveCamera;
  private orthoCamera: THREE.OrthographicCamera;
  private activeCamera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  private isOrtho = false;
  private controls: OrbitControls;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRTByAtmosphere: Partial<Record<StudioAtmosphere, THREE.WebGLRenderTarget>> = {};
  private activeAtmosphere: StudioAtmosphere = 'surgical';
  private activeCroquisBackdrop: CroquisBackdrop = 'neutral';
  private grayscaleStudy = false;
  private hyperrealEnabled = true;
  private sharedHyperreal: SharedHyperrealUniforms = createSharedHyperrealUniforms(true);
  private postProcessor: AnatomicalPostProcessor;
  private floorHandles!: StudioFloorHandles;

  // Demand-rendering, progressive interactive GTAO & dirty-shadow scheduling state
  private needsRender = true;
  private isPageHidden = false;
  private contextLost = false;
  private isMobileProfile = false;
  private interactiveUntilMs = 0;
  private aoRefinementTimer: number | null = null;
  private motionShadowTick = 0;
  private perfStats = {
    directFrames: 0,
    gtaoFrames: 0,
    shadowUpdates: 0,
    lastRenderMs: 0,
  };
  private cachedPickableMeshes: Partial<Record<AtlasMode, THREE.Object3D[]>> = {};
  private poseDotPtsBuf: Array<THREE.Vector3 | null> = new Array(16).fill(null);

  private gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader;

  private loadedGroups: Partial<Record<AtlasMode, THREE.Group>> = {};
  private loadedManaged: Partial<Record<AtlasMode, ManagedMesh[]>> = {};
  private loadedManagedByUid: Partial<Record<AtlasMode, Map<string, ManagedMesh[]>>> = {};
  private loadedItems: Partial<Record<AtlasMode, SceneItem[]>> = {};
  private joints: JointAnchor[] = [];
  private activeMode: AtlasMode = 'pbr-muscles';
  private modeLoadSeq = 0;
  private poseLoadSeq = 0;
  private inFlightPbr: Promise<void> | null = null;
  private inFlightFull: Promise<void> | null = null;
  private inFlightArticulation: Promise<void> | null = null;
  private inFlightMannequins: Partial<Record<MannequinGender, Promise<void>>> = {};
  private inFlightPoseClips = new Map<string, Promise<THREE.AnimationClip | null>>();
  private cachedKineAgonistMats: THREE.MeshStandardMaterial[] = [];
  private bvhQueue: Array<{ mode: AtlasMode; geo: THREE.BufferGeometry }> = [];
  private bvhScheduled = false;
  private bvhIdleHandle: number | null = null;
  private bvhUsesIdleCallback = false;

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private canvasRect: DOMRect;
  private pendingHoverPointer: { x: number; y: number } | null = null;
  private hoveredUid: string | null = null;
  private pointerDownPos: { x: number; y: number } | null = null;

  private clippingPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 2.5);
  private forceVectorGroup = new THREE.Group();
  private forcePulseRings: Array<{ mesh: THREE.Mesh; start: THREE.Vector3; end: THREE.Vector3; phase: number }> = [];
  private jointOverlayGroup = new THREE.Group();
  private jointMeshesById = new Map<string, THREE.Group>();
  private floorGroup = new THREE.Group();

  // Dynamic studio lights (controllable in Pose Studio & Anatomy modes)
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  // Pose & Croquis Studio state
  private poseStudioRoot = new THREE.Group();
  private mannequins: Partial<Record<MannequinGender, THREE.Group>> = {};
  private mannequinBones: Partial<Record<MannequinGender, Map<string, THREE.Bone>>> = {};
  private mannequinMixers: Partial<Record<MannequinGender, THREE.AnimationMixer>> = {};
  private poseClipCache = new Map<string, THREE.AnimationClip>();
  private activeGender: MannequinGender = 'male';
  private activeShader: MannequinShader = 'skin';
  private activePoseId = 'land-three-point';
  private activeAction: THREE.AnimationAction | null = null;
  private poseDuration = 1.0;
  private poseNormTime = 0.42;
  private posePlaying = false;
  private poseSpeed = 0.5;
  private poseMirrored = false;
  private showPoseSkeleton = false;
  private poseTweaks: PoseTweaks = { headYaw: 0, headPitch: 0, spineTwist: 0, spineBend: 0, armsRaise: 0 };
  private mannequinShaderMats: Partial<Record<MannequinShader, THREE.Material>> = {};
  private poseTmpQuat = new THREE.Quaternion();
  private poseTmpEuler = new THREE.Euler();
  private poseTmpFloor = new THREE.Vector3();
  private poseTmpHeadTop = new THREE.Vector3();
  private poseTmpMat4 = new THREE.Matrix4();
  private poseBonePosPool = Array.from({ length: 24 }, () => new THREE.Vector3());
  private toonGradientTex: THREE.DataTexture;
  private poseSkeletonGroup = new THREE.Group();
  private poseSkelLines: {
    shoulder?: THREE.Line;
    pelvis?: THREE.Line;
    spine?: THREE.Line;
    limbs?: THREE.LineSegments;
    plumb?: THREE.Line;
    plumbRing?: THREE.Mesh;
    jointDots?: THREE.InstancedMesh;
  } = {};
  private lastClockTime = 0;
  private lastUiSyncTime = 0;

  // ===================== ANATOMICAL ARTICULATION LAB STATE =====================
  private articulationRoot = new THREE.Group();
  private articulationRig: AnatomicalRigInstance | null = null;
  private articulationBoneMeshes: THREE.SkinnedMesh[] = [];
  private articulationPivotDots: THREE.Mesh[] = [];
  private transformControls: TransformControls;
  private isGizmoDragging = false;
  private dragStartBodyHeight: number | undefined = undefined;
  private lastGizmoUiSync = 0;
  private pendingGizmoPartial: Partial<AnatomicalDofMap> | null = null;
  private lastGizmoTelemetry: MuscleTelemetryItem[] | null = null;
  private articulationDofs: AnatomicalDofMap = createNeutralDofMap();
  private articulationOpts: ArticulationOptions = {
    displayMode: 'xray',
    symmetry: false,
    autoScapularRhythm: true,
    autoGroundFeet: true,
    muscleHeatmap: true,
    muscleBulge: true,
    showJointPivots: true,
    romClamp: true,
    gizmoEnabled: true,
    gizmoMode: 'rotate',
  };
  private articulationSelectedBone: ArticulationBoneId | null = 'shoulder_l';
  private articulationHighlightedMuscles = new Set<string>();
  private articulationStrainMap = new Map<string, number>();
  private articulationMotionClip: OpenAnatoMotionClip | null = null;
  private articulationMotionPlaying = false;
  private articulationMotionTime = 0;
  private articulationMotionSpeed = 1.0;
  private articulationMotionLoop = true;
  private articulationMotionMirrored = false;
  private lastArticulationMotionUiSync = 0;

  private visualState: VisualState = {
    selectedUid: null,
    hiddenUids: new Set(),
    isolatedUid: null,
    muscleOpacity: 1,
    showMuscles: true,
    showBones: true,
    showTendonsAndBursae: true,
    showNeutralSkin: true,
    showForceVector: true,
    showJoints: false,
    clipMode: 'none',
    clipValue: 2.05,
    activeKinesiology: null,
    quizHighlightUid: null,
    quizFeedback: null,
  };

  private cameraTween: CameraTween | null = null;
  private animFrameId = 0;
  private clock = new THREE.Clock();
  private resizeObserver: ResizeObserver;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    const width = Math.max(container.clientWidth, 1);
    const height = Math.max(container.clientHeight, 1);
    this.isMobileProfile = this.detectMobileProfile(width);

    const dpr = computeOptimalPixelRatio(window.devicePixelRatio, width, height, 2_000_000, this.isMobileProfile);
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: this.isMobileProfile ? 'default' : 'high-performance',
    });
    this.renderer.debug.checkShaderErrors = Boolean(import.meta.env.DEV);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.renderer.domElement.style.touchAction = 'none';
    // Khronos PBR Neutral preserves true oxygenated myoglobin/hemoglobin crimson without ACES orange hue shift
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = ATMOSPHERE_PRESETS.surgical.exposure;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.localClippingEnabled = true;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = this.isMobileProfile ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    // Dirty-flagged shadow map caching: skip 826-mesh shadow pass during camera orbit/zoom/static study (Reeves et al., 1987)
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Calibrated Studio Softbox HDRI environment (surgical / museum / daylight)
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const initialEnv = buildStudioEnvironmentPMREM(this.pmremGenerator, 'surgical');
    this.envRTByAtmosphere.surgical = initialEnv;
    this.scene.environment = initialEnv.texture;
    this.scene.environmentIntensity = ATMOSPHERE_PRESETS.surgical.envIntensity;

    // 3-point shadow-casting medical & figure studio lighting
    const initAtm = ATMOSPHERE_PRESETS.surgical;
    this.hemiLight = new THREE.HemisphereLight(initAtm.hemiSky, initAtm.hemiGround, initAtm.hemiIntensity);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(initAtm.keyColor, initAtm.keyIntensity);
    this.keyLight.position.set(...initAtm.keyPos);
    this.keyLight.castShadow = true;
    const shadowSize = this.isMobileProfile ? 1024 : 2048;
    this.keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    this.keyLight.shadow.camera.near = 0.5;
    this.keyLight.shadow.camera.far = 9.5;
    this.keyLight.shadow.camera.left = -1.18;
    this.keyLight.shadow.camera.right = 1.18;
    this.keyLight.shadow.camera.top = 2.24;
    this.keyLight.shadow.camera.bottom = -0.14;
    this.keyLight.shadow.bias = -0.00025;
    this.keyLight.shadow.normalBias = 0.014;
    this.keyLight.shadow.radius = 2.2;
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(initAtm.fillColor, initAtm.fillIntensity);
    this.fillLight.position.set(...initAtm.fillPos);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(initAtm.rimColor, initAtm.rimIntensity);
    this.rimLight.position.set(...initAtm.rimPos);
    this.scene.add(this.rimLight);

    this.postProcessor = new AnatomicalPostProcessor(this.renderer, width * dpr, height * dpr);

    // Soft low-glare 3-tone cel-shading gradient map for comfortable croquis value plane reading
    const gradData = new Uint8Array([92, 92, 92, 255, 168, 168, 168, 255, 224, 224, 224, 255]);
    this.toonGradientTex = new THREE.DataTexture(gradData, 3, 1, THREE.RGBAFormat);
    this.toonGradientTex.minFilter = THREE.NearestFilter;
    this.toonGradientTex.magFilter = THREE.NearestFilter;
    this.toonGradientTex.needsUpdate = true;

    // Cameras (framed so full 2m figure sits comfortably between top header & bottom studio dock; pulls back slightly on narrow portrait phones)
    const aspect = width / Math.max(height, 1);
    const portraitScale = aspect < 0.78 ? Math.min(1.42, 0.86 / Math.max(aspect, 0.45)) : 1.0;
    this.perspCamera = new THREE.PerspectiveCamera(35, aspect, 0.05, 50);
    this.perspCamera.position.set(0, 1.04, 4.25 * portraitScale);

    const frustumHalf = 1.32 * portraitScale;
    this.orthoCamera = new THREE.OrthographicCamera(
      -frustumHalf * aspect,
      frustumHalf * aspect,
      frustumHalf,
      -frustumHalf,
      0.05,
      50
    );
    this.orthoCamera.position.copy(this.perspCamera.position);
    this.activeCamera = this.perspCamera;

    // Construct TransformControls BEFORE OrbitControls so gizmo pointerdown captures before OrbitControls!
    this.transformControls = new TransformControls(this.activeCamera, this.renderer.domElement);
    this.transformControls.setMode('rotate');
    this.transformControls.setSpace('local');
    this.transformControls.setSize(0.58);

    this.controls = new OrbitControls(this.activeCamera, this.renderer.domElement);
    this.controls.target.set(0, 0.98, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 0.32;
    this.controls.maxDistance = 8.0;
    this.controls.minZoom = 0.4;
    this.controls.maxZoom = 12.0;
    this.controls.maxPolarAngle = Math.PI * 0.96;
    this.controls.update();
    this.controls.addEventListener('change', this.handleControlsChange);
    this.transformControls.addEventListener('change', this.handleControlsChange);

    this.setupStudioFloor();
    this.scene.add(this.forceVectorGroup);
    this.scene.add(this.jointOverlayGroup);
    this.poseStudioRoot.visible = false;
    this.scene.add(this.poseStudioRoot);
    this.initPoseSkeletonOverlay();
    this.poseStudioRoot.add(this.poseSkeletonGroup);

    // Anatomical Articulation Lab root + interactive 3D Rotation Gizmo (TransformControls)
    this.articulationRoot.visible = false;
    this.scene.add(this.articulationRoot);

    this.scene.add(this.transformControls.getHelper());
    this.transformControls.addEventListener('dragging-changed', (ev) => {
      const dragging = Boolean((ev as unknown as { value: unknown }).value);
      this.isGizmoDragging = dragging;
      this.controls.enabled = !dragging;
      if (dragging) {
        this.dragStartBodyHeight = this.articulationDofs.body_height ?? 0;
        this.pendingGizmoPartial = null;
        this.lastGizmoTelemetry = null;
        if (this.articulationMotionPlaying && this.articulationMotionClip) {
          this.articulationMotionPlaying = false;
          this.callbacks.onArticulationMotionDofSnapshot?.({ ...this.articulationDofs });
          this.callbacks.onArticulationMotionTimeUpdate?.(
            this.articulationMotionTime,
            getMotionDuration(this.articulationMotionClip),
            false
          );
        }
      } else {
        this.dragStartBodyHeight = undefined;
        // Flush any throttled gizmo edits immediately on release
        if (this.pendingGizmoPartial) {
          const flush = this.pendingGizmoPartial;
          this.pendingGizmoPartial = null;
          this.callbacks.onArticulationDofsDragged?.(flush);
        }
        if (this.lastGizmoTelemetry) {
          const tel = this.lastGizmoTelemetry;
          this.lastGizmoTelemetry = null;
          this.callbacks.onArticulationTelemetry?.(tel);
        }
        this.syncTransformGizmo();
      }
    });
    this.transformControls.addEventListener('objectChange', () => {
      if (this.activeMode !== 'articulation' || !this.articulationRig || !this.articulationSelectedBone) return;
      if (!this.isGizmoDragging) return;
      const partial = this.articulationRig.extractDofsFromBone(
        this.articulationSelectedBone,
        this.articulationDofs,
        this.articulationOpts.romClamp,
        this.articulationOpts.autoScapularRhythm,
        this.dragStartBodyHeight
      );
      if (Object.keys(partial).length > 0) {
        const merged = { ...this.articulationDofs };
        const effectivePartial: Partial<AnatomicalDofMap> = {};
        for (const [k, v] of Object.entries(partial)) {
          if (typeof v === 'number' && Number.isFinite(v)) {
            merged[k] = v;
            effectivePartial[k] = v;
            if (this.articulationOpts.symmetry) {
              const def = DOF_BY_ID[k];
              if (def?.mirrorId && def.mirrorId !== k) {
                const mv = v * (def.mirrorSign ?? 1);
                merged[def.mirrorId] = mv;
                effectivePartial[def.mirrorId] = mv;
              }
            }
          }
        }
        this.articulationDofs = merged;
        const telemetry = this.articulationRig.applyDofs(this.articulationDofs, this.articulationOpts);
        const now = performance.now();
        const shouldSyncUi = now - this.lastGizmoUiSync >= 65;
        this.updateArticulationStrainAndStyle(telemetry, shouldSyncUi);
        if (shouldSyncUi) {
          this.lastGizmoUiSync = now;
          const payload = this.pendingGizmoPartial
            ? { ...this.pendingGizmoPartial, ...effectivePartial }
            : effectivePartial;
          this.pendingGizmoPartial = null;
          this.lastGizmoTelemetry = null;
          this.callbacks.onArticulationDofsDragged?.(payload);
        } else {
          this.pendingGizmoPartial = this.pendingGizmoPartial
            ? { ...this.pendingGizmoPartial, ...effectivePartial }
            : effectivePartial;
          this.lastGizmoTelemetry = telemetry;
        }
      }
    });

    // GLTF + Meshopt + Draco loaders
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath(assetUrl('draco/'));
    patchDracoForFileProtocol(this.dracoLoader);
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    this.canvasRect = this.renderer.domElement.getBoundingClientRect();

    // Events (including mobile WebGL context loss/restore recovery)
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointerleave', this.handlePointerLeave);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost, false);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored, false);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.animate();
  }

  private detectMobileProfile(width: number): boolean {
    if (width < 900) return true;
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(pointer: coarse)').matches;
    }
    return false;
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.contextLost = true;
    if (this.aoRefinementTimer !== null) {
      window.clearTimeout(this.aoRefinementTimer);
      this.aoRefinementTimer = null;
    }
  };

  private handleContextRestored = () => {
    this.contextLost = false;
    this.postProcessor.resetForContextRestore();
    Object.values(this.envRTByAtmosphere).forEach((rt) => rt?.dispose());
    this.envRTByAtmosphere = {};
    this.setStudioAtmosphere(this.activeAtmosphere);
    this.markShadowDirty();
  };

  private handleControlsChange = () => {
    this.markInteractive();
    this.requestRender();
  };

  private handleVisibilityChange = () => {
    this.isPageHidden = document.hidden;
    if (!this.isPageHidden) {
      this.lastClockTime = this.clock.getElapsedTime();
      this.requestRender();
    }
  };

  private markInteractive(holdMs = 155): void {
    this.interactiveUntilMs = Math.max(this.interactiveUntilMs, performance.now() + holdMs);
    this.scheduleAoRefinement();
  }

  private scheduleAoRefinement(): void {
    if (this.isMobileProfile || !this.hyperrealEnabled || this.disposed) return;
    if (this.aoRefinementTimer !== null) {
      window.clearTimeout(this.aoRefinementTimer);
    }
    this.aoRefinementTimer = window.setTimeout(() => {
      this.aoRefinementTimer = null;
      if (this.disposed || this.contextLost) return;
      if (!this.posePlaying && !this.articulationMotionPlaying && !this.cameraTween && !this.isGizmoDragging) {
        this.interactiveUntilMs = 0;
        this.requestRender();
      }
    }, 170);
  }

  private requestRender(): void {
    this.needsRender = true;
  }

  private markShadowDirty(throttleMotion = false): void {
    if (throttleMotion) {
      this.motionShadowTick = (this.motionShadowTick + 1) & 1;
      if (this.motionShadowTick === 0) {
        this.renderer.shadowMap.needsUpdate = true;
      }
    } else {
      this.renderer.shadowMap.needsUpdate = true;
    }
    this.needsRender = true;
  }

  public getPerfStats(): {
    directFrames: number;
    gtaoFrames: number;
    shadowUpdates: number;
    lastRenderMs: number;
    isMobileProfile: boolean;
  } {
    return { ...this.perfStats, isMobileProfile: this.isMobileProfile };
  }

  private syncFloorBackdrop(): void {
    if (!this.floorHandles) return;
    if (this.activeMode === 'pose-studio') {
      setStudioFloorBackdrop(this.floorHandles, this.activeCroquisBackdrop);
    } else {
      setStudioFloorBackdrop(this.floorHandles, 'anatomy');
      this.floorHandles.shadowMat.opacity = ATMOSPHERE_PRESETS[this.activeAtmosphere].shadowOpacity;
    }
  }

  private setupStudioFloor() {
    this.floorHandles = populatePhotorealStudioFloor(this.floorGroup);
    this.floorHandles.shadowMat.opacity = ATMOSPHERE_PRESETS[this.activeAtmosphere].shadowOpacity;
    this.scene.add(this.floorGroup);
  }

  public setHyperrealEnabled(enabled: boolean): void {
    this.hyperrealEnabled = enabled;
    this.sharedHyperreal.uHyperreal.value = enabled ? 1.0 : 0.0;
    this.floorHandles.pedestalMat.uniforms.uHyperreal.value = enabled ? 1.0 : 0.0;
    this.floorHandles.shadowCatcher.visible = enabled;
    this.renderer.shadowMap.enabled = enabled;
    this.keyLight.castShadow = enabled;
    this.renderer.toneMapping = enabled ? THREE.NeutralToneMapping : THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = enabled ? ATMOSPHERE_PRESETS[this.activeAtmosphere].exposure : 1.08;
    this.markShadowDirty();
  }

  public setCroquisBackdrop(backdrop: CroquisBackdrop): void {
    this.activeCroquisBackdrop = backdrop;
    this.syncFloorBackdrop();
    this.requestRender();
  }

  public setGrayscaleStudy(enabled: boolean): void {
    this.grayscaleStudy = enabled;
    this.postProcessor.setGrayscale(enabled);
    this.requestRender();
  }

  public setStudioAtmosphere(atmosphere: StudioAtmosphere): void {
    this.activeAtmosphere = atmosphere;
    let envRT = this.envRTByAtmosphere[atmosphere];
    if (!envRT) {
      envRT = buildStudioEnvironmentPMREM(this.pmremGenerator, atmosphere);
      this.envRTByAtmosphere[atmosphere] = envRT;
    }
    const p = ATMOSPHERE_PRESETS[atmosphere];
    this.scene.environment = envRT.texture;
    this.scene.environmentIntensity = p.envIntensity;

    this.hemiLight.color.setHex(p.hemiSky);
    this.hemiLight.groundColor.setHex(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;

    this.keyLight.color.setHex(p.keyColor);
    this.keyLight.intensity = p.keyIntensity;
    this.keyLight.position.set(...p.keyPos);

    this.fillLight.color.setHex(p.fillColor);
    this.fillLight.intensity = p.fillIntensity;
    this.fillLight.position.set(...p.fillPos);

    this.rimLight.color.setHex(p.rimColor);
    this.rimLight.intensity = p.rimIntensity;
    this.rimLight.position.set(...p.rimPos);

    this.syncFloorBackdrop();
    if (this.hyperrealEnabled) {
      this.renderer.toneMappingExposure = p.exposure;
    }
    this.markShadowDirty();
  }

  private renderFrame(interactive = false): void {
    if (this.contextLost) return;
    const t0 = performance.now();
    if (this.renderer.shadowMap.enabled && this.renderer.shadowMap.needsUpdate) {
      this.perfStats.shadowUpdates += 1;
    }

    // Use direct hardware backbuffer pass during active interaction, motion playback, or on mobile GPUs
    // (preserves 100% tissue optics, HDRI, Neutral tone mapping & shadows at 3-5x higher FPS without FBO blit/GTAO stalls!)
    // On settled desktop frames, refine once with lazy 2x MSAA + 0.50x 8-tap bilateral GTAO.
    const useGtaoPass = this.hyperrealEnabled && !this.isMobileProfile && !interactive;
    if (useGtaoPass) {
      this.postProcessor.render(this.scene, this.activeCamera);
      this.perfStats.gtaoFrames += 1;
    } else {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.activeCamera);
      this.perfStats.directFrames += 1;
    }
    this.perfStats.lastRenderMs = performance.now() - t0;
  }

  private detachGizmoSafely() {
    this.transformControls.detach();
    if (this.isGizmoDragging) {
      this.isGizmoDragging = false;
      this.controls.enabled = true;
      this.dragStartBodyHeight = undefined;
      this.pendingGizmoPartial = null;
      this.lastGizmoTelemetry = null;
    }
  }

  public async loadMode(mode: AtlasMode): Promise<void> {
    const seq = ++this.modeLoadSeq;
    this.activeMode = mode;
    this.syncFloorBackdrop();
    this.markShadowDirty();

    // Hide all loaded anatomy groups & toggle studio roots
    (Object.keys(this.loadedGroups) as AtlasMode[]).forEach((k) => {
      const grp = this.loadedGroups[k];
      if (grp) grp.visible = k === mode;
    });
    const poseNeedsLoad =
      mode === 'pose-studio' && (!this.mannequins[this.activeGender] || !this.poseClipCache.has(this.activePoseId));
    this.poseStudioRoot.visible = mode === 'pose-studio' && !poseNeedsLoad;
    this.articulationRoot.visible = mode === 'articulation';
    this.forceVectorGroup.visible = mode === 'pbr-muscles' || mode === 'full-dissection';
    this.jointOverlayGroup.visible = mode === 'pbr-muscles' || mode === 'full-dissection';

    if (mode !== 'articulation') {
      this.detachGizmoSafely();
    }
    if (mode !== 'pose-studio') {
      this.poseLoadSeq++;
    }

    try {
      if (mode === 'pose-studio') {
        await this.loadPose(this.activePoseId, this.poseNormTime, this.posePlaying);
        if (this.disposed || seq !== this.modeLoadSeq) return;
        this.poseStudioRoot.visible = true;
        this.flyToPreset('front');
        this.callbacks.onModelLoaded?.('pose-studio', [], this.joints);
        return;
      }

      if (mode === 'articulation') {
        await this.ensureArticulationRigLoaded();
        if (this.disposed || seq !== this.modeLoadSeq) return;
        this.applyArticulationCurrentState();
        this.flyToPreset('front');
        this.callbacks.onModelLoaded?.('articulation', [], this.joints);
        return;
      }

      if (this.loadedGroups[mode] && this.loadedItems[mode]) {
        this.applyVisualState();
        this.rebuildForceVector();
        this.scheduleBvhPump();
        this.callbacks.onModelLoaded?.(mode, this.loadedItems[mode]!, this.joints);
        return;
      }

      if (mode === 'pbr-muscles') {
        await this.loadPbrMusclesModel();
      } else {
        await this.loadFullDissectionModel();
      }

      if (this.disposed || seq !== this.modeLoadSeq || this.activeMode !== mode) return;
      this.applyVisualState();
      this.rebuildForceVector();
      this.callbacks.onModelLoaded?.(mode, this.loadedItems[mode] ?? [], this.joints);
    } catch (err) {
      if (this.disposed || seq !== this.modeLoadSeq) return;
      const msg = err instanceof Error ? err.message : String(err);
      this.callbacks.onLoadError?.(mode, msg);
    }
  }

  // ===================== ANATOMICAL ARTICULATION LAB METHODS =====================

  private async ensureArticulationRigLoaded(): Promise<void> {
    if (this.articulationRig) return;
    if (this.inFlightArticulation) return this.inFlightArticulation;

    this.inFlightArticulation = (async () => {
      if (this.activeMode === 'articulation') {
        this.callbacks.onLoadingProgress?.('articulation', 10, '64-본 전신 해부학 스켈레톤 및 GPU 스키닝 구축 중...');
      }
      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
        this.gltfLoader.load(
          assetUrl('models/body.glb'),
          (g) => resolve(g),
          (ev) => {
            if (this.disposed || this.activeMode !== 'articulation') return;
            const pct = ev.total ? Math.round((ev.loaded / ev.total) * 70) + 12 : 55;
            this.callbacks.onLoadingProgress?.('articulation', Math.min(pct, 85), '실제 뼈·근육 826개 메쉬 디코딩 중...');
          },
          reject
        );
      });

      if (this.disposed) {
        disposeObjectTree(gltf.scene);
        return;
      }

      if (this.activeMode === 'articulation') {
        this.callbacks.onLoadingProgress?.('articulation', 90, '관절 피벗 계층 및 근섬유 스킨 가중치 계산 중...');
      }
      const rig = buildAnatomicalRigFromBodyGltf(gltf.scene, this.sharedHyperreal);
      // Dispose raw source GLTF geometries/materials (preserving any textures cloned into rig materials)
      disposeObjectTree(gltf.scene, undefined, false);

      if (this.disposed) {
        disposeObjectTree(rig.rigRoot);
        return;
      }
      this.articulationRig = rig;
      this.articulationBoneMeshes = rig.meshes.filter((rm) => rm.isBone).map((rm) => rm.mesh);
      this.articulationPivotDots = Array.from(rig.pivotMarkers.values());
      this.articulationRoot.add(rig.rigRoot);
      if (this.activeMode === 'articulation') {
        this.callbacks.onLoadingProgress?.('articulation', 100, '완료');
      }
    })().finally(() => {
      this.inFlightArticulation = null;
    });

    return this.inFlightArticulation;
  }

  private updateArticulationStrainAndStyle(telemetry: MuscleTelemetryItem[], emitUi = true) {
    this.articulationStrainMap.clear();
    for (const item of telemetry) {
      this.articulationStrainMap.set(`${item.infoId}:${item.side}`, item.strain);
    }
    if (this.articulationRig) {
      this.articulationRig.applyDisplayStyle(
        this.articulationOpts,
        this.articulationSelectedBone,
        this.articulationHighlightedMuscles,
        this.articulationStrainMap
      );
    }
    if (emitUi) {
      this.callbacks.onArticulationTelemetry?.(telemetry);
    }
    this.markShadowDirty(this.articulationMotionPlaying);
  }

  private syncTransformGizmo() {
    if (
      this.activeMode !== 'articulation' ||
      !this.articulationRig ||
      !this.articulationOpts.gizmoEnabled ||
      !this.articulationSelectedBone
    ) {
      this.detachGizmoSafely();
      return;
    }

    const bone = this.articulationRig.bones.get(this.articulationSelectedBone);
    if (!bone) {
      this.detachGizmoSafely();
      return;
    }

    // Configure physiological DOF gizmo axes & mode per joint type!
    const bId = this.articulationSelectedBone;
    if (bId === 'body_root' && this.articulationOpts.gizmoMode === 'translate') {
      this.transformControls.setMode('translate');
      this.transformControls.setSpace('world');
      this.transformControls.showX = false;
      this.transformControls.showY = true;
      this.transformControls.showZ = false;
    } else {
      this.transformControls.setMode('rotate');
      this.transformControls.setSpace(bId === 'body_root' ? 'world' : 'local');
      if (bId.startsWith('elbow_') || bId.startsWith('ankle_') || bId.startsWith('toe_') || bId.startsWith('finger_')) {
        // 1-Axis Sagittal Hinge
        this.transformControls.showX = true;
        this.transformControls.showY = false;
        this.transformControls.showZ = false;
      } else if (bId.startsWith('forearm_radius_')) {
        // 1-Axis Axial Radioulnar Twist
        this.transformControls.showX = false;
        this.transformControls.showY = true;
        this.transformControls.showZ = false;
      } else if (bId.startsWith('subtalar_') || bId.startsWith('scapula_')) {
        // Frontal plane
        this.transformControls.showX = false;
        this.transformControls.showY = false;
        this.transformControls.showZ = true;
      } else if (bId === 'mandible') {
        // Hinge + Axial
        this.transformControls.showX = true;
        this.transformControls.showY = true;
        this.transformControls.showZ = false;
      } else if (bId.startsWith('knee_')) {
        // Axial tibial rotation unlocks only once knee is flexed >= 5 deg
        const sChar = bId.endsWith('_l') ? 'l' : 'r';
        const kneeFlex = this.articulationDofs[`knee_flex_${sChar}`] ?? 0;
        this.transformControls.showX = true;
        this.transformControls.showY = kneeFlex >= 5;
        this.transformControls.showZ = false;
      } else if (bId.startsWith('wrist_')) {
        // 2-Axis Condyloid
        this.transformControls.showX = true;
        this.transformControls.showY = false;
        this.transformControls.showZ = true;
      } else if (bId.startsWith('clavicle_')) {
        // Elevation + Protraction
        this.transformControls.showX = false;
        this.transformControls.showY = true;
        this.transformControls.showZ = true;
      } else {
        // 3-Axis Ball-and-Socket / Body Root / Pelvis / Spine / Head / Thumb Saddle
        this.transformControls.showX = true;
        this.transformControls.showY = true;
        this.transformControls.showZ = true;
      }
    }

    if (this.transformControls.object !== bone) {
      this.transformControls.attach(bone);
    }
  }

  private applyArticulationCurrentState() {
    if (!this.articulationRig) return;
    const telemetry = this.articulationRig.applyDofs(this.articulationDofs, this.articulationOpts);
    this.updateArticulationStrainAndStyle(telemetry);
    this.syncTransformGizmo();
  }

  public setArticulationState(
    dofs: AnatomicalDofMap,
    opts: ArticulationOptions,
    selectedBone: ArticulationBoneId | null,
    highlightedMuscles: string[]
  ) {
    if (!this.articulationMotionPlaying) {
      this.articulationDofs = { ...dofs };
    }
    this.articulationOpts = { ...opts };
    this.articulationSelectedBone = selectedBone;
    this.articulationHighlightedMuscles = new Set(highlightedMuscles);
    if (this.activeMode === 'articulation' && this.articulationRig && !this.isGizmoDragging) {
      this.applyArticulationCurrentState();
    }
  }

  /** Lightweight display-only muscle highlight update (avoids re-running 64-bone FK & telemetry on hover). */
  public setArticulationHighlightedMuscles(highlightedMuscles: string[]) {
    this.articulationHighlightedMuscles = new Set(highlightedMuscles);
    if (this.activeMode === 'articulation' && this.articulationRig) {
      this.articulationRig.applyDisplayStyle(
        this.articulationOpts,
        this.articulationSelectedBone,
        this.articulationHighlightedMuscles,
        this.articulationStrainMap
      );
      this.requestRender();
    }
  }

  /** Stops motion playback synchronously WITHOUT emitting a stale DOF snapshot that would overwrite user edits. */
  public pauseArticulationMotionSilently() {
    if (!this.articulationMotionPlaying) return;
    this.articulationMotionPlaying = false;
    if (this.articulationMotionClip) {
      this.callbacks.onArticulationMotionTimeUpdate?.(
        this.articulationMotionTime,
        getMotionDuration(this.articulationMotionClip),
        false
      );
    }
  }

  public getCurrentArticulationDofs(): AnatomicalDofMap {
    return { ...this.articulationDofs };
  }

  public setArticulationMotionClip(
    clip: OpenAnatoMotionClip | null,
    opts?: { autoPlay?: boolean; speed?: number; loop?: boolean; mirrored?: boolean; startTime?: number }
  ) {
    this.articulationMotionClip = clip;
    if (opts?.speed !== undefined) this.articulationMotionSpeed = opts.speed;
    if (opts?.loop !== undefined) this.articulationMotionLoop = opts.loop;
    if (opts?.mirrored !== undefined) this.articulationMotionMirrored = opts.mirrored;
    this.articulationMotionTime = opts?.startTime ?? 0;
    this.articulationMotionPlaying = Boolean(clip && (opts?.autoPlay ?? true));

    if (clip && this.activeMode === 'articulation' && this.articulationRig) {
      this.evaluateArticulationMotionFrame(true, true);
    } else if (!clip) {
      this.callbacks.onArticulationMotionTimeUpdate?.(0, 0, false);
    }
  }

  public setArticulationMotionPlaying(playing: boolean) {
    if (!this.articulationMotionClip) {
      this.articulationMotionPlaying = false;
      return;
    }
    const wasPlaying = this.articulationMotionPlaying;
    this.articulationMotionPlaying = playing;
    const duration = getMotionDuration(this.articulationMotionClip);
    if (playing && !this.articulationMotionLoop && this.articulationMotionTime >= duration - 1e-3) {
      this.articulationMotionTime = 0;
    }
    if (wasPlaying && !playing) {
      this.callbacks.onArticulationMotionDofSnapshot?.({ ...this.articulationDofs });
      this.markShadowDirty(false);
      this.scheduleAoRefinement();
    }
    this.callbacks.onArticulationMotionTimeUpdate?.(
      this.articulationMotionTime,
      duration,
      this.articulationMotionPlaying
    );
  }

  public setArticulationMotionSpeed(speed: number) {
    this.articulationMotionSpeed = Math.max(0.1, Math.min(3.0, speed));
  }

  public setArticulationMotionLoop(loop: boolean) {
    this.articulationMotionLoop = loop;
  }

  public setArticulationMotionMirrored(mirrored: boolean) {
    this.articulationMotionMirrored = mirrored;
    if (this.articulationMotionClip && this.activeMode === 'articulation' && this.articulationRig) {
      this.evaluateArticulationMotionFrame(true, !this.articulationMotionPlaying);
    }
  }

  public scrubArticulationMotion(timeSec: number) {
    if (!this.articulationMotionClip) return;
    const duration = getMotionDuration(this.articulationMotionClip);
    this.articulationMotionTime = THREE.MathUtils.clamp(timeSec, 0, duration);
    if (this.activeMode === 'articulation' && this.articulationRig) {
      this.evaluateArticulationMotionFrame(true, true);
    }
  }

  private evaluateArticulationMotionFrame(emitUi: boolean, syncReactDofs: boolean) {
    if (!this.articulationRig || !this.articulationMotionClip) return;
    const duration = getMotionDuration(this.articulationMotionClip);
    const sampled = sampleMotionClipDofs(this.articulationMotionClip, this.articulationMotionTime, {
      loop: this.articulationMotionLoop,
      mirrored: this.articulationMotionMirrored,
    });
    this.articulationDofs = sampled;
    const telemetry = this.articulationRig.applyDofs(this.articulationDofs, this.articulationOpts);
    this.updateArticulationStrainAndStyle(telemetry, emitUi);
    if (emitUi) {
      this.callbacks.onArticulationMotionTimeUpdate?.(
        this.articulationMotionTime,
        duration,
        this.articulationMotionPlaying
      );
    }
    if (syncReactDofs) {
      this.callbacks.onArticulationMotionDofSnapshot?.({ ...sampled });
    }
  }

  public focusArticulationBone(boneId: ArticulationBoneId) {
    if (!this.articulationRig) return;
    this.articulationRig.rootBone.updateMatrixWorld(true);
    const bone = this.articulationRig.bones.get(boneId);
    if (!bone) return;
    const wp = bone.getWorldPosition(new THREE.Vector3());
    const isDetail =
      boneId === 'mandible' ||
      boneId.startsWith('wrist_') ||
      boneId.startsWith('finger_') ||
      boneId.startsWith('thumb_') ||
      boneId.startsWith('toe_');
    const dist = isDetail ? 0.56 : 1.65;
    const sideSign = boneId.endsWith('_r') ? -1 : boneId.endsWith('_l') ? 1 : wp.x >= 0 ? 1 : -1;
    const dir = isDetail
      ? new THREE.Vector3(sideSign * 0.55, 0.22, 0.82).normalize()
      : new THREE.Vector3(wp.x * 0.65, 0.16, 1).normalize();
    if (this.isOrtho) {
      const safeDist = Math.max(dist, 3.2);
      const targetHalfH = Math.tan(THREE.MathUtils.degToRad(this.perspCamera.fov * 0.5)) * dist;
      const targetZoom = THREE.MathUtils.clamp(this.orthoCamera.top / Math.max(targetHalfH, 0.05), 0.4, 12.0);
      this.startCameraTween(wp.clone().addScaledVector(dir, safeDist), wp, 520, targetZoom);
    } else {
      this.startCameraTween(wp.clone().addScaledVector(dir, dist), wp, 520);
    }
  }

  private raycastArticulationBone(clientX: number, clientY: number): ArticulationBoneId | null {
    if (!this.articulationRig) return null;
    const rect = this.canvasRect;
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.activeCamera);

    // 1. Prioritize clickable 3D joint pivot spheres first (instant & unambiguous!)
    if (this.articulationOpts.showJointPivots && this.articulationPivotDots.length > 0) {
      const pHits = this.raycaster.intersectObjects(this.articulationPivotDots, false);
      if (pHits.length > 0) {
        const bId = pHits[0].object.userData.articulationBoneId as ArticulationBoneId | undefined;
        if (bId) return bId;
      }
    }

    // 2. Fallback: sync O(1) posed bone bounding spheres so clicking ANY posed bone always hits accurately!
    this.articulationRig.syncBoneBoundingSpheres();
    const hits = this.raycaster.intersectObjects(this.articulationBoneMeshes, false);
    if (hits.length > 0) {
      const bId = hits[0].object.userData.articulationBoneId as ArticulationBoneId | undefined;
      if (bId) return bId;
    }
    return null;
  }

  // ===================== POSE & CROQUIS STUDIO METHODS =====================

  private initPoseSkeletonOverlay() {
    const mkLine = (count: number, color: number) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.68, depthTest: false });
      const line = new THREE.Line(geo, mat);
      line.renderOrder = 40;
      return line;
    };

    // Low-chroma muted drafting-pencil palette (avoids neon eye strain over figure forms)
    this.poseSkelLines.shoulder = mkLine(2, 0x7aa2be); // Dusty slate-blue: shoulder tilt
    this.poseSkelLines.pelvis = mkLine(2, 0xc77b82); // Muted terracotta: pelvis tilt (contrapposto)
    this.poseSkelLines.spine = mkLine(7, 0xc8a96e); // Warm ochre: Line of action spine curve
    this.poseSkelLines.plumb = mkLine(2, 0x6fa68c); // Calm sage: center-of-gravity plumb line

    const limbGeo = new THREE.BufferGeometry();
    limbGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 2 * 3), 3));
    const limbMat = new THREE.LineBasicMaterial({ color: 0xb8bcc4, transparent: true, opacity: 0.52, depthTest: false });
    const limbs = new THREE.LineSegments(limbGeo, limbMat);
    limbs.renderOrder = 39;
    this.poseSkelLines.limbs = limbs;

    const ringGeo = new THREE.RingGeometry(0.036, 0.048, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x6fa68c,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    const plumbRing = new THREE.Mesh(ringGeo, ringMat);
    plumbRing.renderOrder = 41;
    this.poseSkelLines.plumbRing = plumbRing;

    const dotGeo = new THREE.SphereGeometry(0.011, 10, 8);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xd8d4cc, transparent: true, opacity: 0.78, depthTest: false });
    const dots = new THREE.InstancedMesh(dotGeo, dotMat, 16);
    dots.renderOrder = 42;
    this.poseSkelLines.jointDots = dots;

    this.poseSkeletonGroup.add(
      this.poseSkelLines.shoulder,
      this.poseSkelLines.pelvis,
      this.poseSkelLines.spine,
      this.poseSkelLines.limbs,
      this.poseSkelLines.plumb,
      plumbRing,
      dots
    );
    this.poseSkeletonGroup.visible = this.showPoseSkeleton;
  }

  private async ensureMannequinLoaded(gender: MannequinGender): Promise<void> {
    // Toggle visibility of cached mannequins against activeGender
    (['male', 'female'] as MannequinGender[]).forEach((g) => {
      const m = this.mannequins[g];
      if (m) m.visible = g === this.activeGender;
    });

    if (this.mannequins[gender]) {
      this.applyMannequinShader(this.activeShader);
      this.applyMannequinMirror();
      return;
    }
    if (this.inFlightMannequins[gender]) {
      await this.inFlightMannequins[gender];
      return;
    }

    this.inFlightMannequins[gender] = (async () => {
      const url = assetUrl(gender === 'male' ? 'poses/mannequin-male.glb' : 'poses/mannequin-female.glb');
      if (this.activeMode === 'pose-studio') {
        this.callbacks.onLoadingProgress?.('pose-studio', 20, `${gender === 'male' ? '남성' : '여성'} CC0 드로잉 마네킹 불러오는 중...`);
      }

      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
        this.gltfLoader.load(
          url,
          (g) => resolve(g),
          (ev) => {
            if (this.disposed || this.activeMode !== 'pose-studio') return;
            const pct = ev.total ? Math.round((ev.loaded / ev.total) * 65) + 20 : 60;
            this.callbacks.onLoadingProgress?.('pose-studio', Math.min(pct, 88), '66-본 스켈레톤 마네킹 준비 중...');
          },
          reject
        );
      });

      if (this.disposed) {
        disposeObjectTree(gltf.scene);
        return;
      }

      const wrapper = new THREE.Group();
      const model = gltf.scene;
      const baseScale = 1.07; // 1.83m -> ~1.96m matching anatomy viewport framing
      model.scale.setScalar(baseScale);
      wrapper.add(model);

      // Dispose embedded GLB materials/textures once replaced by our shared drawing shader materials
      const origMats = new Set<THREE.Material>();
      const origTex = new Set<THREE.Texture>();
      const boneMap = new Map<string, THREE.Bone>();
      model.traverse((obj) => {
        if (obj instanceof THREE.Bone) {
          boneMap.set(obj.name, obj);
        }
        if (obj instanceof THREE.SkinnedMesh || obj instanceof THREE.Mesh) {
          obj.frustumCulled = false; // prevent culling during dramatic flips/jumps
          obj.castShadow = true;
          obj.receiveShadow = true;
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((mm) => mm && disposeMaterial(mm, origMats, origTex));
          else if (m) disposeMaterial(m, origMats, origTex);
        }
      });

      this.poseStudioRoot.add(wrapper);
      this.mannequins[gender] = wrapper;
      this.mannequinBones[gender] = boneMap;
      this.mannequinMixers[gender] = new THREE.AnimationMixer(model);

      (['male', 'female'] as MannequinGender[]).forEach((g) => {
        const m = this.mannequins[g];
        if (m) m.visible = g === this.activeGender;
      });

      this.applyMannequinShader(this.activeShader);
      this.applyMannequinMirror();
      if (this.activeMode === 'pose-studio') {
        this.callbacks.onLoadingProgress?.('pose-studio', 90, '초기 포즈 적용 중...');
      }
    })().finally(() => {
      delete this.inFlightMannequins[gender];
    });

    await this.inFlightMannequins[gender];
  }

  public async setMannequinGender(gender: MannequinGender): Promise<void> {
    this.activeGender = gender;
    if (this.activeMode !== 'pose-studio') return;
    try {
      await this.ensureMannequinLoaded(gender);
      if (this.disposed || this.activeMode !== 'pose-studio' || this.activeGender !== gender) return;
      await this.loadPose(this.activePoseId, this.poseNormTime, this.posePlaying);
    } catch (err) {
      if (this.disposed || this.activeMode !== 'pose-studio' || this.activeGender !== gender) return;
      this.callbacks.onLoadError?.('pose-studio', err instanceof Error ? err.message : String(err));
    }
  }

  public setMannequinShader(shader: MannequinShader): void {
    this.activeShader = shader;
    this.applyMannequinShader(shader);
    this.requestRender();
  }

  private getOrCreateMannequinShaderMat(shader: MannequinShader): THREE.Material {
    const cached = this.mannequinShaderMats[shader];
    if (cached) return cached;
    let mat: THREE.Material;
    if (shader === 'skin') {
      const std = new THREE.MeshStandardMaterial({
        color: 0xbd9583,
        roughness: 0.50,
        metalness: 0.01,
        side: THREE.DoubleSide,
      });
      patchStaticTissueMaterial(std, 'skin', this.sharedHyperreal, false);
      mat = std;
    } else if (shader === 'wood') {
      const std = new THREE.MeshStandardMaterial({
        color: 0xa8825e,
        roughness: 0.56,
        metalness: 0.02,
        side: THREE.DoubleSide,
      });
      patchStaticTissueMaterial(std, 'wood', this.sharedHyperreal, false);
      mat = std;
    } else if (shader === 'cel') {
      mat = new THREE.MeshToonMaterial({
        color: 0xbcb8b0,
        gradientMap: this.toonGradientTex,
        side: THREE.DoubleSide,
      });
    } else if (shader === 'wire') {
      mat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.55,
        metalness: 0.08,
        wireframe: true,
        side: THREE.DoubleSide,
      });
    } else {
      // plaster (calibrated matte sculptor's limestone/gypsum without harsh chalk glare)
      const std = new THREE.MeshStandardMaterial({
        color: 0xc2beb7,
        roughness: 0.74,
        metalness: 0.01,
        side: THREE.DoubleSide,
      });
      patchStaticTissueMaterial(std, 'plaster', this.sharedHyperreal, false);
      mat = std;
    }
    this.mannequinShaderMats[shader] = mat;
    return mat;
  }

  private applyMannequinShader(shader: MannequinShader) {
    const mat = this.getOrCreateMannequinShaderMat(shader);
    (['male', 'female'] as MannequinGender[]).forEach((g) => {
      const grp = this.mannequins[g];
      if (!grp) return;
      grp.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.material = mat;
        }
      });
    });
  }

  public setPoseMirrored(mirrored: boolean) {
    this.poseMirrored = mirrored;
    this.applyMannequinMirror();
    if (this.activeMode === 'pose-studio') {
      this.evaluatePoseAtNormalizedTime(this.poseNormTime);
    }
  }

  private applyMannequinMirror() {
    const grp = this.mannequins[this.activeGender];
    if (!grp) return;
    grp.scale.set(this.poseMirrored ? -1 : 1, 1, 1);
  }

  public setShowPoseSkeleton(show: boolean) {
    this.showPoseSkeleton = show;
    this.poseSkeletonGroup.visible = show;
    if (show) this.updatePoseSkeletonOverlay();
    this.requestRender();
  }

  private async fetchPoseClip(poseId: string): Promise<THREE.AnimationClip | null> {
    const cached = this.poseClipCache.get(poseId);
    if (cached) return cached;

    let clipPromise = this.inFlightPoseClips.get(poseId);
    if (!clipPromise) {
      clipPromise = new Promise<{ animations: THREE.AnimationClip[]; scene?: THREE.Group }>((resolve, reject) => {
        this.gltfLoader.load(assetUrl(`poses/animations/${poseId}.glb`), (g) => resolve(g), undefined, reject);
      })
        .then((gltf) => {
          if (gltf.scene) disposeObjectTree(gltf.scene);
          const found = gltf.animations && gltf.animations.length > 0 ? gltf.animations[0] : null;
          if (found) this.poseClipCache.set(poseId, found);
          return found;
        })
        .finally(() => {
          this.inFlightPoseClips.delete(poseId);
        });
      this.inFlightPoseClips.set(poseId, clipPromise);
    }
    return clipPromise;
  }

  public async loadPose(poseId: string, normTime = 0.45, autoPlay = false): Promise<void> {
    const seq = ++this.poseLoadSeq;
    this.activePoseId = poseId;
    this.posePlaying = autoPlay;
    try {
      const [, clip] = await Promise.all([
        this.ensureMannequinLoaded(this.activeGender),
        this.fetchPoseClip(poseId),
      ]);
      if (this.disposed || this.activeMode !== 'pose-studio' || seq !== this.poseLoadSeq || !clip) return;

      const mixer = this.mannequinMixers[this.activeGender];
      if (!mixer) return;

      mixer.stopAllAction();
      const action = mixer.clipAction(clip);
      action.reset();
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.play();
      this.activeAction = action;

      this.poseDuration = Math.max(clip.duration, 0.05);
      this.poseNormTime = THREE.MathUtils.clamp(normTime, 0, 0.999);
      this.evaluatePoseAtNormalizedTime(this.poseNormTime);

      if (this.activeMode === 'pose-studio') {
        this.callbacks.onLoadingProgress?.('pose-studio', 100, '완료');
      }
      this.callbacks.onPoseLoaded?.(poseId, this.poseDuration);
      this.callbacks.onPoseTimeUpdate?.(this.poseNormTime, this.poseDuration);
    } catch (err) {
      if (this.disposed || this.activeMode !== 'pose-studio' || seq !== this.poseLoadSeq) return;
      this.callbacks.onLoadError?.('pose-studio', err instanceof Error ? err.message : String(err));
    }
  }

  public setPosePlaying(playing: boolean) {
    this.posePlaying = playing;
    if (playing) {
      this.requestRender();
    } else {
      this.markShadowDirty(false);
      this.scheduleAoRefinement();
    }
  }

  public setPoseSpeed(speed: number) {
    this.poseSpeed = speed;
  }

  public scrubPose(normTime: number) {
    this.poseNormTime = THREE.MathUtils.clamp(normTime, 0, 0.999);
    this.evaluatePoseAtNormalizedTime(this.poseNormTime);
  }

  public setPoseTweaks(tweaks: PoseTweaks) {
    this.poseTweaks = { ...tweaks };
    if (this.activeMode === 'pose-studio') {
      this.evaluatePoseAtNormalizedTime(this.poseNormTime);
    }
  }

  private evaluatePoseAtNormalizedTime(norm: number) {
    const mixer = this.mannequinMixers[this.activeGender];
    if (!mixer || !this.activeAction) return;
    mixer.setTime(norm * this.poseDuration);
    this.applyPoseTweaksAndCenter();
    this.updatePoseSkeletonOverlay();
    this.markShadowDirty();
  }

  private applyPoseTweaksAndCenter() {
    const bones = this.mannequinBones[this.activeGender];
    const wrapper = this.mannequins[this.activeGender];
    if (!bones || !wrapper) return;

    const deg = THREE.MathUtils.DEG2RAD;
    const tw = this.poseTweaks;
    const mulEuler = (boneName: string, xDeg: number, yDeg: number, zDeg: number) => {
      if (xDeg === 0 && yDeg === 0 && zDeg === 0) return;
      const b = bones.get(boneName);
      if (!b) return;
      this.poseTmpEuler.set(xDeg * deg, yDeg * deg, zDeg * deg, 'YXZ');
      this.poseTmpQuat.setFromEuler(this.poseTmpEuler);
      b.quaternion.multiply(this.poseTmpQuat);
    };

    mulEuler('head', tw.headPitch * 0.7, tw.headYaw * 0.7, 0);
    mulEuler('neck_01', tw.headPitch * 0.3, tw.headYaw * 0.3, 0);
    mulEuler('spine_01', tw.spineBend * 0.35, tw.spineTwist * 0.35, 0);
    mulEuler('spine_02', tw.spineBend * 0.35, tw.spineTwist * 0.35, 0);
    mulEuler('spine_03', tw.spineBend * 0.3, tw.spineTwist * 0.3, 0);
    if (tw.armsRaise !== 0) {
      mulEuler('upperarm_l', 0, 0, -tw.armsRaise);
      mulEuler('upperarm_r', 0, 0, tw.armsRaise);
    }

    // Recenter root-motion XZ drift around studio disc center so dramatic dashes/rolls stay framed
    wrapper.position.set(0, 0, 0);
    wrapper.updateMatrixWorld(true);
    const pelvis = bones.get('pelvis');
    if (pelvis) {
      const e = pelvis.matrixWorld.elements;
      wrapper.position.set(-e[12], 0, -e[14]);
      wrapper.updateMatrixWorld(true);
    }
  }

  private updatePoseSkeletonOverlay() {
    if (!this.showPoseSkeleton || this.activeMode !== 'pose-studio') return;
    const bones = this.mannequinBones[this.activeGender];
    if (!bones) return;

    let poolIdx = 0;
    const getPos = (name: string): THREE.Vector3 | null => {
      const b = bones.get(name);
      if (!b) return null;
      const e = b.matrixWorld.elements;
      return this.poseBonePosPool[poolIdx++].set(e[12], e[13], e[14]);
    };

    const setLinePts = (line: THREE.Line | undefined, pts: Array<THREE.Vector3 | null>) => {
      if (!line) return;
      const attr = line.geometry.attributes.position as THREE.BufferAttribute;
      let count = 0;
      for (let i = 0; i < pts.length && count < attr.count; i++) {
        const p = pts[i];
        if (!p) continue;
        attr.setXYZ(count++, p.x, p.y, p.z);
      }
      if (count < 2) return;
      attr.needsUpdate = true;
    };

    const pelvis = getPos('pelvis');
    const s1 = getPos('spine_01');
    const s2 = getPos('spine_02');
    const s3 = getPos('spine_03');
    const neck = getPos('neck_01');
    const head = getPos('head');
    const headTop = getPos('head_leaf') || (head ? this.poseTmpHeadTop.set(head.x, head.y + 0.14, head.z) : null);

    const uaL = getPos('upperarm_l');
    const laL = getPos('lowerarm_l');
    const hL = getPos('hand_l');
    const uaR = getPos('upperarm_r');
    const laR = getPos('lowerarm_r');
    const hR = getPos('hand_r');

    const thL = getPos('thigh_l');
    const caL = getPos('calf_l');
    const ftL = getPos('foot_l');
    const baL = getPos('ball_l');
    const thR = getPos('thigh_r');
    const caR = getPos('calf_r');
    const ftR = getPos('foot_r');
    const baR = getPos('ball_r');

    // Contrapposto shoulder & pelvis tilt bars
    setLinePts(this.poseSkelLines.shoulder, [uaL, uaR]);
    setLinePts(this.poseSkelLines.pelvis, [thL, thR]);
    // Line of action (spine)
    setLinePts(this.poseSkelLines.spine, [pelvis, s1, s2, s3, neck, head, headTop]);

    // Plumb line (Center of gravity vertical drop from pelvis to floor)
    if (pelvis) {
      this.poseTmpFloor.set(pelvis.x, 0.006, pelvis.z);
      setLinePts(this.poseSkelLines.plumb, [pelvis, this.poseTmpFloor]);
      if (this.poseSkelLines.plumbRing) {
        this.poseSkelLines.plumbRing.position.copy(this.poseTmpFloor);
      }
    }

    // Limbs LineSegments
    if (this.poseSkelLines.limbs) {
      const attr = this.poseSkelLines.limbs.geometry.attributes.position as THREE.BufferAttribute;
      let idx = 0;
      const writeSeg = (a: THREE.Vector3 | null, b: THREE.Vector3 | null) => {
        if (a && b) {
          attr.setXYZ(idx++, a.x, a.y, a.z);
          attr.setXYZ(idx++, b.x, b.y, b.z);
        } else {
          attr.setXYZ(idx++, 0, -10, 0);
          attr.setXYZ(idx++, 0, -10, 0);
        }
      };
      writeSeg(uaL, laL);
      writeSeg(laL, hL);
      writeSeg(uaR, laR);
      writeSeg(laR, hR);
      writeSeg(thL, caL);
      writeSeg(caL, ftL);
      writeSeg(ftL, baL);
      writeSeg(thR, caR);
      writeSeg(caR, ftR);
      writeSeg(ftR, baR);
      writeSeg(s3, uaL);
      writeSeg(s3, uaR);
      attr.needsUpdate = true;
    }

    // Joint spheres (zero-allocation scratch buffer)
    if (this.poseSkelLines.jointDots) {
      const dotPts = this.poseDotPtsBuf;
      dotPts[0] = pelvis; dotPts[1] = s2; dotPts[2] = neck; dotPts[3] = head;
      dotPts[4] = uaL; dotPts[5] = laL; dotPts[6] = hL; dotPts[7] = uaR;
      dotPts[8] = laR; dotPts[9] = hR; dotPts[10] = thL; dotPts[11] = caL;
      dotPts[12] = ftL; dotPts[13] = thR; dotPts[14] = caR; dotPts[15] = ftR;
      const m4 = this.poseTmpMat4;
      for (let i = 0; i < dotPts.length; i++) {
        const pt = dotPts[i];
        if (pt) m4.makeTranslation(pt.x, pt.y, pt.z);
        else m4.makeTranslation(0, -10, 0);
        this.poseSkelLines.jointDots.setMatrixAt(i, m4);
      }
      this.poseSkelLines.jointDots.instanceMatrix.needsUpdate = true;
    }
  }

  public setLighting(lighting: StudioLighting) {
    const az = THREE.MathUtils.degToRad(lighting.azimuth);
    const el = THREE.MathUtils.degToRad(lighting.elevation);
    const r = 4.6;
    const y = Math.sin(el) * r + 1.0;
    const horiz = Math.cos(el) * r;
    this.keyLight.position.set(Math.sin(az) * horiz, y, Math.cos(az) * horiz);

    // Calibrated eye-ergonomic atelier lighting: crisp form-turning shadows without blowing out skin/plaster highlights
    const c = THREE.MathUtils.clamp(lighting.contrast, 0, 1);
    this.keyLight.intensity = 1.15 + c * 1.10;
    this.fillLight.intensity = Math.max(0.14, 0.85 - c * 0.65);
    this.hemiLight.intensity = Math.max(0.18, 0.56 - c * 0.34);
    this.rimLight.intensity = 0.42 + c * 0.42;
    this.scene.environmentIntensity = Math.max(0.18, 0.52 - c * 0.30);
    this.markShadowDirty();
  }

  public resetDefaultLighting() {
    this.setStudioAtmosphere(this.activeAtmosphere);
  }

  public setFov(fov: number) {
    const clamped = THREE.MathUtils.clamp(fov, 18, 78);
    this.perspCamera.fov = clamped;
    this.perspCamera.updateProjectionMatrix();
    this.requestRender();
  }

  public captureSnapshot(grayscale = false): string {
    this.renderFrame();
    const srcCanvas = this.renderer.domElement;
    if (!grayscale || (this.hyperrealEnabled && this.grayscaleStudy)) {
      return srcCanvas.toDataURL('image/png');
    }
    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext('2d');
    if (!ctx) return srcCanvas.toDataURL('image/png');
    ctx.filter = 'grayscale(1)';
    ctx.drawImage(srcCanvas, 0, 0);
    return out.toDataURL('image/png');
  }

  public randomizeCroquisCamera() {
    const az = Math.random() * Math.PI * 2;
    const el = THREE.MathUtils.degToRad(-8 + Math.random() * 34); // low dramatic to slightly high angle
    const dist = 3.55 + Math.random() * 0.85;
    const target = new THREE.Vector3(0, 0.94, 0);
    const pos = new THREE.Vector3(
      Math.sin(az) * Math.cos(el) * dist,
      target.y + Math.sin(el) * dist,
      Math.cos(az) * Math.cos(el) * dist
    );
    this.startCameraTween(pos, target, 550);
  }

  private async loadPbrMusclesModel(): Promise<void> {
    if (this.loadedGroups['pbr-muscles']) return;
    if (this.inFlightPbr) return this.inFlightPbr;

    this.inFlightPbr = (async () => {
      if (this.activeMode === 'pbr-muscles') {
        this.callbacks.onLoadingProgress?.('pbr-muscles', 5, '해부학 매니페스트 불러오는 중...');
      }
      const manifestResp = await fetch(assetUrl('models/male_manifest.json'));
      if (!manifestResp.ok) {
        throw new Error(`Failed to load male_manifest.json (HTTP ${manifestResp.status})`);
      }
      const manifest: RawManifest = await manifestResp.json();
      if (this.disposed) return;

      if (this.joints.length === 0) {
        this.joints = enrichJoints(manifest.joints || []);
        this.buildJointOverlays();
      }

      const meshNameToRegion = new Map<string, RawManifestRegion>();
      for (const r of manifest.regions) {
        for (const mn of r.meshNames) {
          meshNameToRegion.set(mn, r);
        }
      }

      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
        this.gltfLoader.load(
          assetUrl('models/male.glb'),
          (g) => resolve(g),
          (ev) => {
            if (this.disposed || this.activeMode !== 'pbr-muscles') return;
            const pct = ev.total ? Math.round((ev.loaded / ev.total) * 78) + 10 : 45;
            this.callbacks.onLoadingProgress?.('pbr-muscles', Math.min(pct, 88), 'PBR 고해상도 3D 근육 모델 디코딩 중...');
          },
          reject
        );
      });

      if (this.disposed) {
        disposeObjectTree(gltf.scene);
        return;
      }

      if (this.activeMode === 'pbr-muscles') {
        this.callbacks.onLoadingProgress?.('pbr-muscles', 92, 'BVH 가속 충돌 트리 및 한국어 DB 매핑 중...');
      }

      const group = gltf.scene;
      const managed: ManagedMesh[] = [];
      const managedByUid = new Map<string, ManagedMesh[]>();
      const items: SceneItem[] = [];
      const itemsByUid = new Map<string, SceneItem>();

      // Helper to match both single-primitive meshes and multi-primitive child meshes
      const resolveRegionForMesh = (meshObj: THREE.Mesh): RawManifestRegion | undefined => {
        if (meshNameToRegion.has(meshObj.name)) return meshNameToRegion.get(meshObj.name);
        if (meshObj.parent && meshNameToRegion.has(meshObj.parent.name)) {
          return meshNameToRegion.get(meshObj.parent.name);
        }
        const stripped = meshObj.name.replace(/_\d+$/, '');
        if (meshNameToRegion.has(stripped)) return meshNameToRegion.get(stripped);
        return undefined;
      };

      const replacedRawMats = new Set<THREE.Material>();
      const bvhInteractiveGeos = new Set<THREE.BufferGeometry>();
      const bvhContextGeos = new Set<THREE.BufferGeometry>();
      group.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        obj.castShadow = true;
        obj.receiveShadow = true;

        const rawMats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const clonedMats = rawMats.map((m) => {
          replacedRawMats.add(m);
          const cloned = m.clone() as THREE.MeshStandardMaterial;
          cloned.clipShadows = true;
          return cloned;
        });
        obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];

        const reg = resolveRegionForMesh(obj);
        let sceneItem: SceneItem | null = null;
        let contextKind: ManagedMesh['contextKind'] = 'muscle';

        if (reg) {
          const uid = `pbr:${reg.id}`;
          let existing = itemsByUid.get(uid);
          if (!existing) {
            const info = resolveStructureInfo(
              reg.label,
              reg.region === 'achilles-tendon' ? 'tendon' : 'muscle',
              reg.region
            );
            existing = {
              uid,
              infoId: info.id,
              meshName: reg.meshNames[0] || obj.name,
              side: reg.side,
              category: info.category,
              info,
              focusTarget: reg.focus?.target,
              focusDirection: reg.focus?.direction,
              muscleGroupKey: reg.muscle,
            };
            itemsByUid.set(uid, existing);
            items.push(existing);
          }
          sceneItem = existing;
          contextKind = 'muscle';
          obj.userData.uid = uid;

          clonedMats.forEach((cm) => {
            const matLower = (cm.name || '').toLowerCase();
            if (matLower.includes('tendon') || matLower.includes('aponeurosis') || reg.region === 'achilles-tendon') {
              patchStaticTissueMaterial(cm, 'tendon', this.sharedHyperreal, false);
            } else if (cm.normalMap) {
              cm.normalScale?.set(1.32, 1.32);
              patchStaticTissueMaterial(cm, 'muscle-pbr', this.sharedHyperreal, false);
            } else {
              attachTissueAttributes(obj.geometry, existing?.info.pullAxis ?? null, obj.name || reg.id);
              patchStaticTissueMaterial(cm, 'muscle-proced', this.sharedHyperreal, true);
            }
          });
        } else {
          const matName = clonedMats[0]?.name?.toLowerCase() || '';
          const parentName = obj.parent && obj.parent !== group ? obj.parent.name : '';
          const lname = `${obj.name} ${parentName}`.toLowerCase();
          if (matName.includes('neutral') || lname.includes('surface')) {
            contextKind = 'skin';
            clonedMats.forEach((cm) => {
              cm.roughness = 0.44;
              cm.metalness = 0.01;
              patchStaticTissueMaterial(cm, 'skin', this.sharedHyperreal, false);
            });
          } else if (matName.includes('muscle') || matName.includes('tendon') || lname.includes('extensor') || lname.includes('iliotibial')) {
            contextKind = 'muscle';
            clonedMats.forEach((cm) => {
              const ml = (cm.name || '').toLowerCase();
              if (ml.includes('tendon') || ml.includes('aponeurosis') || lname.includes('iliotibial')) {
                patchStaticTissueMaterial(cm, 'tendon', this.sharedHyperreal, false);
              } else if (cm.normalMap) {
                cm.normalScale?.set(1.32, 1.32);
                patchStaticTissueMaterial(cm, 'muscle-pbr', this.sharedHyperreal, false);
              } else {
                attachTissueAttributes(obj.geometry, null, obj.name);
                patchStaticTissueMaterial(cm, 'muscle-proced', this.sharedHyperreal, true);
              }
            });
          } else if (matName.includes('cartilage')) {
            contextKind = 'cartilage';
            clonedMats.forEach((cm) => {
              patchStaticTissueMaterial(cm, 'cartilage', this.sharedHyperreal, false);
            });
          } else {
            contextKind = 'bone';
            attachTissueAttributes(obj.geometry, null, obj.name);
            clonedMats.forEach((cm) => {
              patchStaticTissueMaterial(cm, 'bone', this.sharedHyperreal, true);
            });
          }
        }

        const entry: ManagedMesh = {
          uid: sceneItem ? sceneItem.uid : `ctx:${obj.name}:${managed.length}`,
          mesh: obj,
          item: sceneItem,
          contextKind,
          originalMaterials: clonedMats,
          baseColors: clonedMats.map((cm) => cm.color.clone()),
          baseEmissives: clonedMats.map((cm) => (cm.emissive ? cm.emissive.clone() : new THREE.Color(0x000000))),
          baseOpacities: clonedMats.map((cm) => cm.opacity),
          baseTransparents: clonedMats.map((cm) => cm.transparent),
        };
        managed.push(entry);
        if (sceneItem) bvhInteractiveGeos.add(obj.geometry);
        else bvhContextGeos.add(obj.geometry);
        const list = managedByUid.get(entry.uid);
        if (list) list.push(entry);
        else managedByUid.set(entry.uid, [entry]);
      });
      // Dispose unreferenced source materials (textures remain shared with clonedMats)
      replacedRawMats.forEach((m) => m.dispose());

      this.scene.add(group);
      this.loadedGroups['pbr-muscles'] = group;
      this.loadedManaged['pbr-muscles'] = managed;
      this.loadedManagedByUid['pbr-muscles'] = managedByUid;
      this.loadedItems['pbr-muscles'] = items;
      group.visible = this.activeMode === 'pbr-muscles';
      this.enqueueDeferredBvh('pbr-muscles', [...bvhInteractiveGeos, ...bvhContextGeos]);

      if (this.activeMode === 'pbr-muscles') {
        this.callbacks.onLoadingProgress?.('pbr-muscles', 100, '완료');
      }
    })().finally(() => {
      this.inFlightPbr = null;
    });

    return this.inFlightPbr;
  }

  private async loadFullDissectionModel(): Promise<void> {
    if (this.loadedGroups['full-dissection']) return;
    if (this.inFlightFull) return this.inFlightFull;

    this.inFlightFull = (async () => {
      if (this.activeMode === 'full-dissection') {
        this.callbacks.onLoadingProgress?.('full-dissection', 8, '전신 826개 뼈·근육 정밀 모델 다운로드 중...');
      }

      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
        this.gltfLoader.load(
          assetUrl('models/body.glb'),
          (g) => resolve(g),
          (ev) => {
            if (this.disposed || this.activeMode !== 'full-dissection') return;
            const pct = ev.total ? Math.round((ev.loaded / ev.total) * 76) + 10 : 50;
            this.callbacks.onLoadingProgress?.(
              'full-dissection',
              Math.min(pct, 86),
              'Draco 826개 해부 메쉬 압축 해제 중...'
            );
          },
          reject
        );
      });

      if (this.disposed) {
        disposeObjectTree(gltf.scene);
        return;
      }

      if (this.activeMode === 'full-dissection') {
        this.callbacks.onLoadingProgress?.('full-dissection', 90, '좌표 정규화 및 한국어 해부학 DB 매핑 중...');
      }

      const wrapper = new THREE.Group();
      const rawScene = gltf.scene;
      wrapper.add(rawScene);

      // Normalize body.glb to height = 2.0, feet at Y = 0, centered at X=0, Z=0 (matching male.glb)
      rawScene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(rawScene);
      const size = box.getSize(new THREE.Vector3());
      const scaleFactor = size.y > 0 ? 2.0 / size.y : 1;
      rawScene.scale.setScalar(scaleFactor);
      rawScene.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3().setFromObject(rawScene);
      const scaledCenter = scaledBox.getCenter(new THREE.Vector3());
      rawScene.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);
      wrapper.updateMatrixWorld(true);

      const managed: ManagedMesh[] = [];
      const managedByUid = new Map<string, ManagedMesh[]>();
      const items: SceneItem[] = [];
      const tmpBox = new THREE.Box3();
      const tmpCenter = new THREE.Vector3();
      const replacedRawMats = new Set<THREE.Material>();
      const bvhGeos = new Set<THREE.BufferGeometry>();

      rawScene.traverse((obj) => {
        if (!(obj instanceof THREE.Mesh)) return;
        bvhGeos.add(obj.geometry);

        const rawMats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const matName = (rawMats[0]?.name || '').toLowerCase();
        const isBoneMat = matName.includes('bone');

        const clonedMats = rawMats.map((m) => {
          replacedRawMats.add(m);
          const cloned = m.clone() as THREE.MeshStandardMaterial;
          if (isBoneMat) {
            cloned.color.set('#e6dfd0');
            cloned.roughness = 0.58;
            cloned.metalness = 0.04;
          } else {
            cloned.color.set('#b44444');
            cloned.roughness = 0.52;
            cloned.metalness = 0.06;
          }
          cloned.clipShadows = true;
          return cloned;
        });
        obj.material = Array.isArray(obj.material) ? clonedMats : clonedMats[0];

        const defaultCategory: AnatomyCategory = isBoneMat ? 'bone' : 'muscle';
        const info = resolveStructureInfo(obj.name || 'Unnamed', defaultCategory);

        // Determine anatomical left/right from normalized world X (+X = Left, -X = Right)
        tmpBox.setFromObject(obj);
        tmpBox.getCenter(tmpCenter);
        let side: SideType = 'center';
        if (tmpCenter.x > 0.018) side = 'left';
        else if (tmpCenter.x < -0.018) side = 'right';

        // Refine category visuals & bind histological multi-layer tissue optics for all 826 body.glb meshes
        const xAxisSign = side === 'right' ? -1 : 1;
        const axisHint: [number, number, number] | null = info.pullAxis
          ? [info.pullAxis[0] * xAxisSign, info.pullAxis[1], info.pullAxis[2]]
          : null;
        attachTissueAttributes(obj.geometry, axisHint, obj.name || info.id);
        obj.castShadow = info.category !== 'bursa';
        obj.receiveShadow = true;

        let tissueKind: TissueShaderKind = isBoneMat ? 'bone' : 'muscle-proced';
        if (info.category === 'cartilage') {
          tissueKind = 'cartilage';
          clonedMats.forEach((cm) => {
            cm.color.set('#9ec5d8');
            cm.roughness = 0.42;
          });
        } else if (info.category === 'bursa') {
          tissueKind = 'bursa';
          clonedMats.forEach((cm) => {
            cm.color.set('#60a5fa');
            cm.roughness = 0.35;
          });
        } else if (info.category === 'tendon') {
          tissueKind = 'tendon';
          clonedMats.forEach((cm) => {
            cm.color.set('#d8cbb8');
            cm.roughness = 0.44;
          });
        }
        clonedMats.forEach((cm) => {
          patchStaticTissueMaterial(cm, tissueKind, this.sharedHyperreal, true);
        });

        const uid = `full:${managed.length}:${obj.name}`;
        obj.userData.uid = uid;

        const sceneItem: SceneItem = {
          uid,
          infoId: info.id,
          meshName: obj.name,
          side,
          category: info.category,
          info,
          focusTarget: [tmpCenter.x, tmpCenter.y, tmpCenter.z],
          focusDirection: [tmpCenter.x * 1.4, 0.15, tmpCenter.z >= 0 ? 1 : -1],
        };
        items.push(sceneItem);

        const entry: ManagedMesh = {
          uid,
          mesh: obj,
          item: sceneItem,
          contextKind: info.category === 'bone' || info.category === 'cartilage' ? 'bone' : 'muscle',
          originalMaterials: clonedMats,
          baseColors: clonedMats.map((cm) => cm.color.clone()),
          baseEmissives: clonedMats.map((cm) => (cm.emissive ? cm.emissive.clone() : new THREE.Color(0x000000))),
          baseOpacities: clonedMats.map((cm) => cm.opacity),
          baseTransparents: clonedMats.map((cm) => cm.transparent),
        };
        managed.push(entry);
        managedByUid.set(uid, [entry]);
      });
      replacedRawMats.forEach((m) => m.dispose());

      // If joints haven't been loaded yet, fetch manifest for joint anchors too
      if (this.joints.length === 0) {
        try {
          const resp = await fetch(assetUrl('models/male_manifest.json'));
          if (resp.ok && !this.disposed && this.joints.length === 0) {
            const manifest: RawManifest = await resp.json();
            if (!this.disposed && this.joints.length === 0) {
              this.joints = enrichJoints(manifest.joints || []);
              this.buildJointOverlays();
            }
          }
        } catch {
          // optional
        }
      }

      if (this.disposed) {
        disposeObjectTree(wrapper);
        return;
      }

      this.scene.add(wrapper);
      this.loadedGroups['full-dissection'] = wrapper;
      this.loadedManaged['full-dissection'] = managed;
      this.loadedManagedByUid['full-dissection'] = managedByUid;
      this.loadedItems['full-dissection'] = items;
      wrapper.visible = this.activeMode === 'full-dissection';
      this.enqueueDeferredBvh('full-dissection', [...bvhGeos]);

      if (this.activeMode === 'full-dissection') {
        this.callbacks.onLoadingProgress?.('full-dissection', 100, '완료');
      }
    })().finally(() => {
      this.inFlightFull = null;
    });

    return this.inFlightFull;
  }

  private buildJointOverlays() {
    disposeObjectTree(this.jointOverlayGroup);
    this.jointOverlayGroup.clear();
    this.jointMeshesById.clear();

    for (const j of this.joints) {
      const grp = new THREE.Group();
      grp.position.set(j.position[0], j.position[1], j.position[2]);

      const accentMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.36,
        depthTest: false,
      });
      const wireMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        wireframe: true,
        transparent: true,
        opacity: 0.72,
        depthTest: false,
      });

      if (j.jointType === 'ball-and-socket') {
        const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.044, 18, 14), accentMat);
        sphere.renderOrder = 20;
        const wire = new THREE.Mesh(new THREE.SphereGeometry(0.052, 14, 10), wireMat);
        wire.renderOrder = 21;
        grp.add(sphere, wire);

        // 3 orthogonal orbital rings indicating 3 degrees of freedom
        const ringGeo = new THREE.TorusGeometry(0.068, 0.0024, 8, 40);
        const rMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75, depthTest: false });
        const r1 = new THREE.Mesh(ringGeo, rMat);
        const r2 = new THREE.Mesh(ringGeo, rMat);
        r2.rotation.y = Math.PI / 2;
        const r3 = new THREE.Mesh(ringGeo, rMat);
        r3.rotation.x = Math.PI / 2;
        r1.renderOrder = r2.renderOrder = r3.renderOrder = 22;
        grp.add(r1, r2, r3);
      } else if (j.jointType === 'hinge') {
        // Horizontal cylinder representing 1-axis hinge pin
        const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.11, 18), accentMat);
        cyl.rotation.z = Math.PI / 2;
        cyl.renderOrder = 20;
        const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.115, 14), wireMat);
        wire.rotation.z = Math.PI / 2;
        wire.renderOrder = 21;

        const arcRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.062, 0.003, 8, 36, Math.PI * 1.4),
          new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85, depthTest: false })
        );
        arcRing.rotation.y = Math.PI / 2;
        arcRing.renderOrder = 22;
        grp.add(cyl, wire, arcRing);
      } else {
        // Condyloid (2-axis ellipsoid)
        const ellip = new THREE.Mesh(new THREE.SphereGeometry(0.032, 16, 12), accentMat);
        ellip.scale.set(1.25, 0.75, 0.9);
        ellip.renderOrder = 20;
        const ring1 = new THREE.Mesh(
          new THREE.TorusGeometry(0.052, 0.0022, 8, 32),
          new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.8, depthTest: false })
        );
        const ring2 = ring1.clone();
        ring2.rotation.y = Math.PI / 2;
        ring1.renderOrder = ring2.renderOrder = 22;
        grp.add(ellip, ring1, ring2);
      }

      grp.visible = false;
      this.jointOverlayGroup.add(grp);
      this.jointMeshesById.set(j.id, grp);
    }
  }

  public updateVisualState(partial: Partial<VisualState>) {
    const prevSelected = this.visualState.selectedUid;
    const prevShowForce = this.visualState.showForceVector;
    const prevKine = this.visualState.activeKinesiology;

    this.visualState = { ...this.visualState, ...partial };
    this.applyVisualState();

    if (
      prevSelected !== this.visualState.selectedUid ||
      prevShowForce !== this.visualState.showForceVector ||
      prevKine !== this.visualState.activeKinesiology
    ) {
      this.rebuildForceVector();
    }
  }

  private applyVisualState() {
    const managed = this.loadedManaged[this.activeMode];
    if (!managed) return;

    const st = this.visualState;
    const kine = st.activeKinesiology;

    // Update clipping plane
    const clippingActive = st.clipMode !== 'none';
    if (st.clipMode === 'axial') {
      this.clippingPlane.normal.set(0, -1, 0);
      this.clippingPlane.constant = st.clipValue;
    } else if (st.clipMode === 'sagittal') {
      this.clippingPlane.normal.set(-1, 0, 0);
      this.clippingPlane.constant = st.clipValue;
    }
    const activePlanes = clippingActive ? [this.clippingPlane] : [];

    // Update Joint Overlays visibility
    const highlightedJoints = new Set(kine ? kine.jointAnchorIds : []);
    this.jointMeshesById.forEach((grp, id) => {
      if (kine && highlightedJoints.size > 0) {
        grp.visible = highlightedJoints.has(id);
        grp.scale.setScalar(1.2);
      } else {
        grp.visible = st.showJoints;
        grp.scale.setScalar(1.0);
      }
    });

    const agonistSet = kine ? new Set(kine.agonists) : null;
    const synergistSet = kine ? new Set(kine.synergists) : null;
    const antagonistSet = kine ? new Set(kine.antagonists) : null;
    const kineAgonistMats: THREE.MeshStandardMaterial[] = [];

    for (const m of managed) {
      const item = m.item;

      // 1. Visibility by category & hidden list
      let visible = true;
      if (item) {
        if (st.hiddenUids.has(m.uid)) visible = false;
        else if (item.category === 'muscle' && !st.showMuscles) visible = false;
        else if ((item.category === 'bone' || item.category === 'cartilage') && !st.showBones) visible = false;
        else if ((item.category === 'tendon' || item.category === 'bursa') && !st.showTendonsAndBursae) visible = false;
      } else {
        if (m.contextKind === 'bone' || m.contextKind === 'cartilage') visible = st.showBones;
        else if (m.contextKind === 'muscle') visible = st.showMuscles;
        else if (m.contextKind === 'skin') visible = st.showNeutralSkin;
      }
      m.mesh.visible = visible;
      if (!visible) continue;

      // 2. Determine highlight / transparency role
      const isSelected = m.uid === st.selectedUid;
      const isHovered = m.uid === this.hoveredUid;
      const isQuizTarget = m.uid === st.quizHighlightUid;
      const isQuizFeedback = st.quizFeedback?.uid === m.uid;

      let kineRole: 'agonist' | 'synergist' | 'antagonist' | 'other' | null = null;
      if (kine && item && (item.category === 'muscle' || item.category === 'tendon')) {
        if (agonistSet!.has(item.infoId)) kineRole = 'agonist';
        else if (synergistSet!.has(item.infoId)) kineRole = 'synergist';
        else if (antagonistSet!.has(item.infoId)) kineRole = 'antagonist';
        else kineRole = 'other';
      }

      const isIsolatedOut =
        st.isolatedUid !== null &&
        m.uid !== st.isolatedUid &&
        m.contextKind !== 'bone' &&
        m.contextKind !== 'cartilage' &&
        item?.category !== 'bone' &&
        item?.category !== 'cartilage';

      // 3. Apply material properties (only bump mat.needsUpdate when shader defines actually change!)
      const desiredSide = clippingActive || this.activeMode === 'full-dissection' ? THREE.DoubleSide : THREE.FrontSide;
      for (let idx = 0; idx < m.originalMaterials.length; idx++) {
        const mat = m.originalMaterials[idx];
        const prevTransparent = mat.transparent;
        const prevSide = mat.side;
        const prevClipLen = mat.clippingPlanes ? mat.clippingPlanes.length : 0;

        mat.clippingPlanes = activePlanes;
        mat.side = desiredSide;
        mat.color.copy(m.baseColors[idx]);
        if (mat.emissive) {
          mat.emissive.copy(m.baseEmissives[idx]);
          mat.emissiveIntensity = 0;
        }

        let targetOpacity = m.baseOpacities[idx];
        let forceTransparent = m.baseTransparents[idx];

        // Global muscle X-ray transparency
        const isMuscleLike = item ? item.category === 'muscle' || item.category === 'tendon' : m.contextKind === 'muscle';
        if (isMuscleLike && st.muscleOpacity < 0.99 && !isSelected && kineRole !== 'agonist') {
          targetOpacity = st.muscleOpacity;
          forceTransparent = true;
        }

        if (isIsolatedOut) {
          targetOpacity = Math.min(targetOpacity, 0.11);
          forceTransparent = true;
        }

        if (kineRole === 'agonist') {
          mat.color.lerp(COLOR_KINE_AGONIST, 0.65);
          if (mat.emissive) {
            mat.emissive.set('#ff1e42');
            mat.emissiveIntensity = 0.55;
            kineAgonistMats.push(mat);
          }
          targetOpacity = 1.0;
          forceTransparent = false;
        } else if (kineRole === 'synergist') {
          mat.color.lerp(COLOR_KINE_SYNERGIST, 0.6);
          if (mat.emissive) {
            mat.emissive.set('#d97706');
            mat.emissiveIntensity = 0.32;
          }
          targetOpacity = 1.0;
          forceTransparent = false;
        } else if (kineRole === 'antagonist') {
          mat.color.lerp(COLOR_KINE_ANTAGONIST, 0.65);
          if (mat.emissive) {
            mat.emissive.set('#0284c7');
            mat.emissiveIntensity = 0.36;
          }
          targetOpacity = 0.95;
          forceTransparent = false;
        } else if (kineRole === 'other') {
          targetOpacity = Math.min(targetOpacity, 0.16);
          forceTransparent = true;
        }

        if (isQuizTarget) {
          mat.color.lerp(COLOR_QUIZ_TARGET, 0.65);
          if (mat.emissive) {
            mat.emissive.set('#eab308');
            mat.emissiveIntensity = 0.65;
          }
          targetOpacity = 1.0;
          forceTransparent = false;
        }

        if (isQuizFeedback) {
          const ok = st.quizFeedback!.correct;
          mat.color.lerp(ok ? COLOR_QUIZ_OK : COLOR_QUIZ_FAIL, 0.7);
          if (mat.emissive) {
            mat.emissive.set(ok ? '#059669' : '#dc2626');
            mat.emissiveIntensity = 0.7;
          }
          targetOpacity = 1.0;
          forceTransparent = false;
        }

        if (isSelected && !isQuizTarget) {
          mat.color.lerp(COLOR_SELECTED, 0.45);
          if (mat.emissive) {
            mat.emissive.set('#e11d48');
            mat.emissiveIntensity = 0.48;
          }
          targetOpacity = 1.0;
          forceTransparent = false;
        } else if (isHovered && !isSelected && !isQuizTarget) {
          if (mat.emissive) {
            mat.emissive.set('#38bdf8');
            mat.emissiveIntensity = 0.28;
          }
        }

        mat.opacity = targetOpacity;
        mat.transparent = forceTransparent;
        mat.depthWrite = !forceTransparent;
        if (prevTransparent !== forceTransparent || prevSide !== desiredSide || prevClipLen !== activePlanes.length) {
          mat.needsUpdate = true;
        }
      }
      // Translucent X-ray layers let studio key light cast crisp shadows onto underlying bones
      m.mesh.castShadow = !m.originalMaterials[0]?.transparent && m.item?.category !== 'bursa';
    }
    this.cachedKineAgonistMats = kineAgonistMats;

    // Rebuild zero-allocation pickable mesh cache only when visual state/layers change
    const pickable: THREE.Object3D[] = [];
    for (let i = 0; i < managed.length; i++) {
      const m = managed[i];
      if (!m.mesh.visible) continue;
      if (m.item || !m.originalMaterials[0]?.transparent) {
        pickable.push(m.mesh);
      }
    }
    this.cachedPickableMeshes[this.activeMode] = pickable;
    this.markShadowDirty();
  }

  /**
   * Computes Origin -> Insertion 3D force vector directly from selected mesh vertices
   * projected onto the anatomical pullAxis (mirrored automatically for right side).
   */
  private rebuildForceVector() {
    disposeObjectTree(this.forceVectorGroup);
    this.forceVectorGroup.clear();
    this.forcePulseRings = [];

    if (!this.visualState.showForceVector || !this.visualState.selectedUid) return;
    const managed = this.loadedManaged[this.activeMode];
    if (!managed) return;

    const targets = managed.filter((m) => m.uid === this.visualState.selectedUid);
    if (targets.length === 0 || !targets[0].item || !targets[0].item.info.pullAxis) return;

    const firstItem = targets[0].item;
    const axisHint = firstItem.info.pullAxis!;
    const xSign = firstItem.side === 'right' ? -1 : 1;
    const dir = new THREE.Vector3(axisHint[0] * xSign, axisHint[1], axisHint[2]).normalize();

    // Aggregate sampled vertices across all primitive sub-meshes (muscle belly + tendons)
    const samples: Array<{ proj: number; pt: THREE.Vector3 }> = [];
    const v = new THREE.Vector3();

    for (const target of targets) {
      const posAttr = target.mesh.geometry.attributes.position;
      if (!posAttr || posAttr.count < 3) continue;
      target.mesh.updateWorldMatrix(true, false);
      const matWorld = target.mesh.matrixWorld;
      const stride = Math.max(1, Math.floor(posAttr.count / 450));
      for (let i = 0; i < posAttr.count; i += stride) {
        v.fromBufferAttribute(posAttr, i).applyMatrix4(matWorld);
        samples.push({ proj: v.dot(dir), pt: v.clone() });
      }
    }
    if (samples.length < 6) return;
    samples.sort((a, b) => a.proj - b.proj);

    const bandSize = Math.max(3, Math.floor(samples.length * 0.08));
    const originPt = new THREE.Vector3();
    for (let i = 0; i < bandSize; i++) originPt.add(samples[i].pt);
    originPt.divideScalar(bandSize);

    const insertionPt = new THREE.Vector3();
    for (let i = samples.length - bandSize; i < samples.length; i++) insertionPt.add(samples[i].pt);
    insertionPt.divideScalar(bandSize);

    const span = originPt.distanceTo(insertionPt);
    if (span < 0.03) return;

    // Origin marker (Blue glow sphere — "이는곳 / 기시")
    const originSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.015, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, depthTest: false })
    );
    originSphere.position.copy(originPt);
    originSphere.renderOrder = 30;
    this.forceVectorGroup.add(originSphere);

    const originHalo = new THREE.Mesh(
      new THREE.SphereGeometry(0.025, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.3, depthTest: false })
    );
    originHalo.position.copy(originPt);
    originHalo.renderOrder = 29;
    this.forceVectorGroup.add(originHalo);

    // Insertion marker (Rose cone tip — "닿는곳 / 정지")
    const vecDir = new THREE.Vector3().subVectors(insertionPt, originPt).normalize();
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.017, 0.042, 16),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, depthTest: false })
    );
    cone.position.copy(insertionPt);
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vecDir);
    cone.renderOrder = 30;
    this.forceVectorGroup.add(cone);

    // Glowing shaft tube connecting Origin -> Insertion
    const curve = new THREE.LineCurve3(originPt, insertionPt);
    const tubeGeo = new THREE.TubeGeometry(curve, 16, 0.0045, 8, false);
    const tubeMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
    });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    tube.renderOrder = 28;
    this.forceVectorGroup.add(tube);

    // Animated contraction pulse rings traveling from Insertion -> Origin (direction of muscle pull)
    const ringGeo = new THREE.TorusGeometry(0.014, 0.0028, 8, 24);
    for (let i = 0; i < 3; i++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.85,
        depthTest: false,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), vecDir);
      ring.renderOrder = 31;
      this.forceVectorGroup.add(ring);
      this.forcePulseRings.push({
        mesh: ring,
        start: insertionPt.clone(), // contraction pulls insertion toward origin
        end: originPt.clone(),
        phase: i / 3,
      });
    }
  }

  public setProjection(ortho: boolean) {
    if (this.isOrtho === ortho) return;
    this.isOrtho = ortho;
    this.cameraTween = null;

    const prevCam = this.activeCamera;
    const target = this.controls.target.clone();
    const dist = Math.max(prevCam.position.distanceTo(target), 0.1);
    const dir = prevCam.position.clone().sub(target).normalize();

    if (ortho) {
      const aspect = this.container.clientWidth / Math.max(this.container.clientHeight, 1);
      const halfH = Math.tan(THREE.MathUtils.degToRad(this.perspCamera.fov * 0.5)) * dist;
      this.orthoCamera.left = -halfH * aspect;
      this.orthoCamera.right = halfH * aspect;
      this.orthoCamera.top = halfH;
      this.orthoCamera.bottom = -halfH;
      this.orthoCamera.zoom = 1;
      this.orthoCamera.position.copy(target).addScaledVector(dir, Math.max(dist, 4.0));
      this.orthoCamera.quaternion.copy(prevCam.quaternion);
      this.orthoCamera.updateProjectionMatrix();
      this.activeCamera = this.orthoCamera;
    } else {
      const equivHalfH = this.orthoCamera.top / Math.max(this.orthoCamera.zoom, 0.1);
      const equivDist = THREE.MathUtils.clamp(
        equivHalfH / Math.tan(THREE.MathUtils.degToRad(this.perspCamera.fov * 0.5)),
        this.controls.minDistance,
        this.controls.maxDistance
      );
      this.perspCamera.position.copy(target).addScaledVector(dir, equivDist);
      this.perspCamera.quaternion.copy(prevCam.quaternion);
      this.perspCamera.updateProjectionMatrix();
      this.activeCamera = this.perspCamera;
    }

    this.controls.object = this.activeCamera;
    this.transformControls.camera = this.activeCamera;
    this.controls.target.copy(target);
    this.controls.update();
    this.requestRender();
  }

  public flyToPreset(preset: CameraPresetKey) {
    const isArtic = this.activeMode === 'articulation';
    const aspect = this.container.clientWidth / Math.max(this.container.clientHeight, 1);
    const portraitScale = aspect < 0.78 ? Math.min(1.42, 0.86 / Math.max(aspect, 0.45)) : 1.0;
    const s = (isArtic ? 1.24 : 1.0) * portraitScale;
    const target = new THREE.Vector3(0, isArtic ? 1.12 : 0.98, 0);
    const map: Record<CameraPresetKey, THREE.Vector3> = {
      front: new THREE.Vector3(0, 1.08, 4.25 * s),
      back: new THREE.Vector3(0, 1.08, -4.25 * s),
      left: new THREE.Vector3(4.25 * s, 1.08, 0),
      right: new THREE.Vector3(-4.25 * s, 1.08, 0),
      top: new THREE.Vector3(0, 4.3 * s, 0.35),
      iso: new THREE.Vector3(2.55 * s, 1.55 * s, 3.25 * s),
    };
    const endPos = map[preset];
    if (this.isOrtho) {
      const refDist = endPos.distanceTo(target);
      const targetHalfH = Math.tan(THREE.MathUtils.degToRad(this.perspCamera.fov * 0.5)) * refDist;
      const targetZoom = THREE.MathUtils.clamp(this.orthoCamera.top / Math.max(targetHalfH, 0.1), 0.4, 12.0);
      this.startCameraTween(endPos, target, 580, targetZoom);
    } else {
      this.startCameraTween(endPos, target, 580);
    }
  }

  public flyToPosition(pos: [number, number, number], target: [number, number, number]) {
    const p = new THREE.Vector3(...pos);
    const t = new THREE.Vector3(...target);
    if (this.isOrtho) {
      const refDist = p.distanceTo(t);
      const dir = p.clone().sub(t).normalize();
      const targetHalfH = Math.tan(THREE.MathUtils.degToRad(this.perspCamera.fov * 0.5)) * refDist;
      const targetZoom = THREE.MathUtils.clamp(this.orthoCamera.top / Math.max(targetHalfH, 0.1), 0.4, 12.0);
      this.startCameraTween(t.clone().addScaledVector(dir, Math.max(refDist, 3.6)), t, 650, targetZoom);
    } else {
      this.startCameraTween(p, t, 650);
    }
  }

  public focusItem(uid: string) {
    const matched = this.loadedManagedByUid[this.activeMode]?.get(uid);
    if (!matched || matched.length === 0) return;

    const box = new THREE.Box3();
    for (const m of matched) {
      box.expandByObject(m.mesh);
    }
    const found = matched[0];
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(size.length() * 0.5, 0.12);
    const dist = THREE.MathUtils.clamp(radius * 3.1, 0.72, 2.4);

    let dir: THREE.Vector3;
    if (found.item?.focusDirection) {
      dir = new THREE.Vector3(...found.item.focusDirection).normalize();
    } else {
      dir = new THREE.Vector3(center.x * 1.4, 0.15, center.z >= -0.02 ? 1 : -1).normalize();
    }

    const endTarget = found.item?.focusTarget ? new THREE.Vector3(...found.item.focusTarget) : center;
    if (this.isOrtho) {
      const safeDist = Math.max(dist, 3.4);
      const targetHalfH = Math.tan(THREE.MathUtils.degToRad(this.perspCamera.fov * 0.5)) * dist;
      const targetZoom = THREE.MathUtils.clamp(this.orthoCamera.top / Math.max(targetHalfH, 0.08), 0.4, 12.0);
      this.startCameraTween(endTarget.clone().addScaledVector(dir, safeDist), endTarget, 620, targetZoom);
    } else {
      const endPos = endTarget.clone().addScaledVector(dir, dist);
      this.startCameraTween(endPos, endTarget, 620);
    }
  }

  private startCameraTween(endPos: THREE.Vector3, endTarget: THREE.Vector3, duration = 600, endZoom?: number) {
    this.cameraTween = {
      startPos: this.activeCamera.position.clone(),
      endPos,
      startTarget: this.controls.target.clone(),
      endTarget,
      startZoom: this.isOrtho ? this.orthoCamera.zoom : undefined,
      endZoom: this.isOrtho ? endZoom : undefined,
      startTime: performance.now(),
      duration,
    };
    this.requestRender();
  }

  private raycastInteractive(clientX: number, clientY: number): SceneItem | null {
    const managed = this.loadedManaged[this.activeMode];
    if (!managed) return null;

    const rect = this.canvasRect;
    if (rect.width <= 0 || rect.height <= 0) return null;
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.activeCamera);
    // Disable firstHitOnly while a clipping plane is active so visible cut-interior geometry stays pickable!
    (this.raycaster as unknown as { firstHitOnly: boolean }).firstHitOnly = this.visualState.clipMode === 'none';

    let meshes = this.cachedPickableMeshes[this.activeMode];
    if (!meshes) {
      meshes = [];
      for (let i = 0; i < managed.length; i++) {
        const m = managed[i];
        if (!m.mesh.visible) continue;
        if (m.item || !m.originalMaterials[0]?.transparent) {
          meshes.push(m.mesh);
        }
      }
      this.cachedPickableMeshes[this.activeMode] = meshes;
    }

    const byUid = this.loadedManagedByUid[this.activeMode];
    const hits = this.raycaster.intersectObjects(meshes, false);
    for (const hit of hits) {
      // Respect active clipping plane so clipped-off geometry isn't picked
      if (this.visualState.clipMode !== 'none' && this.clippingPlane.distanceToPoint(hit.point) < 0) {
        continue;
      }
      const uid = hit.object.userData.uid as string | undefined;
      if (!uid) return null; // closest unclipped hit is an opaque context occluder
      const found = byUid?.get(uid)?.[0];
      if (found?.item) return found.item;
    }
    return null;
  }

  private handlePointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch') return;
    if (e.buttons !== 0 || this.isGizmoDragging) return;
    if (this.activeMode === 'articulation' && this.transformControls.axis !== null) return;
    if (this.activeMode === 'pose-studio') return;
    this.pendingHoverPointer = { x: e.clientX, y: e.clientY };
  };

  private processPendingHover() {
    const ptr = this.pendingHoverPointer;
    if (!ptr) return;
    this.pendingHoverPointer = null;

    if (this.activeMode === 'articulation') {
      if (this.isGizmoDragging || this.transformControls.axis !== null) return;
      const bId = this.raycastArticulationBone(ptr.x, ptr.y);
      this.renderer.domElement.style.cursor = bId ? 'pointer' : 'grab';
      return;
    }
    if (this.activeMode === 'pose-studio') return;

    const item = this.raycastInteractive(ptr.x, ptr.y);
    const nextUid = item ? item.uid : null;
    this.renderer.domElement.style.cursor = item ? 'pointer' : 'grab';

    if (nextUid !== this.hoveredUid) {
      this.hoveredUid = nextUid;
      this.applyVisualState();
    }
    this.callbacks.onHoverChange?.(item, item ? ptr : null);
  }

  private handlePointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || this.isGizmoDragging) return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.cameraTween = null; // user takes manual control
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (e.button !== 0 || !this.pointerDownPos) return;
    const dx = e.clientX - this.pointerDownPos.x;
    const dy = e.clientY - this.pointerDownPos.y;
    this.pointerDownPos = null;

    if (this.isGizmoDragging) return;

    const tapThreshold = e.pointerType === 'touch' ? 11 : 5;
    if (Math.hypot(dx, dy) < tapThreshold) {
      if (this.activeMode === 'articulation') {
        const bId = this.raycastArticulationBone(e.clientX, e.clientY);
        if (bId) {
          this.callbacks.onArticulationBoneSelected?.(bId);
        }
        return;
      }
      if (this.activeMode === 'pose-studio') return;
      const item = this.raycastInteractive(e.clientX, e.clientY);
      this.callbacks.onSelectItem?.(item);
    }
  };

  private handlePointerLeave = () => {
    this.pendingHoverPointer = null;
    if (this.hoveredUid !== null) {
      this.hoveredUid = null;
      this.applyVisualState();
    }
    this.callbacks.onHoverChange?.(null, null);
  };

  private handleResize() {
    const width = Math.max(this.container.clientWidth, 1);
    const height = Math.max(this.container.clientHeight, 1);
    const aspect = width / height;
    this.isMobileProfile = this.detectMobileProfile(width);

    this.perspCamera.aspect = aspect;
    this.perspCamera.updateProjectionMatrix();

    const halfH = (this.orthoCamera.top - this.orthoCamera.bottom) / 2;
    this.orthoCamera.left = -halfH * aspect;
    this.orthoCamera.right = halfH * aspect;
    this.orthoCamera.updateProjectionMatrix();

    const dpr = computeOptimalPixelRatio(window.devicePixelRatio, width, height, 2_000_000, this.isMobileProfile);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(width, height);
    this.postProcessor.setSize(width * dpr, height * dpr);
    this.canvasRect = this.renderer.domElement.getBoundingClientRect();
    // Synchronously redraw after resize so WebGL backbuffer never flashes blank!
    if (!this.disposed && !this.contextLost) {
      this.needsRender = false;
      this.renderFrame(true);
      this.scheduleAoRefinement();
    }
  }

  private animate = () => {
    if (this.disposed) return;
    this.animFrameId = requestAnimationFrame(this.animate);

    // Pause all GPU/CPU animation work while browser tab is hidden or context is lost
    if (this.isPageHidden || this.contextLost) return;

    const elapsed = this.clock.getElapsedTime();
    const dt = Math.min(elapsed - this.lastClockTime, 0.08);
    this.lastClockTime = elapsed;

    // Coalesced per-frame hover raycasting (max 1 raycast per animation frame)
    this.processPendingHover();

    let hasContinuousAnim = this.isGizmoDragging;
    let isInteractiveFrame = this.isGizmoDragging || performance.now() < this.interactiveUntilMs;

    // Update Pose Studio AnimationMixer when playing
    if (this.activeMode === 'pose-studio' && this.posePlaying && this.activeAction) {
      const mixer = this.mannequinMixers[this.activeGender];
      if (mixer) {
        mixer.update(dt * this.poseSpeed);
        this.poseNormTime = ((this.activeAction.time % this.poseDuration) + this.poseDuration) % this.poseDuration / this.poseDuration;
        this.applyPoseTweaksAndCenter();
        this.updatePoseSkeletonOverlay();
        this.markShadowDirty(true);
        hasContinuousAnim = true;
        isInteractiveFrame = true;
        if (elapsed - this.lastUiSyncTime > 0.05) {
          this.lastUiSyncTime = elapsed;
          this.callbacks.onPoseTimeUpdate?.(this.poseNormTime, this.poseDuration);
        }
      }
    }

    // Update 74-DOF Anatomical Articulation Motion Clip Player (60Hz+ GPU DQS & live muscle bulge!)
    if (
      this.activeMode === 'articulation' &&
      this.articulationRig &&
      this.articulationMotionClip &&
      this.articulationMotionPlaying &&
      !this.isGizmoDragging
    ) {
      const duration = getMotionDuration(this.articulationMotionClip);
      this.articulationMotionTime += dt * this.articulationMotionSpeed;
      let stoppedAtEnd = false;
      if (this.articulationMotionTime >= duration) {
        if (this.articulationMotionLoop && duration > 0) {
          this.articulationMotionTime = this.articulationMotionTime % duration;
        } else {
          this.articulationMotionTime = duration;
          this.articulationMotionPlaying = false;
          stoppedAtEnd = true;
        }
      }
      const shouldSyncUi = stoppedAtEnd || elapsed - this.lastArticulationMotionUiSync > 0.065;
      if (shouldSyncUi) this.lastArticulationMotionUiSync = elapsed;
      this.evaluateArticulationMotionFrame(shouldSyncUi, stoppedAtEnd);
      hasContinuousAnim = true;
      isInteractiveFrame = !stoppedAtEnd;
      if (stoppedAtEnd) {
        this.markShadowDirty(false);
        this.scheduleAoRefinement();
      }
    }

    // Smooth camera tween (including Orthographic zoom transitions)
    if (this.cameraTween) {
      const t = Math.min((performance.now() - this.cameraTween.startTime) / this.cameraTween.duration, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      this.activeCamera.position.lerpVectors(this.cameraTween.startPos, this.cameraTween.endPos, ease);
      this.controls.target.lerpVectors(this.cameraTween.startTarget, this.cameraTween.endTarget, ease);
      if (this.isOrtho && this.cameraTween.startZoom !== undefined && this.cameraTween.endZoom !== undefined) {
        this.orthoCamera.zoom = THREE.MathUtils.lerp(this.cameraTween.startZoom, this.cameraTween.endZoom, ease);
        this.orthoCamera.updateProjectionMatrix();
      }
      if (t >= 1) {
        this.cameraTween = null;
        this.scheduleAoRefinement();
      } else {
        isInteractiveFrame = true;
      }
      this.needsRender = true;
      hasContinuousAnim = true;
    }

    // Animate contraction pulse rings along Origin <-> Insertion vector
    if (this.forceVectorGroup.visible && this.forcePulseRings.length > 0) {
      for (let i = 0; i < this.forcePulseRings.length; i++) {
        const p = this.forcePulseRings[i];
        const prog = (elapsed * 0.55 + p.phase) % 1;
        p.mesh.position.lerpVectors(p.start, p.end, prog);
        const fade = Math.sin(prog * Math.PI);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.25 + fade * 0.75;
        p.mesh.scale.setScalar(0.85 + fade * 0.35);
      }
      hasContinuousAnim = true;
      isInteractiveFrame = true;
    }

    // Subtle contraction pulse on cached Agonist materials when Kinesiology mode is active
    if (
      (this.activeMode === 'pbr-muscles' || this.activeMode === 'full-dissection') &&
      this.visualState.activeKinesiology &&
      this.cachedKineAgonistMats.length > 0
    ) {
      const pulse = 0.42 + 0.32 * (0.5 + 0.5 * Math.sin(elapsed * 4.2));
      for (let i = 0; i < this.cachedKineAgonistMats.length; i++) {
        this.cachedKineAgonistMats[i].emissiveIntensity = pulse;
      }
      hasContinuousAnim = true;
      isInteractiveFrame = true;
    }

    // Gentle rotation of active joint rings (only when jointOverlayGroup is visible & in anatomy mode)
    if (
      this.jointOverlayGroup.visible &&
      (this.activeMode === 'pbr-muscles' || this.activeMode === 'full-dissection') &&
      this.visualState.showJoints
    ) {
      this.jointMeshesById.forEach((grp) => {
        if (grp.visible) {
          grp.rotation.y = Math.sin(elapsed * 1.4) * 0.25;
        }
      });
      hasContinuousAnim = true;
      isInteractiveFrame = true;
    }

    // OrbitControls.update() returns true while damping inertia is actively moving the camera
    if (this.controls.update()) {
      this.needsRender = true;
      isInteractiveFrame = true;
      this.markInteractive(140);
    }

    // Demand rendering: skip all WebGL draw calls when scene is completely static!
    if (this.needsRender || hasContinuousAnim) {
      this.needsRender = false;
      this.renderFrame(isInteractiveFrame);
    }
  };

  private enqueueDeferredBvh(mode: AtlasMode, geos: THREE.BufferGeometry[]) {
    for (const geo of geos) {
      if (!(geo as unknown as { boundsTree?: unknown }).boundsTree && geo.attributes.position) {
        this.bvhQueue.push({ mode, geo });
      }
    }
    if (this.bvhQueue.length > 0 && !this.bvhScheduled) {
      // Wait 2 animation frames so the first painted 3D frame completes before idle BVH slicing starts
      this.bvhScheduled = true;
      requestAnimationFrame(() => {
        if (this.disposed) return;
        requestAnimationFrame(() => {
          this.bvhScheduled = false;
          if (!this.disposed) this.scheduleBvhPump();
        });
      });
    }
  }

  private scheduleBvhPump() {
    if (this.disposed || this.bvhScheduled || this.bvhQueue.length === 0) return;
    if (!this.bvhQueue.some((e) => e.mode === this.activeMode)) return;
    this.bvhScheduled = true;
    const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
      .requestIdleCallback;
    if (typeof ric === 'function') {
      this.bvhUsesIdleCallback = true;
      this.bvhIdleHandle = ric(() => this.pumpBvhSlice(), { timeout: 250 });
    } else {
      this.bvhUsesIdleCallback = false;
      this.bvhIdleHandle = window.setTimeout(() => this.pumpBvhSlice(), 16);
    }
  }

  private pumpBvhSlice() {
    this.bvhScheduled = false;
    this.bvhIdleHandle = null;
    if (this.disposed) return;

    const start = performance.now();
    const budgetMs = 6;
    while (this.bvhQueue.length > 0) {
      const idx = this.bvhQueue.findIndex((e) => e.mode === this.activeMode);
      if (idx === -1) return;
      const [entry] = this.bvhQueue.splice(idx, 1);
      const geo = entry.geo as THREE.BufferGeometry & {
        boundsTree?: unknown;
        computeBoundsTree?: (opts?: { targetLeafSize?: number }) => void;
      };
      if (!geo.boundsTree && geo.attributes.position) {
        geo.computeBoundsTree?.({ targetLeafSize: 16 });
      }
      if (performance.now() - start >= budgetMs) break;
    }

    if (this.bvhQueue.some((e) => e.mode === this.activeMode)) {
      this.scheduleBvhPump();
    }
  }

  private cancelDeferredBvh() {
    this.bvhQueue.length = 0;
    this.bvhScheduled = false;
    if (this.bvhIdleHandle !== null) {
      if (this.bvhUsesIdleCallback) {
        (window as unknown as { cancelIdleCallback?: (id: number) => void }).cancelIdleCallback?.(this.bvhIdleHandle);
      } else {
        window.clearTimeout(this.bvhIdleHandle);
      }
      this.bvhIdleHandle = null;
    }
  }

  public dispose() {
    this.disposed = true;
    this.cancelDeferredBvh();
    if (this.aoRefinementTimer !== null) {
      window.clearTimeout(this.aoRefinementTimer);
      this.aoRefinementTimer = null;
    }
    cancelAnimationFrame(this.animFrameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerleave', this.handlePointerLeave);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.controls.removeEventListener('change', this.handleControlsChange);
    this.transformControls.removeEventListener('change', this.handleControlsChange);
    this.detachGizmoSafely();
    this.transformControls.dispose();
    this.controls.dispose();

    // Stop and uncache AnimationMixers
    (['male', 'female'] as MannequinGender[]).forEach((g) => {
      const mixer = this.mannequinMixers[g];
      if (mixer) {
        mixer.stopAllAction();
        mixer.uncacheRoot(mixer.getRoot());
      }
    });

    // Dispose all geometries, BVH bounds trees, materials, textures, and skeleton DataTextures
    const sharedMannequinMats = new Set<THREE.Material>(
      Object.values(this.mannequinShaderMats).filter((m): m is THREE.Material => Boolean(m))
    );
    disposeObjectTree(this.scene, sharedMannequinMats);
    sharedMannequinMats.forEach((m) => m.dispose());
    this.articulationRig?.skeleton.dispose();
    this.poseClipCache.clear();
    this.cachedKineAgonistMats = [];

    this.postProcessor.dispose();
    this.dracoLoader.dispose();
    this.toonGradientTex.dispose();
    Object.values(this.envRTByAtmosphere).forEach((rt) => rt?.dispose());
    this.envRTByAtmosphere = {};
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
