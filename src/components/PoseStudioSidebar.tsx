import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  Search,
  Shuffle,
  Sparkles,
  Timer,
} from 'lucide-react';
import { PoseCategory, PoseItem } from '../types/anatomy';
import { EXTERNAL_POSE_SITES, POSE_CATEGORIES, POSES_DB } from '../data/posesDb';
import { Lang } from '../i18n/types';
import { UI_STRINGS } from '../i18n/uiStrings';
import {
  EXTERNAL_POSE_SITES_I18N,
  getLocalizedPoseName,
  getPoseSearchHaystack,
} from '../i18n/posesI18n';

interface PoseStudioSidebarProps {
  lang: Lang;
  activePose: PoseItem;
  selectedCategory: PoseCategory | 'ALL';
  onCategoryChange: (cat: PoseCategory | 'ALL') => void;
  onSelectPose: (pose: PoseItem) => void;
  onRandomPose: () => void;
  croquisActive: boolean;
  onStartCroquis: (seconds: number) => void;
  onStopCroquis: () => void;
}

const POSE_SEARCH_HAYSTACKS = new Map<string, string>(
  POSES_DB.map((p) => [p.id, getPoseSearchHaystack(p)])
);

export const PoseStudioSidebar: React.FC<PoseStudioSidebarProps> = React.memo(({
  lang,
  activePose,
  selectedCategory,
  onCategoryChange,
  onSelectPose,
  onRandomPose,
  croquisActive,
  onStartCroquis,
  onStopCroquis,
}) => {
  const t = UI_STRINGS[lang];
  const [search, setSearch] = useState('');
  const [showExternal, setShowExternal] = useState(false);

  const filteredPoses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return POSES_DB.filter((p) => {
      if (selectedCategory !== 'ALL' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (POSE_SEARCH_HAYSTACKS.get(p.id) ?? '').includes(q);
    });
  }, [search, selectedCategory]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = { ALL: POSES_DB.length };
    for (const p of POSES_DB) {
      map[p.category] = (map[p.category] || 0) + 1;
    }
    return map;
  }, []);

  return (
    <aside className="glass-panel w-[328px] max-w-[calc(100vw-2rem)] h-full rounded-2xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto">
      {/* Top Croquis & Random Quick Bar */}
      <div className="p-3 border-b border-slate-700/50 bg-gradient-to-br from-violet-950/35 via-slate-900/60 to-transparent space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-violet-400 shrink-0" />
              <span className="truncate">{t.poseLibTitle(POSES_DB.length)}</span>
            </div>
            <p className="text-[10px] text-slate-400 mt-0.5 truncate">{t.poseLibSubtitle}</p>
          </div>
          <button
            onClick={onRandomPose}
            className="px-2.5 py-1.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white text-[11px] font-semibold flex items-center gap-1 shadow-md shadow-violet-500/25 transition shrink-0 whitespace-nowrap"
          >
            <Shuffle className="w-3 h-3" /> {t.btnRandom}
          </button>
        </div>

        {/* Croquis Timer Drill Bar */}
        <div className="p-2 rounded-xl bg-slate-950/70 border border-slate-800 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] gap-2">
            <span className="font-semibold text-emerald-300 flex items-center gap-1 truncate">
              <Timer className="w-3 h-3 shrink-0" /> {t.croquisTitle}
            </span>
            {croquisActive && (
              <button onClick={onStopCroquis} className="text-rose-300 hover:text-rose-200 underline shrink-0">
                {t.croquisStop}
              </button>
            )}
          </div>
          <div className="grid grid-cols-4 gap-1">
            {t.croquisTimes.map(([sec, lbl]) => (
              <button
                key={sec}
                onClick={() => onStartCroquis(sec)}
                className="py-1 rounded-lg bg-slate-800/90 hover:bg-emerald-500/25 hover:text-emerald-200 hover:border-emerald-500/40 text-slate-300 text-[11px] font-semibold border border-slate-700/70 transition"
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {/* Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.poseSearchPlaceholder}
            className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700/70 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-violet-500/60"
          />
        </div>

        {/* Category Filter Chips */}
        <div className="flex flex-wrap gap-1">
          <button
            onClick={() => onCategoryChange('ALL')}
            className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition ${
              selectedCategory === 'ALL'
                ? 'bg-violet-500/25 text-violet-200 border-violet-500/50'
                : 'bg-slate-900/80 text-slate-400 border-slate-800 hover:text-slate-200'
            }`}
          >
            {t.filterAll} ({categoryCounts.ALL})
          </button>
          {POSE_CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => onCategoryChange(cat)}
              className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition ${
                selectedCategory === cat
                  ? 'bg-violet-500/25 text-violet-200 border-violet-500/50'
                  : 'bg-slate-900/80 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              {t.poseCategoryShort[cat]} ({categoryCounts[cat] || 0})
            </button>
          ))}
        </div>
      </div>

      {/* Pose List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {filteredPoses.length === 0 ? (
          <div className="text-center py-10 text-xs text-slate-500">{t.noSearchResults}</div>
        ) : (
          filteredPoses.map((pose) => {
            const isSel = pose.id === activePose.id;
            const title = getLocalizedPoseName(pose, lang);
            return (
              <button
                key={pose.id}
                onClick={() => onSelectPose(pose)}
                className={`w-full text-left px-3 py-2 rounded-xl border transition flex items-start justify-between gap-2 ${
                  isSel
                    ? 'bg-violet-500/20 border-violet-500/50 text-white shadow-sm'
                    : 'bg-slate-900/45 hover:bg-slate-800/80 border-slate-800/70 text-slate-200'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold leading-snug">{title}</div>
                  <div className="flex flex-wrap items-center gap-1 mt-1">
                    <span className="text-[10px] text-slate-400 font-mono-code truncate max-w-[160px]">
                      {pose.id}
                    </span>
                    {lang === 'ko' &&
                      pose.tags.slice(0, 2).map((tg) => (
                        <span
                          key={tg}
                          className="text-[9px] px-1.5 py-0.5 rounded bg-slate-800/90 text-slate-400 border border-slate-700/60"
                        >
                          #{tg}
                        </span>
                      ))}
                  </div>
                </div>
                <span className="text-[9px] px-1.5 py-0.5 rounded bg-slate-950/70 text-violet-300 border border-violet-500/25 shrink-0">
                  {t.poseCategoryShort[pose.category]}
                </span>
              </button>
            );
          })
        )}
      </div>

      {/* Collapsible External Free Pose Sites Directory */}
      <div className="border-t border-slate-800 bg-slate-950/70">
        <button
          onClick={() => setShowExternal((v) => !v)}
          className="w-full px-3 py-2 flex items-center justify-between text-[11px] font-semibold text-slate-300 hover:text-white transition"
        >
          <span className="flex items-center gap-1.5 truncate">
            {showExternal ? <ChevronDown className="w-3.5 h-3.5 shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 shrink-0" />}
            <span className="truncate">{t.externalSitesToggle}</span>
          </span>
          <ExternalLink className="w-3 h-3 text-slate-500 shrink-0" />
        </button>
        {showExternal && (
          <div className="px-3 pb-2.5 space-y-1.5">
            {EXTERNAL_POSE_SITES.map((s) => (
              <a
                key={s.name}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                className="block p-2 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-800 transition"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-sky-300">
                  <span>{s.name}</span>
                  <ExternalLink className="w-2.5 h-2.5" />
                </div>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {EXTERNAL_POSE_SITES_I18N[s.name]?.[lang] || s.desc}
                </p>
              </a>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
});
