import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  Bookmark,
  Camera,
  ChevronDown,
  ChevronRight,
  Download,
  Film,
  FlipHorizontal2,
  Flame,
  Footprints,
  GitCompareArrows,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  AnatomicalDofMap,
  ArticulationBoneId,
  ArticulationOptions,
  ArticulationRegion,
  CustomArticulationPose,
  MotionClipSource,
  OpenAnatoMotionClip,
} from '../types/anatomy';
import {
  ANATOMICAL_DOFS,
  ARTICULATION_JOINTS,
  ARTICULATION_PRESETS,
  BODY_POSTURE_SHORTCUTS,
  BuiltInArticulationPreset,
  HAND_GESTURE_PRESETS,
  JOINT_META_BY_BONE,
  MUSCLE_ACTUATORS,
  MuscleActuatorDef,
  TOE_GESTURE_PRESETS,
} from '../data/articulationDb';
import {
  BUILTIN_ARTICULATION_MOTIONS,
  getLocalizedMotionDesc,
  getLocalizedMotionName,
  getMotionDuration,
  parseOpenAnatoMotionJson,
  serializeMotionClip,
} from '../data/articulationMotions';
import { COLAB_GPU_CAPTURED_MOTIONS } from '../data/colabMotionsData';
import { Lang } from '../i18n/types';
import { UI_STRINGS } from '../i18n/uiStrings';

export type ArticulationLeftTab = 'joints' | 'muscles' | 'poses' | 'motions';
export type MuscleActuatorSide = 'both' | 'left' | 'right';
export type MuscleContractionState = Record<string, { left: number; right: number }>;

