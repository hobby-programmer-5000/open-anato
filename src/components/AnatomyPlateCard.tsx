import React, { useMemo } from 'react';
import {
  Activity,
  Bookmark,
  BookmarkCheck,
  Crosshair,
  EyeOff,
  Focus,
  Layers,
  MoveRight,
  NotebookPen,
  Sparkles,
  X,
} from 'lucide-react';
import { AnatomyCategory, KinesiologyPreset, SceneItem } from '../types/anatomy';
import { KINESIOLOGY_PRESETS } from '../data/kinesiologyDb';
import { Lang } from '../i18n/types';
import { UI_STRINGS } from '../i18n/uiStrings';
import { getLocalizedStructure } from '../i18n/bonesI18n';
import { getLocalizedKinesiology } from '../i18n/kinesiologyI18n';

interface AnatomyPlateCardProps {
  lang: Lang;
  item: SceneItem;
  isIsolated: boolean;
  isBookmarked: boolean;
  showForceVector: boolean;
  onClose: () => void;
  onFocus: () => void;
  onToggleIsolate: () => void;
  onHide: () => void;
  onToggleBookmark: () => void;
  onOpenNote: () => void;
  onToggleForceVector: () => void;
  onSelectKinesiology: (preset: KinesiologyPreset) => void;
}

const CAT_CLS: Record<AnatomyCategory, string> = {
  muscle: 'bg-rose-500/20 text-rose-300 border-rose-500/30',
  bone: 'bg-amber-500/20 text-amber-200 border-amber-500/30',
  tendon: 'bg-stone-400/20 text-stone-200 border-stone-400/30',
  cartilage: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
  bursa: 'bg-blue-500/20 text-blue-300 border-blue-500/30',
  other: 'bg-slate-500/20 text-slate-300 border-slate-500/30',
};

