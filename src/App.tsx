import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Film, Keyboard, Loader2, PanelLeft, Pause, Play, RotateCcw, ShieldCheck, SkipForward, SlidersHorizontal, Timer, X } from 'lucide-react';
import { AnatomyViewportEngine } from './engine/AnatomyViewportEngine';
import {
  AnatomicalDofMap,
  ArticulationBoneId,
  ArticulationOptions,
  AtlasMode,
  CameraPresetKey,
  CroquisBackdrop,
  CustomArticulationPose,
  GuideOverlayType,
  KinesiologyPreset,
  LeftTabKey,
  MannequinGender,
  MannequinShader,
  MuscleTelemetryItem,
  OpenAnatoMotionClip,
  PoseCategory,
  PoseItem,
  PoseTweaks,
  SceneItem,
  StudioAtmosphere,
  StudioLighting,
  StudyNote,
} from './types/anatomy';
import { POSES_DB } from './data/posesDb';
import {
  ANATOMICAL_DOFS,
  BuiltInArticulationPreset,
  createNeutralDofMap,
  DOF_BY_ID,
  MUSCLE_ACTUATORS,
  MuscleActuatorDef,
  normalizeLoadedDofs,
} from './data/articulationDb';
import {
  getLocalizedMotionName,
  getMotionDuration,
  parseOpenAnatoMotionJson,
} from './data/articulationMotions';
import { LeftSidebar } from './components/LeftSidebar';
import { AnatomyPlateCard } from './components/AnatomyPlateCard';
import {
  ArticulationBottomDock,
  BottomStudioDock,
  PoseTimelineDock,
  TopHeaderBar,
} from './components/ViewportControls';
import { PoseStudioSidebar } from './components/PoseStudioSidebar';
import { PoseStudioInspector } from './components/PoseStudioInspector';
import {
  ArticulationLeftTab,
  ArticulationSidebar,
  MuscleActuatorSide,
  MuscleContractionState,
} from './components/ArticulationSidebar';
import { ArticulationInspector } from './components/ArticulationInspector';
import { LANG_STORAGE_KEY, Lang, loadInitialLang } from './i18n/types';
import { UI_STRINGS } from './i18n/uiStrings';
import { getLocalizedStructure } from './i18n/bonesI18n';
import { getLocalizedPoseName } from './i18n/posesI18n';

const NOTES_STORAGE_KEY = 'open-anato-study-notes-v1';
const CUSTOM_POSES_STORAGE_KEY = 'open-anato-custom-poses-v1';
const IMPORTED_MOTIONS_STORAGE_KEY = 'open-anato-motions-v1';