const SOURCE_BADGE_CLS: Record<MotionClipSource, { label?: string; cls: string }> = {
  'nvidia-kimodo': { label: 'NVIDIA Kimodo', cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  'nvidia-gem-x': { label: 'NVIDIA GEM-X', cls: 'bg-teal-500/20 text-teal-300 border-teal-500/40' },
  rtmw3d: { label: 'RTMW3D', cls: 'bg-sky-500/20 text-sky-300 border-sky-500/40' },
  builtin: { cls: 'bg-violet-500/20 text-violet-300 border-violet-500/40' },
  custom: { cls: 'bg-amber-500/20 text-amber-300 border-amber-500/40' },
};

interface ArticulationSidebarProps {
  lang: Lang;
  dofs: AnatomicalDofMap;
  options: ArticulationOptions;
  selectedBone: ArticulationBoneId | null;
  muscleContractions: MuscleContractionState;
  muscleSide: MuscleActuatorSide;
  activePresetId: string | null;
  customPoses: CustomArticulationPose[];
  importedMotions: OpenAnatoMotionClip[];
  activeMotionClip: OpenAnatoMotionClip | null;
  motionPlaying: boolean;
  motionSpeed: number;
  motionLoop: boolean;
  motionMirrored: boolean;
  motionImportNotice: { ok: boolean; text: string } | null;
  openTabSignal?: { tab: ArticulationLeftTab; seq: number } | null;
  onDofChange: (dofId: string, value: number) => void;
  onBatchDofChange: (partial: Record<string, number>) => void;
  onOptionsChange: (partial: Partial<ArticulationOptions>) => void;
  onSelectBone: (boneId: ArticulationBoneId) => void;
  onMuscleSideChange: (side: MuscleActuatorSide) => void;
  onMuscleContractionChange: (actuator: MuscleActuatorDef, pct: number, side: MuscleActuatorSide) => void;
  onHoverMuscle: (muscleId: string | null) => void;
  onResetMuscles: () => void;
  onApplyPreset: (preset: BuiltInArticulationPreset) => void;
  onMirror: (dir: 'l2r' | 'r2l' | 'swap') => void;
  onResetAll: () => void;
  onSaveCustomPose: (name: string) => void;
  onLoadCustomPose: (pose: CustomArticulationPose) => void;
  onDeleteCustomPose: (id: string) => void;
  onImportCustomPoses: (poses: CustomArticulationPose[]) => void;
  onSelectMotionClip: (clip: OpenAnatoMotionClip) => void;
  onStopMotionClip: () => void;
  onToggleMotionPlay: () => void;
  onMotionSpeedChange: (speed: number) => void;
  onToggleMotionLoop: () => void;
  onToggleMotionMirror: () => void;
  onImportMotionClips: (clips: OpenAnatoMotionClip[]) => void;
  onDeleteImportedMotion: (id: string) => void;
  onMotionImportError: (msg: string) => void;
  onSaveCurrentMotionFrameAsPose: () => void;
}

export const ArticulationSidebar: React.FC<ArticulationSidebarProps> = React.memo(({
  lang,
  dofs,
  options,
  selectedBone,
  muscleContractions,
  muscleSide,
  activePresetId,
  customPoses,
  importedMotions,
  activeMotionClip,
  motionPlaying,
  motionSpeed,
  motionLoop,
  motionMirrored,
  motionImportNotice,
  openTabSignal,
  onDofChange,
  onBatchDofChange,
  onOptionsChange,
  onSelectBone,
  onMuscleSideChange,
  onMuscleContractionChange,
  onHoverMuscle,
  onResetMuscles,
  onApplyPreset,
  onMirror,
  onResetAll,
  onSaveCustomPose,
  onLoadCustomPose,
  onDeleteCustomPose,
  onImportCustomPoses,
  onSelectMotionClip,
  onStopMotionClip,
  onToggleMotionPlay,
  onMotionSpeedChange,
  onToggleMotionLoop,
  onToggleMotionMirror,
  onImportMotionClips,
  onDeleteImportedMotion,
  onMotionImportError,
  onSaveCurrentMotionFrameAsPose,
}) => {
  const t = UI_STRINGS[lang];
  const at = t.articulation;

  const getSourceBadge = (source: MotionClipSource) => {
    const meta = SOURCE_BADGE_CLS[source] ?? SOURCE_BADGE_CLS.custom;
    const label =
      source === 'builtin'
        ? at.sourceBuiltin
        : source === 'custom'
          ? at.sourceCustom
          : meta.label ?? source;
    return { label, cls: meta.cls };
  };

  const [tab, setTab] = useState<ArticulationLeftTab>('joints');
  const [region, setRegion] = useState<ArticulationRegion>('all');
  const [expandedJoints, setExpandedJoints] = useState<Set<string>>(
    () => new Set(['body_root', 'shoulder_l', 'hand_l', 'hip_l', 'toes_l'])
  );
  const [poseNameDraft, setPoseNameDraft] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const motionInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (openTabSignal) {
      setTab(openTabSignal.tab);
    }
  }, [openTabSignal]);

  // Auto-expand the joint corresponding to a newly clicked 3D bone
  useEffect(() => {
    if (!selectedBone) return;
    const meta = JOINT_META_BY_BONE[selectedBone];
    if (!meta) return;
    setExpandedJoints((prev) => {
      if (prev.has(meta.id)) return prev;
      const next = new Set(prev);
      next.add(meta.id);
      return next;
    });
  }, [selectedBone]);

  const dofsByJoint = useMemo(() => {
    const map: Record<string, typeof ANATOMICAL_DOFS> = {};
    for (const d of ANATOMICAL_DOFS) {
      if (!map[d.jointId]) map[d.jointId] = [];
      map[d.jointId].push(d);
    }
    return map;
  }, []);

  const filteredJoints = useMemo(() => {
    if (region === 'all') return ARTICULATION_JOINTS;
    return ARTICULATION_JOINTS.filter((j) => j.region === region);
  }, [region]);

  const filteredMuscles = useMemo(() => {
    if (region === 'all') return MUSCLE_ACTUATORS;
    return MUSCLE_ACTUATORS.filter((m) => m.region === region);
  }, [region]);

  const toggleJoint = (jointId: string, boneId: ArticulationBoneId) => {
    onSelectBone(boneId);
    setExpandedJoints((prev) => {
      const next = new Set(prev);
      if (next.has(jointId)) next.delete(jointId);
      else next.add(jointId);
      return next;
    });
  };

  const handleSavePoseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = poseNameDraft.trim();
    if (!trimmed) return;
    onSaveCustomPose(trimmed);
    setPoseNameDraft('');
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(customPoses, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `open-anato-custom-poses-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed)) {
          const valid: CustomArticulationPose[] = [];
          for (const p of parsed) {
            if (p && typeof p === 'object' && typeof p.id === 'string' && typeof p.name === 'string' && p.dofs && typeof p.dofs === 'object') {
              valid.push({
                id: p.id.trim() || String(Date.now()),
                name: p.name.trim() || 'Imported Pose',
                dofs: p.dofs,
                createdAt: typeof p.createdAt === 'string' && p.createdAt ? p.createdAt : new Date().toISOString(),
              });
            }
          }
          if (valid.length > 0) onImportCustomPoses(valid);
        }
      } catch {
        // ignore invalid JSON
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportMotionFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const fallbackName = file.name.replace(/\.openanato-motion\.json$/i, '').replace(/\.json$/i, '');
        const clips = parseOpenAnatoMotionJson(parsed, fallbackName);
        if (clips.length > 0) {
          onImportMotionClips(clips);
        } else {
          onMotionImportError(at.motionInvalidFile);
        }
      } catch {
        onMotionImportError(at.motionInvalidFile);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportActiveMotion = () => {
    if (!activeMotionClip) return;
    const payload = serializeMotionClip(activeMotionClip);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = activeMotionClip.id.replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `${safeName}.openanato-motion.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const activeMuscleCount = useMemo(
    () => Object.values(muscleContractions).filter((v) => v.left > 0 || v.right > 0).length,
    [muscleContractions]
  );

  const selectedJointId = selectedBone ? JOINT_META_BY_BONE[selectedBone]?.id ?? null : null;

  return (
    <aside className="w-[336px] max-w-[calc(100vw-2rem)] h-full glass-panel rounded-2xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto">
      {/* Top 4-Tab Switcher */}
      <div className="p-2 border-b border-slate-700/60 bg-slate-900/40 shrink-0">
        <div className="grid grid-cols-4 gap-1 bg-slate-950/75 p-1 rounded-xl border border-slate-800">
          <button
            onClick={() => setTab('joints')}
            title={at.tabJoints}
            className={`flex items-center justify-center gap-1 px-1 py-1.5 rounded-lg text-[10.5px] font-semibold min-w-0 overflow-hidden transition ${
              tab === 'joints'
                ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3 shrink-0" />
            <span className="truncate">{at.tabJoints}</span>
          </button>
          <button
            onClick={() => setTab('muscles')}
            title={at.tabMuscles}
            className={`flex items-center justify-center gap-1 px-1 py-1.5 rounded-lg text-[10.5px] font-semibold min-w-0 overflow-hidden transition ${
              tab === 'muscles'
                ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Flame className="w-3 h-3 shrink-0" />
            <span className="truncate">{at.tabMuscles}</span>
            {activeMuscleCount > 0 && (
              <span className="px-1 rounded bg-black/25 text-[9px] font-mono-code shrink-0">
                {activeMuscleCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setTab('poses')}
            title={at.tabPoses}
            className={`flex items-center justify-center gap-1 px-1 py-1.5 rounded-lg text-[10.5px] font-semibold min-w-0 overflow-hidden transition ${
              tab === 'poses'
                ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/25'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Bookmark className="w-3 h-3 shrink-0" />
            <span className="truncate">{at.tabPoses}</span>
          </button>
          <button
            onClick={() => setTab('motions')}
            title={at.tabMotions}
            className={`flex items-center justify-center gap-1 px-1 py-1.5 rounded-lg text-[10.5px] font-semibold min-w-0 overflow-hidden transition ${
              tab === 'motions'
                ? 'bg-violet-500 text-white shadow-md shadow-violet-500/25'
                : activeMotionClip
                  ? 'text-violet-300 bg-violet-500/10 hover:text-white'
                  : 'text-slate-400 hover:text-white'
            }`}
          >
            <Film className="w-3 h-3 shrink-0" />
            <span className="truncate">{at.tabMotions}</span>
            {motionPlaying && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
            )}
          </button>
        </div>
      </div>

      {/* ===================== TAB 1: JOINTS (51 ANATOMICAL DOFs) ===================== */}
      {tab === 'joints' && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Region Filter + Quick Biomechanics Toggles */}
          <div className="px-3 py-2.5 border-b border-slate-800/80 space-y-2 shrink-0 bg-slate-950/35">
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ['all', at.regionAll],
                  ['axial', at.regionAxial],
                  ['upper', at.regionUpper],
                  ['lower', at.regionLower],
                ] as [ArticulationRegion, string][]
              ).map(([rk, rlbl]) => (
                <button
                  key={rk}
                  onClick={() => setRegion(rk)}
                  className={`py-1 px-1 rounded-lg text-[10px] font-semibold truncate transition border ${
                    region === rk
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/45'
                      : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {rlbl}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1">
              <button
                onClick={() => onOptionsChange({ symmetry: !options.symmetry })}
                className={`py-1 px-1.5 rounded-lg text-[10px] font-medium border flex items-center justify-center gap-1 transition whitespace-nowrap ${
                  options.symmetry
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/45'
                    : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                <FlipHorizontal2 className="w-3 h-3 shrink-0" />
                <span className="truncate">{at.optSymmetry}</span>
              </button>
              <button
                onClick={() => onOptionsChange({ autoScapularRhythm: !options.autoScapularRhythm })}
                className={`py-1 px-1.5 rounded-lg text-[10px] font-medium border flex items-center justify-center gap-1 transition whitespace-nowrap ${
                  options.autoScapularRhythm
                    ? 'bg-sky-500/20 text-sky-200 border-sky-500/45'
                    : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                <Activity className="w-3 h-3 shrink-0" />
                <span className="truncate">{at.optRhythm}</span>
              </button>
              <button
                onClick={() => onOptionsChange({ autoGroundFeet: !options.autoGroundFeet })}
                className={`py-1 px-1.5 rounded-lg text-[10px] font-medium border flex items-center justify-center gap-1 transition whitespace-nowrap ${
                  options.autoGroundFeet
                    ? 'bg-amber-500/20 text-amber-200 border-amber-500/45'
                    : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                <Footprints className="w-3 h-3 shrink-0" />
                <span className="truncate">{at.optGroundFeet}</span>
              </button>
            </div>
          </div>

          {/* Joint Accordions */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
            {filteredJoints.map((joint) => {
              const jointDofs = dofsByJoint[joint.id] || [];
              const isOpen = expandedJoints.has(joint.id);
              const isSelected = selectedJointId === joint.id;
              const modifiedCount = jointDofs.filter(
                (d) => Math.abs((dofs[d.id] ?? d.defaultVal) - d.defaultVal) >= 1
              ).length;

              return (
                <div
                  key={joint.id}
                  className={`rounded-xl border transition overflow-hidden ${
                    isSelected
                      ? 'bg-slate-900/90 border-amber-400/55 shadow-md shadow-amber-500/10'
                      : 'bg-slate-900/55 border-slate-800/80 hover:border-slate-700'
                  }`}
                >
                  <button
                    onClick={() => toggleJoint(joint.id, joint.boneId)}
                    className="w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      {isOpen ? (
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-slate-100 truncate">
                          {joint.name[lang]}
                        </div>
                        <div className="text-[9.5px] text-slate-400 truncate">
                          {joint.classification[lang]}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {modifiedCount > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 text-[9.5px] font-mono-code font-bold">
                          {modifiedCount}
                        </span>
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-3 pb-2.5 pt-1.5 space-y-2.5 border-t border-slate-800/70 bg-slate-950/40">
                      {/* 1-Click Whole-Body Posture Shortcuts */}
                      {joint.id === 'body_root' && (
                        <div className="grid grid-cols-5 gap-1 pb-1">
                          {BODY_POSTURE_SHORTCUTS.map((sc) => (
                            <button
                              key={sc.id}
                              onClick={() => {
                                onSelectBone('body_root');
                                onBatchDofChange(sc.values);
                              }}
                              className="py-1 px-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-200 border border-emerald-500/35 text-[9.5px] font-bold truncate transition"
                            >
                              {sc.name[lang]}
                            </button>
                          ))}
                        </div>
                      )}

                      {/* 1-Click Hand Finger Gesture Presets */}
                      {(joint.id === 'hand_l' || joint.id === 'hand_r') && (
                        <div className="grid grid-cols-3 gap-1 pb-1">
                          {HAND_GESTURE_PRESETS.map((gp) => {
                            const s = joint.id === 'hand_l' ? 'l' : 'r';
                            return (
                              <button
                                key={gp.id}
                                onClick={() => {
                                  const mapped: Record<string, number> = {};
                                  for (const [k, v] of Object.entries(gp.values)) {
                                    mapped[`${k}_${s}`] = v;
                                  }
                                  onSelectBone(joint.boneId);
                                  onBatchDofChange(mapped);
                                }}
                                className="py-1 px-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/30 text-sky-200 border border-sky-500/35 text-[9.5px] font-bold truncate transition"
                              >
                                {gp.name[lang]}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {/* 1-Click Toe Gesture Presets */}
                      {(joint.id === 'toes_l' || joint.id === 'toes_r') && (
                        <div className="grid grid-cols-4 gap-1 pb-1">
                          {TOE_GESTURE_PRESETS.map((tp) => {
                            const s = joint.id === 'toes_l' ? 'l' : 'r';
                            return (
                              <button
                                key={tp.id}
                                onClick={() => {
                                  const mapped: Record<string, number> = {};
                                  for (const [k, v] of Object.entries(tp.values)) {
                                    mapped[`${k}_${s}`] = v;
                                  }
                                  onSelectBone(joint.boneId);
                                  onBatchDofChange(mapped);
                                }}
                                className="py-1 px-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 text-amber-200 border border-amber-500/35 text-[9.5px] font-bold truncate transition"
                              >
                                {tp.name[lang]}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {jointDofs.map((dof) => {
                        const val = dofs[dof.id] ?? dof.defaultVal;
                        const isDirty = Math.abs(val - dof.defaultVal) >= 1;
                        const isCm = dof.id === 'body_height';
                        const sMin = options.romClamp ? dof.min : isCm ? -120 : Math.max(dof.min - 35, -180);
                        const sMax = options.romClamp ? dof.max : isCm ? 200 : Math.min(dof.max + 35, 180);

                        return (
                          <div key={dof.id} className="space-y-1">
                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-[10.5px] font-medium text-slate-200 truncate" title={dof.label[lang]}>
                                {dof.label[lang]}
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <span
                                  className={`text-[10.5px] font-mono-code font-semibold px-1.5 py-0.5 rounded ${
                                    isDirty
                                      ? 'bg-emerald-500/20 text-emerald-300'
                                      : 'bg-slate-800/80 text-slate-400'
                                  }`}
                                >
                                  {Math.round(val)}{isCm ? 'cm' : '°'}
                                </span>
                                {isDirty && (
                                  <button
                                    onClick={() => onDofChange(dof.id, dof.defaultVal)}
                                    className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition"
                                    title={t.btnReset}
                                    aria-label={t.btnReset}
                                  >
                                    <RotateCcw className="w-2.5 h-2.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <input
                              type="range"
                              min={sMin}
                              max={sMax}
                              step={1}
                              value={val}
                              onDoubleClick={() => onDofChange(dof.id, dof.defaultVal)}
                              onChange={(e) => {
                                onSelectBone(dof.boneId);
                                onDofChange(dof.id, parseFloat(e.target.value));
                              }}
                              aria-label={dof.label[lang]}
                              className="anato-slider w-full"
                            />
                            <div className="flex items-center justify-between text-[9px] text-slate-400 leading-none">
                              <span>{dof.negLabel[lang]}</span>
                              <span>{dof.posLabel[lang]}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================== TAB 2: MUSCLES (28 VOLUNTARY ACTUATORS) ===================== */}
      {tab === 'muscles' && (
        <div className="flex-1 flex flex-col min-h-0">
          <div className="px-3 py-2.5 border-b border-slate-800/80 space-y-2 shrink-0 bg-slate-950/35">
            <p className="text-[10px] text-slate-300/90 leading-relaxed bg-rose-500/10 border border-rose-500/25 rounded-lg px-2.5 py-1.5">
              {at.muscleHint}
            </p>

            {/* Side Selector + Reset */}
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center bg-slate-950/80 p-0.5 rounded-lg border border-slate-800 flex-1">
                {(
                  [
                    ['both', at.sideBoth],
                    ['left', at.sideLeft],
                    ['right', at.sideRight],
                  ] as [MuscleActuatorSide, string][]
                ).map(([sk, slbl]) => (
                  <button
                    key={sk}
                    onClick={() => onMuscleSideChange(sk)}
                    className={`flex-1 py-1 rounded-md text-[10px] font-semibold transition ${
                      muscleSide === sk
                        ? 'bg-rose-500/30 text-rose-100 border border-rose-500/45'
                        : 'text-slate-400 hover:text-slate-100 border border-transparent'
                    }`}
                  >
                    {slbl}
                  </button>
                ))}
              </div>
              <button
                onClick={onResetMuscles}
                className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-[10px] font-medium border border-slate-700 flex items-center gap-1 whitespace-nowrap transition"
              >
                <RotateCcw className="w-3 h-3" />
                <span>{at.resetMuscles}</span>
              </button>
            </div>

            {/* Region Pills */}
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ['all', at.regionAll],
                  ['axial', at.regionAxial],
                  ['upper', at.regionUpper],
                  ['lower', at.regionLower],
                ] as [ArticulationRegion, string][]
              ).map(([rk, rlbl]) => (
                <button
                  key={rk}
                  onClick={() => setRegion(rk)}
                  className={`py-1 px-1 rounded-lg text-[10px] font-semibold truncate transition border ${
                    region === rk
                      ? 'bg-rose-500/20 text-rose-200 border-rose-500/45'
                      : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {rlbl}
                </button>
              ))}
            </div>
          </div>

          <div
            className="flex-1 overflow-y-auto p-2.5 space-y-2"
            onMouseLeave={() => onHoverMuscle(null)}
          >
            {filteredMuscles.map((act) => {
              const entry = muscleContractions[act.id];
              const pct = !entry
                ? 0
                : muscleSide === 'left'
                  ? entry.left
                  : muscleSide === 'right'
                    ? entry.right
                    : Math.round((entry.left + entry.right) / 2);
              const isMasseterClosed = act.id === 'superficial-part-of-masseter' && (dofs.jaw_open ?? 0) < 5;

              return (
                <div
                  key={act.id}
                  onMouseEnter={() => onHoverMuscle(act.id)}
                  className={`p-2.5 rounded-xl border transition space-y-1.5 ${
                    pct > 0
                      ? 'bg-rose-950/35 border-rose-500/50 shadow-sm shadow-rose-500/15'
                      : 'bg-slate-900/55 border-slate-800/80 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-slate-100 leading-snug">
                        {act.name[lang]}
                      </div>
                      <div className="text-[9.5px] text-slate-400 leading-snug mt-0.5">
                        {act.actionSummary[lang]}
                      </div>
                    </div>
                    <span
                      className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono-code font-bold shrink-0 ${
                        pct > 0
                          ? 'bg-rose-500 text-white'
                          : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {Math.round(pct)}%
                    </span>
                  </div>

                  {isMasseterClosed && (
                    <button
                      onClick={() => onDofChange('jaw_open', 36)}
                      className="w-full py-1 px-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/35 text-[10px] font-semibold transition"
                    >
                      {at.openJawQuick}
                    </button>
                  )}

                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={pct}
                    onChange={(e) => onMuscleContractionChange(act, parseFloat(e.target.value), muscleSide)}
                    className="anato-slider w-full"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ===================== TAB 3: POSES (MIRROR + CUSTOM + 12 PRESETS) ===================== */}
      {tab === 'poses' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3.5">
          {/* Mirror & Reset Bar */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onMirror('l2r')}
              className="py-1.5 px-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-200 border border-slate-700/80 text-[10.5px] font-semibold flex items-center justify-center gap-1 transition"
            >
              <GitCompareArrows className="w-3 h-3 text-sky-400" />
              <span>{at.mirrorLtoR}</span>
            </button>
            <button
              onClick={() => onMirror('r2l')}
              className="py-1.5 px-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-200 border border-slate-700/80 text-[10.5px] font-semibold flex items-center justify-center gap-1 transition"
            >
              <GitCompareArrows className="w-3 h-3 text-amber-400" />
              <span>{at.mirrorRtoL}</span>
            </button>
            <button
              onClick={() => onMirror('swap')}
              className="py-1.5 px-2 rounded-xl bg-slate-900/80 hover:bg-slate-800 text-slate-200 border border-slate-700/80 text-[10.5px] font-semibold flex items-center justify-center gap-1 transition"
            >
              <ArrowLeftRight className="w-3 h-3 text-violet-400" />
              <span>{at.mirrorSwap}</span>
            </button>
            <button
              onClick={onResetAll}
              className="py-1.5 px-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/35 text-[10.5px] font-semibold flex items-center justify-center gap-1 transition"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{at.resetNeutral}</span>
            </button>
          </div>

          {/* Custom Pose Saver */}
          <div className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-sky-200 flex items-center gap-1.5">
                <Save className="w-3.5 h-3.5 text-sky-400" />
                {at.customPoseTitle}
              </span>
              <div className="flex items-center gap-1">
                {customPoses.length > 0 && (
                  <button
                    onClick={handleExportJson}
                    className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                    title={at.exportJson}
                  >
                    <Download className="w-3 h-3" />
                  </button>
                )}
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="p-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition"
                  title={at.importJson}
                >
                  <Upload className="w-3 h-3" />
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={handleImportFile}
                />
              </div>
            </div>

            <form onSubmit={handleSavePoseSubmit} className="flex items-center gap-1.5">
              <input
                type="text"
                value={poseNameDraft}
                onChange={(e) => setPoseNameDraft(e.target.value)}
                placeholder={at.customPosePlaceholder}
                className="flex-1 min-w-0 bg-slate-950/90 border border-slate-700/80 focus:border-sky-400 rounded-lg px-2.5 py-1.5 text-[11px] text-white placeholder-slate-500 outline-none"
              />
              <button
                type="submit"
                disabled={!poseNameDraft.trim()}
                className="px-2.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-[11px] font-bold whitespace-nowrap transition"
              >
                {at.savePose}
              </button>
            </form>

            {customPoses.length === 0 ? (
              <p className="text-[10px] text-slate-400 leading-relaxed pt-0.5">
                {at.noCustomPoses}
              </p>
            ) : (
              <div className="space-y-1 max-h-36 overflow-y-auto pt-1">
                {customPoses.map((cp) => (
                  <div
                    key={cp.id}
                    className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border transition ${
                      activePresetId === `custom:${cp.id}`
                        ? 'bg-sky-500/20 border-sky-400/50'
                        : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <button
                      onClick={() => onLoadCustomPose(cp)}
                      className="flex-1 text-left min-w-0"
                    >
                      <div className="text-[11px] font-semibold text-slate-100 truncate">
                        {cp.name}
                      </div>
                      <div className="text-[9px] text-slate-400 font-mono-code">
                        {(cp.createdAt || '').slice(0, 10)}
                      </div>
                    </button>
                    <button
                      onClick={() => onLoadCustomPose(cp)}
                      className="px-1.5 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 text-[9.5px] font-semibold transition"
                    >
                      {at.loadPose}
                    </button>
                    <button
                      onClick={() => onDeleteCustomPose(cp.id)}
                      title={t.btnDelete}
                      aria-label={t.btnDelete}
                      className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 12 Built-in Anatomical & Artistic Presets */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5 px-0.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{at.presetsTitle}</span>
            </div>
            <div className="space-y-1.5">
              {ARTICULATION_PRESETS.map((preset) => {
                const isActive = activePresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => onApplyPreset(preset)}
                    className={`w-full text-left p-2.5 rounded-xl border transition ${
                      isActive
                        ? 'bg-emerald-500/20 border-emerald-400/60 shadow-md shadow-emerald-500/15'
                        : 'bg-slate-900/60 border-slate-800/80 hover:bg-slate-800/75 hover:border-slate-700'
                    }`}
                  >
                    <div className="text-[11px] font-bold text-white leading-snug">
                      {preset.name[lang]}
                    </div>
                    <div className="text-[9.5px] text-slate-400 leading-snug mt-0.5">
                      {preset.desc[lang]}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ===================== TAB 4: 74-DOF MOTION CLIP PLAYER & COLAB IMPORTER ===================== */}
      {tab === 'motions' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3.5">
          {/* Colab / JSON Importer Card */}
          <div className="p-2.5 rounded-xl bg-violet-950/35 border border-violet-500/35 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-violet-200 flex items-center gap-1.5">
                <Film className="w-3.5 h-3.5 text-violet-400" />
                {at.motionImportTitle}
              </span>
              <span className="text-[9px] font-mono-code px-1.5 py-0.5 rounded bg-violet-500/20 text-violet-200 border border-violet-500/30">
                74-DOF
              </span>
            </div>
            <p className="text-[10px] text-slate-300 leading-relaxed">
              {at.motionImportHint}
            </p>
            <button
              onClick={() => motionInputRef.current?.click()}
              className="w-full py-2 px-3 rounded-xl bg-violet-500 hover:bg-violet-400 text-white text-[11px] font-bold flex items-center justify-center gap-1.5 shadow-md shadow-violet-500/25 transition"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{at.motionImportBtn}</span>
            </button>
            <input
              ref={motionInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportMotionFile}
            />
            {motionImportNotice && (
              <div
                className={`px-2 py-1.5 rounded-lg text-[10px] font-medium border ${
                  motionImportNotice.ok
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                    : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                }`}
              >
                {motionImportNotice.text}
              </div>
            )}
            <div className="text-[9.5px] font-mono-code text-slate-400 bg-slate-950/60 px-2 py-1 rounded-lg border border-slate-800/80 break-all">
              {at.motionColabNote}
            </div>
          </div>

          {/* Active Motion Playback Controls */}
          {activeMotionClip && (
            <div className="p-2.5 rounded-xl bg-slate-900/85 border border-emerald-500/40 space-y-2 shadow-lg">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-white truncate">
                    {getLocalizedMotionName(activeMotionClip, lang)}
                  </div>
                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                    <span
                      className={`text-[9px] font-semibold px-1.5 py-0.5 rounded border ${getSourceBadge(activeMotionClip.source).cls}`}
                    >
                      {getSourceBadge(activeMotionClip.source).label}
                    </span>
                    <span className="text-[9.5px] font-mono-code text-slate-400">
                      {activeMotionClip.frames.length}f · {activeMotionClip.fps}fps · {getMotionDuration(activeMotionClip).toFixed(1)}s
                    </span>
                  </div>
                </div>
                <button
                  onClick={onStopMotionClip}
                  className="p-1 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition shrink-0"
                  title={at.motionCloseClip}
                  aria-label={at.motionCloseClip}
                >
                  <Square className="w-3 h-3" />
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={onToggleMotionPlay}
                  className={`flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition ${
                    motionPlaying
                      ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  }`}
                >
                  {motionPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{motionPlaying ? at.motionPause : at.motionPlay}</span>
                </button>
                <button
                  onClick={onToggleMotionLoop}
                  className={`px-2 py-1.5 rounded-lg text-[10px] font-semibold border flex items-center gap-1 transition ${
                    motionLoop
                      ? 'bg-violet-500/20 text-violet-200 border-violet-500/45'
                      : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                  title={at.motionLoop}
                >
                  <Repeat className="w-3 h-3" />
                  <span>{at.motionLoop}</span>
                </button>
                <button
                  onClick={onToggleMotionMirror}
                  className={`px-2 py-1.5 rounded-lg text-[10px] font-semibold border flex items-center gap-1 transition ${
                    motionMirrored
                      ? 'bg-sky-500/20 text-sky-200 border-sky-500/45'
                      : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                  title={at.motionMirror}
                  aria-label={at.motionMirror}
                >
                  <FlipHorizontal2 className="w-3 h-3" />
                </button>
              </div>

              {/* Speed pills */}
              <div className="flex items-center gap-1 bg-slate-950/70 p-1 rounded-lg border border-slate-800">
                {[0.25, 0.5, 1.0, 1.5].map((sp) => (
                  <button
                    key={sp}
                    onClick={() => onMotionSpeedChange(sp)}
                    className={`flex-1 py-0.5 rounded text-[10px] font-mono-code font-semibold transition ${
                      Math.abs(motionSpeed - sp) < 0.01
                        ? 'bg-violet-500 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {sp}x
                  </button>
                ))}
              </div>

              {/* Quick actions: Save Frame as Pose / Export JSON */}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={onSaveCurrentMotionFrameAsPose}
                  title={at.motionSaveFrame}
                  className="py-1.5 px-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-500/35 text-[10px] font-semibold flex items-center justify-center gap-1 transition min-w-0"
                >
                  <Camera className="w-3 h-3 shrink-0" />
                  <span className="truncate">{at.motionSaveFrame}</span>
                </button>
                <button
                  onClick={handleExportActiveMotion}
                  title={at.motionExportClip}
                  className="py-1.5 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[10px] font-semibold flex items-center justify-center gap-1 transition min-w-0"
                >
                  <Download className="w-3 h-3 shrink-0" />
                  <span className="truncate">{at.motionExportClip}</span>
                </button>
              </div>
            </div>
          )}

          {/* Imported Motion Clips */}
          {importedMotions.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-sky-300 flex items-center justify-between px-0.5">
                <span className="flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  {at.motionImportedSection} ({importedMotions.length})
                </span>
              </div>
              <div className="space-y-1.5">
                {importedMotions.map((clip) => {
                  const isActive = activeMotionClip?.id === clip.id;
                  const badge = getSourceBadge(clip.source);
                  return (
                    <div
                      key={clip.id}
                      className={`flex items-center gap-1.5 p-2 rounded-xl border transition ${
                        isActive
                          ? 'bg-violet-500/20 border-violet-400/60 shadow-md shadow-violet-500/15'
                          : 'bg-slate-900/60 border-slate-800/80 hover:bg-slate-800/75 hover:border-slate-700'
                      }`}
                    >
                      <button
                        onClick={() => onSelectMotionClip(clip)}
                        className="flex-1 text-left min-w-0"
                      >
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-bold text-white truncate">
                            {getLocalizedMotionName(clip, lang)}
                          </span>
                          <span className={`text-[8.5px] px-1 py-0.5 rounded border shrink-0 ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="text-[9.5px] text-slate-400 font-mono-code mt-0.5">
                          {clip.frames.length}f · {clip.fps}fps · {getMotionDuration(clip).toFixed(1)}s · {clip.dofIds.length} DOF
                        </div>
                      </button>
                      <button
                        onClick={() => onDeleteImportedMotion(clip.id)}
                        title={t.btnDelete}
                        aria-label={t.btnDelete}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Real Colab GPU Video Mocap & Learned VAE Motions (7) */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-sky-300 flex items-center gap-1.5 px-0.5">
              <Film className="w-3.5 h-3.5" />
              <span>{at.motionColabSection}</span>
            </div>
            <div className="space-y-1.5">
              {COLAB_GPU_CAPTURED_MOTIONS.map((clip) => {
                const isActive = activeMotionClip?.id === clip.id;
                const badge =
                  clip.id.includes('vae')
                    ? { label: 'PyTorch VAE', cls: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-500/45' }
                    : getSourceBadge(clip.source);
                return (
                  <button
                    key={clip.id}
                    onClick={() => onSelectMotionClip(clip)}
                    className={`w-full text-left p-2.5 rounded-xl border transition ${
                      isActive
                        ? 'bg-sky-500/20 border-sky-400/60 shadow-md shadow-sky-500/15'
                        : 'bg-slate-900/60 border-slate-800/80 hover:bg-slate-800/75 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="text-[11px] font-bold text-white leading-snug truncate">
                        {getLocalizedMotionName(clip, lang)}
                      </div>
                      <span className={`text-[8.5px] font-semibold px-1.5 py-0.5 rounded border shrink-0 ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </div>
                    <div className="text-[9.5px] text-slate-400 leading-snug mt-0.5">
                      {getLocalizedMotionDesc(clip, lang)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Built-in Biomechanics Cycles (5) */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5 px-0.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{at.motionBuiltinSection}</span>
            </div>
            <div className="space-y-1.5">
              {BUILTIN_ARTICULATION_MOTIONS.map((clip) => {
                const isActive = activeMotionClip?.id === clip.id;
                return (
                  <button
                    key={clip.id}
                    onClick={() => onSelectMotionClip(clip)}
                    className={`w-full text-left p-2.5 rounded-xl border transition ${
                      isActive
                        ? 'bg-emerald-500/20 border-emerald-400/60 shadow-md shadow-emerald-500/15'
                        : 'bg-slate-900/60 border-slate-800/80 hover:bg-slate-800/75 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[11px] font-bold text-white leading-snug">
                        {getLocalizedMotionName(clip, lang)}
                      </div>
                      <span className="text-[9.5px] font-mono-code text-emerald-300 shrink-0">
                        {getMotionDuration(clip).toFixed(1)}s
                      </span>
                    </div>
                    <div className="text-[9.5px] text-slate-400 leading-snug mt-0.5">
                      {getLocalizedMotionDesc(clip, lang)}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
});
