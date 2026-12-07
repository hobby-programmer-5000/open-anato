import React from 'react';
import {
  Bone,
  Box,
  Compass,
  Dumbbell,
  Eye,
  Film,
  Flame,
  Globe,
  Info,
  Move3d,
  Orbit,
  Pause,
  PersonStanding,
  Play,
  Repeat,
  RotateCcw,
  Scissors,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Undo2,
  User,
  Waypoints,
  X,
} from 'lucide-react';
import {
  ArticulationDisplayMode,
  ArticulationOptions,
  AtlasMode,
  CameraPresetKey,
  OpenAnatoMotionClip,
  StudioAtmosphere,
} from '../types/anatomy';
import { getLocalizedMotionName, getMotionDuration } from '../data/articulationMotions';
import { POSES_DB } from '../data/posesDb';
import { LANG_OPTIONS, Lang } from '../i18n/types';
import { UI_STRINGS } from '../i18n/uiStrings';

interface ViewportControlsProps {
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  atlasMode: AtlasMode;
  onAtlasModeChange: (mode: AtlasMode) => void;
  isOrtho: boolean;
  onToggleOrtho: () => void;
  onCameraPreset: (preset: CameraPresetKey) => void;
  showMuscles: boolean;
  onToggleMuscles: () => void;
  showBones: boolean;
  onToggleBones: () => void;
  showNeutralSkin: boolean;
  onToggleNeutralSkin: () => void;
  showForceVector: boolean;
  onToggleForceVector: () => void;
  showJoints: boolean;
  onToggleJoints: () => void;
  muscleOpacity: number;
  onMuscleOpacityChange: (val: number) => void;
  clipMode: 'none' | 'axial' | 'sagittal';
  onClipModeChange: (mode: 'none' | 'axial' | 'sagittal') => void;
  clipValue: number;
  onClipValueChange: (val: number) => void;
  hiddenCount: number;
  onUndoHide: () => void;
  onResetAll: () => void;
  onOpenAbout: () => void;
  structureCount: number;
}

export const TopHeaderBar: React.FC<
  Pick<ViewportControlsProps, 'lang' | 'onLangChange' | 'atlasMode' | 'onAtlasModeChange' | 'onOpenAbout' | 'structureCount'> & {
    hyperrealEnabled: boolean;
    onToggleHyperreal: () => void;
    studioAtmosphere: StudioAtmosphere;
    onStudioAtmosphereChange: (atm: StudioAtmosphere) => void;
  }
