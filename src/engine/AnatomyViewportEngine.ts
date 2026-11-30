import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import {
  AnatomicalDofMap,
  AtlasMode,
  AnatomyCategory,
  ArticulationBoneId,
  ArticulationOptions,
  CameraPresetKey,
  JointAnchor,
  KinesiologyPreset,
  MannequinGender,
  MannequinShader,
  MuscleTelemetryItem,
  OpenAnatoMotionClip,
  PoseTweaks,
  SceneItem,
  SideType,
  StudioLighting,
} from '../types/anatomy';
import { resolveStructureInfo } from '../data/bonesDb';
import { enrichJoints } from '../data/kinesiologyDb';
import { createNeutralDofMap, DOF_BY_ID } from '../data/articulationDb';
import { getMotionDuration, sampleMotionClipDofs } from '../data/articulationMotions';
import { AnatomicalRigInstance, buildAnatomicalRigFromBodyGltf } from './AnatomicalRigBuilder';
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
  private envRT: THREE.WebGLRenderTarget;

  private gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader;

  private loadedGroups: Partial<Record<AtlasMode, THREE.Group>> = {};
  private loadedManaged: Partial<Record<AtlasMode, ManagedMesh[]>> = {};
  private loadedItems: Partial<Record<AtlasMode, SceneItem[]>> = {};
  private joints: JointAnchor[] = [];
  private activeMode: AtlasMode = 'pbr-muscles';

  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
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
  private activeShader: MannequinShader = 'plaster';
  private activePoseId = 'land-three-point';
  private activeAction: THREE.AnimationAction | null = null;
  private poseDuration = 1.0;
  private poseNormTime = 0.42;
  private posePlaying = false;
  private poseSpeed = 0.8;
  private poseMirrored = false;
  private showPoseSkeleton = true;
  private poseTweaks: PoseTweaks = { headYaw: 0, headPitch: 0, spineTwist: 0, spineBend: 0, armsRaise: 0 };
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
  private transformControls: TransformControls;
  private isGizmoDragging = false;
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

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.localClippingEnabled = true;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Studio IBL environment for rich PBR muscle fiber normal/roughness response
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.envRT = this.pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.55;

    // 3-point medical & art studio lighting
    this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.55);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff7ed, 1.85);
    this.keyLight.position.set(2.4, 3.2, 3.4);
    this.scene.add(this.keyLight);

    this.fillLight = new THREE.DirectionalLight(0xbae6fd, 0.9);
    this.fillLight.position.set(-2.8, 1.8, 1.8);
    this.scene.add(this.fillLight);

    this.rimLight = new THREE.DirectionalLight(0xfda4af, 0.95);
    this.rimLight.position.set(0.0, 2.5, -3.2);
    this.scene.add(this.rimLight);

    // 3-tone crisp cel-shading gradient map for comic/anime lighting study
    const gradData = new Uint8Array([70, 70, 70, 255, 168, 168, 168, 255, 255, 255, 255, 255]);
    this.toonGradientTex = new THREE.DataTexture(gradData, 3, 1, THREE.RGBAFormat);
    this.toonGradientTex.minFilter = THREE.NearestFilter;
    this.toonGradientTex.magFilter = THREE.NearestFilter;
    this.toonGradientTex.needsUpdate = true;

    // Cameras (framed so full 2m figure sits comfortably between top header & bottom studio dock)
    this.perspCamera = new THREE.PerspectiveCamera(35, width / height, 0.05, 50);
    this.perspCamera.position.set(0, 1.04, 4.25);

    const aspect = width / height;
    const frustumHalf = 1.32;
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

    this.controls = new OrbitControls(this.activeCamera, this.renderer.domElement);
    this.controls.target.set(0, 0.98, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 0.32;
    this.controls.maxDistance = 8.0;
    this.controls.maxPolarAngle = Math.PI * 0.96;
    this.controls.update();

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

    this.transformControls = new TransformControls(this.activeCamera, this.renderer.domElement);
    this.transformControls.setMode('rotate');
    this.transformControls.setSpace('local');
    this.transformControls.setSize(0.58);
    this.scene.add(this.transformControls.getHelper());
    this.transformControls.addEventListener('dragging-changed', (ev) => {
      const dragging = Boolean((ev as unknown as { value: unknown }).value);
      this.isGizmoDragging = dragging;
      this.controls.enabled = !dragging;
      if (dragging && this.articulationMotionPlaying && this.articulationMotionClip) {
        this.articulationMotionPlaying = false;
        this.callbacks.onArticulationMotionDofSnapshot?.({ ...this.articulationDofs });
        this.callbacks.onArticulationMotionTimeUpdate?.(
          this.articulationMotionTime,
          getMotionDuration(this.articulationMotionClip),
          false
        );
      }
    });
    this.transformControls.addEventListener('objectChange', () => {
      if (this.activeMode !== 'articulation' || !this.articulationRig || !this.articulationSelectedBone) return;
      if (!this.isGizmoDragging) return;
      const partial = this.articulationRig.extractDofsFromBone(
        this.articulationSelectedBone,
        this.articulationDofs,
        this.articulationOpts.romClamp
      );
      if (Object.keys(partial).length > 0) {
        const merged = { ...this.articulationDofs };
        const effectivePartial: Partial<AnatomicalDofMap> = {};
        for (const [k, v] of Object.entries(partial)) {
          if (typeof v === 'number') {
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
        this.updateArticulationStrainAndStyle(telemetry);
        this.callbacks.onArticulationDofsDragged?.(effectivePartial);
      }
    });

    // GLTF + Meshopt + Draco loaders
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath(assetUrl('draco/'));
    patchDracoForFileProtocol(this.dracoLoader);
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    // Events
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointerleave', this.handlePointerLeave);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.animate();
  }

  private setupStudioFloor() {
    const ringGeo = new THREE.RingGeometry(0.45, 0.462, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x334155,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const innerRing = new THREE.Mesh(ringGeo, ringMat);
    innerRing.position.y = 0.002;
    this.floorGroup.add(innerRing);

    const outerGeo = new THREE.RingGeometry(0.88, 0.892, 96);
    outerGeo.rotateX(-Math.PI / 2);
    const outerRing = new THREE.Mesh(
      outerGeo,
      new THREE.MeshBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
    );
    outerRing.position.y = 0.001;
    this.floorGroup.add(outerRing);

    const discGeo = new THREE.CircleGeometry(0.88, 64);
    discGeo.rotateX(-Math.PI / 2);
    const discMat = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.45,
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = 0.0;
    this.floorGroup.add(disc);

    // Subtle anatomical compass ticks (Front +Z marker)
    const tickGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0.004, 0.48),
      new THREE.Vector3(0, 0.004, 0.85),
    ]);
    const tickMat = new THREE.LineBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.6 });
    this.floorGroup.add(new THREE.Line(tickGeo, tickMat));

    this.scene.add(this.floorGroup);
  }

  public async loadMode(mode: AtlasMode): Promise<void> {
    this.activeMode = mode;

    // Hide all loaded anatomy groups & toggle studio roots
    (Object.keys(this.loadedGroups) as AtlasMode[]).forEach((k) => {
      const grp = this.loadedGroups[k];
      if (grp) grp.visible = k === mode;
    });
    this.poseStudioRoot.visible = mode === 'pose-studio';
    this.articulationRoot.visible = mode === 'articulation';
    this.forceVectorGroup.visible = mode === 'pbr-muscles' || mode === 'full-dissection';
    this.jointOverlayGroup.visible = mode === 'pbr-muscles' || mode === 'full-dissection';

    if (mode !== 'articulation') {
      this.transformControls.detach();
    }

    if (mode === 'pose-studio') {
      await this.ensureMannequinLoaded(this.activeGender);
      await this.loadPose(this.activePoseId, this.poseNormTime, this.posePlaying);
      this.flyToPreset('front');
      this.callbacks.onModelLoaded?.('pose-studio', [], this.joints);
      return;
    }

    if (mode === 'articulation') {
      await this.ensureArticulationRigLoaded();
      this.applyArticulationCurrentState();
      this.flyToPreset('front');
      this.callbacks.onModelLoaded?.('articulation', [], this.joints);
      return;
    }

    if (this.loadedGroups[mode] && this.loadedItems[mode]) {
      this.applyVisualState();
      this.rebuildForceVector();
      this.callbacks.onModelLoaded?.(mode, this.loadedItems[mode]!, this.joints);
      return;
    }

    if (mode === 'pbr-muscles') {
      await this.loadPbrMusclesModel();
    } else {
      await this.loadFullDissectionModel();
    }

    this.applyVisualState();
    this.rebuildForceVector();
  }

  // ===================== ANATOMICAL ARTICULATION LAB METHODS =====================

  private async ensureArticulationRigLoaded(): Promise<void> {
    if (this.articulationRig) return;

    this.callbacks.onLoadingProgress?.('articulation', 10, '64-본 전신 해부학 스켈레톤 및 GPU 스키닝 구축 중...');
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      this.gltfLoader.load(
        assetUrl('models/body.glb'),
        (g) => resolve(g),
        (ev) => {
          const pct = ev.total ? Math.round((ev.loaded / ev.total) * 70) + 12 : 55;
          this.callbacks.onLoadingProgress?.('articulation', Math.min(pct, 85), '실제 뼈·근육 826개 메쉬 디코딩 중...');
        },
        reject
      );
    });

    this.callbacks.onLoadingProgress?.('articulation', 90, '관절 피벗 계층 및 근섬유 스킨 가중치 계산 중...');
    const rig = buildAnatomicalRigFromBodyGltf(gltf.scene);
    this.articulationRig = rig;
    this.articulationRoot.add(rig.rigRoot);
    this.callbacks.onLoadingProgress?.('articulation', 100, '완료');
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
  }

  private syncTransformGizmo() {
    if (
      this.activeMode !== 'articulation' ||
      !this.articulationRig ||
      !this.articulationOpts.gizmoEnabled ||
      !this.articulationSelectedBone
    ) {
      this.transformControls.detach();
      return;
    }

    const bone = this.articulationRig.bones.get(this.articulationSelectedBone);
    if (!bone) {
      this.transformControls.detach();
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
      } else if (bId === 'mandible' || bId.startsWith('knee_')) {
        // Hinge + Axial
        this.transformControls.showX = true;
        this.transformControls.showY = true;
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
    this.articulationRig.rigRoot.updateMatrixWorld(true);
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
    this.startCameraTween(wp.clone().addScaledVector(dir, dist), wp, 520);
  }

  private raycastArticulationBone(clientX: number, clientY: number): ArticulationBoneId | null {
    if (!this.articulationRig) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.activeCamera);

    // 1. Prioritize clickable 3D joint pivot spheres first (instant & unambiguous!)
    const pivots = Array.from(this.articulationRig.pivotMarkers.values()).filter((m) => m.visible);
    if (pivots.length > 0) {
      const pHits = this.raycaster.intersectObjects(pivots, false);
      if (pHits.length > 0) {
        const bId = pHits[0].object.userData.articulationBoneId as ArticulationBoneId | undefined;
        if (bId) return bId;
      }
    }

    // 2. Fallback: raycast visible rigid bones directly
    const boneMeshes = this.articulationRig.meshes
      .filter((rm) => rm.isBone && rm.mesh.visible)
      .map((rm) => rm.mesh);
    const hits = this.raycaster.intersectObjects(boneMeshes, false);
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
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false });
      const line = new THREE.Line(geo, mat);
      line.renderOrder = 40;
      return line;
    };

    this.poseSkelLines.shoulder = mkLine(2, 0x38bdf8); // Cyan: shoulder tilt
    this.poseSkelLines.pelvis = mkLine(2, 0xf43f5e); // Rose: pelvis tilt (contrapposto)
    this.poseSkelLines.spine = mkLine(7, 0xfbbf24); // Amber: Line of action spine curve
    this.poseSkelLines.plumb = mkLine(2, 0x10b981); // Emerald: center-of-gravity plumb line

    const limbGeo = new THREE.BufferGeometry();
    limbGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12 * 2 * 3), 3));
    const limbMat = new THREE.LineBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.85, depthTest: false });
    const limbs = new THREE.LineSegments(limbGeo, limbMat);
    limbs.renderOrder = 39;
    this.poseSkelLines.limbs = limbs;

    const ringGeo = new THREE.RingGeometry(0.038, 0.052, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthTest: false,
    });
    const plumbRing = new THREE.Mesh(ringGeo, ringMat);
    plumbRing.renderOrder = 41;
    this.poseSkelLines.plumbRing = plumbRing;

    const dotGeo = new THREE.SphereGeometry(0.017, 12, 10);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false });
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
    // Toggle visibility of cached mannequins
    (['male', 'female'] as MannequinGender[]).forEach((g) => {
      const m = this.mannequins[g];
      if (m) m.visible = g === gender;
    });

    if (this.mannequins[gender]) {
      this.applyMannequinShader(this.activeShader);
      this.applyMannequinMirror();
      return;
    }

    const url = assetUrl(gender === 'male' ? 'poses/mannequin-male.glb' : 'poses/mannequin-female.glb');
    this.callbacks.onLoadingProgress?.('pose-studio', 20, `${gender === 'male' ? '남성' : '여성'} CC0 드로잉 마네킹 불러오는 중...`);

    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      this.gltfLoader.load(
        url,
        (g) => resolve(g),
        (ev) => {
          const pct = ev.total ? Math.round((ev.loaded / ev.total) * 65) + 20 : 60;
          this.callbacks.onLoadingProgress?.('pose-studio', Math.min(pct, 88), '66-본 스켈레톤 마네킹 준비 중...');
        },
        reject
      );
    });

    const wrapper = new THREE.Group();
    const model = gltf.scene;
    const baseScale = 1.07; // 1.83m -> ~1.96m matching anatomy viewport framing
    model.scale.setScalar(baseScale);
    wrapper.add(model);

    const boneMap = new Map<string, THREE.Bone>();
    model.traverse((obj) => {
      if (obj instanceof THREE.Bone) {
        boneMap.set(obj.name, obj);
      }
      if (obj instanceof THREE.SkinnedMesh || obj instanceof THREE.Mesh) {
        obj.frustumCulled = false; // prevent culling during dramatic flips/jumps
      }
    });

    this.poseStudioRoot.add(wrapper);
    this.mannequins[gender] = wrapper;
    this.mannequinBones[gender] = boneMap;
    this.mannequinMixers[gender] = new THREE.AnimationMixer(model);

    (['male', 'female'] as MannequinGender[]).forEach((g) => {
      const m = this.mannequins[g];
      if (m) m.visible = g === gender;
    });

    this.applyMannequinShader(this.activeShader);
    this.applyMannequinMirror();
    this.callbacks.onLoadingProgress?.('pose-studio', 100, '완료');
  }

  public async setMannequinGender(gender: MannequinGender): Promise<void> {
    this.activeGender = gender;
    if (this.activeMode !== 'pose-studio') return;
    await this.ensureMannequinLoaded(gender);
    await this.loadPose(this.activePoseId, this.poseNormTime, this.posePlaying);
  }

  public setMannequinShader(shader: MannequinShader): void {
    this.activeShader = shader;
    this.applyMannequinShader(shader);
  }

  private applyMannequinShader(shader: MannequinShader) {
    const createMat = (): THREE.Material => {
      if (shader === 'wood') {
        return new THREE.MeshStandardMaterial({
          color: 0xd4a373,
          roughness: 0.6,
          metalness: 0.04,
          side: THREE.DoubleSide,
        });
      }
      if (shader === 'cel') {
        return new THREE.MeshToonMaterial({
          color: 0xe2e8f0,
          gradientMap: this.toonGradientTex,
          side: THREE.DoubleSide,
        });
      }
      if (shader === 'wire') {
        return new THREE.MeshStandardMaterial({
          color: 0x64748b,
          roughness: 0.5,
          metalness: 0.1,
          wireframe: true,
          side: THREE.DoubleSide,
        });
      }
      // plaster (classic matte sculptor's clay/gypsum for value study)
      return new THREE.MeshStandardMaterial({
        color: 0xe8e2d8,
        roughness: 0.78,
        metalness: 0.02,
        side: THREE.DoubleSide,
      });
    };

    const mat = createMat();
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
    this.updatePoseSkeletonOverlay();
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
  }

  public async loadPose(poseId: string, normTime = 0.45, autoPlay = false): Promise<void> {
    this.activePoseId = poseId;
    this.posePlaying = autoPlay;
    await this.ensureMannequinLoaded(this.activeGender);

    let clip = this.poseClipCache.get(poseId);
    if (!clip) {
      const gltf = await new Promise<{ animations: THREE.AnimationClip[] }>((resolve, reject) => {
        this.gltfLoader.load(assetUrl(`poses/animations/${poseId}.glb`), (g) => resolve(g), undefined, reject);
      });
      if (!gltf.animations || gltf.animations.length === 0) return;
      clip = gltf.animations[0];
      this.poseClipCache.set(poseId, clip);
    }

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

    this.callbacks.onPoseLoaded?.(poseId, this.poseDuration);
    this.callbacks.onPoseTimeUpdate?.(this.poseNormTime, this.poseDuration);
  }

  public setPosePlaying(playing: boolean) {
    this.posePlaying = playing;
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
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(xDeg * deg, yDeg * deg, zDeg * deg, 'YXZ'));
      b.quaternion.multiply(q);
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
      const pw = new THREE.Vector3();
      pelvis.getWorldPosition(pw);
      wrapper.position.set(-pw.x, 0, -pw.z);
      wrapper.updateMatrixWorld(true);
    }
  }

  private updatePoseSkeletonOverlay() {
    if (!this.showPoseSkeleton || this.activeMode !== 'pose-studio') return;
    const bones = this.mannequinBones[this.activeGender];
    if (!bones) return;

    const getPos = (name: string): THREE.Vector3 | null => {
      const b = bones.get(name);
      if (!b) return null;
      return b.getWorldPosition(new THREE.Vector3());
    };

    const setLinePts = (line: THREE.Line | undefined, pts: Array<THREE.Vector3 | null>) => {
      if (!line) return;
      const valid = pts.filter((p): p is THREE.Vector3 => p !== null);
      if (valid.length < 2) return;
      const attr = line.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < valid.length && i < attr.count; i++) {
        attr.setXYZ(i, valid[i].x, valid[i].y, valid[i].z);
      }
      attr.needsUpdate = true;
    };

    const pelvis = getPos('pelvis');
    const s1 = getPos('spine_01');
    const s2 = getPos('spine_02');
    const s3 = getPos('spine_03');
    const neck = getPos('neck_01');
    const head = getPos('head');
    const headTop = getPos('head_leaf') || (head ? head.clone().add(new THREE.Vector3(0, 0.14, 0)) : null);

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
      const floorPt = new THREE.Vector3(pelvis.x, 0.006, pelvis.z);
      setLinePts(this.poseSkelLines.plumb, [pelvis, floorPt]);
      if (this.poseSkelLines.plumbRing) {
        this.poseSkelLines.plumbRing.position.copy(floorPt);
      }
    }

    // Limbs LineSegments
    const segPairs: Array<[THREE.Vector3 | null, THREE.Vector3 | null]> = [
      [uaL, laL],
      [laL, hL],
      [uaR, laR],
      [laR, hR],
      [thL, caL],
      [caL, ftL],
      [ftL, baL],
      [thR, caR],
      [caR, ftR],
      [ftR, baR],
      [s3, uaL],
      [s3, uaR],
    ];
    if (this.poseSkelLines.limbs) {
      const attr = this.poseSkelLines.limbs.geometry.attributes.position as THREE.BufferAttribute;
      let idx = 0;
      for (const [a, b] of segPairs) {
        if (a && b) {
          attr.setXYZ(idx++, a.x, a.y, a.z);
          attr.setXYZ(idx++, b.x, b.y, b.z);
        } else {
          attr.setXYZ(idx++, 0, -10, 0);
          attr.setXYZ(idx++, 0, -10, 0);
        }
      }
      attr.needsUpdate = true;
    }

    // Joint spheres
    const dotPts = [pelvis, s2, neck, head, uaL, laL, hL, uaR, laR, hR, thL, caL, ftL, thR, caR, ftR];
    if (this.poseSkelLines.jointDots) {
      const m4 = new THREE.Matrix4();
      dotPts.forEach((pt, i) => {
        if (pt) m4.makeTranslation(pt.x, pt.y, pt.z);
        else m4.makeTranslation(0, -10, 0);
        this.poseSkelLines.jointDots!.setMatrixAt(i, m4);
      });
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

    // Higher contrast lowers ambient/fill and intensifies directional key light for crisp shadow shapes
    const c = THREE.MathUtils.clamp(lighting.contrast, 0, 1);
    this.keyLight.intensity = 1.65 + c * 1.45;
    this.fillLight.intensity = Math.max(0.06, 0.95 - c * 0.85);
    this.hemiLight.intensity = Math.max(0.1, 0.58 - c * 0.44);
    this.rimLight.intensity = 0.65 + c * 0.55;
    this.scene.environmentIntensity = Math.max(0.12, 0.58 - c * 0.42);
  }

  public resetDefaultLighting() {
    this.hemiLight.intensity = 0.55;
    this.keyLight.position.set(2.4, 3.2, 3.4);
    this.keyLight.intensity = 1.85;
    this.fillLight.position.set(-2.8, 1.8, 1.8);
    this.fillLight.intensity = 0.9;
    this.rimLight.position.set(0.0, 2.5, -3.2);
    this.rimLight.intensity = 0.95;
    this.scene.environmentIntensity = 0.55;
  }

  public setFov(fov: number) {
    const clamped = THREE.MathUtils.clamp(fov, 18, 78);
    this.perspCamera.fov = clamped;
    this.perspCamera.updateProjectionMatrix();
  }

  public captureSnapshot(grayscale = false): string {
    this.renderer.render(this.scene, this.activeCamera);
    const srcCanvas = this.renderer.domElement;
    if (!grayscale) {
      return srcCanvas.toDataURL('image/png');
    }
    const out = document.createElement('canvas');
    out.width = srcCanvas.width;
    out.height = srcCanvas.height;
    const ctx = out.getContext('2d');
    if (!ctx) return srcCanvas.toDataURL('image/png');
    ctx.filter = 'grayscale(1) contrast(1.14)';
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
    this.callbacks.onLoadingProgress?.('pbr-muscles', 5, '해부학 매니페스트 불러오는 중...');
    const manifestResp = await fetch(assetUrl('models/male_manifest.json'));
    const manifest: RawManifest = await manifestResp.json();

    this.joints = enrichJoints(manifest.joints || []);
    this.buildJointOverlays();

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
          const pct = ev.total ? Math.round((ev.loaded / ev.total) * 78) + 10 : 45;
          this.callbacks.onLoadingProgress?.('pbr-muscles', Math.min(pct, 88), 'PBR 고해상도 3D 근육 모델 디코딩 중...');
        },
        reject
      );
    });

    this.callbacks.onLoadingProgress?.('pbr-muscles', 92, 'BVH 가속 충돌 트리 및 한국어 DB 매핑 중...');

    const group = gltf.scene;
    const managed: ManagedMesh[] = [];
    const items: SceneItem[] = [];
    const itemsByUid = new Map<string, SceneItem>();

    // Helper to match both single-primitive meshes and multi-primitive child meshes
    // (Three.js GLTFLoader splits multi-material glTF meshes into a parent Group named <meshName>
    //  with child Meshes named <meshName>_1, <meshName>_2, ...)
    const resolveRegionForMesh = (meshObj: THREE.Mesh): RawManifestRegion | undefined => {
      if (meshNameToRegion.has(meshObj.name)) return meshNameToRegion.get(meshObj.name);
      if (meshObj.parent && meshNameToRegion.has(meshObj.parent.name)) {
        return meshNameToRegion.get(meshObj.parent.name);
      }
      const stripped = meshObj.name.replace(/_\d+$/, '');
      if (meshNameToRegion.has(stripped)) return meshNameToRegion.get(stripped);
      return undefined;
    };

    group.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry.computeBoundsTree?.();

      const rawMats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const clonedMats = rawMats.map((m) => {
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
      } else {
        const matName = clonedMats[0]?.name?.toLowerCase() || '';
        const parentName = obj.parent && obj.parent !== group ? obj.parent.name : '';
        const lname = `${obj.name} ${parentName}`.toLowerCase();
        if (matName.includes('neutral') || lname.includes('surface')) {
          contextKind = 'skin';
          clonedMats.forEach((cm) => {
            cm.roughness = 0.72;
            cm.metalness = 0.04;
          });
        } else if (matName.includes('muscle') || matName.includes('tendon') || lname.includes('extensor') || lname.includes('iliotibial')) {
          contextKind = 'muscle';
        } else if (matName.includes('cartilage')) {
          contextKind = 'cartilage';
        } else if (matName.includes('bone') || lname.includes('sternum') || lname.includes('atlas-c1')) {
          contextKind = 'bone';
        } else {
          contextKind = 'bone';
        }
      }

      managed.push({
        uid: sceneItem ? sceneItem.uid : `ctx:${obj.name}:${managed.length}`,
        mesh: obj,
        item: sceneItem,
        contextKind,
        originalMaterials: clonedMats,
        baseColors: clonedMats.map((cm) => cm.color.clone()),
        baseEmissives: clonedMats.map((cm) => (cm.emissive ? cm.emissive.clone() : new THREE.Color(0x000000))),
        baseOpacities: clonedMats.map((cm) => cm.opacity),
        baseTransparents: clonedMats.map((cm) => cm.transparent),
      });
    });

    this.scene.add(group);
    this.loadedGroups['pbr-muscles'] = group;
    this.loadedManaged['pbr-muscles'] = managed;
    this.loadedItems['pbr-muscles'] = items;
    group.visible = this.activeMode === 'pbr-muscles';

    this.callbacks.onLoadingProgress?.('pbr-muscles', 100, '완료');
    this.callbacks.onModelLoaded?.('pbr-muscles', items, this.joints);
  }

  private async loadFullDissectionModel(): Promise<void> {
    this.callbacks.onLoadingProgress?.('full-dissection', 8, '전신 826개 뼈·근육 정밀 모델 다운로드 중...');

    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      this.gltfLoader.load(
        assetUrl('models/body.glb'),
        (g) => resolve(g),
        (ev) => {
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

    this.callbacks.onLoadingProgress?.('full-dissection', 90, '좌표 정규화 및 한국어 해부학 DB 매핑 중...');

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
    const items: SceneItem[] = [];
    const tmpBox = new THREE.Box3();
    const tmpCenter = new THREE.Vector3();

    rawScene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry.computeBoundsTree?.();

      const rawMats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const matName = (rawMats[0]?.name || '').toLowerCase();
      const isBoneMat = matName.includes('bone');

      const clonedMats = rawMats.map((m) => {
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

      // Refine category visuals for bursae/tendons/cartilage
      if (info.category === 'cartilage') {
        clonedMats.forEach((cm) => {
          cm.color.set('#9ec5d8');
          cm.roughness = 0.42;
        });
      } else if (info.category === 'bursa') {
        clonedMats.forEach((cm) => {
          cm.color.set('#60a5fa');
          cm.roughness = 0.35;
        });
      } else if (info.category === 'tendon') {
        clonedMats.forEach((cm) => {
          cm.color.set('#d8cbb8');
          cm.roughness = 0.48;
        });
      }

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

      managed.push({
        uid,
        mesh: obj,
        item: sceneItem,
        contextKind: info.category === 'bone' || info.category === 'cartilage' ? 'bone' : 'muscle',
        originalMaterials: clonedMats,
        baseColors: clonedMats.map((cm) => cm.color.clone()),
        baseEmissives: clonedMats.map((cm) => (cm.emissive ? cm.emissive.clone() : new THREE.Color(0x000000))),
        baseOpacities: clonedMats.map((cm) => cm.opacity),
        baseTransparents: clonedMats.map((cm) => cm.transparent),
      });
    });

    // If joints haven't been loaded yet, fetch manifest for joint anchors too
    if (this.joints.length === 0) {
      try {
        const resp = await fetch(assetUrl('models/male_manifest.json'));
        const manifest: RawManifest = await resp.json();
        this.joints = enrichJoints(manifest.joints || []);
        this.buildJointOverlays();
      } catch {
        // optional
      }
    }

    this.scene.add(wrapper);
    this.loadedGroups['full-dissection'] = wrapper;
    this.loadedManaged['full-dissection'] = managed;
    this.loadedItems['full-dissection'] = items;
    wrapper.visible = this.activeMode === 'full-dissection';

    this.callbacks.onLoadingProgress?.('full-dissection', 100, '완료');
    this.callbacks.onModelLoaded?.('full-dissection', items, this.joints);
  }

  private buildJointOverlays() {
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
        if (kine.agonists.includes(item.infoId)) kineRole = 'agonist';
        else if (kine.synergists.includes(item.infoId)) kineRole = 'synergist';
        else if (kine.antagonists.includes(item.infoId)) kineRole = 'antagonist';
        else kineRole = 'other';
      }

      const isIsolatedOut =
        st.isolatedUid !== null &&
        m.uid !== st.isolatedUid &&
        m.contextKind !== 'bone' &&
        m.contextKind !== 'cartilage' &&
        item?.category !== 'bone' &&
        item?.category !== 'cartilage';

      // 3. Apply material properties
      m.originalMaterials.forEach((mat, idx) => {
        mat.clippingPlanes = activePlanes;
        // Keep full-dissection meshes DoubleSide to prevent hollow backface artifacts on close-up skull/oral cavity
        mat.side = clippingActive || this.activeMode === 'full-dissection' ? THREE.DoubleSide : THREE.FrontSide;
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
          mat.color.lerp(new THREE.Color('#ff2e54'), 0.65);
          if (mat.emissive) {
            mat.emissive.set('#ff1e42');
            mat.emissiveIntensity = 0.55;
          }
          targetOpacity = 1.0;
          forceTransparent = false;
        } else if (kineRole === 'synergist') {
          mat.color.lerp(new THREE.Color('#f59e0b'), 0.6);
          if (mat.emissive) {
            mat.emissive.set('#d97706');
            mat.emissiveIntensity = 0.32;
          }
          targetOpacity = 1.0;
          forceTransparent = false;
        } else if (kineRole === 'antagonist') {
          mat.color.lerp(new THREE.Color('#38bdf8'), 0.65);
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
          mat.color.lerp(new THREE.Color('#facc15'), 0.65);
          if (mat.emissive) {
            mat.emissive.set('#eab308');
            mat.emissiveIntensity = 0.65;
          }
          targetOpacity = 1.0;
          forceTransparent = false;
        }

        if (isQuizFeedback) {
          const ok = st.quizFeedback!.correct;
          mat.color.lerp(new THREE.Color(ok ? '#10b981' : '#ef4444'), 0.7);
          if (mat.emissive) {
            mat.emissive.set(ok ? '#059669' : '#dc2626');
            mat.emissiveIntensity = 0.7;
          }
          targetOpacity = 1.0;
          forceTransparent = false;
        }

        if (isSelected && !isQuizTarget) {
          mat.color.lerp(new THREE.Color('#fb7185'), 0.45);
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
        mat.depthWrite = !forceTransparent || targetOpacity > 0.85;
        mat.needsUpdate = true;
      });
    }
  }

  /**
   * Computes Origin -> Insertion 3D force vector directly from selected mesh vertices
   * projected onto the anatomical pullAxis (mirrored automatically for right side).
   */
  private rebuildForceVector() {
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

    const prevCam = this.activeCamera;
    const target = this.controls.target.clone();
    const dist = prevCam.position.distanceTo(target);

    if (ortho) {
      const aspect = this.container.clientWidth / Math.max(this.container.clientHeight, 1);
      const halfH = Math.tan(THREE.MathUtils.degToRad(this.perspCamera.fov * 0.5)) * dist;
      this.orthoCamera.left = -halfH * aspect;
      this.orthoCamera.right = halfH * aspect;
      this.orthoCamera.top = halfH;
      this.orthoCamera.bottom = -halfH;
      this.orthoCamera.zoom = 1;
      this.orthoCamera.position.copy(prevCam.position);
      this.orthoCamera.quaternion.copy(prevCam.quaternion);
      this.orthoCamera.updateProjectionMatrix();
      this.activeCamera = this.orthoCamera;
    } else {
      this.perspCamera.position.copy(prevCam.position);
      this.perspCamera.quaternion.copy(prevCam.quaternion);
      this.perspCamera.updateProjectionMatrix();
      this.activeCamera = this.perspCamera;
    }

    this.controls.object = this.activeCamera;
    this.transformControls.camera = this.activeCamera;
    this.controls.target.copy(target);
    this.controls.update();
  }

  public flyToPreset(preset: CameraPresetKey) {
    const isArtic = this.activeMode === 'articulation';
    const s = isArtic ? 1.24 : 1.0;
    const target = new THREE.Vector3(0, isArtic ? 1.12 : 0.98, 0);
    const map: Record<CameraPresetKey, THREE.Vector3> = {
      front: new THREE.Vector3(0, 1.08, 4.25 * s),
      back: new THREE.Vector3(0, 1.08, -4.25 * s),
      left: new THREE.Vector3(4.25 * s, 1.08, 0),
      right: new THREE.Vector3(-4.25 * s, 1.08, 0),
      top: new THREE.Vector3(0, 4.3 * s, 0.35),
      iso: new THREE.Vector3(2.55 * s, 1.55 * s, 3.25 * s),
    };
    this.startCameraTween(map[preset], target, 580);
  }

  public flyToPosition(pos: [number, number, number], target: [number, number, number]) {
    this.startCameraTween(new THREE.Vector3(...pos), new THREE.Vector3(...target), 650);
  }

  public focusItem(uid: string) {
    const managed = this.loadedManaged[this.activeMode];
    if (!managed) return;
    const matched = managed.filter((m) => m.uid === uid);
    if (matched.length === 0) return;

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
    const endPos = endTarget.clone().addScaledVector(dir, dist);
    this.startCameraTween(endPos, endTarget, 620);
  }

  private startCameraTween(endPos: THREE.Vector3, endTarget: THREE.Vector3, duration = 600) {
    this.cameraTween = {
      startPos: this.activeCamera.position.clone(),
      endPos,
      startTarget: this.controls.target.clone(),
      endTarget,
      startTime: performance.now(),
      duration,
    };
  }

  private raycastInteractive(clientX: number, clientY: number): SceneItem | null {
    const managed = this.loadedManaged[this.activeMode];
    if (!managed) return null;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointer, this.activeCamera);
    (this.raycaster as unknown as { firstHitOnly: boolean }).firstHitOnly = true;

    const meshes: THREE.Object3D[] = [];
    for (const m of managed) {
      if (m.item && m.mesh.visible) meshes.push(m.mesh);
    }

    const hits = this.raycaster.intersectObjects(meshes, false);
    for (const hit of hits) {
      // Respect active clipping plane so clipped-off geometry isn't picked
      if (this.visualState.clipMode !== 'none' && this.clippingPlane.distanceToPoint(hit.point) < 0) {
        continue;
      }
      const uid = hit.object.userData.uid as string | undefined;
      if (!uid) continue;
      const found = managed.find((m) => m.uid === uid);
      if (found?.item) return found.item;
    }
    return null;
  }

  private handlePointerMove = (e: PointerEvent) => {
    if (this.activeMode === 'articulation') {
      if (this.isGizmoDragging) return;
      const bId = this.raycastArticulationBone(e.clientX, e.clientY);
      this.renderer.domElement.style.cursor = bId ? 'pointer' : 'grab';
      return;
    }
    const item = this.raycastInteractive(e.clientX, e.clientY);
    const nextUid = item ? item.uid : null;
    this.renderer.domElement.style.cursor = item ? 'pointer' : 'grab';

    if (nextUid !== this.hoveredUid) {
      this.hoveredUid = nextUid;
      this.applyVisualState();
    }
    this.callbacks.onHoverChange?.(item, item ? { x: e.clientX, y: e.clientY } : null);
  };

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

    if (Math.hypot(dx, dy) < 5) {
      if (this.activeMode === 'articulation') {
        const bId = this.raycastArticulationBone(e.clientX, e.clientY);
        if (bId) {
          this.callbacks.onArticulationBoneSelected?.(bId);
        }
        return;
      }
      const item = this.raycastInteractive(e.clientX, e.clientY);
      this.callbacks.onSelectItem?.(item);
    }
  };

  private handlePointerLeave = () => {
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

    this.perspCamera.aspect = aspect;
    this.perspCamera.updateProjectionMatrix();

    const halfH = (this.orthoCamera.top - this.orthoCamera.bottom) / 2;
    this.orthoCamera.left = -halfH * aspect;
    this.orthoCamera.right = halfH * aspect;
    this.orthoCamera.updateProjectionMatrix();

    this.renderer.setSize(width, height);
  }

  private animate = () => {
    if (this.disposed) return;
    this.animFrameId = requestAnimationFrame(this.animate);

    const elapsed = this.clock.getElapsedTime();
    const dt = Math.min(elapsed - this.lastClockTime, 0.08);
    this.lastClockTime = elapsed;

    // Update Pose Studio AnimationMixer when playing
    if (this.activeMode === 'pose-studio' && this.posePlaying && this.activeAction) {
      const mixer = this.mannequinMixers[this.activeGender];
      if (mixer) {
        mixer.update(dt * this.poseSpeed);
        this.poseNormTime = ((this.activeAction.time % this.poseDuration) + this.poseDuration) % this.poseDuration / this.poseDuration;
        this.applyPoseTweaksAndCenter();
        this.updatePoseSkeletonOverlay();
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
    }

    // Smooth camera tween
    if (this.cameraTween) {
      const t = Math.min((performance.now() - this.cameraTween.startTime) / this.cameraTween.duration, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      this.activeCamera.position.lerpVectors(this.cameraTween.startPos, this.cameraTween.endPos, ease);
      this.controls.target.lerpVectors(this.cameraTween.startTarget, this.cameraTween.endTarget, ease);
      if (t >= 1) this.cameraTween = null;
    }

    // Animate contraction pulse rings along Origin <-> Insertion vector
    if (this.forcePulseRings.length > 0) {
      for (const p of this.forcePulseRings) {
        const prog = (elapsed * 0.55 + p.phase) % 1;
        p.mesh.position.lerpVectors(p.start, p.end, prog);
        const fade = Math.sin(prog * Math.PI);
        (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.25 + fade * 0.75;
        p.mesh.scale.setScalar(0.85 + fade * 0.35);
      }
    }

    // Subtle contraction pulse on Agonist muscles when Kinesiology mode is active
    const kine = this.visualState.activeKinesiology;
    if (kine) {
      const pulse = 0.42 + 0.32 * (0.5 + 0.5 * Math.sin(elapsed * 4.2));
      const managed = this.loadedManaged[this.activeMode];
      if (managed) {
        for (const m of managed) {
          if (m.item && m.mesh.visible && kine.agonists.includes(m.item.infoId)) {
            for (const mat of m.originalMaterials) {
              if (mat.emissive) mat.emissiveIntensity = pulse;
            }
          }
        }
      }
    }

    // Gentle rotation of active joint rings
    this.jointMeshesById.forEach((grp) => {
      if (grp.visible) {
        grp.rotation.y = Math.sin(elapsed * 1.4) * 0.25;
      }
    });

    this.controls.update();
    this.renderer.render(this.scene, this.activeCamera);
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.animFrameId);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointerleave', this.handlePointerLeave);
    this.transformControls.detach();
    this.transformControls.dispose();
    this.controls.dispose();
    this.dracoLoader.dispose();
    this.toonGradientTex.dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
