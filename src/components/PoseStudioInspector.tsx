import React from 'react';
import {
  Camera,
  Contrast,
  FlipHorizontal2,
  Grid,
  Palette,
  RotateCcw,
  Sliders,
  Sun,
  User,
  Waypoints,
} from 'lucide-react';
import {
  CroquisBackdrop,
  GuideOverlayType,
  MannequinGender,
  MannequinShader,
  PoseItem,
  PoseTweaks,
  StudioLighting,
} from '../types/anatomy';
import { Lang } from '../i18n/types';
import { UI_STRINGS } from '../i18n/uiStrings';
import { getLocalizedPoseName } from '../i18n/posesI18n';

interface PoseStudioInspectorProps {
  lang: Lang;
  activePose: PoseItem;
  gender: MannequinGender;
  onGenderChange: (g: MannequinGender) => void;
  shader: MannequinShader;
  onShaderChange: (s: MannequinShader) => void;
  backdrop: CroquisBackdrop;
  onBackdropChange: (b: CroquisBackdrop) => void;
  mirrored: boolean;
  onToggleMirror: () => void;
  showSkeleton: boolean;
  onToggleSkeleton: () => void;
  grayscale: boolean;
  onToggleGrayscale: () => void;
  guideOverlay: GuideOverlayType;
  onGuideOverlayChange: (g: GuideOverlayType) => void;
  fov: number;
  onFovChange: (v: number) => void;
  lighting: StudioLighting;
  onLightingChange: (l: StudioLighting) => void;
  tweaks: PoseTweaks;
  onTweaksChange: (t: PoseTweaks) => void;
  onResetTweaks: () => void;
  onCapturePng: () => void;
}

const LIGHTING_PRESET_VALUES: StudioLighting[] = [
  { azimuth: 42, elevation: 38, contrast: 0.42 },
  { azimuth: 15, elevation: 74, contrast: 0.50 },
  { azimuth: 88, elevation: 20, contrast: 0.58 },
  { azimuth: 162, elevation: 32, contrast: 0.64 },
  { azimuth: 12, elevation: -18, contrast: 0.55 },
];

const BACKDROP_SWATCHES: Record<CroquisBackdrop, string> = {
  neutral: 'bg-[#4e5259]',
  paper: 'bg-[#cfc8bc]',
  charcoal: 'bg-[#25282d]',
};