> = React.memo(({
  lang,
  onLangChange,
  atlasMode,
  onAtlasModeChange,
  onOpenAbout,
  structureCount,
  hyperrealEnabled,
  onToggleHyperreal,
  studioAtmosphere,
  onStudioAtmosphereChange,
}) => {
  const t = UI_STRINGS[lang];
  return (
    <header className="glass-panel min-h-11 lg:h-14 px-2 py-1.5 sm:px-2.5 lg:px-3.5 lg:py-0 rounded-2xl shadow-xl flex flex-wrap lg:flex-nowrap items-center justify-between gap-1.5 lg:gap-2.5 pointer-events-auto max-w-full">
      {/* Brand */}
      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 order-1">
        <div className="w-6 h-6 sm:w-7 sm:h-7 lg:w-8 lg:h-8 rounded-lg sm:rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 flex items-center justify-center shadow-lg shadow-rose-500/25 shrink-0">
          <Dumbbell className="w-3 h-3 sm:w-3.5 sm:h-3.5 lg:w-4 lg:h-4 text-white" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h1 className="text-[11px] sm:text-sm font-bold tracking-tight text-white whitespace-nowrap">OpenAnato</h1>
            <span className="hidden 2xl:inline-block text-[10px] font-mono-code px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30 whitespace-nowrap">
              3D Atlas
            </span>
          </div>
          <p className="text-[10px] text-slate-400 truncate hidden 2xl:block">
            {atlasMode === 'pose-studio'
              ? t.appSubtitlePose(POSES_DB.length)
              : atlasMode === 'articulation'
              ? t.appSubtitleArticulation
              : t.appSubtitleAnatomy(structureCount)}
          </p>
        </div>
      </div>

      {/* Quad Mode Switcher (full-width scrollable row on mobile, centered on desktop) */}
      <div className="order-3 lg:order-2 w-full lg:w-auto flex items-center bg-slate-950/75 p-0.5 sm:p-1 rounded-xl border border-slate-700/60 gap-0.5 sm:gap-1 overflow-x-auto no-scrollbar shrink-0">
        <button
          onClick={() => onAtlasModeChange('pbr-muscles')}
          className={`flex-1 lg:flex-none flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 xl:px-2.5 py-1 sm:py-1.5 rounded-lg text-[10.5px] sm:text-[11px] xl:text-xs font-semibold whitespace-nowrap shrink-0 transition ${
            atlasMode === 'pbr-muscles'
              ? 'bg-rose-500 text-white shadow-md shadow-rose-500/30'
              : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          <Dumbbell className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          <span>{t.modePbr}</span>
          <span className="hidden 2xl:inline text-[10px] opacity-80">(126)</span>
        </button>
        <button
          onClick={() => onAtlasModeChange('full-dissection')}
          className={`flex-1 lg:flex-none flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 xl:px-2.5 py-1 sm:py-1.5 rounded-lg text-[10.5px] sm:text-[11px] xl:text-xs font-semibold whitespace-nowrap shrink-0 transition ${
            atlasMode === 'full-dissection'
              ? 'bg-amber-500 text-slate-950 shadow-md shadow-amber-500/30'
              : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          <Bone className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          <span>{t.modeFull}</span>
          <span className="hidden 2xl:inline text-[10px] opacity-80">(826)</span>
        </button>
        <button
          onClick={() => onAtlasModeChange('articulation')}
          className={`flex-1 lg:flex-none flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 xl:px-2.5 py-1 sm:py-1.5 rounded-lg text-[10.5px] sm:text-[11px] xl:text-xs font-semibold whitespace-nowrap shrink-0 transition ${
            atlasMode === 'articulation'
              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30'
              : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          <Move3d className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          <span>{t.modeArticulation}</span>
          <span className="hidden 2xl:inline text-[10px] opacity-80">(64)</span>
        </button>
        <button
          onClick={() => onAtlasModeChange('pose-studio')}
          className={`flex-1 lg:flex-none flex items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-2 xl:px-2.5 py-1 sm:py-1.5 rounded-lg text-[10.5px] sm:text-[11px] xl:text-xs font-semibold whitespace-nowrap shrink-0 transition ${
            atlasMode === 'pose-studio'
              ? 'bg-stone-200 text-stone-900 shadow-sm'
              : 'text-slate-400 hover:text-slate-100'
          }`}
        >
          <PersonStanding className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
          <span>{t.modePose}</span>
          <span className="hidden 2xl:inline text-[10px] opacity-80">({POSES_DB.length})</span>
        </button>
      </div>

      {/* Right Controls: Photoreal Optics & Studio Atmosphere + 5-Language Medical Switcher + Info */}
      <div className="order-2 lg:order-3 flex items-center gap-1 sm:gap-1.5 shrink-0">
        <div className="flex items-center bg-slate-950/75 p-0.5 rounded-xl border border-slate-700/60 gap-0.5">
          <button
            onClick={onToggleHyperreal}
            title={t.hyperrealToggleHint}
            aria-pressed={hyperrealEnabled}
            className={`flex items-center gap-1 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg text-[10px] font-bold tracking-tight whitespace-nowrap transition ${
              hyperrealEnabled
                ? 'bg-rose-500/25 text-rose-200 border border-rose-400/50 shadow-sm'
                : 'text-slate-400 hover:text-slate-100 border border-transparent'
            }`}
          >
            <Sparkles className="w-3 h-3 shrink-0" />
            <span>{t.hyperrealLabel}</span>
          </button>
          <div className="hidden lg:flex items-center gap-0.5 pl-0.5 border-l border-slate-800">
            {(['surgical', 'museum', 'daylight'] as StudioAtmosphere[]).map((atm) => (
              <button
                key={atm}
                onClick={() => onStudioAtmosphereChange(atm)}
                aria-pressed={studioAtmosphere === atm}
                className={`px-1.5 py-1 rounded-lg text-[10px] font-semibold whitespace-nowrap transition ${
                  studioAtmosphere === atm
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                    : 'text-slate-400 hover:text-slate-100 border border-transparent'
                }`}
              >
                {t.atmosphereLabels[atm]}
              </button>
            ))}
          </div>
        </div>

        <div
          className="flex items-center bg-slate-950/75 p-0.5 rounded-xl border border-slate-700/60"
          role="group"
          aria-label={t.langSelectorLabel}
        >
          <Globe className="w-3 h-3 text-slate-400 ml-1.5 mr-1 hidden sm:block shrink-0" />
          {LANG_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              onClick={() => onLangChange(opt.code)}
              title={`${opt.nativeName} · ${opt.standardRef}`}
              aria-pressed={lang === opt.code}
              className={`px-1 sm:px-1.5 py-0.5 sm:py-1 rounded-lg text-[9.5px] sm:text-[10px] font-bold tracking-tight whitespace-nowrap transition ${
                lang === opt.code
                  ? 'bg-sky-500/25 text-sky-200 border border-sky-400/45 shadow-sm'
                  : 'text-slate-400 hover:text-slate-100 border border-transparent'
              }`}
            >
              {opt.shortLabel}
            </button>
          ))}
        </div>

        <button
          onClick={onOpenAbout}
          className="flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-slate-800/70 hover:bg-slate-700/90 text-slate-300 hover:text-white text-xs border border-slate-700/60 transition whitespace-nowrap shrink-0"
          title={t.modalTitle}
          aria-label={t.modalTitle}
        >
          <Info className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="hidden xl:inline">{t.shortcutsAndCredits}</span>
        </button>
      </div>
    </header>
  );
});

export const BottomStudioDock: React.FC<
  Omit<ViewportControlsProps, 'onLangChange' | 'atlasMode' | 'onAtlasModeChange' | 'onOpenAbout' | 'structureCount'> & {
    atlasMode: AtlasMode;
  }
> = React.memo(({
  lang,
  atlasMode,
  isOrtho,
  onToggleOrtho,
  onCameraPreset,
  showMuscles,
  onToggleMuscles,
  showBones,
  onToggleBones,
  showNeutralSkin,
  onToggleNeutralSkin,
  showForceVector,
  onToggleForceVector,
  showJoints,
  onToggleJoints,
  muscleOpacity,
  onMuscleOpacityChange,
  clipMode,
  onClipModeChange,
  clipValue,
  onClipValueChange,
  hiddenCount,
  onUndoHide,
  onResetAll,
}) => {
  const t = UI_STRINGS[lang];
  return (
    <div className="flex flex-col items-center gap-2 pointer-events-none">
      {/* Contextual Clipping Slider Popover */}
      {clipMode !== 'none' && (
        <div className="glass-chip px-4 py-2 rounded-xl flex items-center gap-3 pointer-events-auto shadow-xl">
          <Scissors className="w-3.5 h-3.5 text-rose-400" />
          <span className="text-[11px] font-semibold text-slate-200 whitespace-nowrap">
            {clipMode === 'axial' ? t.clipAxialLabel : t.clipSagittalLabel}
          </span>
          <input
            type="range"
            min={clipMode === 'axial' ? 0.05 : -0.45}
            max={clipMode === 'axial' ? 2.02 : 0.45}
            step={0.01}
            value={clipValue}
            onChange={(e) => onClipValueChange(parseFloat(e.target.value))}
            className="anato-slider w-40"
          />
          <span className="text-[11px] font-mono-code text-rose-300 w-12 text-right">
            {clipValue.toFixed(2)}m
          </span>
        </div>
      )}

      {/* Main Dock */}
      <div className="glass-panel px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-2xl shadow-2xl flex flex-nowrap sm:flex-wrap items-center justify-start sm:justify-center gap-2 pointer-events-auto max-w-[calc(100vw-1.25rem)] sm:max-w-[calc(100vw-2rem)] overflow-x-auto no-scrollbar">
        {/* Camera Angle Presets */}
        <div className="flex items-center gap-0.5 bg-slate-950/60 p-1 rounded-xl border border-slate-800">
          {(
            [
              ['front', t.camFront],
              ['back', t.camBack],
              ['left', t.camLeft],
              ['right', t.camRight],
              ['top', t.camTop],
              ['iso', t.camIso],
            ] as [CameraPresetKey, string][]
          ).map(([k, lbl]) => (
            <button
              key={k}
              onClick={() => onCameraPreset(k)}
              className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition whitespace-nowrap"
            >
              {lbl}
            </button>
          ))}
          <div className="w-px h-4 bg-slate-700 mx-0.5" />
          <button
            onClick={onToggleOrtho}
            className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 whitespace-nowrap transition ${
              isOrtho
                ? 'bg-sky-500/25 text-sky-200 border border-sky-500/40'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Box className="w-3 h-3" />
            <span>{isOrtho ? t.projOrtho : t.projPersp}</span>
          </button>
        </div>

        {/* Layer Visibility Toggles */}
        <div className="flex items-center gap-1">
          <button
            onClick={onToggleMuscles}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border flex items-center gap-1 whitespace-nowrap transition ${
              showMuscles
                ? 'bg-rose-500/20 text-rose-200 border-rose-500/40'
                : 'bg-slate-900/70 text-slate-500 border-slate-800'
            }`}
          >
            <Eye className="w-3 h-3" /> {t.layerMuscles}
          </button>
          <button
            onClick={onToggleBones}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border flex items-center gap-1 whitespace-nowrap transition ${
              showBones
                ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                : 'bg-slate-900/70 text-slate-500 border-slate-800'
            }`}
          >
            <Bone className="w-3 h-3" /> {t.layerBones}
          </button>
          {atlasMode === 'pbr-muscles' && (
            <button
              onClick={onToggleNeutralSkin}
              className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border flex items-center gap-1 whitespace-nowrap transition ${
                showNeutralSkin
                  ? 'bg-slate-700/80 text-slate-200 border-slate-600'
                  : 'bg-slate-900/70 text-slate-500 border-slate-800'
              }`}
            >
              <User className="w-3 h-3" /> {t.layerSkin}
            </button>
          )}
        </div>

        {/* X-ray Muscle Opacity Slider */}
        <div className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-950/60 border border-slate-800">
          <SlidersHorizontal className="w-3 h-3 text-slate-400" />
          <span className="text-[10px] text-slate-400 whitespace-nowrap">{t.xrayLabel}</span>
          <input
            type="range"
            min={0.08}
            max={1}
            step={0.02}
            value={muscleOpacity}
            onChange={(e) => onMuscleOpacityChange(parseFloat(e.target.value))}
            aria-label={t.xrayLabel}
            className="anato-slider w-20"
          />
          <span className="text-[10px] font-mono-code text-slate-300 w-7 text-right">
            {Math.round(muscleOpacity * 100)}%
          </span>
        </div>

        {/* Special Anatomy Overlays */}
        <div className="flex items-center gap-1">
          <button
            onClick={onToggleForceVector}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border flex items-center gap-1 whitespace-nowrap transition ${
              showForceVector
                ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Waypoints className="w-3 h-3" /> {t.overlayForce}
          </button>
          <button
            onClick={onToggleJoints}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border flex items-center gap-1 whitespace-nowrap transition ${
              showJoints
                ? 'bg-sky-500/20 text-sky-200 border-sky-500/40'
                : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Orbit className="w-3 h-3" /> {t.overlayJoints}
          </button>
          <button
            onClick={() =>
              onClipModeChange(clipMode === 'none' ? 'axial' : clipMode === 'axial' ? 'sagittal' : 'none')
            }
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-medium border flex items-center gap-1 whitespace-nowrap transition ${
              clipMode !== 'none'
                ? 'bg-rose-500/25 text-rose-200 border-rose-500/45'
                : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Scissors className="w-3 h-3" />
            <span>{clipMode === 'none' ? t.clipNone : clipMode === 'axial' ? t.clipAxial : t.clipSagittal}</span>
          </button>
        </div>

        {/* Undo / Reset */}
        <div className="flex items-center gap-1">
          {hiddenCount > 0 && (
            <button
              onClick={onUndoHide}
              title={t.btnUndoPeel}
              aria-label={`${t.btnUndoPeel} (${hiddenCount})`}
              className="px-2 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap transition"
            >
              <Undo2 className="w-3 h-3" /> ({hiddenCount})
            </button>
          )}
          <button
            onClick={onResetAll}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap transition"
          >
            <RotateCcw className="w-3 h-3" /> {t.btnReset}
          </button>
        </div>
      </div>

      <div className="hidden lg:flex items-center gap-2 text-[10px] text-slate-300/90 bg-[#090d16]/75 backdrop-blur-sm px-2.5 py-0.5 rounded-full border border-slate-800/70">
        <span className="flex items-center gap-1">
          <Compass className="w-3 h-3 text-slate-400" /> {t.anatomyHintBar}
        </span>
      </div>
    </div>
  );
});

interface PoseTimelineDockProps {
  lang: Lang;
  poseName: string;
  playing: boolean;
  onTogglePlay: () => void;
  normTime: number;
  duration: number;
  onScrub: (norm: number) => void;
  onStepFrame: (delta: number) => void;
  onJumpBestFrame: () => void;
  speed: number;
  onSpeedChange: (speed: number) => void;
  onRandomPose: () => void;
  isOrtho: boolean;
  onToggleOrtho: () => void;
  onCameraPreset: (preset: CameraPresetKey) => void;
  onResetCamera: () => void;
}

export const PoseTimelineDock: React.FC<PoseTimelineDockProps> = React.memo(({
  lang,
  poseName,
  playing,
  onTogglePlay,
  normTime,
  duration,
  onScrub,
  onStepFrame,
  onJumpBestFrame,
  speed,
  onSpeedChange,
  onRandomPose,
  isOrtho,
  onToggleOrtho,
  onCameraPreset,
  onResetCamera,
}) => {
  const t = UI_STRINGS[lang];
  return (
    <div className="flex flex-col items-center gap-1.5 pointer-events-none">
      {/* Timeline Scrubber Bar (calm matte atelier dock; compact single-row scroll on mobile) */}
      <div className="glass-panel px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl shadow-2xl flex flex-nowrap sm:flex-wrap items-center justify-start sm:justify-center gap-2 sm:gap-2.5 pointer-events-auto max-w-[calc(100vw-1.25rem)] sm:max-w-[calc(100vw-2rem)] overflow-x-auto no-scrollbar">
        <button
          onClick={onTogglePlay}
          className={`w-8 h-8 rounded-xl flex items-center justify-center transition shrink-0 ${
            playing
              ? 'bg-stone-200 text-stone-900'
              : 'bg-stone-700 hover:bg-stone-600 text-stone-100 border border-stone-500/60'
          }`}
          title={`${playing ? t.articulation.motionPause : t.articulation.motionPlay} (Space)`}
          aria-label={playing ? t.articulation.motionPause : t.articulation.motionPlay}
        >
          {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => onStepFrame(-0.04)}
            className="p-1.5 rounded-lg bg-stone-800/80 hover:bg-stone-700 text-stone-300 transition"
            title="-4%"
            aria-label="-4%"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onStepFrame(0.04)}
            className="p-1.5 rounded-lg bg-stone-800/80 hover:bg-stone-700 text-stone-300 transition"
            title="+4%"
            aria-label="+4%"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Scrub Slider (shrink-0 prevents label collision on narrow mobile screens) */}
        <div className="flex items-center gap-2 shrink-0">
          <input
            type="range"
            min={0}
            max={0.999}
            step={0.005}
            value={normTime}
            onChange={(e) => onScrub(parseFloat(e.target.value))}
            className="anato-slider w-24 sm:w-32 shrink-0"
            title={poseName}
          />
          <span className="text-[10px] font-mono-code text-stone-300 whitespace-nowrap shrink-0 min-w-[76px] text-right tabular-nums">
            {Math.round(normTime * 100)}% ({(normTime * duration).toFixed(2)}s)
          </span>
        </div>

        <button
          onClick={onJumpBestFrame}
          className="px-2 py-1 rounded-lg bg-stone-800/90 hover:bg-stone-700 text-stone-200 border border-stone-600/60 text-[10px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition"
        >
          <Sparkles className="w-3 h-3 shrink-0" /> {t.btnBestFrame}
        </button>

        {/* Speed */}
        <div className="flex items-center bg-stone-950/70 p-0.5 rounded-lg border border-stone-800 shrink-0">
          {[0.25, 0.5, 1.0].map((sp) => (
            <button
              key={sp}
              onClick={() => onSpeedChange(sp)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono-code transition ${
                speed === sp ? 'bg-stone-700 text-stone-100' : 'text-stone-400 hover:text-stone-100'
              }`}
            >
              {sp}x
            </button>
          ))}
        </div>

        <div className="w-px h-5 bg-stone-700 hidden md:block shrink-0" />

        {/* Camera Presets */}
        <div className="flex items-center gap-0.5 bg-stone-950/60 p-1 rounded-xl border border-stone-800 shrink-0">
          {(
            [
              ['front', t.camFront],
              ['back', t.camBack],
              ['left', t.camLeft],
              ['right', t.camRight],
              ['iso', t.camIso],
            ] as [CameraPresetKey, string][]
          ).map(([k, lbl]) => (
            <button
              key={k}
              onClick={() => onCameraPreset(k)}
              className="px-2 py-0.5 rounded-lg text-[11px] font-medium text-stone-300 hover:text-stone-100 hover:bg-stone-800 whitespace-nowrap transition"
            >
              {lbl}
            </button>
          ))}
          <button
            onClick={onToggleOrtho}
            className={`px-2 py-0.5 rounded-lg text-[11px] font-medium flex items-center gap-1 whitespace-nowrap transition ${
              isOrtho ? 'bg-stone-700 text-stone-100' : 'text-stone-400 hover:text-stone-100 hover:bg-stone-800'
            }`}
          >
            <Box className="w-3 h-3" /> {isOrtho ? t.projOrtho : t.projPersp}
          </button>
        </div>

        <button
          onClick={onRandomPose}
          className="px-2.5 py-1.5 rounded-xl bg-stone-700/85 hover:bg-stone-600 text-stone-100 border border-stone-500/60 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition"
        >
          <Shuffle className="w-3 h-3 shrink-0" /> {t.btnRandomPose}
        </button>

        <button
          onClick={onResetCamera}
          className="p-1.5 rounded-xl bg-stone-800/80 hover:bg-stone-700 text-stone-300 border border-stone-700 shrink-0 transition"
          title={t.btnReset}
          aria-label={t.btnReset}
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="hidden lg:flex items-center gap-2 text-[10px] text-stone-300/90 bg-stone-900/75 backdrop-blur-sm px-2.5 py-0.5 rounded-full border border-stone-700/70">
        <span>{t.poseHintBar}</span>
      </div>
    </div>
  );
});

interface ArticulationBottomDockProps {
  lang: Lang;
  isOrtho: boolean;
  onToggleOrtho: () => void;
  onCameraPreset: (preset: CameraPresetKey) => void;
  options: ArticulationOptions;
  onOptionsChange: (partial: Partial<ArticulationOptions>) => void;
  onResetAll: () => void;
  activeMotionClip: OpenAnatoMotionClip | null;
  motionPlaying: boolean;
  motionTime: number;
  motionSpeed: number;
  motionLoop: boolean;
  onToggleMotionPlay: () => void;
  onScrubMotion: (timeSec: number) => void;
  onStepMotionFrame: (deltaFrames: number) => void;
  onMotionSpeedChange: (speed: number) => void;
  onToggleMotionLoop: () => void;
  onStopMotionClip: () => void;
}

export const ArticulationBottomDock: React.FC<ArticulationBottomDockProps> = React.memo(({
  lang,
  isOrtho,
  onToggleOrtho,
  onCameraPreset,
  options,
  onOptionsChange,
  onResetAll,
  activeMotionClip,
  motionPlaying,
  motionTime,
  motionSpeed,
  motionLoop,
  onToggleMotionPlay,
  onScrubMotion,
  onStepMotionFrame,
  onMotionSpeedChange,
  onToggleMotionLoop,
  onStopMotionClip,
}) => {
  const t = UI_STRINGS[lang];
  const at = t.articulation;
  const motionDuration = activeMotionClip ? getMotionDuration(activeMotionClip) : 0;
  const motionFrameIdx = activeMotionClip
    ? Math.min(activeMotionClip.frames.length - 1, Math.round(motionTime * activeMotionClip.fps))
    : 0;
  const clipDisplayName = activeMotionClip ? getLocalizedMotionName(activeMotionClip, lang) : '';

  return (
    <div className="flex flex-col items-center gap-1.5 pointer-events-none">
      {/* Live 74-DOF Motion Timeline Scrubber (shown when a motion clip is active) */}
      {activeMotionClip && (
        <div className="glass-panel px-2.5 sm:px-3 py-1.5 rounded-2xl shadow-2xl border border-violet-500/40 flex flex-nowrap sm:flex-wrap items-center justify-start sm:justify-center gap-2 pointer-events-auto max-w-[calc(100vw-1.25rem)] sm:max-w-[calc(100vw-2rem)] overflow-x-auto no-scrollbar">
          <button
            onClick={onToggleMotionPlay}
            className={`w-7 h-7 rounded-xl flex items-center justify-center shadow-md transition ${
              motionPlaying
                ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                : 'bg-violet-500 hover:bg-violet-400 text-white'
            }`}
            title={motionPlaying ? at.motionPause : at.motionPlay}
            aria-label={motionPlaying ? at.motionPause : at.motionPlay}
          >
            {motionPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
          </button>

          <button
            onClick={() => onStepMotionFrame(-1)}
            className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
            title="-1f"
            aria-label="-1f"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onStepMotionFrame(1)}
            className="p-1 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition"
            title="+1f"
            aria-label="+1f"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>

          <div className="flex items-center gap-1.5 min-w-0 max-w-[160px]" title={clipDisplayName}>
            <Film className="w-3.5 h-3.5 text-violet-400 shrink-0" />
            <span className="text-[11px] font-semibold text-white truncate">
              {clipDisplayName}
            </span>
          </div>

          <div className="flex items-center gap-2 w-40 sm:w-52">
            <input
              type="range"
              min={0}
              max={Math.max(motionDuration, 0.05)}
              step={1 / Math.max(10, activeMotionClip.fps)}
              value={Math.min(motionTime, motionDuration)}
              onChange={(e) => onScrubMotion(parseFloat(e.target.value))}
              aria-label={clipDisplayName}
              className="anato-slider w-full"
            />
          </div>

          <span className="text-[10px] font-mono-code text-violet-200 whitespace-nowrap">
            {motionTime.toFixed(2)}s / {motionDuration.toFixed(1)}s · F{motionFrameIdx + 1}/{activeMotionClip.frames.length}
          </span>

          <div className="flex items-center bg-slate-950/70 p-0.5 rounded-lg border border-slate-800">
            {[0.25, 0.5, 1.0, 1.5].map((sp) => (
              <button
                key={sp}
                onClick={() => onMotionSpeedChange(sp)}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono-code font-semibold transition ${
                  Math.abs(motionSpeed - sp) < 0.01
                    ? 'bg-violet-500 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {sp}x
              </button>
            ))}
          </div>

          <button
            onClick={onToggleMotionLoop}
            className={`p-1.5 rounded-lg border transition ${
              motionLoop
                ? 'bg-violet-500/20 text-violet-200 border-violet-500/45'
                : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
            title={at.motionLoop}
            aria-label={at.motionLoop}
          >
            <Repeat className="w-3 h-3" />
          </button>

          <button
            onClick={onStopMotionClip}
            className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 border border-slate-700 transition"
            title={at.motionCloseClip}
            aria-label={at.motionCloseClip}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      <div className="glass-panel px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-2xl shadow-2xl flex flex-nowrap sm:flex-wrap items-center justify-start sm:justify-center gap-2 pointer-events-auto max-w-[calc(100vw-1.25rem)] sm:max-w-[calc(100vw-2rem)] overflow-x-auto no-scrollbar">
        {/* Camera Angle Presets */}
        <div className="flex items-center gap-0.5 bg-slate-950/60 p-1 rounded-xl border border-slate-800">
          {(
            [
              ['front', t.camFront],
              ['back', t.camBack],
              ['left', t.camLeft],
              ['right', t.camRight],
              ['top', t.camTop],
              ['iso', t.camIso],
            ] as [CameraPresetKey, string][]
          ).map(([k, lbl]) => (
            <button
              key={k}
              onClick={() => onCameraPreset(k)}
              className="px-2 py-1 rounded-lg text-[11px] font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition whitespace-nowrap"
            >
              {lbl}
            </button>
          ))}
          <div className="w-px h-4 bg-slate-700 mx-0.5" />
          <button
            onClick={onToggleOrtho}
            className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 whitespace-nowrap transition ${
              isOrtho
                ? 'bg-sky-500/25 text-sky-200 border border-sky-500/40'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Box className="w-3 h-3" />
            <span>{isOrtho ? t.projOrtho : t.projPersp}</span>
          </button>
        </div>

        {/* Display Mode Quick Switch */}
        <div className="flex items-center gap-0.5 bg-slate-950/60 p-1 rounded-xl border border-slate-800">
          {(
            [
              ['bones', at.displayBones, Bone],
              ['xray', at.displayXray, Eye],
              ['full', at.displayFull, Sparkles],
            ] as [ArticulationDisplayMode, string, React.FC<{ className?: string }>][]
          ).map(([mk, mlbl, Icon]) => (
            <button
              key={mk}
              onClick={() => onOptionsChange({ displayMode: mk })}
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap transition ${
                options.displayMode === mk
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{mlbl}</span>
            </button>
          ))}
        </div>

        {/* Quick Toggles */}
        <div className="flex items-center gap-1">
          <button
            onClick={() => onOptionsChange({ gizmoEnabled: !options.gizmoEnabled })}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border flex items-center gap-1 whitespace-nowrap transition ${
              options.gizmoEnabled
                ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/45'
                : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Move3d className="w-3 h-3" />
            <span>{at.optGizmo}</span>
          </button>
          <button
            onClick={() => onOptionsChange({ muscleHeatmap: !options.muscleHeatmap })}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border flex items-center gap-1 whitespace-nowrap transition ${
              options.muscleHeatmap
                ? 'bg-rose-500/20 text-rose-200 border-rose-500/45'
                : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Flame className="w-3 h-3" />
            <span>{at.optHeatmap}</span>
          </button>
          <button
            onClick={() => onOptionsChange({ showJointPivots: !options.showJointPivots })}
            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border flex items-center gap-1 whitespace-nowrap transition ${
              options.showJointPivots
                ? 'bg-sky-500/20 text-sky-200 border-sky-500/45'
                : 'bg-slate-900/70 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            <Orbit className="w-3 h-3" />
            <span>{at.optPivots}</span>
          </button>
        </div>

        {/* Reset Neutral */}
        <button
          onClick={onResetAll}
          className="px-2.5 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 text-[11px] font-medium flex items-center gap-1 whitespace-nowrap transition"
        >
          <RotateCcw className="w-3 h-3" />
          <span>{at.resetNeutral}</span>
        </button>
      </div>

      <div className="hidden lg:flex items-center gap-2 text-[10px] text-slate-300/90 bg-[#090d16]/75 backdrop-blur-sm px-2.5 py-0.5 rounded-full border border-slate-800/70">
        <span className="flex items-center gap-1">
          <Compass className="w-3 h-3 text-slate-400" /> {t.articulationHintBar}
        </span>
      </div>
    </div>
  );
});