export const AnatomyPlateCard: React.FC<AnatomyPlateCardProps> = React.memo(({
  lang,
  item,
  isIsolated,
  isBookmarked,
  showForceVector,
  onClose,
  onFocus,
  onToggleIsolate,
  onHide,
  onToggleBookmark,
  onOpenNote,
  onToggleForceVector,
  onSelectKinesiology,
}) => {
  const t = UI_STRINGS[lang];
  const loc = getLocalizedStructure(item.info, lang);
  const badgeCls = CAT_CLS[item.category] || CAT_CLS.other;
  const badgeLabel = t.categoryLabels[item.category] || t.categoryLabels.other;

  const relatedMotions = useMemo(
    () =>
      KINESIOLOGY_PRESETS.filter(
        (p) =>
          p.agonists.includes(item.infoId) ||
          p.synergists.includes(item.infoId) ||
          p.antagonists.includes(item.infoId)
      ),
    [item.infoId]
  );

  const subtitleParts: string[] = [];
  if (lang !== 'en' && loc.en && loc.en.toLowerCase() !== loc.name.toLowerCase()) {
    subtitleParts.push(loc.en);
  }
  if (loc.latin) {
    subtitleParts.push(loc.latin);
  }

  return (
    <aside className="glass-panel w-[348px] max-w-[calc(100vw-2rem)] max-h-full rounded-2xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto">
      {/* Header */}
      <div className="px-4 pt-4 pb-3 border-b border-slate-700/50 bg-gradient-to-br from-rose-950/30 via-slate-900/40 to-transparent">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
            <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${badgeCls}`}>
              {badgeLabel}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800/90 text-slate-300 border border-slate-700/70">
              {loc.groupLabel}
            </span>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800/70 text-slate-400">
              {t.sideLabels[item.side]}
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
            title={`${t.btnClose} (Esc)`}
            aria-label={t.btnClose}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <h2 className="text-lg font-bold text-white leading-snug tracking-tight">{loc.name}</h2>
        {loc.alt && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
            <span className="text-xs text-rose-300/90 font-medium">
              {t.legacyTermLabel}: {loc.alt}
            </span>
          </div>
        )}
        {subtitleParts.length > 0 && (
          <p className="text-[11px] text-slate-400 font-mono-code mt-1 truncate" title={subtitleParts.join(' · ')}>
            {subtitleParts.join(' · ')}
          </p>
        )}

        {/* Quick Actions */}
        <div className="grid grid-cols-5 gap-1.5 mt-3">
          <button
            onClick={onFocus}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700/90 text-slate-200 text-[10px] transition border border-slate-700/60"
            title="F"
          >
            <Focus className="w-3.5 h-3.5 text-sky-400" />
            <span className="truncate max-w-full px-0.5">{t.btnFocus}</span>
          </button>
          <button
            onClick={onToggleIsolate}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10px] transition border ${
              isIsolated
                ? 'bg-rose-500/25 text-rose-200 border-rose-500/50'
                : 'bg-slate-800/80 hover:bg-slate-700/90 text-slate-200 border-slate-700/60'
            }`}
            title="I"
          >
            <Layers className="w-3.5 h-3.5 text-rose-400" />
            <span className="truncate max-w-full px-0.5">{isIsolated ? t.btnUnisolate : t.btnIsolate}</span>
          </button>
          <button
            onClick={onHide}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700/90 text-slate-200 text-[10px] transition border border-slate-700/60"
            title="H"
          >
            <EyeOff className="w-3.5 h-3.5 text-amber-400" />
            <span className="truncate max-w-full px-0.5">{t.btnPeel}</span>
          </button>
          <button
            onClick={onToggleBookmark}
            title={t.btnBookmark}
            aria-label={t.btnBookmark}
            aria-pressed={isBookmarked}
            className={`flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg text-[10px] transition border ${
              isBookmarked
                ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                : 'bg-slate-800/80 hover:bg-slate-700/90 text-slate-200 border-slate-700/60'
            }`}
          >
            {isBookmarked ? <BookmarkCheck className="w-3.5 h-3.5 text-amber-400" /> : <Bookmark className="w-3.5 h-3.5 text-slate-400" />}
            <span className="truncate max-w-full px-0.5">{t.btnBookmark}</span>
          </button>
          <button
            onClick={onOpenNote}
            title={t.btnNote}
            aria-label={t.btnNote}
            className="flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700/90 text-slate-200 text-[10px] transition border border-slate-700/60"
          >
            <NotebookPen className="w-3.5 h-3.5 text-emerald-400" />
            <span className="truncate max-w-full px-0.5">{t.btnNote}</span>
          </button>
        </div>
      </div>

      {/* Scrollable Anatomical Plate Content */}
      <div className="p-4 pb-6 space-y-3.5 overflow-y-auto text-xs leading-relaxed">
        {/* Force Vector Legend if muscle has pullAxis */}
        {item.info.pullAxis && (
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700/60">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-300 min-w-0">
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-sky-400 inline-block" /> {t.forceVectorOrigin}
              </span>
              <MoveRight className="w-3 h-3 text-amber-400 shrink-0" />
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" /> {t.forceVectorInsertion}
              </span>
              <span className="text-slate-400 text-[10px]">{t.forceVectorLabel}</span>
            </div>
            <button
              onClick={onToggleForceVector}
              className={`text-[10px] px-2 py-0.5 rounded-md font-medium border transition shrink-0 ${
                showForceVector
                  ? 'bg-amber-500/20 text-amber-200 border-amber-500/40'
                  : 'bg-slate-800 text-slate-400 border-slate-700'
              }`}
            >
              {showForceVector ? 'ON' : 'OFF'}
            </button>
          </div>
        )}

        {/* Origin & Insertion Plate Block */}
        <div className="grid grid-cols-1 gap-2">
          <div className="p-2.5 rounded-xl bg-sky-950/25 border border-sky-500/25">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-sky-300 mb-1">
              <span className="w-2 h-2 rounded-full bg-sky-400" />
              {item.category === 'bone' ? t.originTitleBone : t.originTitleMuscle}
            </div>
            <p className="text-slate-200">{loc.origin}</p>
          </div>
          <div className="p-2.5 rounded-xl bg-rose-950/25 border border-rose-500/25">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-300 mb-1">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              {item.category === 'bone' ? t.insertionTitleBone : t.insertionTitleMuscle}
            </div>
            <p className="text-slate-200">{loc.insertion}</p>
          </div>
        </div>

        {/* Actions */}
        <div>
          <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
            {item.category === 'bone' ? t.actionsTitleBone : t.actionsTitleMuscle}
          </div>
          <ul className="space-y-1">
            {loc.actions.map((act, i) => (
              <li key={i} className="flex items-start gap-2 text-slate-200">
                <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />
                <span>{act}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Landmarks (for bones) */}
        {loc.landmarks && loc.landmarks.length > 0 && (
          <div>
            <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
              {t.landmarksTitle}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {loc.landmarks.map((lm, i) => (
                <span
                  key={i}
                  className="text-[11px] px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-200 border border-amber-500/25"
                >
                  {lm}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Innervation */}
        {loc.innervation && (
          <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-slate-800/50 border border-slate-700/50">
            <span className="text-[11px] text-slate-400 shrink-0">{t.innervationTitle}</span>
            <span className="text-[11px] font-medium text-emerald-300 text-right">{loc.innervation}</span>
          </div>
        )}

        {/* Visual / Drawing / Biomechanics Note */}
        <div className="p-3 rounded-xl bg-gradient-to-br from-indigo-950/40 to-slate-900/60 border border-indigo-500/25">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-indigo-300 mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            {t.visualNoteTitle}
          </div>
          <p className="text-slate-200 leading-relaxed">{loc.visualNote}</p>
          {loc.clinicalOrExercise && (
            <p className="mt-2 pt-2 border-t border-indigo-500/20 text-[11px] text-indigo-200/80">
              <strong className="text-indigo-300">{t.clinicalExercisePrefix}</strong> {loc.clinicalOrExercise}
            </p>
          )}
        </div>

        {/* Linked Kinesiology Presets */}
        {relatedMotions.length > 0 && (
          <div>
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 uppercase tracking-wider mb-1.5">
              <Activity className="w-3.5 h-3.5 text-rose-400" />
              {t.participatingMotions(relatedMotions.length)}
            </div>
            <div className="space-y-1.5">
              {relatedMotions.map((motion) => {
                const km = getLocalizedKinesiology(motion, lang);
                const role = motion.agonists.includes(item.infoId)
                  ? { label: t.roleAgonist, cls: 'bg-rose-500/20 text-rose-300 border-rose-500/35' }
                  : motion.synergists.includes(item.infoId)
                  ? { label: t.roleSynergist, cls: 'bg-amber-500/20 text-amber-300 border-amber-500/35' }
                  : { label: t.roleAntagonist, cls: 'bg-sky-500/20 text-sky-300 border-sky-500/35' };
                return (
                  <button
                    key={motion.id}
                    onClick={() => onSelectKinesiology(motion)}
                    className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-800/60 hover:bg-slate-700/80 border border-slate-700/60 text-left transition group"
                  >
                    <span className="text-[11px] text-slate-200 group-hover:text-white truncate">
                      {km.title}
                    </span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${role.cls}`}>
                      {role.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="pt-1 flex items-center justify-between text-[10px] text-slate-500 font-mono-code">
          <span className="flex items-center gap-1" title={item.meshName}>
            <Crosshair className="w-3 h-3" /> {item.meshName.slice(0, 32)}
          </span>
        </div>
      </div>
    </aside>
  );
});