export const PoseStudioInspector: React.FC<PoseStudioInspectorProps> = React.memo(({
  lang,
  activePose,
  gender,
  onGenderChange,
  shader,
  onShaderChange,
  backdrop,
  onBackdropChange,
  mirrored,
  onToggleMirror,
  showSkeleton,
  onToggleSkeleton,
  grayscale,
  onToggleGrayscale,
  guideOverlay,
  onGuideOverlayChange,
  fov,
  onFovChange,
  lighting,
  onLightingChange,
  tweaks,
  onTweaksChange,
  onResetTweaks,
  onCapturePng,
}) => {
  const t = UI_STRINGS[lang];
  const poseTitle = getLocalizedPoseName(activePose, lang);

  const hasTweaks =
    tweaks.headYaw !== 0 ||
    tweaks.headPitch !== 0 ||
    tweaks.spineTwist !== 0 ||
    tweaks.spineBend !== 0 ||
    tweaks.armsRaise !== 0;

  return (
    <aside className="glass-panel w-[324px] max-w-[calc(100vw-2rem)] max-h-full rounded-2xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto">
      {/* Header (calm low-glare atelier chrome) */}
      <div className="px-4 pt-3.5 pb-3 border-b border-stone-700/50 bg-stone-900/55">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-stone-800 text-stone-300 border border-stone-600/50 truncate">
            {t.poseCategoryLabels[activePose.category]}
          </span>
          <button
            onClick={onCapturePng}
            className="px-2.5 py-1 rounded-lg bg-stone-800 hover:bg-stone-700 text-stone-200 border border-stone-600/60 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition"
          >
            <Camera className="w-3 h-3" /> {t.btnSavePng}
          </button>
        </div>
        <h2 className="text-sm font-bold text-stone-100 mt-1.5 leading-snug">{poseTitle}</h2>
        <p className="text-[10px] text-stone-400 font-mono-code mt-0.5">{activePose.id}</p>
      </div>

      {/* Scrollable Studio Controls */}
      <div className="p-3.5 pb-6 space-y-4 overflow-y-auto text-xs">
        {/* 1. Mannequin Gender & Mirror */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-stone-300 flex items-center gap-1.5">
            <User className="w-3.5 h-3.5 text-stone-400" /> {t.sectionMannequin}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              onClick={() => onGenderChange('male')}
              className={`py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                gender === 'male'
                  ? 'bg-stone-700/80 text-stone-100 border-stone-500/70'
                  : 'bg-stone-900/70 text-stone-400 border-stone-800 hover:text-stone-200'
              }`}
            >
              {t.genderMale}
            </button>
            <button
              onClick={() => onGenderChange('female')}
              className={`py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                gender === 'female'
                  ? 'bg-stone-700/80 text-stone-100 border-stone-500/70'
                  : 'bg-stone-900/70 text-stone-400 border-stone-800 hover:text-stone-200'
              }`}
            >
              {t.genderFemale}
            </button>
            <button
              onClick={onToggleMirror}
              className={`py-1.5 rounded-lg text-[11px] font-semibold border flex items-center justify-center gap-1 transition ${
                mirrored
                  ? 'bg-stone-700/80 text-stone-100 border-stone-500/70'
                  : 'bg-stone-900/70 text-stone-400 border-stone-800 hover:text-stone-200'
              }`}
            >
              <FlipHorizontal2 className="w-3 h-3" /> {t.btnMirror}
            </button>
          </div>
        </div>

        {/* 2. Drawing Shaders, Value Mode & Eye-Comfort Studio Backdrop */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-stone-300 flex items-center gap-1.5 truncate">
              <Palette className="w-3.5 h-3.5 text-stone-400 shrink-0" /> {t.sectionShader}
            </span>
            <button
              onClick={onToggleGrayscale}
              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border flex items-center gap-1 whitespace-nowrap shrink-0 transition ${
                grayscale
                  ? 'bg-stone-200 text-stone-900 border-stone-200'
                  : 'bg-stone-900 text-stone-400 border-stone-700 hover:text-stone-100'
              }`}
            >
              <Contrast className="w-2.5 h-2.5" /> {t.btnGrayscale}
            </button>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {(['skin', 'plaster', 'wood', 'cel', 'wire'] as MannequinShader[]).map((k) => (
              <button
                key={k}
                onClick={() => onShaderChange(k)}
                className={`py-1.5 px-0.5 rounded-lg text-[10px] font-medium border truncate transition ${
                  shader === k
                    ? 'bg-stone-700/85 text-stone-100 border-stone-400/70'
                    : 'bg-stone-900/70 text-stone-400 border-stone-800 hover:text-stone-200'
                }`}
              >
                {t.shaderLabels[k]}
              </button>
            ))}
          </div>

          <div className="pt-1 space-y-1.5">
            <div className="text-[10px] font-semibold text-stone-400">{t.sectionBackdrop}</div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['neutral', 'paper', 'charcoal'] as CroquisBackdrop[]).map((bk) => (
                <button
                  key={bk}
                  onClick={() => onBackdropChange(bk)}
                  aria-pressed={backdrop === bk}
                  className={`py-1.5 px-2 rounded-lg text-[10px] font-semibold border flex items-center justify-center gap-1.5 transition ${
                    backdrop === bk
                      ? 'bg-stone-700/85 text-stone-100 border-stone-400/70'
                      : 'bg-stone-900/70 text-stone-400 border-stone-800 hover:text-stone-200'
                  }`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full border border-stone-400/60 shrink-0 ${BACKDROP_SWATCHES[bk]}`} />
                  <span className="truncate">{t.backdropLabels[bk]}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 3. Dynamic Lighting Studio */}
        <div className="p-3 rounded-xl bg-stone-900/70 border border-stone-800 space-y-2.5">
          <div className="text-[11px] font-semibold text-stone-300 flex items-center gap-1.5">
            <Sun className="w-3.5 h-3.5 text-stone-400 shrink-0" /> {t.sectionLighting}
          </div>
          <div className="flex flex-wrap gap-1">
            {LIGHTING_PRESET_VALUES.map((presetLighting, idx) => (
              <button
                key={idx}
                onClick={() => onLightingChange(presetLighting)}
                className="px-2 py-0.5 rounded-md bg-stone-800/90 hover:bg-stone-700 text-[10px] text-stone-300 hover:text-stone-100 border border-stone-700/70 transition"
              >
                {t.lightPresets[idx]}
              </button>
            ))}
          </div>
          <div className="space-y-1.5 text-[10px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-stone-400 w-16 truncate" title={t.lightAzimuth}>{t.lightAzimuth}</span>
              <input
                type="range"
                min={0}
                max={360}
                value={lighting.azimuth}
                onChange={(e) => onLightingChange({ ...lighting, azimuth: Number(e.target.value) })}
                aria-label={t.lightAzimuth}
                className="anato-slider flex-1"
              />
              <span className="font-mono-code text-stone-300 w-8 text-right">{lighting.azimuth}°</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-stone-400 w-16 truncate" title={t.lightElevation}>{t.lightElevation}</span>
              <input
                type="range"
                min={-25}
                max={85}
                value={lighting.elevation}
                onChange={(e) => onLightingChange({ ...lighting, elevation: Number(e.target.value) })}
                aria-label={t.lightElevation}
                className="anato-slider flex-1"
              />
              <span className="font-mono-code text-stone-300 w-8 text-right">{lighting.elevation}°</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-stone-400 w-16 truncate" title={t.lightContrast}>{t.lightContrast}</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={lighting.contrast}
                onChange={(e) => onLightingChange({ ...lighting, contrast: Number(e.target.value) })}
                aria-label={t.lightContrast}
                className="anato-slider flex-1"
              />
              <span className="font-mono-code text-stone-300 w-8 text-right">{Math.round(lighting.contrast * 100)}%</span>
            </div>
          </div>
        </div>

        {/* 4. Perspective Lens FOV + Art Guides + Contrapposto Skeleton */}
        <div className="p-3 rounded-xl bg-stone-900/70 border border-stone-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-stone-300 flex items-center gap-1.5 truncate">
              <Grid className="w-3.5 h-3.5 text-stone-400 shrink-0" /> {t.sectionLensGuide}
            </span>
            <button
              onClick={onToggleSkeleton}
              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border flex items-center gap-1 whitespace-nowrap shrink-0 transition ${
                showSkeleton
                  ? 'bg-stone-700/85 text-stone-100 border-stone-500/70'
                  : 'bg-stone-800 text-stone-400 border-stone-700 hover:text-stone-200'
              }`}
            >
              <Waypoints className="w-3 h-3" /> {t.btnSkeletonAxes}
            </button>
          </div>

          {showSkeleton && (
            <div className="flex flex-wrap gap-x-2.5 gap-y-1 text-[9px] text-stone-400 bg-stone-950/60 px-2 py-1.5 rounded-lg">
              <span className="flex items-center gap-1">
                <span className="w-2 h-0.5 bg-[#7aa2be] inline-block" /> {t.axisShoulder}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-0.5 bg-[#c77b82] inline-block" /> {t.axisPelvis}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-0.5 bg-[#c8a96e] inline-block" /> {t.axisAction}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-0.5 bg-[#6fa68c] inline-block" /> {t.axisPlumb}
              </span>
            </div>
          )}

          <div className="space-y-1 text-[10px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-stone-400">{t.lensFovLabel}</span>
              <span className="font-mono-code text-stone-200">
                {fov}° {fov >= 55 ? t.fovWide : fov <= 24 ? t.fovTele : t.fovStd}
              </span>
            </div>
            <input
              type="range"
              min={18}
              max={75}
              value={fov}
              onChange={(e) => onFovChange(Number(e.target.value))}
              className="anato-slider w-full"
            />
          </div>

          <div className="grid grid-cols-4 gap-1">
            {(['none', 'thirds', 'heads', 'diagonal'] as GuideOverlayType[]).map((k) => (
              <button
                key={k}
                onClick={() => onGuideOverlayChange(k)}
                title={t.guideLabels[k]}
                className={`py-1 rounded-lg text-[10px] font-medium border transition truncate px-1 ${
                  guideOverlay === k
                    ? 'bg-stone-700/85 text-stone-100 border-stone-500/70'
                    : 'bg-stone-950/70 text-stone-400 border-stone-800 hover:text-stone-200'
                }`}
              >
                {t.guideLabels[k]}
              </button>
            ))}
          </div>
        </div>

        {/* 5. Manual FK Pose Tweaks */}
        <div className="p-3 rounded-xl bg-stone-900/70 border border-stone-800 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-stone-300 flex items-center gap-1.5">
              <Sliders className="w-3.5 h-3.5 text-stone-400" /> {t.sectionFkTweaks}
            </span>
            {hasTweaks && (
              <button
                onClick={onResetTweaks}
                className="text-[10px] text-stone-300 hover:text-stone-100 flex items-center gap-0.5"
              >
                <RotateCcw className="w-2.5 h-2.5" /> {t.btnReset}
              </button>
            )}
          </div>
          <div className="space-y-1.5 text-[10px]">
            {(
              [
                ['headYaw', t.fkHeadYaw, -60, 60],
                ['headPitch', t.fkHeadPitch, -40, 40],
                ['spineTwist', t.fkSpineTwist, -45, 45],
                ['spineBend', t.fkSpineBend, -35, 45],
                ['armsRaise', t.fkArmsRaise, -40, 60],
              ] as [keyof PoseTweaks, string, number, number][]
            ).map(([k, lbl, min, max]) => (
              <div key={k} className="flex items-center justify-between gap-2">
                <span className="text-stone-400 w-20 truncate" title={lbl}>{lbl}</span>
                <input
                  type="range"
                  min={min}
                  max={max}
                  value={tweaks[k]}
                  onChange={(e) => onTweaksChange({ ...tweaks, [k]: Number(e.target.value) })}
                  aria-label={lbl}
                  className="anato-slider flex-1"
                />
                <span className="font-mono-code text-stone-300 w-8 text-right">{tweaks[k]}°</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </aside>
  );
});
