import React, { useMemo } from 'react';
import {
  Activity,
  Bone,
  Camera,
  Crosshair,
  Eye,
  Flame,
  Layers,
  Move3d,
  Orbit,
  RotateCcw,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AnatomicalDofMap,
  ArticulationBoneId,
  ArticulationDisplayMode,
  ArticulationOptions,
  MuscleTelemetryItem,
} from '../types/anatomy';
import {
  ANATOMICAL_DOFS,
  JOINT_META_BY_BONE,
  MUSCLE_ACTUATORS,
} from '../data/articulationDb';
import { MUSCLES_DB } from '../data/musclesDb';
import { resolveStructureInfo } from '../data/bonesDb';
import { getLocalizedStructure } from '../i18n/bonesI18n';
import { Lang } from '../i18n/types';
import { UI_STRINGS } from '../i18n/uiStrings';

interface ArticulationInspectorProps {
  lang: Lang;
  dofs: AnatomicalDofMap;
  options: ArticulationOptions;
  selectedBone: ArticulationBoneId | null;
  telemetry: MuscleTelemetryItem[];
  pinnedMuscleId: string | null;
  onSelectBone: (boneId: ArticulationBoneId) => void;
  onFocusBone: (boneId: ArticulationBoneId) => void;
  onDofChange: (dofId: string, value: number) => void;
  onResetJoint: (jointId: string) => void;
  onOptionsChange: (partial: Partial<ArticulationOptions>) => void;
  onTogglePinMuscle: (muscleId: string | null) => void;
  onCapturePng: () => void;
}

const ACTUATOR_BY_ID = new Map(MUSCLE_ACTUATORS.map((a) => [a.id, a]));

function resolveMuscleDisplayName(infoId: string, lang: Lang): string {
  const fromMusclesDb = MUSCLES_DB[infoId];
  if (fromMusclesDb) {
    return getLocalizedStructure(fromMusclesDb, lang).name;
  }
  const fromActuator = ACTUATOR_BY_ID.get(infoId);
  if (fromActuator) {
    return fromActuator.name[lang];
  }
  const resolved = resolveStructureInfo(infoId.replace(/-/g, ' '), 'muscle');
  return getLocalizedStructure(resolved, lang).name;
}