const DEFAULT_ARTICULATION_OPTS: ArticulationOptions = {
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

function sanitizeCustomPoses(raw: unknown): CustomArticulationPose[] {
  if (!Array.isArray(raw)) return [];
  const out: CustomArticulationPose[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    if (typeof obj.name !== 'string' || !obj.name.trim()) continue;
    if (!obj.dofs || typeof obj.dofs !== 'object') continue;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `pose-${Date.now()}-${i}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const createdAt =
      typeof obj.createdAt === 'string' && obj.createdAt.trim()
        ? obj.createdAt.trim()
        : new Date().toISOString();
    out.push({
      id,
      name: obj.name.trim(),
      dofs: normalizeLoadedDofs(obj.dofs as Record<string, number>),
      createdAt,
    });
  }
  return out;
}

function sanitizeStudyNotes(raw: unknown): StudyNote[] {
  if (!Array.isArray(raw)) return [];
  const out: StudyNote[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : `note-${Date.now()}-${i}`;
    if (seen.has(id)) continue;
    const structureName = typeof obj.structureName === 'string' && obj.structureName.trim() ? obj.structureName.trim() : '';
    const content = typeof obj.content === 'string' ? obj.content : '';
    if (!structureName && !content.trim()) continue;
    seen.add(id);
    const rawDate = typeof obj.updatedAt === 'string' ? obj.updatedAt : '';
    const updatedAt = rawDate && !Number.isNaN(Date.parse(rawDate)) ? rawDate : new Date().toISOString();
    out.push({
      id,
      structureId: typeof obj.structureId === 'string' && obj.structureId.trim() ? obj.structureId.trim() : 'general',
      structureName: structureName || 'Note',
      folder: typeof obj.folder === 'string' && obj.folder.trim() ? obj.folder.trim() : 'General',
      content,
      bookmarked: Boolean(obj.bookmarked),
      updatedAt,
    });
  }
  return out;
}

function computeDofsFromMuscles(
  baseDofs: AnatomicalDofMap,
  contractions: MuscleContractionState,
  romClamp: boolean
): AnatomicalDofMap {
  const next: AnatomicalDofMap = { ...baseDofs };
  const deltaAccum: Record<string, number> = {};

  for (const act of MUSCLE_ACTUATORS) {
    const entry = contractions[act.id];
    if (!entry) continue;
    const lRatio = Math.max(0, Math.min(100, entry.left)) / 100;
    const rRatio = Math.max(0, Math.min(100, entry.right)) / 100;
    if (lRatio < 1e-5 && rRatio < 1e-5) continue;

    for (const eff of act.effects) {
      if (eff.dofTemplate.includes('{side}')) {
        if (lRatio > 1e-5) {
          const k = eff.dofTemplate.replace('{side}', 'l');
          deltaAccum[k] = (deltaAccum[k] ?? 0) + lRatio * eff.deltaDeg;
        }
        if (rRatio > 1e-5) {
          const k = eff.dofTemplate.replace('{side}', 'r');
          deltaAccum[k] = (deltaAccum[k] ?? 0) + rRatio * eff.deltaDeg;
        }
      } else if (eff.sideSign) {
        const net = (lRatio - rRatio) * eff.deltaDeg * eff.sideSign;
        if (Math.abs(net) > 1e-5) {
          deltaAccum[eff.dofTemplate] = (deltaAccum[eff.dofTemplate] ?? 0) + net;
        }
      } else {
        const ratio = act.bilateral ? (lRatio + rRatio) * 0.5 : Math.max(lRatio, rRatio);
        if (ratio > 1e-5) {
          deltaAccum[eff.dofTemplate] = (deltaAccum[eff.dofTemplate] ?? 0) + ratio * eff.deltaDeg;
        }
      }
    }
  }

  for (const [dofId, delta] of Object.entries(deltaAccum)) {
    const def = DOF_BY_ID[dofId];
    if (!def) continue;
    const baseVal = next[dofId] ?? def.defaultVal;
    const raw = baseVal + delta;
    next[dofId] = romClamp ? Math.max(def.min, Math.min(def.max, raw)) : raw;
  }

  return next;
}

function loadSavedCustomPoses(): CustomArticulationPose[] {
  try {
    const raw = localStorage.getItem(CUSTOM_POSES_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeCustomPoses(JSON.parse(raw));
  } catch {
    return [];
  }
}

function loadSavedMotions(): OpenAnatoMotionClip[] {
  try {
    const raw = localStorage.getItem(IMPORTED_MOTIONS_STORAGE_KEY);
    if (!raw) return [];
    return parseOpenAnatoMotionJson(JSON.parse(raw));
  } catch {
    return [];
  }
}

const DEFAULT_TWEAKS: PoseTweaks = {
  headYaw: 0,
  headPitch: 0,
  spineTwist: 0,
  spineBend: 0,
  armsRaise: 0,
};

const DEFAULT_LIGHTING: StudioLighting = {
  azimuth: 42,
  elevation: 38,
  contrast: 0.42,
};

function loadSavedNotes(): StudyNote[] {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return [];
    return sanitizeStudyNotes(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function App() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AnatomyViewportEngine | null>(null);

  // Language State (KO / EN / JA / ZH / ES)
  const [lang, setLang] = useState<Lang>(() => loadInitialLang());
  const t = UI_STRINGS[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = UI_STRINGS[lang].docTitle;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  // Atlas & Scene State
  const [atlasMode, setAtlasMode] = useState<AtlasMode>('pbr-muscles');
  const atlasModeRef = useRef<AtlasMode>('pbr-muscles');
  atlasModeRef.current = atlasMode;

  const [loading, setLoading] = useState<{ active: boolean; progress: number; status: string }>({
    active: true,
    progress: 0,
    status: '',
  });
  const [loadError, setLoadError] = useState<string | null>(null);
  const [items, setItems] = useState<SceneItem[]>([]);

  // Selection & Hover (Anatomy modes — pointer coordinates isolated in ref to avoid 60Hz App re-renders)
  const [selectedItem, setSelectedItem] = useState<SceneItem | null>(null);
  const [hoveredItem, setHoveredItem] = useState<SceneItem | null>(null);
  const hoveredItemUidRef = useRef<string | null>(null);
  const hoverPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hoverTooltipRef = useRef<HTMLDivElement | null>(null);

  // Layers & Visual Controls (Anatomy modes)
  const [hiddenOrder, setHiddenOrder] = useState<string[]>([]);
  const hiddenUids = useMemo(() => new Set(hiddenOrder), [hiddenOrder]);
  const [isolatedUid, setIsolatedUid] = useState<string | null>(null);
  const [muscleOpacity, setMuscleOpacity] = useState(1);
  const [showMuscles, setShowMuscles] = useState(true);
  const [showBones, setShowBones] = useState(true);
  const [showTendonsAndBursae] = useState(true);
  const [showNeutralSkin, setShowNeutralSkin] = useState(true);
  const [showForceVector, setShowForceVector] = useState(true);
  const [showJoints, setShowJoints] = useState(false);
  const [isOrtho, setIsOrtho] = useState(false);
  const [clipMode, setClipMode] = useState<'none' | 'axial' | 'sagittal'>('none');
  const [clipValue, setClipValue] = useState(1.25);

  // Tabs & Features
  const [leftTab, setLeftTab] = useState<LeftTabKey>('explore');
  const [activeKinesiology, setActiveKinesiology] = useState<KinesiologyPreset | null>(null);
  const [showAboutModal, setShowAboutModal] = useState(false);
  // Responsive mobile/tablet (< 1024px) panel drawer so 3D figure stays ~80% unobstructed on phones
  const [mobileDrawer, setMobileDrawer] = useState<'none' | 'left' | 'right'>('none');

  // ===================== POSE & CROQUIS STUDIO STATE =====================
  const initialPose = useMemo(
    () => POSES_DB.find((p) => p.id === 'land-three-point') || POSES_DB[0],
    []
  );
  const [activePose, setActivePose] = useState<PoseItem>(initialPose);
  const [poseCategory, setPoseCategory] = useState<PoseCategory | 'ALL'>('ALL');
  const [mannequinGender, setMannequinGender] = useState<MannequinGender>('male');
  const [mannequinShader, setMannequinShader] = useState<MannequinShader>('skin');
  const [croquisBackdrop, setCroquisBackdrop] = useState<CroquisBackdrop>('neutral');
  const [hyperrealEnabled, setHyperrealEnabled] = useState(true);
  const [studioAtmosphere, setStudioAtmosphere] = useState<StudioAtmosphere>('surgical');
  const [poseMirrored, setPoseMirrored] = useState(false);
  const [showPoseSkeleton, setShowPoseSkeleton] = useState(false);
  const [posePlaying, setPosePlaying] = useState(false);
  const [poseNormTime, setPoseNormTime] = useState(initialPose.bestFrame);
  const [poseDuration, setPoseDuration] = useState(1.0);
  const [poseSpeed, setPoseSpeed] = useState(0.5);
  const [poseTweaks, setPoseTweaks] = useState<PoseTweaks>(DEFAULT_TWEAKS);
  const [lighting, setLighting] = useState<StudioLighting>(DEFAULT_LIGHTING);
  const [fov, setFov] = useState(35);
  const [grayscaleStudy, setGrayscaleStudy] = useState(false);
  const [guideOverlay, setGuideOverlay] = useState<GuideOverlayType>('none');

  // Croquis Timer State
  const [croquis, setCroquis] = useState<{
    active: boolean;
    paused: boolean;
    intervalSec: number;
    remainingSec: number;
    completedCount: number;
  }>({
    active: false,
    paused: false,
    intervalSec: 60,
    remainingSec: 60,
    completedCount: 0,
  });

  // Notes & Bookmarks
  const [notes, setNotes] = useState<StudyNote[]>(() => loadSavedNotes());
  const [noteDraftStructure, setNoteDraftStructure] = useState<SceneItem | null>(null);

  // ===================== ANATOMICAL ARTICULATION LAB STATE =====================
  const [articulationDofs, setArticulationDofs] = useState<AnatomicalDofMap>(() => createNeutralDofMap());
  const articulationDofsRef = useRef<AnatomicalDofMap>(articulationDofs);
  articulationDofsRef.current = articulationDofs;
  const muscleBaseDofsRef = useRef<AnatomicalDofMap | null>(null);

  const [articulationOpts, setArticulationOpts] = useState<ArticulationOptions>(DEFAULT_ARTICULATION_OPTS);
  const [articulationSelectedBone, setArticulationSelectedBone] = useState<ArticulationBoneId | null>('shoulder_l');
  const [muscleContractions, setMuscleContractions] = useState<MuscleContractionState>({});
  const muscleContractionsRef = useRef<MuscleContractionState>(muscleContractions);
  muscleContractionsRef.current = muscleContractions;

  const [muscleSide, setMuscleSide] = useState<MuscleActuatorSide>('both');
  const [hoveredMuscleId, setHoveredMuscleId] = useState<string | null>(null);
  const [pinnedMuscleId, setPinnedMuscleId] = useState<string | null>(null);
  const [activeArticulationPresetId, setActiveArticulationPresetId] = useState<string | null>('anatomical-neutral');
  const [articulationTelemetry, setArticulationTelemetry] = useState<MuscleTelemetryItem[]>([]);
  const [customArticulationPoses, setCustomArticulationPoses] = useState<CustomArticulationPose[]>(() =>
    loadSavedCustomPoses()
  );
  const [importedMotions, setImportedMotions] = useState<OpenAnatoMotionClip[]>(() => loadSavedMotions());
  const [activeMotionClip, setActiveMotionClip] = useState<OpenAnatoMotionClip | null>(null);
  const activeMotionClipRef = useRef<OpenAnatoMotionClip | null>(null);
  activeMotionClipRef.current = activeMotionClip;

  const [motionAttachSeq, setMotionAttachSeq] = useState(0);
  const [motionPlaying, setMotionPlaying] = useState(false);
  const motionPlayingRef = useRef(false);
  motionPlayingRef.current = motionPlaying;

  const [motionTime, setMotionTime] = useState(0);
  const motionTimeRef = useRef(0);
  motionTimeRef.current = motionTime;

  const [motionSpeed, setMotionSpeed] = useState(1.0);
  const [motionLoop, setMotionLoop] = useState(true);
  const motionLoopRef = useRef(true);
  motionLoopRef.current = motionLoop;

  const [motionMirrored, setMotionMirrored] = useState(false);
  const motionMirroredRef = useRef(false);
  motionMirroredRef.current = motionMirrored;

  const [motionImportNotice, setMotionImportNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [articulationTabSignal, setArticulationTabSignal] = useState<{ tab: ArticulationLeftTab; seq: number } | null>(null);
  const [isDraggingMotionFile, setIsDraggingMotionFile] = useState(false);
  const dragDepthRef = useRef(0);
  const [articulationReadyTick, setArticulationReadyTick] = useState(0);

  // Refs for hot-path callbacks & keyboard handler stability
  const poseNormTimeRef = useRef(poseNormTime);
  poseNormTimeRef.current = poseNormTime;
  const posePlayingRef = useRef(posePlaying);
  posePlayingRef.current = posePlaying;
  const poseMirroredRef = useRef(poseMirrored);
  poseMirroredRef.current = poseMirrored;
  const showPoseSkeletonRef = useRef(showPoseSkeleton);
  showPoseSkeletonRef.current = showPoseSkeleton;
  const isOrthoRef = useRef(isOrtho);
  isOrthoRef.current = isOrtho;

  // Auto-dismiss motion/import notification toast after 4.5s
  useEffect(() => {
    if (!motionImportNotice) return;
    const timer = window.setTimeout(() => setMotionImportNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [motionImportNotice]);

  // Clear stuck drag overlay if window loses focus or drag ends outside viewport
  useEffect(() => {
    const clearDrag = () => {
      dragDepthRef.current = 0;
      setIsDraggingMotionFile(false);
    };
    window.addEventListener('blur', clearDrag);
    window.addEventListener('dragend', clearDrag);
    return () => {
      window.removeEventListener('blur', clearDrag);
      window.removeEventListener('dragend', clearDrag);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_POSES_STORAGE_KEY, JSON.stringify(customArticulationPoses));
    } catch {
      // ignore quota errors
    }
  }, [customArticulationPoses]);

  useEffect(() => {
    try {
      // Keep recent imported clips within localStorage quota
      const serialized = JSON.stringify(importedMotions.slice(0, 12));
      if (serialized.length < 3_500_000) {
        localStorage.setItem(IMPORTED_MOTIONS_STORAGE_KEY, serialized);
      }
    } catch {
      // ignore quota errors
    }
  }, [importedMotions]);

  const highlightedArticulationMuscles = useMemo(() => {
    const list: string[] = [];
    for (const [id, val] of Object.entries(muscleContractions)) {
      if (val.left > 0 || val.right > 0) list.push(id);
    }
    if (hoveredMuscleId && !list.includes(hoveredMuscleId)) list.push(hoveredMuscleId);
    if (pinnedMuscleId && !list.includes(pinnedMuscleId)) list.push(pinnedMuscleId);
    return list;
  }, [muscleContractions, hoveredMuscleId, pinnedMuscleId]);
  const highlightedArticulationMusclesRef = useRef<string[]>(highlightedArticulationMuscles);
  highlightedArticulationMusclesRef.current = highlightedArticulationMuscles;

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
    } catch {
      // ignore quota errors
    }
  }, [notes]);

  // Quiz state
  const [quiz, setQuiz] = useState<{
    active: boolean;
    mode: 'name' | 'locate';
    targetItem: SceneItem | null;
    options: SceneItem[];
    answered: boolean;
    wasCorrect: boolean | null;
    score: number;
    streak: number;
    total: number;
    showHint: boolean;
  }>({
    active: false,
    mode: 'name',
    targetItem: null,
    options: [],
    answered: false,
    wasCorrect: null,
    score: 0,
    streak: 0,
    total: 0,
    showHint: false,
  });
  const [quizFeedback, setQuizFeedback] = useState<{ uid: string; correct: boolean } | null>(null);

  const quizRef = useRef(quiz);
  quizRef.current = quiz;

  const pickQuizQuestion = useCallback((pool: SceneItem[], mode: 'name' | 'locate') => {
    const curated = pool.filter(
      (it) => it.category === 'muscle' || (it.category === 'bone' && /[가-힣]/.test(it.info.koNew))
    );
    const dedup = Array.from(new Map(curated.map((it) => [it.infoId, it])).values());
    if (dedup.length < 4) return null;

    const shuffled = [...dedup].sort(() => Math.random() - 0.5);
    const target = shuffled[0];
    const options = shuffled.slice(0, 4).sort(() => Math.random() - 0.5);

    if (mode === 'name') {
      engineRef.current?.focusItem(target.uid);
    }
    return { target, options };
  }, []);

  const handleEngineSelect = useCallback((item: SceneItem | null) => {
    const q = quizRef.current;
    if (q.active && q.mode === 'locate' && !q.answered && q.targetItem) {
      if (!item) return;
      const isRight = item.infoId === q.targetItem.infoId;
      setQuizFeedback({ uid: item.uid, correct: isRight });
      setQuiz((prev) => ({
        ...prev,
        answered: true,
        wasCorrect: isRight,
        score: prev.score + (isRight ? 1 : 0),
        streak: isRight ? prev.streak + 1 : 0,
        total: prev.total + 1,
      }));
      if (!isRight) {
        engineRef.current?.focusItem(q.targetItem.uid);
      }
      return;
    }

    setSelectedItem(item);
    if (item) {
      setNoteDraftStructure(item);
      if (typeof window !== 'undefined' && window.innerWidth < 1024) {
        setMobileDrawer('right');
      }
    } else if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileDrawer((prev) => (prev === 'right' ? 'none' : prev));
    }
  }, []);

  // Initialize Three.js Engine once
  useEffect(() => {
    if (!viewportRef.current) return;

    const engine = new AnatomyViewportEngine(viewportRef.current, {
      onLoadingProgress: (mode, progress, status) => {
        if (mode !== atlasModeRef.current) return;
        setLoadError(null);
        setLoading({ active: progress < 100, progress, status });
      },
      onModelLoaded: (mode, loadedItems) => {
        if (mode !== atlasModeRef.current) return;
        setLoadError(null);
        setItems(loadedItems);
        setLoading({ active: false, progress: 100, status: '' });
        if (mode === 'articulation') {
          setArticulationReadyTick((n) => n + 1);
        }
      },
      onLoadError: (mode, message) => {
        if (mode !== atlasModeRef.current) return;
        setLoading({ active: false, progress: 0, status: '' });
        setLoadError(message);
      },
      onHoverChange: (item, pos) => {
        if (item && pos) {
          hoverPosRef.current = pos;
          if (hoverTooltipRef.current) {
            const x = Math.max(12, Math.min(pos.x + 16, window.innerWidth - 285));
            const y = Math.max(12, pos.y - 44);
            hoverTooltipRef.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
          }
          if (hoveredItemUidRef.current !== item.uid) {
            hoveredItemUidRef.current = item.uid;
            setHoveredItem(item);
          }
        } else if (hoveredItemUidRef.current !== null) {
          hoveredItemUidRef.current = null;
          setHoveredItem(null);
        }
      },
      onSelectItem: handleEngineSelect,
      onPoseTimeUpdate: (norm, dur) => {
        if (atlasModeRef.current !== 'pose-studio') return;
        setPoseNormTime(norm);
        setPoseDuration(dur);
      },
      onPoseLoaded: (_id, dur) => {
        if (atlasModeRef.current !== 'pose-studio') return;
        setPoseDuration(dur);
      },
      onArticulationBoneSelected: (boneId) => {
        setArticulationSelectedBone(boneId);
      },
      onArticulationDofsDragged: (partial) => {
        muscleBaseDofsRef.current = null;
        if (Object.keys(muscleContractionsRef.current).length > 0) {
          setMuscleContractions({});
        }
        setActiveArticulationPresetId(null);
        setArticulationDofs((prev) => {
          const next = { ...prev };
          for (const [k, v] of Object.entries(partial)) {
            if (typeof v === 'number') next[k] = v;
          }
          return next;
        });
      },
      onArticulationTelemetry: (tel) => {
        setArticulationTelemetry(tel);
      },
      onArticulationMotionTimeUpdate: (timeSec, _dur, playing) => {
        setMotionTime(timeSec);
        setMotionPlaying(playing);
      },
      onArticulationMotionDofSnapshot: (snap) => {
        setArticulationDofs(snap);
      },
    });
    engineRef.current = engine;
    engine.loadMode('pbr-muscles');

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleEngineSelect]);

  // Switch Atlas Mode
  const handleAtlasModeChange = useCallback((mode: AtlasMode) => {
    atlasModeRef.current = mode;
    setAtlasMode(mode);
    setMobileDrawer('none');
    setLoadError(null);
    setSelectedItem(null);
    setIsolatedUid(null);
    setHiddenOrder([]);
    hoveredItemUidRef.current = null;
    setHoveredItem(null);
    setQuiz((prev) => ({ ...prev, active: false, targetItem: null }));
    setQuizFeedback(null);
    if (mode !== 'articulation' && motionPlayingRef.current) {
      motionPlayingRef.current = false;
      engineRef.current?.pauseArticulationMotionSilently();
      setMotionPlaying(false);
    }
    if (mode !== 'pose-studio') {
      setCroquis((prev) => ({ ...prev, active: false }));
      setGrayscaleStudy(false);
      setGuideOverlay('none');
      engineRef.current?.setFov(35);
      setFov(35);
      engineRef.current?.resetDefaultLighting();
      setLighting(DEFAULT_LIGHTING);
    }
    setLoading({ active: true, progress: 10, status: '' });
    engineRef.current?.loadMode(mode);
  }, []);

  // Sync Photorealistic Tissue Optics & Studio Atmosphere
  useEffect(() => {
    engineRef.current?.setHyperrealEnabled(hyperrealEnabled);
  }, [hyperrealEnabled]);

  useEffect(() => {
    engineRef.current?.setStudioAtmosphere(studioAtmosphere);
  }, [studioAtmosphere]);

  useEffect(() => {
    engineRef.current?.setCroquisBackdrop(croquisBackdrop);
  }, [croquisBackdrop]);

  useEffect(() => {
    engineRef.current?.setGrayscaleStudy(grayscaleStudy);
  }, [grayscaleStudy]);

  // Sync visual state to Three.js engine
  useEffect(() => {
    engineRef.current?.updateVisualState({
      selectedUid: selectedItem?.uid || null,
      hiddenUids,
      isolatedUid,
      muscleOpacity,
      showMuscles,
      showBones,
      showTendonsAndBursae,
      showNeutralSkin,
      showForceVector,
      showJoints,
      clipMode,
      clipValue,
      activeKinesiology,
      quizHighlightUid:
        quiz.active && quiz.targetItem && (quiz.mode === 'name' || quiz.answered)
          ? quiz.targetItem.uid
          : null,
      quizFeedback,
    });
  }, [
    selectedItem,
    hiddenUids,
    isolatedUid,
    muscleOpacity,
    showMuscles,
    showBones,
    showTendonsAndBursae,
    showNeutralSkin,
    showForceVector,
    showJoints,
    clipMode,
    clipValue,
    activeKinesiology,
    quiz,
    quizFeedback,
  ]);

  // Sync Anatomical Articulation Lab kinematics/options state to Three.js engine
  useEffect(() => {
    if (atlasMode !== 'articulation') return;
    engineRef.current?.setArticulationState(
      articulationDofs,
      articulationOpts,
      articulationSelectedBone,
      highlightedArticulationMusclesRef.current
    );
  }, [
    atlasMode,
    articulationReadyTick,
    articulationDofs,
    articulationOpts,
    articulationSelectedBone,
  ]);

  // Sync highlighted muscles separately so muscle hover never re-runs 64-bone FK or telemetry
  useEffect(() => {
    if (atlasMode !== 'articulation') return;
    engineRef.current?.setArticulationHighlightedMuscles(highlightedArticulationMuscles);
  }, [atlasMode, articulationReadyTick, highlightedArticulationMuscles]);

  // Sync active motion clip whenever articulation rig finishes initializing or a clip is explicitly selected
  useEffect(() => {
    if (atlasMode !== 'articulation' || !activeMotionClip) return;
    engineRef.current?.setArticulationMotionClip(activeMotionClip, {
      autoPlay: motionPlayingRef.current,
      speed: motionSpeed,
      loop: motionLoopRef.current,
      mirrored: motionMirroredRef.current,
      startTime: motionTimeRef.current,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [atlasMode, articulationReadyTick, activeMotionClip?.id, motionAttachSeq]);

  const pauseMotionForManualEdit = useCallback(() => {
    if (motionPlayingRef.current) {
      motionPlayingRef.current = false;
      engineRef.current?.pauseArticulationMotionSilently();
      setMotionPlaying(false);
    }
  }, []);

  // ===================== ARTICULATION LAB HANDLERS =====================
  const handleArticulationDofChange = useCallback(
    (dofId: string, value: number) => {
      pauseMotionForManualEdit();
      muscleBaseDofsRef.current = null;
      if (Object.keys(muscleContractionsRef.current).length > 0) {
        setMuscleContractions({});
      }
      setActiveArticulationPresetId(null);
      setArticulationDofs((prev) => {
        const next = { ...prev, [dofId]: value };
        if (articulationOpts.symmetry) {
          const def = DOF_BY_ID[dofId];
          if (def?.mirrorId && def.mirrorId !== dofId) {
            next[def.mirrorId] = value * (def.mirrorSign ?? 1);
          }
        }
        return next;
      });
    },
    [articulationOpts.symmetry, pauseMotionForManualEdit]
  );

  const handleArticulationBatchDofChange = useCallback(
    (partial: Record<string, number>) => {
      pauseMotionForManualEdit();
      muscleBaseDofsRef.current = null;
      if (Object.keys(muscleContractionsRef.current).length > 0) {
        setMuscleContractions({});
      }
      setActiveArticulationPresetId(null);
      setArticulationDofs((prev) => {
        const next = { ...prev };
        for (const [dofId, value] of Object.entries(partial)) {
          next[dofId] = value;
          if (articulationOpts.symmetry) {
            const def = DOF_BY_ID[dofId];
            if (def?.mirrorId && def.mirrorId !== dofId) {
              next[def.mirrorId] = value * (def.mirrorSign ?? 1);
            }
          }
        }
        return next;
      });
    },
    [articulationOpts.symmetry, pauseMotionForManualEdit]
  );

  const handleArticulationOptsChange = useCallback((partial: Partial<ArticulationOptions>) => {
    setArticulationOpts((prev) => ({ ...prev, ...partial }));
    if (typeof partial.romClamp === 'boolean') {
      if (muscleBaseDofsRef.current) {
        setArticulationDofs(
          computeDofsFromMuscles(muscleBaseDofsRef.current, muscleContractionsRef.current, partial.romClamp)
        );
      } else if (partial.romClamp) {
        setArticulationDofs((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const d of ANATOMICAL_DOFS) {
            const cur = next[d.id] ?? d.defaultVal;
            const clamped = Math.max(d.min, Math.min(d.max, cur));
            if (clamped !== cur) {
              next[d.id] = clamped;
              changed = true;
            }
          }
          return changed ? next : prev;
        });
      }
    }
  }, []);

  const handleResetArticulationJoint = useCallback(
    (jointId: string) => {
      pauseMotionForManualEdit();
      muscleBaseDofsRef.current = null;
      if (Object.keys(muscleContractionsRef.current).length > 0) {
        setMuscleContractions({});
      }
      setActiveArticulationPresetId(null);
      setArticulationDofs((prev) => {
        const next = { ...prev };
        for (const d of ANATOMICAL_DOFS) {
          if (d.jointId === jointId) next[d.id] = d.defaultVal;
        }
        return next;
      });
    },
    [pauseMotionForManualEdit]
  );

  const handleResetArticulationAll = useCallback(() => {
    motionPlayingRef.current = false;
    motionTimeRef.current = 0;
    muscleBaseDofsRef.current = null;
    setActiveMotionClip(null);
    setMotionPlaying(false);
    setMotionTime(0);
    engineRef.current?.setArticulationMotionClip(null);
    setArticulationDofs(createNeutralDofMap());
    setMuscleContractions({});
    setPinnedMuscleId(null);
    setActiveArticulationPresetId('anatomical-neutral');
    engineRef.current?.flyToPreset('front');
  }, []);

  const handleMuscleContractionChange = useCallback(
    (actuator: MuscleActuatorDef, pct: number, side: MuscleActuatorSide) => {
      pauseMotionForManualEdit();
      if (!muscleBaseDofsRef.current) {
        muscleBaseDofsRef.current = { ...articulationDofsRef.current };
      }
      const prevMap = muscleContractionsRef.current;
      const cur = prevMap[actuator.id] ?? { left: 0, right: 0 };
      const clampedPct = Math.max(0, Math.min(100, pct));
      const updatedEntry = {
        left: side === 'both' || side === 'left' ? clampedPct : cur.left,
        right: side === 'both' || side === 'right' ? clampedPct : cur.right,
      };
      const nextMap: MuscleContractionState = { ...prevMap };
      if (updatedEntry.left <= 0 && updatedEntry.right <= 0) {
        delete nextMap[actuator.id];
      } else {
        nextMap[actuator.id] = updatedEntry;
      }
      muscleContractionsRef.current = nextMap;
      setMuscleContractions(nextMap);
      setActiveArticulationPresetId(null);
      setArticulationDofs(computeDofsFromMuscles(muscleBaseDofsRef.current, nextMap, articulationOpts.romClamp));
    },
    [articulationOpts.romClamp, pauseMotionForManualEdit]
  );

  const handleResetMuscles = useCallback(() => {
    pauseMotionForManualEdit();
    const hadBase = muscleBaseDofsRef.current !== null;
    const restore = hadBase ? { ...muscleBaseDofsRef.current! } : createNeutralDofMap();
    muscleBaseDofsRef.current = null;
    muscleContractionsRef.current = {};
    setMuscleContractions({});
    setArticulationDofs(restore);
    setPinnedMuscleId(null);
    if (!hadBase) {
      setActiveArticulationPresetId('anatomical-neutral');
    }
  }, [pauseMotionForManualEdit]);

  const handleApplyArticulationPreset = useCallback(
    (preset: BuiltInArticulationPreset) => {
      pauseMotionForManualEdit();
      muscleBaseDofsRef.current = null;
      muscleContractionsRef.current = {};
      const base = createNeutralDofMap();
      for (const [k, v] of Object.entries(preset.dofs)) {
        if (typeof v === 'number') base[k] = v;
      }
      setArticulationDofs(base);
      setMuscleContractions({});
      setPinnedMuscleId(null);
      setActiveArticulationPresetId(preset.id);
    },
    [pauseMotionForManualEdit]
  );

  const handleArticulationMirror = useCallback(
    (dir: 'l2r' | 'r2l' | 'swap') => {
      pauseMotionForManualEdit();
      muscleBaseDofsRef.current = null;
      if (Object.keys(muscleContractionsRef.current).length > 0) {
        muscleContractionsRef.current = {};
        setMuscleContractions({});
      }
      setActiveArticulationPresetId(null);
      setArticulationDofs((prev) => {
        const next = { ...prev };
        if (dir === 'l2r') {
          for (const d of ANATOMICAL_DOFS) {
            if (d.side === 'left' && d.mirrorId) {
              next[d.mirrorId] = (prev[d.id] ?? d.defaultVal) * (d.mirrorSign ?? 1);
            }
          }
        } else if (dir === 'r2l') {
          for (const d of ANATOMICAL_DOFS) {
            if (d.side === 'right' && d.mirrorId) {
              next[d.mirrorId] = (prev[d.id] ?? d.defaultVal) * (d.mirrorSign ?? 1);
            }
          }
        } else {
          // Swap L <-> R and negate axial yaw / lateral tilt
          for (const d of ANATOMICAL_DOFS) {
            if (d.side === 'left' && d.mirrorId) {
              const lVal = prev[d.id] ?? d.defaultVal;
              const rVal = prev[d.mirrorId] ?? d.defaultVal;
              next[d.id] = rVal * (d.mirrorSign ?? 1);
              next[d.mirrorId] = lVal * (d.mirrorSign ?? 1);
            } else if (d.side === 'center' && d.mirrorId === d.id && d.mirrorSign === -1) {
              next[d.id] = -(prev[d.id] ?? d.defaultVal);
            }
          }
        }
        return next;
      });
    },
    [pauseMotionForManualEdit]
  );

  const handleSaveCustomArticulationPose = useCallback(
    (name: string) => {
      const id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
      const newPose: CustomArticulationPose = {
        id,
        name,
        dofs: { ...articulationDofs },
        createdAt: new Date().toISOString(),
      };
      setCustomArticulationPoses((prev) => [newPose, ...prev]);
      setActiveArticulationPresetId(`custom:${id}`);
    },
    [articulationDofs]
  );

  const handleLoadCustomArticulationPose = useCallback(
    (pose: CustomArticulationPose) => {
      pauseMotionForManualEdit();
      muscleBaseDofsRef.current = null;
      muscleContractionsRef.current = {};
      setArticulationDofs(normalizeLoadedDofs(pose.dofs));
      setMuscleContractions({});
      setPinnedMuscleId(null);
      setActiveArticulationPresetId(`custom:${pose.id}`);
    },
    [pauseMotionForManualEdit]
  );

  const handleDeleteCustomArticulationPose = useCallback((id: string) => {
    setCustomArticulationPoses((prev) => prev.filter((p) => p.id !== id));
    setActiveArticulationPresetId((prev) => (prev === `custom:${id}` ? null : prev));
  }, []);

  const handleImportCustomArticulationPoses = useCallback((imported: CustomArticulationPose[]) => {
    const clean = sanitizeCustomPoses(imported);
    if (clean.length === 0) return;
    setCustomArticulationPoses((prev) => {
      const seen = new Set(prev.map((p) => p.id));
      const merged = [...prev];
      for (const p of clean) {
        if (!seen.has(p.id)) {
          merged.unshift(p);
          seen.add(p.id);
        }
      }
      return merged;
    });
  }, []);

  const handleCaptureArticulationPng = useCallback(() => {
    const dataUrl = engineRef.current?.captureSnapshot(false);
    if (!dataUrl) return;
    const safeTag = (activeArticulationPresetId || 'custom').replace(/[^a-zA-Z0-9_-]/g, '_');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `open-anato-articulation-${safeTag}.png`;
    a.click();
  }, [activeArticulationPresetId]);

  // ===================== 74-DOF MOTION CLIP HANDLERS =====================
  const handleSelectMotionClip = useCallback((clip: OpenAnatoMotionClip) => {
    muscleBaseDofsRef.current = null;
    muscleContractionsRef.current = {};
    motionTimeRef.current = 0;
    motionPlayingRef.current = true;
    setActiveMotionClip(clip);
    setMotionTime(0);
    setMotionPlaying(true);
    setActiveArticulationPresetId(null);
    setMuscleContractions({});
    setMotionAttachSeq((n) => n + 1);
  }, []);

  const handleStopMotionClip = useCallback(() => {
    const snap = engineRef.current?.getCurrentArticulationDofs();
    if (snap) setArticulationDofs(snap);
    motionPlayingRef.current = false;
    motionTimeRef.current = 0;
    setActiveMotionClip(null);
    setMotionPlaying(false);
    setMotionTime(0);
    engineRef.current?.setArticulationMotionClip(null);
  }, []);

  const handleToggleMotionPlay = useCallback(() => {
    if (!activeMotionClipRef.current) return;
    const next = !motionPlayingRef.current;
    motionPlayingRef.current = next;
    setMotionPlaying(next);
    engineRef.current?.setArticulationMotionPlaying(next);
  }, []);

  const handleScrubMotion = useCallback((timeSec: number) => {
    motionPlayingRef.current = false;
    motionTimeRef.current = timeSec;
    setMotionPlaying(false);
    engineRef.current?.setArticulationMotionPlaying(false);
    setMotionTime(timeSec);
    engineRef.current?.scrubArticulationMotion(timeSec);
  }, []);

  const handleStepMotionFrame = useCallback(
    (deltaFrames: number) => {
      const clip = activeMotionClipRef.current;
      if (!clip) return;
      const dur = getMotionDuration(clip);
      const stepSec = deltaFrames / Math.max(1, clip.fps);
      const rawNext = motionTimeRef.current + stepSec;
      const next = motionLoopRef.current
        ? ((rawNext % dur) + dur) % dur
        : Math.max(0, Math.min(dur, rawNext));
      handleScrubMotion(next);
    },
    [handleScrubMotion]
  );

  const handleMotionSpeedChange = useCallback((sp: number) => {
    setMotionSpeed(sp);
    engineRef.current?.setArticulationMotionSpeed(sp);
  }, []);

  const handleToggleMotionLoop = useCallback(() => {
    const next = !motionLoopRef.current;
    motionLoopRef.current = next;
    setMotionLoop(next);
    engineRef.current?.setArticulationMotionLoop(next);
  }, []);

  const handleToggleMotionMirror = useCallback(() => {
    const next = !motionMirroredRef.current;
    motionMirroredRef.current = next;
    setMotionMirrored(next);
    engineRef.current?.setArticulationMotionMirrored(next);
  }, []);

  const handleImportMotionClips = useCallback(
    (clips: OpenAnatoMotionClip[]) => {
      if (clips.length === 0) return;
      setImportedMotions((prev) => {
        const byId = new Map<string, OpenAnatoMotionClip>();
        for (const c of clips) byId.set(c.id, c);
        for (const p of prev) if (!byId.has(p.id)) byId.set(p.id, p);
        return Array.from(byId.values());
      });
      const first = clips[0];
      const localizedName = getLocalizedMotionName(first, lang);
      const extraCount = clips.length > 1 ? ` (+${clips.length - 1})` : '';
      setMotionImportNotice({
        ok: true,
        text: `✓ ${localizedName}${extraCount} (${first.frames.length}f · ${first.fps}fps · ${first.dofIds.length} DOF)`,
      });
      setArticulationTabSignal({ tab: 'motions', seq: Date.now() });
      if (atlasModeRef.current !== 'articulation') {
        handleAtlasModeChange('articulation');
      }
      muscleBaseDofsRef.current = null;
      muscleContractionsRef.current = {};
      motionTimeRef.current = 0;
      motionPlayingRef.current = true;
      setActiveMotionClip(first);
      setMotionTime(0);
      setMotionPlaying(true);
      setActiveArticulationPresetId(null);
      setMuscleContractions({});
      setMotionAttachSeq((n) => n + 1);
    },
    [handleAtlasModeChange, lang]
  );

  const handleDeleteImportedMotion = useCallback((id: string) => {
    setImportedMotions((prev) => prev.filter((c) => c.id !== id));
    if (activeMotionClipRef.current?.id === id) {
      const snap = engineRef.current?.getCurrentArticulationDofs();
      if (snap) setArticulationDofs(snap);
      motionPlayingRef.current = false;
      motionTimeRef.current = 0;
      setActiveMotionClip(null);
      setMotionPlaying(false);
      setMotionTime(0);
      engineRef.current?.setArticulationMotionClip(null);
    }
  }, []);

  const handleSaveCurrentMotionFrameAsPose = useCallback(() => {
    if (!activeMotionClip) return;
    const snap = engineRef.current?.getCurrentArticulationDofs() ?? articulationDofs;
    const fIdx = Math.min(activeMotionClip.frames.length - 1, Math.round(motionTimeRef.current * activeMotionClip.fps)) + 1;
    const poseName = `${getLocalizedMotionName(activeMotionClip, lang)} #F${fIdx}`;
    const id = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    const newPose: CustomArticulationPose = {
      id,
      name: poseName,
      dofs: { ...snap },
      createdAt: new Date().toISOString(),
    };
    setCustomArticulationPoses((prev) => [newPose, ...prev]);
    setMotionImportNotice({ ok: true, text: `✓ ${poseName}` });
  }, [activeMotionClip, articulationDofs, lang]);

  const handleViewportDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      dragDepthRef.current = 0;
      setIsDraggingMotionFile(false);
      const file = e.dataTransfer.files?.[0];
      if (!file) return;
      if (!file.name.toLowerCase().endsWith('.json')) {
        setMotionImportNotice({ ok: false, text: UI_STRINGS[lang].articulation.motionInvalidFile });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          const fallbackName = file.name.replace(/\.openanato-motion\.json$/i, '').replace(/\.json$/i, '');
          const clips = parseOpenAnatoMotionJson(parsed, fallbackName);
          if (clips.length > 0) {
            handleImportMotionClips(clips);
          } else {
            setMotionImportNotice({ ok: false, text: UI_STRINGS[lang].articulation.motionInvalidFile });
          }
        } catch {
          setMotionImportNotice({ ok: false, text: UI_STRINGS[lang].articulation.motionInvalidFile });
        }
      };
      reader.readAsText(file);
    },
    [handleImportMotionClips, lang]
  );

  // ===================== POSE STUDIO HANDLERS =====================
  const handleSelectPose = useCallback(
    (pose: PoseItem, customNorm?: number, randomizeAngle = false) => {
      const targetNorm = customNorm !== undefined ? customNorm : pose.bestFrame;
      setActivePose(pose);
      setPoseNormTime(targetNorm);
      setPosePlaying(false);
      engineRef.current?.loadPose(pose.id, targetNorm, false);
      if (randomizeAngle) {
        engineRef.current?.randomizeCroquisCamera();
      }
    },
    []
  );

  const handleRandomPose = useCallback(
    (randomizeCamera = true) => {
      const pool =
        poseCategory === 'ALL'
          ? POSES_DB.filter((p) => p.id !== 'rest-pose')
          : POSES_DB.filter((p) => p.category === poseCategory);
      if (pool.length === 0) return;
      const candidates = pool.length > 1 ? pool.filter((p) => p.id !== activePose.id) : pool;
      const chosen = candidates[Math.floor(Math.random() * candidates.length)];
      const jitter = (Math.random() - 0.5) * 0.28;
      const norm = Math.max(0.08, Math.min(0.92, chosen.bestFrame + jitter));
      handleSelectPose(chosen, norm, randomizeCamera);
    },
    [poseCategory, activePose.id, handleSelectPose]
  );

  const handleTogglePosePlay = useCallback(() => {
    const next = !posePlayingRef.current;
    posePlayingRef.current = next;
    setPosePlaying(next);
    engineRef.current?.setPosePlaying(next);
  }, []);

  const handleScrubPose = useCallback((norm: number) => {
    posePlayingRef.current = false;
    poseNormTimeRef.current = norm;
    setPosePlaying(false);
    engineRef.current?.setPosePlaying(false);
    setPoseNormTime(norm);
    engineRef.current?.scrubPose(norm);
  }, []);

  const handleStepPoseFrame = useCallback(
    (delta: number) => {
      const next = (poseNormTimeRef.current + delta + 1) % 1;
      handleScrubPose(next);
    },
    [handleScrubPose]
  );

  const handlePoseSpeedChange = useCallback((sp: number) => {
    setPoseSpeed(sp);
    engineRef.current?.setPoseSpeed(sp);
  }, []);

  const handleMannequinGender = useCallback((g: MannequinGender) => {
    setMannequinGender(g);
    engineRef.current?.setMannequinGender(g);
  }, []);

  const handleMannequinShader = useCallback((s: MannequinShader) => {
    setMannequinShader(s);
    engineRef.current?.setMannequinShader(s);
  }, []);

  const handleToggleMirror = useCallback(() => {
    const next = !poseMirroredRef.current;
    poseMirroredRef.current = next;
    setPoseMirrored(next);
    engineRef.current?.setPoseMirrored(next);
  }, []);

  const handleTogglePoseSkeleton = useCallback(() => {
    const next = !showPoseSkeletonRef.current;
    showPoseSkeletonRef.current = next;
    setShowPoseSkeleton(next);
    engineRef.current?.setShowPoseSkeleton(next);
  }, []);

  const handleLightingChange = useCallback((l: StudioLighting) => {
    setLighting(l);
    engineRef.current?.setLighting(l);
  }, []);

  const handleFovChange = useCallback((nextFov: number) => {
    setFov(nextFov);
    engineRef.current?.setFov(nextFov);
  }, []);

  const handlePoseTweaksChange = useCallback((tw: PoseTweaks) => {
    setPoseTweaks(tw);
    engineRef.current?.setPoseTweaks(tw);
  }, []);

  const handleCapturePng = useCallback(() => {
    const dataUrl = engineRef.current?.captureSnapshot(grayscaleStudy);
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `open-anato-${activePose.id}-${Math.round(poseNormTimeRef.current * 100)}${grayscaleStudy ? '-bw' : ''}.png`;
    a.click();
  }, [activePose.id, grayscaleStudy]);

  // Croquis Timer Controls & Pure Interval
  const handleStartCroquis = useCallback(
    (seconds: number) => {
      setCroquis({
        active: true,
        paused: false,
        intervalSec: seconds,
        remainingSec: seconds,
        completedCount: 0,
      });
      handleRandomPose(true);
    },
    [handleRandomPose]
  );

  useEffect(() => {
    if (!croquis.active || croquis.paused || atlasMode !== 'pose-studio') return;
    const id = window.setInterval(() => {
      setCroquis((prev) => {
        if (!prev.active || prev.paused || prev.remainingSec <= 0) return prev;
        return { ...prev, remainingSec: prev.remainingSec - 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [croquis.active, croquis.paused, atlasMode]);

  useEffect(() => {
    if (!croquis.active || croquis.paused || atlasMode !== 'pose-studio' || croquis.remainingSec > 0) return;
    handleRandomPose(true);
    setCroquis((prev) =>
      prev.active && prev.remainingSec <= 0
        ? { ...prev, remainingSec: prev.intervalSec, completedCount: prev.completedCount + 1 }
        : prev
    );
  }, [croquis.active, croquis.paused, croquis.remainingSec, atlasMode, handleRandomPose]);

  // ===================== ANATOMY HANDLERS =====================
  const handleSelectItemFromUI = useCallback((item: SceneItem, focus = true) => {
    setHiddenOrder((prev) => (prev.includes(item.uid) ? prev.filter((u) => u !== item.uid) : prev));
    setSelectedItem(item);
    setNoteDraftStructure(item);
    if (focus) {
      engineRef.current?.focusItem(item.uid);
    }
  }, []);

  const handleSelectByInfoId = useCallback(
    (infoId: string) => {
      const found =
        items.find((it) => it.infoId === infoId && it.side !== 'right') ||
        items.find((it) => it.infoId === infoId);
      if (found) {
        handleSelectItemFromUI(found, true);
      }
    },
    [items, handleSelectItemFromUI]
  );

  const handleHideSelected = useCallback(() => {
    if (!selectedItem) return;
    const uid = selectedItem.uid;
    setHiddenOrder((prev) => (prev.includes(uid) ? prev : [...prev, uid]));
    if (isolatedUid === uid) setIsolatedUid(null);
    setSelectedItem(null);
  }, [selectedItem, isolatedUid]);

  const handleUndoHide = useCallback(() => {
    setHiddenOrder((prev) => prev.slice(0, -1));
  }, []);

  const handleResetAll = useCallback(() => {
    setSelectedItem(null);
    setIsolatedUid(null);
    setHiddenOrder([]);
    setMuscleOpacity(1);
    setShowMuscles(true);
    setShowBones(true);
    setShowNeutralSkin(true);
    setShowForceVector(true);
    setShowJoints(false);
    isOrthoRef.current = false;
    setIsOrtho(false);
    engineRef.current?.setProjection(false);
    setClipMode('none');
    setActiveKinesiology(null);
    setQuiz((prev) => ({ ...prev, active: false, targetItem: null }));
    setQuizFeedback(null);
    engineRef.current?.flyToPreset('front');
  }, []);

  const handleSelectKinesiology = useCallback((preset: KinesiologyPreset | null) => {
    setActiveKinesiology(preset);
    if (preset) {
      setLeftTab('kinesiology');
      setIsolatedUid(null);
      setQuiz((prev) => ({ ...prev, active: false, targetItem: null }));
      engineRef.current?.flyToPosition(preset.cameraPreset.position, preset.cameraPreset.target);
    }
  }, []);

  // Quiz Handlers
  const handleStartQuiz = useCallback(
    (mode: 'name' | 'locate') => {
      setActiveKinesiology(null);
      setSelectedItem(null);
      setIsolatedUid(null);
      setHiddenOrder([]);
      setShowMuscles(true);
      setShowBones(true);
      setMuscleOpacity(1);
      setClipMode('none');
      setQuizFeedback(null);
      const q = pickQuizQuestion(items, mode);
      if (!q) return;
      setQuiz({
        active: true,
        mode,
        targetItem: q.target,
        options: q.options,
        answered: false,
        wasCorrect: null,
        score: 0,
        streak: 0,
        total: 0,
        showHint: false,
      });
    },
    [items, pickQuizQuestion]
  );

  const handleAnswerNameQuiz = useCallback((optionUid: string) => {
    const cur = quizRef.current;
    if (!cur.targetItem || cur.answered) return;
    const opt = cur.options.find((o) => o.uid === optionUid);
    const isRight = opt?.infoId === cur.targetItem.infoId;
    setQuizFeedback({ uid: cur.targetItem.uid, correct: isRight });
    setQuiz((prev) => {
      if (!prev.targetItem || prev.answered) return prev;
      return {
        ...prev,
        answered: true,
        wasCorrect: isRight,
        score: prev.score + (isRight ? 1 : 0),
        streak: isRight ? prev.streak + 1 : 0,
        total: prev.total + 1,
      };
    });
  }, []);

  const handleNextQuizQuestion = useCallback(() => {
    setQuizFeedback(null);
    const q = pickQuizQuestion(items, quiz.mode);
    if (!q) return;
    setQuiz((prev) => ({
      ...prev,
      targetItem: q.target,
      options: q.options,
      answered: false,
      wasCorrect: null,
      showHint: false,
    }));
  }, [items, quiz.mode, pickQuizQuestion]);

  // Notes & Bookmark handlers
  const isSelectedBookmarked = useMemo(() => {
    if (!selectedItem) return false;
    return notes.some((n) => n.structureId === selectedItem.infoId && n.bookmarked);
  }, [notes, selectedItem]);

  const handleToggleBookmark = useCallback(() => {
    if (!selectedItem) return;
    const loc = getLocalizedStructure(selectedItem.info, lang);
    const ui = UI_STRINGS[lang];
    setNotes((prev) => {
      const existing = prev.find((n) => n.structureId === selectedItem.infoId && n.bookmarked);
      if (existing) {
        return prev.filter((n) => n.id !== existing.id);
      }
      const newNote: StudyNote = {
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        structureId: selectedItem.infoId,
        structureName: loc.name,
        folder: loc.groupLabel || ui.noteFolderBookmark,
        content: `${ui.forceVectorOrigin}: ${loc.origin}\n${ui.forceVectorInsertion}: ${loc.insertion}`,
        bookmarked: true,
        updatedAt: new Date().toISOString(),
      };
      return [newNote, ...prev];
    });
  }, [selectedItem, lang]);

  const handleSaveNote = useCallback((data: Omit<StudyNote, 'id' | 'updatedAt'>, editId?: string) => {
    setNotes((prev) => {
      if (editId) {
        return prev.map((n) => (n.id === editId ? { ...n, ...data, updatedAt: new Date().toISOString() } : n));
      }
      const item: StudyNote = {
        ...data,
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        updatedAt: new Date().toISOString(),
      };
      return [item, ...prev];
    });
  }, []);

  const handleImportNotes = useCallback((rawImported: StudyNote[]) => {
    const clean = sanitizeStudyNotes(rawImported);
    if (clean.length === 0) return;
    setNotes((prev) => {
      const seen = new Set(prev.map((n) => n.id));
      const merged = [...prev];
      for (const n of clean) {
        if (!seen.has(n.id)) {
          merged.unshift(n);
          seen.add(n.id);
        }
      }
      return merged;
    });
  }, []);

  const handleToggleOrtho = useCallback(() => {
    const next = !isOrthoRef.current;
    isOrthoRef.current = next;
    setIsOrtho(next);
    engineRef.current?.setProjection(next);
  }, []);

  const handleClipModeChange = useCallback((nextMode: 'none' | 'axial' | 'sagittal') => {
    setClipMode(nextMode);
    if (nextMode === 'axial') setClipValue(1.35);
    else if (nextMode === 'sagittal') setClipValue(0.0);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;

      const key = e.key.toLowerCase();
      if (key === 'escape' && showAboutModal) {
        setShowAboutModal(false);
        return;
      }

      if (atlasMode === 'pose-studio') {
        if (e.code === 'Space') {
          e.preventDefault();
          handleTogglePosePlay();
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleStepPoseFrame(-0.03);
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleStepPoseFrame(0.03);
          return;
        }
        if (key === 'n') {
          handleRandomPose(true);
          return;
        }
      }

      if (atlasMode === 'articulation') {
        if (activeMotionClip) {
          if (e.code === 'Space') {
            e.preventDefault();
            handleToggleMotionPlay();
            return;
          }
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            handleStepMotionFrame(-1);
            return;
          }
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            handleStepMotionFrame(1);
            return;
          }
        }
        if (key === 'g') {
          setArticulationOpts((prev) => ({ ...prev, gizmoEnabled: !prev.gizmoEnabled }));
          return;
        }
        if (key === 'f' && articulationSelectedBone) {
          engineRef.current?.focusArticulationBone(articulationSelectedBone);
          return;
        }
        if (key === 'r') {
          handleResetArticulationAll();
          return;
        }
        if (key === 'escape') {
          setArticulationSelectedBone(null);
          setPinnedMuscleId(null);
          return;
        }
      }

      if (key === 'h') {
        handleHideSelected();
      } else if (key === 'i' && selectedItem) {
        setIsolatedUid((prev) => (prev === selectedItem.uid ? null : selectedItem.uid));
      } else if (key === 'f' && selectedItem) {
        engineRef.current?.focusItem(selectedItem.uid);
      } else if (key === 'z') {
        handleUndoHide();
      } else if (key === 'r') {
        if (atlasMode === 'pose-studio') engineRef.current?.flyToPreset('front');
        else handleResetAll();
      } else if (key === 'escape') {
        setSelectedItem(null);
        setIsolatedUid(null);
        setActiveKinesiology(null);
      } else if (['1', '2', '3', '4', '5', '6'].includes(key)) {
        const presets: CameraPresetKey[] = ['front', 'back', 'left', 'right', 'top', 'iso'];
        engineRef.current?.flyToPreset(presets[parseInt(key, 10) - 1]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    showAboutModal,
    atlasMode,
    articulationSelectedBone,
    activeMotionClip,
    handleToggleMotionPlay,
    handleStepMotionFrame,
    handleResetArticulationAll,
    handleHideSelected,
    handleUndoHide,
    handleResetAll,
    selectedItem,
    handleTogglePosePlay,
    handleStepPoseFrame,
    handleRandomPose,
  ]);

  const hideTooltipForQuiz = quiz.active && !quiz.answered;
  const hoverLoc = hoveredItem ? getLocalizedStructure(hoveredItem.info, lang) : null;
  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const initialHoverX = Math.max(12, Math.min(hoverPosRef.current.x + 16, typeof window !== 'undefined' ? window.innerWidth - 285 : 600));
  const initialHoverY = Math.max(12, hoverPosRef.current.y - 44);

  const viewportBgClass =
    atlasMode === 'pose-studio'
      ? `croquis-atelier croquis-viewport-${croquisBackdrop}`
      : 'studio-viewport';
  const guideStrokePrimary =
    atlasMode === 'pose-studio' && croquisBackdrop === 'paper'
      ? 'rgba(55, 65, 81, 0.30)'
      : 'rgba(203, 213, 225, 0.28)';
  const guideStrokeAccent =
    atlasMode === 'pose-studio' && croquisBackdrop === 'paper'
      ? 'rgba(136, 72, 62, 0.38)'
      : 'rgba(200, 169, 110, 0.42)';

  const hasRightInspector =
    atlasMode === 'pose-studio' || atlasMode === 'articulation' || Boolean(selectedItem);
  const mobileLeftCls =
    mobileDrawer === 'left'
      ? 'fixed inset-y-0 left-0 z-30 flex w-[min(90vw,344px)] p-2 pt-[130px] pb-[64px] pointer-events-none lg:static lg:inset-auto lg:z-auto lg:w-auto lg:h-full lg:p-0'
      : 'hidden lg:flex lg:h-full';
  const mobileRightCls =
    mobileDrawer === 'right'
      ? 'fixed inset-y-0 right-0 z-30 flex justify-end w-[min(90vw,348px)] p-2 pt-[130px] pb-[64px] pointer-events-none lg:static lg:inset-auto lg:z-auto lg:w-auto lg:h-full lg:p-0'
      : 'hidden lg:flex lg:h-full';

  return (
    <div
      className={`relative w-screen h-[100dvh] overflow-hidden select-none transition-colors duration-300 ${viewportBgClass}`}
      onDragEnter={(e) => {
        if (Array.from(e.dataTransfer.types).includes('Files')) {
          e.preventDefault();
          dragDepthRef.current += 1;
          setIsDraggingMotionFile(true);
        }
      }}
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types).includes('Files')) {
          e.preventDefault();
        }
      }}
      onDragLeave={() => {
        dragDepthRef.current -= 1;
        if (dragDepthRef.current <= 0) {
          dragDepthRef.current = 0;
          setIsDraggingMotionFile(false);
        }
      }}
      onDrop={handleViewportDrop}
    >
      {isDraggingMotionFile && (
        <div className="fixed inset-0 z-50 bg-violet-950/75 backdrop-blur-sm border-4 border-dashed border-violet-400 flex items-center justify-center pointer-events-none">
          <div className="glass-panel px-6 py-4 rounded-2xl border border-violet-400/60 flex items-center gap-3 shadow-2xl">
            <Film className="w-6 h-6 text-violet-300 animate-bounce" />
            <span className="text-sm font-bold text-white">{t.articulation.motionDropOverlay}</span>
          </div>
        </div>
      )}
      {/* Full-bleed 3D WebGL Viewport (clean unclipped Rec.709 grayscale works across direct, settled & mobile paths) */}
      <div
        ref={viewportRef}
        className="absolute inset-0 w-full h-full transition-[filter] duration-200"
        style={grayscaleStudy ? { filter: 'grayscale(1)' } : undefined}
      />

      {/* 2D Art Composition Guide Overlay (low-glare adaptive contrast strokes) */}
      {guideOverlay !== 'none' && (
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none z-[5]"
          preserveAspectRatio="none"
          viewBox="0 0 100 100"
        >
          {guideOverlay === 'thirds' && (
            <g stroke={guideStrokePrimary} strokeWidth="0.16">
              <line x1="33.33" y1="0" x2="33.33" y2="100" />
              <line x1="66.66" y1="0" x2="66.66" y2="100" />
              <line x1="0" y1="33.33" x2="100" y2="33.33" />
              <line x1="0" y1="66.66" x2="100" y2="66.66" />
              <line x1="50" y1="0" x2="50" y2="100" strokeDasharray="0.8 0.8" stroke={guideStrokeAccent} />
            </g>
          )}
          {guideOverlay === 'heads' && (
            <g>
              {Array.from({ length: 9 }).map((_, idx) => {
                const y = 12 + idx * 9.5;
                return (
                  <g key={idx}>
                    <line
                      x1="34"
                      y1={y}
                      x2="66"
                      y2={y}
                      stroke={idx === 0 || idx === 4 || idx === 8 ? guideStrokeAccent : guideStrokePrimary}
                      strokeWidth={idx === 0 || idx === 4 || idx === 8 ? '0.20' : '0.14'}
                      strokeDasharray={idx === 4 ? undefined : '0.8 0.6'}
                    />
                    {idx < 8 && (
                      <text x="66.8" y={y + 5.3} fill={guideStrokeAccent} fontSize="1.6" fontFamily="monospace">
                        {idx + 1}H
                      </text>
                    )}
                  </g>
                );
              })}
              <line x1="50" y1="10" x2="50" y2="90" stroke={guideStrokePrimary} strokeWidth="0.16" />
            </g>
          )}
          {guideOverlay === 'diagonal' && (
            <g stroke={guideStrokePrimary} strokeWidth="0.16">
              <line x1="0" y1="0" x2="100" y2="100" />
              <line x1="100" y1="0" x2="0" y2="100" />
              <line x1="50" y1="0" x2="50" y2="100" strokeDasharray="1 1" />
              <line x1="0" y1="50" x2="100" y2="50" strokeDasharray="1 1" />
            </g>
          )}
        </svg>
      )}

      {/* Loading Overlay */}
      {loading.active && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#080b11]/80 backdrop-blur-md">
          <div className="glass-panel px-7 py-6 rounded-2xl w-80 text-center space-y-3 shadow-2xl">
            <Loader2 className="w-8 h-8 text-rose-400 animate-spin mx-auto" />
            <div className="text-sm font-bold text-white">{t.loadingTitle}</div>
            <p className="text-xs text-slate-400">
              {lang === 'ko' && loading.status
                ? loading.status
                : loading.progress <= 5
                  ? t.loadingInit
                  : t.loadingSwitch}
            </p>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-300"
                style={{ width: `${Math.max(8, loading.progress)}%` }}
              />
            </div>
            <div className="text-[11px] font-mono-code text-rose-300">{loading.progress}%</div>
          </div>
        </div>
      )}

      {/* Model Load Error Recovery Overlay */}
      {loadError && !loading.active && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#080b11]/80 backdrop-blur-md p-4">
          <div className="glass-panel px-6 py-5 rounded-2xl max-w-sm w-full text-center space-y-3 shadow-2xl border border-rose-500/40">
            <AlertTriangle className="w-7 h-7 text-rose-400 mx-auto" />
            <div className="text-sm font-bold text-white">{t.loadErrorTitle}</div>
            <p className="text-xs text-slate-300 break-words leading-relaxed">{loadError}</p>
            <button
              onClick={() => handleAtlasModeChange(atlasMode)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold transition"
            >
              <RotateCcw className="w-3.5 h-3.5" /> {t.loadErrorRetry}
            </button>
          </div>
        </div>
      )}

      {/* Shell-Level Motion / Import Toast (visible across all modes and tabs) */}
      {motionImportNotice && (
        <div
          role="status"
          className={`fixed top-[72px] left-1/2 -translate-x-1/2 z-40 glass-panel px-3.5 py-2 rounded-xl shadow-2xl border flex items-center gap-2.5 max-w-[min(92vw,480px)] pointer-events-auto ${
            motionImportNotice.ok
              ? 'border-emerald-500/50 text-emerald-100'
              : 'border-rose-500/50 text-rose-100'
          }`}
        >
          <span className="text-xs font-medium truncate">{motionImportNotice.text}</span>
          <button
            onClick={() => setMotionImportNotice(null)}
            title={t.btnClose}
            aria-label={t.btnClose}
            className="p-0.5 rounded text-slate-300 hover:text-white hover:bg-slate-800/80 shrink-0 transition"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Floating Croquis Timer HUD (calm non-blinking studio timer) */}
      {croquis.active && atlasMode === 'pose-studio' && (
        <div className="fixed top-[72px] left-1/2 -translate-x-1/2 z-30 glass-panel px-4 py-2 rounded-2xl shadow-xl border border-stone-600/50 flex items-center gap-3 pointer-events-auto">
          <Timer className="w-4 h-4 text-stone-300" />
          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span
                className={`text-lg font-bold font-mono-code leading-none ${
                  croquis.remainingSec <= 10 ? 'text-amber-300' : 'text-stone-100'
                }`}
              >
                {formatClock(croquis.remainingSec)}
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-stone-800 text-stone-300 border border-stone-600/50 whitespace-nowrap">
                {t.croquisDoneCount(croquis.completedCount)}
              </span>
            </div>
            <div className="w-32 h-1 rounded-full bg-stone-800 overflow-hidden mt-1">
              <div
                className="h-full bg-stone-300 transition-all duration-500"
                style={{ width: `${(croquis.remainingSec / croquis.intervalSec) * 100}%` }}
              />
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => setCroquis((prev) => ({ ...prev, paused: !prev.paused }))}
              title={croquis.paused ? t.articulation.motionPlay : t.articulation.motionPause}
              aria-label={croquis.paused ? t.articulation.motionPlay : t.articulation.motionPause}
              className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 transition"
            >
              {croquis.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <button
              onClick={() => {
                handleRandomPose(true);
                setCroquis((prev) => ({ ...prev, remainingSec: prev.intervalSec }));
              }}
              title={t.btnRandomPose}
              aria-label={t.btnRandomPose}
              className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 transition"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setCroquis((prev) => ({ ...prev, active: false }))}
              title={t.croquisStop}
              aria-label={t.croquisStop}
              className="p-1.5 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-300 transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Floating UI Overlay Shell */}
      <div className="absolute inset-0 z-10 pointer-events-none flex flex-col justify-between p-2 sm:p-3 safe-bottom gap-2 sm:gap-3">
        {/* Top Header (kept above mobile drawer scrim at z-30 inside the same stacking context) */}
        <div className="relative z-30 pointer-events-none">
          <TopHeaderBar
            lang={lang}
            onLangChange={setLang}
            atlasMode={atlasMode}
            onAtlasModeChange={handleAtlasModeChange}
            onOpenAbout={() => setShowAboutModal(true)}
            structureCount={items.length}
            hyperrealEnabled={hyperrealEnabled}
            onToggleHyperreal={() => setHyperrealEnabled((v) => !v)}
            studioAtmosphere={studioAtmosphere}
            onStudioAtmosphereChange={setStudioAtmosphere}
          />
        </div>

        {/* Mobile/Tablet Compact Drawer Toggle Strip (< 1024px) */}
        <div className="relative z-30 flex lg:hidden items-center justify-between gap-2 pointer-events-none">
          <button
            onClick={() => setMobileDrawer((prev) => (prev === 'left' ? 'none' : 'left'))}
            aria-expanded={mobileDrawer === 'left'}
            className={`pointer-events-auto glass-chip px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-lg transition ${
              mobileDrawer === 'left' ? 'text-white border-stone-400/70' : 'text-slate-200'
            }`}
          >
            {mobileDrawer === 'left' ? <X className="w-3.5 h-3.5" /> : <PanelLeft className="w-3.5 h-3.5" />}
            <span>{t.mobilePanelLibrary}</span>
          </button>

          {hasRightInspector && (
            <button
              onClick={() => setMobileDrawer((prev) => (prev === 'right' ? 'none' : 'right'))}
              aria-expanded={mobileDrawer === 'right'}
              className={`pointer-events-auto glass-chip px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 shadow-lg transition ${
                mobileDrawer === 'right' ? 'text-white border-stone-400/70' : 'text-slate-200'
              }`}
            >
              {mobileDrawer === 'right' ? <X className="w-3.5 h-3.5" /> : <SlidersHorizontal className="w-3.5 h-3.5" />}
              <span>
                {atlasMode === 'pbr-muscles' || atlasMode === 'full-dissection'
                  ? t.mobilePanelDetail
                  : t.mobilePanelInspector}
              </span>
            </button>
          )}
        </div>

        {/* Mobile/Tablet Backdrop Scrim (inside Overlay Shell at z-20 so z-30 drawers stay crisp & clickable above it) */}
        {mobileDrawer !== 'none' && (
          <div
            className="fixed inset-0 z-20 bg-black/45 backdrop-blur-[2px] pointer-events-auto lg:hidden"
            onClick={() => setMobileDrawer('none')}
          />
        )}

        {/* Middle Row */}
        {atlasMode === 'pose-studio' ? (
          <div className="flex-1 flex items-start justify-between gap-3 min-h-0 overflow-hidden">
            <div className={mobileLeftCls}>
              <PoseStudioSidebar
                lang={lang}
                activePose={activePose}
                selectedCategory={poseCategory}
                onCategoryChange={setPoseCategory}
                onSelectPose={(p) => {
                  handleSelectPose(p);
                  if (typeof window !== 'undefined' && window.innerWidth < 1024) setMobileDrawer('none');
                }}
                onRandomPose={() => handleRandomPose(true)}
                croquisActive={croquis.active}
                onStartCroquis={(sec) => {
                  handleStartCroquis(sec);
                  if (typeof window !== 'undefined' && window.innerWidth < 1024) setMobileDrawer('none');
                }}
                onStopCroquis={() => setCroquis((prev) => ({ ...prev, active: false }))}
              />
            </div>
            <div className={mobileRightCls}>
              <PoseStudioInspector
                lang={lang}
                activePose={activePose}
                gender={mannequinGender}
                onGenderChange={handleMannequinGender}
                shader={mannequinShader}
                onShaderChange={handleMannequinShader}
                backdrop={croquisBackdrop}
                onBackdropChange={setCroquisBackdrop}
                mirrored={poseMirrored}
                onToggleMirror={handleToggleMirror}
                showSkeleton={showPoseSkeleton}
                onToggleSkeleton={handleTogglePoseSkeleton}
                grayscale={grayscaleStudy}
                onToggleGrayscale={() => setGrayscaleStudy((v) => !v)}
                guideOverlay={guideOverlay}
                onGuideOverlayChange={setGuideOverlay}
                fov={fov}
                onFovChange={handleFovChange}
                lighting={lighting}
                onLightingChange={handleLightingChange}
                tweaks={poseTweaks}
                onTweaksChange={handlePoseTweaksChange}
                onResetTweaks={() => handlePoseTweaksChange(DEFAULT_TWEAKS)}
                onCapturePng={handleCapturePng}
              />
            </div>
          </div>
        ) : atlasMode === 'articulation' ? (
          <div className="flex-1 flex items-start justify-between gap-3 min-h-0 overflow-hidden">
            <div className={mobileLeftCls}>
              <ArticulationSidebar
                lang={lang}
                dofs={articulationDofs}
                options={articulationOpts}
                selectedBone={articulationSelectedBone}
                muscleContractions={muscleContractions}
                muscleSide={muscleSide}
                activePresetId={activeArticulationPresetId}
                customPoses={customArticulationPoses}
                importedMotions={importedMotions}
                activeMotionClip={activeMotionClip}
                motionPlaying={motionPlaying}
                motionSpeed={motionSpeed}
                motionLoop={motionLoop}
                motionMirrored={motionMirrored}
                motionImportNotice={motionImportNotice}
                openTabSignal={articulationTabSignal}
                onDofChange={handleArticulationDofChange}
                onBatchDofChange={handleArticulationBatchDofChange}
                onOptionsChange={handleArticulationOptsChange}
                onSelectBone={(bId) => setArticulationSelectedBone(bId)}
                onMuscleSideChange={setMuscleSide}
                onMuscleContractionChange={handleMuscleContractionChange}
                onHoverMuscle={setHoveredMuscleId}
                onResetMuscles={handleResetMuscles}
                onApplyPreset={handleApplyArticulationPreset}
                onMirror={handleArticulationMirror}
                onResetAll={handleResetArticulationAll}
                onSaveCustomPose={handleSaveCustomArticulationPose}
                onLoadCustomPose={handleLoadCustomArticulationPose}
                onDeleteCustomPose={handleDeleteCustomArticulationPose}
                onImportCustomPoses={handleImportCustomArticulationPoses}
                onSelectMotionClip={(clip) => {
                  handleSelectMotionClip(clip);
                  if (typeof window !== 'undefined' && window.innerWidth < 1024) setMobileDrawer('none');
                }}
                onStopMotionClip={handleStopMotionClip}
                onToggleMotionPlay={handleToggleMotionPlay}
                onMotionSpeedChange={handleMotionSpeedChange}
                onToggleMotionLoop={handleToggleMotionLoop}
                onToggleMotionMirror={handleToggleMotionMirror}
                onImportMotionClips={handleImportMotionClips}
                onDeleteImportedMotion={handleDeleteImportedMotion}
                onMotionImportError={(msg) => setMotionImportNotice({ ok: false, text: msg })}
                onSaveCurrentMotionFrameAsPose={handleSaveCurrentMotionFrameAsPose}
              />
            </div>
            <div className={mobileRightCls}>
              <ArticulationInspector
                lang={lang}
                dofs={articulationDofs}
                options={articulationOpts}
                selectedBone={articulationSelectedBone}
                telemetry={articulationTelemetry}
                pinnedMuscleId={pinnedMuscleId}
                onSelectBone={(bId) => setArticulationSelectedBone(bId)}
                onFocusBone={(bId) => engineRef.current?.focusArticulationBone(bId)}
                onDofChange={handleArticulationDofChange}
                onResetJoint={handleResetArticulationJoint}
                onOptionsChange={handleArticulationOptsChange}
                onTogglePinMuscle={setPinnedMuscleId}
                onCapturePng={handleCaptureArticulationPng}
              />
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-start justify-between gap-3 min-h-0 overflow-hidden">
            <div className={mobileLeftCls}>
              <LeftSidebar
                lang={lang}
                activeTab={leftTab}
                onTabChange={setLeftTab}
                atlasMode={atlasMode}
                items={items}
                selectedUid={selectedItem?.uid || null}
                hiddenUids={hiddenUids}
                activeKinesiology={activeKinesiology}
                onSelectItem={(item, focus) => {
                  handleSelectItemFromUI(item, focus);
                  if (typeof window !== 'undefined' && window.innerWidth < 1024) setMobileDrawer('none');
                }}
                onRestoreHidden={(uid) => setHiddenOrder((prev) => prev.filter((x) => x !== uid))}
                onRestoreAllHidden={() => setHiddenOrder([])}
                onSelectKinesiology={handleSelectKinesiology}
                onSelectMuscleByInfoId={handleSelectByInfoId}
                quiz={quiz}
                onStartQuiz={handleStartQuiz}
                onStopQuiz={() => {
                  setQuiz((prev) => ({ ...prev, active: false, targetItem: null }));
                  setQuizFeedback(null);
                }}
                onAnswerNameQuiz={handleAnswerNameQuiz}
                onNextQuizQuestion={handleNextQuizQuestion}
                onToggleQuizHint={() => setQuiz((prev) => ({ ...prev, showHint: true }))}
                notes={notes}
                noteDraftStructure={noteDraftStructure}
                onClearNoteDraft={() => setNoteDraftStructure(null)}
                onSaveNote={handleSaveNote}
                onDeleteNote={(id) => setNotes((prev) => prev.filter((n) => n.id !== id))}
                onImportNotes={handleImportNotes}
                onJumpToStructureId={handleSelectByInfoId}
              />
            </div>

            {selectedItem && (
              <div className={mobileRightCls}>
                <AnatomyPlateCard
                  lang={lang}
                  item={selectedItem}
                  isIsolated={isolatedUid === selectedItem.uid}
                  isBookmarked={isSelectedBookmarked}
                  showForceVector={showForceVector}
                  onClose={() => {
                    setSelectedItem(null);
                    setIsolatedUid(null);
                    setMobileDrawer('none');
                  }}
                  onFocus={() => engineRef.current?.focusItem(selectedItem.uid)}
                  onToggleIsolate={() =>
                    setIsolatedUid((prev) => (prev === selectedItem.uid ? null : selectedItem.uid))
                  }
                  onHide={handleHideSelected}
                  onToggleBookmark={handleToggleBookmark}
                  onOpenNote={() => {
                    setNoteDraftStructure(selectedItem);
                    setLeftTab('notes');
                    if (typeof window !== 'undefined' && window.innerWidth < 1024) setMobileDrawer('left');
                  }}
                  onToggleForceVector={() => setShowForceVector((v) => !v)}
                  onSelectKinesiology={handleSelectKinesiology}
                />
              </div>
            )}
          </div>
        )}

        {/* Bottom Dock */}
        {atlasMode === 'pose-studio' ? (
          <PoseTimelineDock
            lang={lang}
            poseName={getLocalizedPoseName(activePose, lang)}
            playing={posePlaying}
            onTogglePlay={handleTogglePosePlay}
            normTime={poseNormTime}
            duration={poseDuration}
            onScrub={handleScrubPose}
            onStepFrame={handleStepPoseFrame}
            onJumpBestFrame={() => handleScrubPose(activePose.bestFrame)}
            speed={poseSpeed}
            onSpeedChange={handlePoseSpeedChange}
            onRandomPose={() => handleRandomPose(true)}
            isOrtho={isOrtho}
            onToggleOrtho={handleToggleOrtho}
            onCameraPreset={(p) => engineRef.current?.flyToPreset(p)}
            onResetCamera={() => engineRef.current?.flyToPreset('front')}
          />
        ) : atlasMode === 'articulation' ? (
          <ArticulationBottomDock
            lang={lang}
            isOrtho={isOrtho}
            onToggleOrtho={handleToggleOrtho}
            onCameraPreset={(p) => engineRef.current?.flyToPreset(p)}
            options={articulationOpts}
            onOptionsChange={handleArticulationOptsChange}
            onResetAll={handleResetArticulationAll}
            activeMotionClip={activeMotionClip}
            motionPlaying={motionPlaying}
            motionTime={motionTime}
            motionSpeed={motionSpeed}
            motionLoop={motionLoop}
            onToggleMotionPlay={handleToggleMotionPlay}
            onScrubMotion={handleScrubMotion}
            onStepMotionFrame={handleStepMotionFrame}
            onMotionSpeedChange={handleMotionSpeedChange}
            onToggleMotionLoop={handleToggleMotionLoop}
            onStopMotionClip={handleStopMotionClip}
          />
        ) : (
          <BottomStudioDock
            lang={lang}
            atlasMode={atlasMode}
            isOrtho={isOrtho}
            onToggleOrtho={handleToggleOrtho}
            onCameraPreset={(p) => engineRef.current?.flyToPreset(p)}
            showMuscles={showMuscles}
            onToggleMuscles={() => setShowMuscles((v) => !v)}
            showBones={showBones}
            onToggleBones={() => setShowBones((v) => !v)}
            showNeutralSkin={showNeutralSkin}
            onToggleNeutralSkin={() => setShowNeutralSkin((v) => !v)}
            showForceVector={showForceVector}
            onToggleForceVector={() => setShowForceVector((v) => !v)}
            showJoints={showJoints}
            onToggleJoints={() => setShowJoints((v) => !v)}
            muscleOpacity={muscleOpacity}
            onMuscleOpacityChange={setMuscleOpacity}
            clipMode={clipMode}
            onClipModeChange={handleClipModeChange}
            clipValue={clipValue}
            onClipValueChange={setClipValue}
            hiddenCount={hiddenOrder.length}
            onUndoHide={handleUndoHide}
            onResetAll={handleResetAll}
          />
        )}
      </div>

      {/* Cursor-following Hover Tooltip (Anatomy modes — position driven via DOM transform ref) */}
      {hoveredItem && hoverLoc && !loading.active && atlasMode !== 'pose-studio' && atlasMode !== 'articulation' && (
        <div
          ref={hoverTooltipRef}
          className="fixed left-0 top-0 z-30 pointer-events-none glass-chip px-3 py-1.5 rounded-xl shadow-xl border border-sky-400/35 max-w-[270px] will-change-transform"
          style={{
            transform: `translate3d(${initialHoverX}px, ${initialHoverY}px, 0)`,
          }}
        >
          {hideTooltipForQuiz ? (
            <div className="text-xs font-semibold text-amber-300">{t.quizHoverMasked}</div>
          ) : (
            <>
              <div className="text-xs font-bold text-white leading-tight">{hoverLoc.name}</div>
              <div className="text-[10px] text-slate-300 flex items-center gap-1.5 mt-0.5">
                {hoverLoc.alt && <span className="text-rose-300 truncate">{hoverLoc.alt}</span>}
                {hoverLoc.alt && <span className="text-slate-500">·</span>}
                {!hoverLoc.alt && hoverLoc.latin && (
                  <>
                    <span className="text-slate-400 font-mono-code truncate">{hoverLoc.latin}</span>
                    <span className="text-slate-500">·</span>
                  </>
                )}
                <span className="text-slate-400 shrink-0">{t.sideShort[hoveredItem.side]}</span>
              </div>
            </>
          )}
        </div>
      )}

      {/* Shortcuts & Open-Source Attribution Modal */}
      {showAboutModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
          onClick={() => setShowAboutModal(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.modalTitle}
            className="glass-panel max-w-lg w-full max-h-[90vh] overflow-y-auto rounded-2xl p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-700/60 pb-3">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-rose-400" /> {t.modalTitle}
              </h2>
              <button
                onClick={() => setShowAboutModal(false)}
                title={t.btnClose}
                aria-label={t.btnClose}
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <h3 className="text-xs font-semibold text-slate-300 mb-2">{t.modalShortcutsHeading}</h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {t.modalShortcuts.map(([k, d]) => (
                  <div
                    key={k}
                    className="flex items-center gap-2 bg-slate-900/70 px-2.5 py-1.5 rounded-lg border border-slate-800"
                  >
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-800 text-rose-300 font-mono-code text-[10px] border border-slate-700 whitespace-nowrap">
                      {k}
                    </kbd>
                    <span className="text-slate-300 text-[11px]">{d}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-700/60 space-y-2 text-[11px] text-slate-300 leading-relaxed">
              <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
                <ShieldCheck className="w-4 h-4" /> {t.modalCreditsHeading}
              </div>
              <p>{t.modalAnatomyCredit}</p>
              <p>{t.modalPoseCredit}</p>
              <p>{t.modalMotionCredit}</p>
              <p className="text-[10px] text-sky-300/90 pt-1 border-t border-slate-800">{t.modalStandardNote}</p>
              <p className="text-[10px] text-slate-400">{t.modalDisclaimer}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