export const ArticulationInspector: React.FC<ArticulationInspectorProps> = React.memo(({
  lang,
  dofs,
  options,
  selectedBone,
  telemetry,
  pinnedMuscleId,
  onSelectBone,
  onFocusBone,
  onDofChange,
  onResetJoint,
  onOptionsChange,
  onTogglePinMuscle,
  onCapturePng,
}) => {
  const t = UI_STRINGS[lang];
  const at = t.articulation;

  const selectedMeta = selectedBone ? JOINT_META_BY_BONE[selectedBone] ?? null : null;
  const selectedJointDofs = useMemo(() => {
    if (!selectedMeta) return [];
    return ANATOMICAL_DOFS.filter((d) => d.jointId === selectedMeta.id);
  }, [selectedMeta]);

  const { concentric, eccentric } = useMemo(() => {
    const shortList = telemetry
      .filter((m) => m.strain <= -0.022)
      .sort((a, b) => a.strain - b.strain)
      .slice(0, 5);
    const stretchList = telemetry
      .filter((m) => m.strain >= 0.022)
      .sort((a, b) => b.strain - a.strain)
      .slice(0, 5);
    return { concentric: shortList, eccentric: stretchList };
  }, [telemetry]);

  const quickButtons = useMemo<Array<[ArticulationBoneId, string]>>(
    () => [
      ['body_root', at.quickBones.bodyRoot],
      ['mandible', at.quickBones.mandible],
      ['head', at.quickBones.head],
      ['thoracic_upper', at.quickBones.thoracic],
      ['lumbar_upper', at.quickBones.lumbar],
      ['pelvis', at.quickBones.pelvis],
      ['shoulder_l', at.quickBones.shoulderL],
      ['shoulder_r', at.quickBones.shoulderR],
      ['elbow_l', at.quickBones.elbowL],
      ['elbow_r', at.quickBones.elbowR],
      ['forearm_radius_l', at.quickBones.radiusL],
      ['forearm_radius_r', at.quickBones.radiusR],
      ['wrist_l', at.quickBones.wristL],
      ['wrist_r', at.quickBones.wristR],
      ['finger_middle_mcp_l', at.quickBones.handL],
      ['finger_middle_mcp_r', at.quickBones.handR],
      ['hip_l', at.quickBones.hipL],
      ['hip_r', at.quickBones.hipR],
      ['knee_l', at.quickBones.kneeL],
      ['knee_r', at.quickBones.kneeR],
      ['ankle_l', at.quickBones.ankleL],
      ['ankle_r', at.quickBones.ankleR],
      ['toe_big_l', at.quickBones.toesL],
      ['toe_big_r', at.quickBones.toesR],
    ],
    [at.quickBones]
  );

  return (
    <aside className="w-[324px] max-w-[calc(100vw-2rem)] max-h-full glass-panel rounded-2xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-slate-700/60 flex items-center justify-between gap-2 bg-slate-900/45 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Move3d className="w-4 h-4 text-emerald-400 shrink-0" />
          <h2 className="text-xs font-bold text-white truncate" title={at.selectedBoneTitle}>
            {at.selectedBoneTitle}
          </h2>
        </div>
        <button
          onClick={onCapturePng}
          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white border border-slate-700 text-[10px] font-semibold flex items-center gap-1 whitespace-nowrap transition shrink-0"
        >
          <Camera className="w-3 h-3 text-emerald-400" />
          <span>{t.btnSavePng}</span>
        </button>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* 1. Selected Bone & Gizmo Control Card */}
        <div className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2">
          {selectedBone && selectedMeta ? (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-amber-300 leading-snug">
                    {selectedMeta.name[lang]}
                  </div>
                  <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5 flex-wrap">
                    <span>{selectedMeta.classification[lang]}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-emerald-300/90">{at.gizmoAxisHint}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1">
                <button
                  onClick={() => onFocusBone(selectedBone)}
                  className="py-1 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-semibold flex items-center justify-center gap-1 border border-slate-700 transition"
                >
                  <Crosshair className="w-3 h-3 text-sky-400" />
                  <span>{t.btnFocus}</span>
                </button>
                <button
                  onClick={() => onOptionsChange({ gizmoEnabled: !options.gizmoEnabled })}
                  className={`py-1 px-1.5 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 border transition ${
                    options.gizmoEnabled
                      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/45'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  <Move3d className="w-3 h-3" />
                  <span>{options.gizmoEnabled ? at.btnGizmoOn : at.btnGizmoOff}</span>
                </button>
                <button
                  onClick={() => onResetJoint(selectedMeta.id)}
                  title={at.btnResetJoint}
                  className="py-1 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-semibold flex items-center justify-center gap-1 border border-slate-700 transition min-w-0"
                >
                  <RotateCcw className="w-3 h-3 text-rose-400 shrink-0" />
                  <span className="truncate">{at.btnResetJoint}</span>
                </button>
              </div>

              {/* Rotate vs Vertical Lift Gizmo Mode for Whole-Body Root */}
              {selectedBone === 'body_root' && options.gizmoEnabled && (
                <div className="grid grid-cols-2 gap-1 bg-slate-950/75 p-0.5 rounded-lg border border-slate-800">
                  <button
                    onClick={() => onOptionsChange({ gizmoMode: 'rotate' })}
                    className={`py-1 rounded-md text-[10px] font-bold transition ${
                      options.gizmoMode === 'rotate'
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {at.gizmoRotate}
                  </button>
                  <button
                    onClick={() => onOptionsChange({ gizmoMode: 'translate' })}
                    className={`py-1 rounded-md text-[10px] font-bold transition ${
                      options.gizmoMode === 'translate'
                        ? 'bg-sky-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {at.gizmoMove}
                  </button>
                </div>
              )}

              {/* Inline quick sliders for the selected joint */}
              {selectedJointDofs.length > 0 && (
                <div className="pt-1.5 border-t border-slate-800/80 space-y-2 max-h-48 overflow-y-auto pr-0.5">
                  {selectedJointDofs.map((dof) => {
                    const val = dofs[dof.id] ?? dof.defaultVal;
                    const isCm = dof.id === 'body_height';
                    const sMin = options.romClamp ? dof.min : isCm ? -120 : Math.max(dof.min - 35, -180);
                    const sMax = options.romClamp ? dof.max : isCm ? 200 : Math.min(dof.max + 35, 180);
                    return (
                      <div key={dof.id} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-slate-300 truncate" title={dof.label[lang]}>{dof.label[lang]}</span>
                          <span className="font-mono-code font-bold text-amber-300">
                            {Math.round(val)}{isCm ? 'cm' : '°'}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={sMin}
                          max={sMax}
                          step={1}
                          value={val}
                          onDoubleClick={() => onDofChange(dof.id, dof.defaultVal)}
                          onChange={(e) => onDofChange(dof.id, parseFloat(e.target.value))}
                          aria-label={dof.label[lang]}
                          className="anato-slider w-full"
                        />
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          ) : (
            <div className="py-1.5 text-center space-y-1">
              <div className="text-[11px] font-semibold text-slate-300">{at.noBoneSelected}</div>
              <p className="text-[10px] text-slate-400 leading-relaxed">{at.noBoneHint}</p>
            </div>
          )}
        </div>

        {/* 2. Quick Bone / Joint Picker Grid */}
        <div className="space-y-1.5">
          <div className="text-[10.5px] font-bold text-slate-300 flex items-center gap-1.5 px-0.5">
            <Orbit className="w-3.5 h-3.5 text-sky-400" />
            <span>{at.quickBonesTitle}</span>
          </div>
          <div className="grid grid-cols-3 gap-1">
            {quickButtons.map(([bId, lbl]) => {
              const active = selectedBone === bId;
              return (
                <button
                  key={bId}
                  onClick={() => onSelectBone(bId)}
                  onDoubleClick={() => onFocusBone(bId)}
                  title={lbl}
                  className={`py-1 px-1.5 rounded-lg text-[10px] font-semibold truncate border transition ${
                    active
                      ? 'bg-amber-500/25 text-amber-200 border-amber-400/60 shadow-sm'
                      : 'bg-slate-900/65 text-slate-300 border-slate-800 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {lbl}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Anatomy Display Layer & Biomechanics Toggles */}
        <div className="p-2.5 rounded-xl bg-slate-900/65 border border-slate-800 space-y-2">
          <div className="text-[10.5px] font-bold text-slate-300 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-emerald-400" />
            <span>{at.sectionDisplay}</span>
          </div>

          <div className="grid grid-cols-3 gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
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
                className={`py-1.5 px-1 rounded-lg text-[10px] font-semibold flex items-center justify-center gap-1 transition whitespace-nowrap ${
                  options.displayMode === mk
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span>{mlbl}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1">
            <button
              onClick={() => onOptionsChange({ muscleHeatmap: !options.muscleHeatmap })}
              title={at.optHeatmap}
              className={`py-1 px-1.5 rounded-lg text-[9.5px] font-semibold border flex items-center justify-center gap-1 transition min-w-0 ${
                options.muscleHeatmap
                  ? 'bg-rose-500/20 text-rose-200 border-rose-500/45'
                  : 'bg-slate-950/60 text-slate-400 border-slate-800'
              }`}
            >
              <Flame className="w-3 h-3 shrink-0" />
              <span className="truncate">{at.optHeatmap}</span>
            </button>
            <button
              onClick={() => onOptionsChange({ muscleBulge: !options.muscleBulge })}
              title={at.optBulge}
              className={`py-1 px-1.5 rounded-lg text-[9.5px] font-semibold border flex items-center justify-center gap-1 transition min-w-0 ${
                options.muscleBulge
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-500/45'
                  : 'bg-slate-950/60 text-slate-400 border-slate-800'
              }`}
            >
              <Activity className="w-3 h-3 shrink-0" />
              <span className="truncate">{at.optBulge}</span>
            </button>
            <button
              onClick={() => onOptionsChange({ showJointPivots: !options.showJointPivots })}
              title={at.optPivots}
              className={`py-1 px-1.5 rounded-lg text-[9.5px] font-semibold border flex items-center justify-center gap-1 transition min-w-0 ${
                options.showJointPivots
                  ? 'bg-sky-500/20 text-sky-200 border-sky-500/45'
                  : 'bg-slate-950/60 text-slate-400 border-slate-800'
              }`}
            >
              <Orbit className="w-3 h-3 shrink-0" />
              <span className="truncate">{at.optPivots}</span>
            </button>
            <button
              onClick={() => onOptionsChange({ romClamp: !options.romClamp })}
              title={at.optRomClamp}
              className={`py-1 px-1.5 rounded-lg text-[9.5px] font-semibold border flex items-center justify-center gap-1 transition min-w-0 ${
                options.romClamp
                  ? 'bg-amber-500/20 text-amber-200 border-amber-500/45'
                  : 'bg-slate-950/60 text-slate-400 border-slate-800'
              }`}
            >
              <Shield className="w-3 h-3 shrink-0" />
              <span className="truncate">{at.optRomClamp}</span>
            </button>
          </div>
        </div>

        {/* 4. Real-Time Muscle Concentric vs Eccentric Telemetry */}
        <div className="p-2.5 rounded-xl bg-slate-900/75 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-[10.5px] font-bold text-slate-200 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-rose-400" />
              <span>{at.telemetryTitle}</span>
            </div>
            {pinnedMuscleId && (
              <button
                onClick={() => onTogglePinMuscle(null)}
                className="px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200 text-[9px] font-semibold flex items-center gap-0.5 hover:bg-rose-500/40 transition"
              >
                <X className="w-2.5 h-2.5" />
                {at.clearHighlight}
              </button>
            )}
          </div>

          {concentric.length === 0 && eccentric.length === 0 ? (
            <p className="text-[10px] text-slate-400 leading-relaxed py-1">
              {at.telemetryNeutral}
            </p>
          ) : (
            <>
              {/* Concentric Shortening */}
              {concentric.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[9.5px] font-bold text-rose-300 uppercase tracking-wide">
                    {at.telemetryConcentric}
                  </div>
                  {concentric.map((m) => {
                    const pct = Math.min(100, Math.abs(m.strain) * 320);
                    const isPinned = pinnedMuscleId === m.infoId;
                    const displayName = resolveMuscleDisplayName(m.infoId, lang);
                    return (
                      <button
                        key={`c-${m.infoId}-${m.side}`}
                        onClick={() => onTogglePinMuscle(isPinned ? null : m.infoId)}
                        className={`w-full text-left p-1.5 rounded-lg border transition space-y-1 ${
                          isPinned
                            ? 'bg-rose-500/20 border-rose-400/60'
                            : 'bg-slate-950/60 border-slate-800/80 hover:border-rose-500/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 text-[10px]">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="px-1 rounded bg-slate-800 text-slate-300 text-[8.5px] shrink-0">
                              {t.sideShort[m.side]}
                            </span>
                            <span className="font-semibold text-slate-100 truncate">
                              {displayName}
                            </span>
                          </div>
                          <span className="font-mono-code font-bold text-rose-300 shrink-0">
                            {(m.strain * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-rose-500 to-amber-400 rounded-full transition-all duration-150"
                            style={{ width: `${Math.max(8, pct)}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Eccentric Stretching */}
              {eccentric.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-slate-800/70">
                  <div className="text-[9.5px] font-bold text-sky-300 uppercase tracking-wide">
                    {at.telemetryEccentric}
                  </div>
                  {eccentric.map((m) => {
                    const pct = Math.min(100, Math.abs(m.strain) * 320);
                    const isPinned = pinnedMuscleId === m.infoId;
                    const displayName = resolveMuscleDisplayName(m.infoId, lang);
                    return (
                      <button
                        key={`e-${m.infoId}-${m.side}`}
                        onClick={() => onTogglePinMuscle(isPinned ? null : m.infoId)}
                        className={`w-full text-left p-1.5 rounded-lg border transition space-y-1 ${
                          isPinned
                            ? 'bg-sky-500/20 border-sky-400/60'
                            : 'bg-slate-950/60 border-slate-800/80 hover:border-sky-500/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 text-[10px]">
                          <div className="flex items-center gap-1 min-w-0">
                            <span className="px-1 rounded bg-slate-800 text-slate-300 text-[8.5px] shrink-0">
                              {t.sideShort[m.side]}
                            </span>
                            <span className="font-semibold text-slate-100 truncate">
                              {displayName}
                            </span>
                          </div>
                          <span className="font-mono-code font-bold text-sky-300 shrink-0">
                            +{(m.strain * 100).toFixed(1)}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-r from-sky-500 to-cyan-300 rounded-full transition-all duration-150"
                            style={{ width: `${Math.max(8, pct)}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <p className="text-[9.5px] text-slate-400">{at.telemetryHint}</p>
            </>
          )}
        </div>
      </div>
    </aside>
  );
});
