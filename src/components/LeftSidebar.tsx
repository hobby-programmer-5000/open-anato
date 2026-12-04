import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bookmark,
  ChevronDown,
  ChevronRight,
  Download,
  Eye,
  GraduationCap,
  Layers,
  NotebookPen,
  Pencil,
  Play,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  X,
} from 'lucide-react';
import {
  AtlasMode,
  KinesiologyPreset,
  LeftTabKey,
  SceneItem,
  StudyNote,
} from '../types/anatomy';
import { KINESIOLOGY_PRESETS } from '../data/kinesiologyDb';
import { MUSCLES_DB } from '../data/musclesDb';
import { Lang } from '../i18n/types';
import { UI_STRINGS } from '../i18n/uiStrings';
import {
  getLocalizedMuscleShortName,
  getLocalizedStructure,
  getStructureSearchHaystack,
} from '../i18n/bonesI18n';
import { getLocalizedKinesiology } from '../i18n/kinesiologyI18n';

interface QuizState {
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
}

interface LeftSidebarProps {
  lang: Lang;
  activeTab: LeftTabKey;
  onTabChange: (tab: LeftTabKey) => void;
  atlasMode: AtlasMode;
  items: SceneItem[];
  selectedUid: string | null;
  hiddenUids: Set<string>;
  activeKinesiology: KinesiologyPreset | null;
  onSelectItem: (item: SceneItem, focus?: boolean) => void;
  onRestoreHidden: (uid: string) => void;
  onRestoreAllHidden: () => void;
  onSelectKinesiology: (preset: KinesiologyPreset | null) => void;
  onSelectMuscleByInfoId: (infoId: string) => void;
  quiz: QuizState;
  onStartQuiz: (mode: 'name' | 'locate') => void;
  onStopQuiz: () => void;
  onAnswerNameQuiz: (optionUid: string) => void;
  onNextQuizQuestion: () => void;
  onToggleQuizHint: () => void;
  notes: StudyNote[];
  noteDraftStructure: SceneItem | null;
  onClearNoteDraft: () => void;
  onSaveNote: (note: Omit<StudyNote, 'id' | 'updatedAt'>, editId?: string) => void;
  onDeleteNote: (id: string) => void;
  onImportNotes: (notes: StudyNote[]) => void;
  onJumpToStructureId: (infoId: string) => void;
}

const LOCALE_MAP: Record<Lang, string> = {
  ko: 'ko-KR',
  en: 'en-US',
  ja: 'ja-JP',
  zh: 'zh-CN',
  es: 'es-ES',
};

export const LeftSidebar: React.FC<LeftSidebarProps> = React.memo(({
  lang,
  activeTab,
  onTabChange,
  atlasMode,
  items,
  selectedUid,
  hiddenUids,
  activeKinesiology,
  onSelectItem,
  onRestoreHidden,
  onRestoreAllHidden,
  onSelectKinesiology,
  onSelectMuscleByInfoId,
  quiz,
  onStartQuiz,
  onStopQuiz,
  onAnswerNameQuiz,
  onNextQuizQuestion,
  onToggleQuizHint,
  notes,
  noteDraftStructure,
  onClearNoteDraft,
  onSaveNote,
  onDeleteNote,
  onImportNotes,
  onJumpToStructureId,
}) => {
  const t = UI_STRINGS[lang];
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | 'muscle' | 'bone'>('all');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    가슴: true,
    어깨: true,
    '위팔 앞': false,
    등: false,
    머리뼈: true,
    척추: false,
  });

  // Note editor state
  const [noteFolder, setNoteFolder] = useState('');
  const [noteFilterFolder, setNoteFilterFolder] = useState('__ALL__');
  const [noteContent, setNoteContent] = useState('');
  const [editingNoteId, setEditingNoteId] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (atlasMode !== 'full-dissection' && catFilter !== 'all') {
      setCatFilter('all');
    }
  }, [atlasMode, catFilter]);

  // Cache 5-language search haystacks once per loaded scene item list
  const searchHaystacks = useMemo(() => {
    const map = new Map<string, string>();
    for (const it of items) {
      if (!map.has(it.infoId)) {
        map.set(it.infoId, getStructureSearchHaystack(it.info));
      }
    }
    return map;
  }, [items]);

  // Deduplicate left/right into clean browsing items & support full 5-language search
  const filteredGrouped = useMemo(() => {
    const q = search.trim().toLowerCase();
    const effectiveFilter = atlasMode === 'full-dissection' ? catFilter : 'all';
    const seen = new Map<string, SceneItem>();

    for (const it of items) {
      if (effectiveFilter === 'muscle' && it.category !== 'muscle' && it.category !== 'tendon') continue;
      if (effectiveFilter === 'bone' && it.category !== 'bone' && it.category !== 'cartilage') continue;

      if (q) {
        const hay = searchHaystacks.get(it.infoId) ?? '';
        if (!hay.includes(q)) continue;
      }

      const prev = seen.get(it.infoId);
      if (!prev || (prev.side === 'right' && it.side !== 'right')) {
        seen.set(it.infoId, it);
      }
    }

    const groups = new Map<string, SceneItem[]>();
    for (const it of seen.values()) {
      const g = it.info.group || '기타 뼈대';
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g)!.push(it);
    }

    return Array.from(groups.entries()).sort((a, b) => b[1].length - a[1].length);
  }, [items, search, catFilter, atlasMode, searchHaystacks]);

  const hiddenItems = useMemo(
    () => items.filter((it) => hiddenUids.has(it.uid)),
    [items, hiddenUids]
  );

  const noteFolders = useMemo(() => {
    const custom = new Set<string>([t.noteFolderDefault, t.noteFolderDrawing, t.noteFolderKinesiology]);
    notes.forEach((n) => custom.add(n.folder));
    return [
      { key: '__ALL__', label: t.noteFolderAll },
      { key: '__BOOKMARK__', label: t.noteFolderBookmark },
      ...Array.from(custom).map((f) => ({ key: f, label: f })),
    ];
  }, [notes, t.noteFolderAll, t.noteFolderBookmark, t.noteFolderDefault, t.noteFolderDrawing, t.noteFolderKinesiology]);

  const visibleNotes = useMemo(() => {
    if (noteFilterFolder === '__ALL__') return notes;
    if (noteFilterFolder === '__BOOKMARK__') return notes.filter((n) => n.bookmarked);
    return notes.filter((n) => n.folder === noteFilterFolder);
  }, [notes, noteFilterFolder]);

  const editingNote = useMemo(
    () => (editingNoteId ? notes.find((n) => n.id === editingNoteId) ?? null : null),
    [editingNoteId, notes]
  );

  const handleSaveNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedContent = noteContent.trim();
    if (!trimmedContent) return;
    const targetName = editingNote
      ? editingNote.structureName
      : noteDraftStructure
        ? getLocalizedStructure(noteDraftStructure.info, lang).name
        : t.noteFreeMemo;
    const targetId = editingNote
      ? editingNote.structureId
      : noteDraftStructure
        ? noteDraftStructure.infoId
        : 'general';
    onSaveNote(
      {
        structureId: targetId,
        structureName: targetName,
        folder: noteFolder.trim() || t.noteFolderDefault,
        content: trimmedContent,
        bookmarked: editingNote ? editingNote.bookmarked : false,
      },
      editingNoteId
    );
    setNoteContent('');
    setEditingNoteId(undefined);
  };

  const handleStartEditNote = (note: StudyNote) => {
    setEditingNoteId(note.id);
    setNoteContent(note.content);
    setNoteFolder(note.folder);
  };

  const handleCancelEdit = () => {
    setEditingNoteId(undefined);
    setNoteContent('');
    setNoteFolder('');
  };

  const handleExportNotes = () => {
    const blob = new Blob([JSON.stringify(notes, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `open-anato-notes-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportNotesFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed)) onImportNotes(parsed);
      } catch {
        // ignore invalid json
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const muscleLabel = (id: string) =>
    getLocalizedMuscleShortName(id, MUSCLES_DB[id]?.koNew || id, lang);

  const activeKineLoc = activeKinesiology ? getLocalizedKinesiology(activeKinesiology, lang) : null;
  const targetLoc = quiz.targetItem ? getLocalizedStructure(quiz.targetItem.info, lang) : null;
  const draftLoc = noteDraftStructure ? getLocalizedStructure(noteDraftStructure.info, lang) : null;

  return (
    <aside className="glass-panel w-[328px] max-w-[calc(100vw-2rem)] h-full rounded-2xl shadow-2xl flex flex-col overflow-hidden pointer-events-auto">
      {/* Navigation Tabs */}
      <div className="grid grid-cols-4 border-b border-slate-700/50 bg-slate-900/60 p-1 gap-1">
        {(
          [
            { key: 'explore', label: t.tabExplore, icon: Layers },
            { key: 'kinesiology', label: t.tabKinesiology, icon: Activity },
            { key: 'quiz', label: t.tabQuiz, icon: GraduationCap },
            { key: 'notes', label: t.tabNotes, icon: NotebookPen },
          ] as const
        ).map(({ key, label, icon: Icon }) => {
          const active = activeTab === key;
          return (
            <button
              key={key}
              onClick={() => onTabChange(key)}
              title={label}
              className={`flex items-center justify-center gap-1 px-1 py-2 rounded-xl text-[11px] font-semibold transition min-w-0 overflow-hidden ${
                active
                  ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: EXPLORE */}
      {activeTab === 'explore' && (
        <div className="flex flex-col flex-1 min-h-0">
          <div className="p-3 space-y-2 border-b border-slate-800/80">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchAnatomyPlaceholder}
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-slate-900/90 border border-slate-700/70 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-rose-500/60"
              />
            </div>

            {atlasMode === 'full-dissection' && (
              <div className="flex gap-1">
                {(
                  [
                    ['all', t.filterAll],
                    ['muscle', t.filterMuscles],
                    ['bone', t.filterBones],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    onClick={() => setCatFilter(k)}
                    className={`flex-1 py-1 rounded-lg text-[11px] font-medium border transition ${
                      catFilter === k
                        ? 'bg-slate-700/90 text-white border-slate-500/60'
                        : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Hidden / Peeled layers quick restore */}
          {hiddenItems.length > 0 && (
            <div className="px-3 py-2 bg-amber-950/30 border-b border-amber-500/20">
              <div className="flex items-center justify-between text-[11px] text-amber-200 mb-1.5">
                <span className="font-semibold">{t.peeledLayers(hiddenItems.length)}</span>
                <button
                  onClick={onRestoreAllHidden}
                  className="flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 transition"
                >
                  <RotateCcw className="w-2.5 h-2.5" /> {t.restoreAll}
                </button>
              </div>
              <div className="flex flex-wrap gap-1 max-h-16 overflow-y-auto">
                {hiddenItems.map((hi) => {
                  const hiLoc = getLocalizedStructure(hi.info, lang);
                  return (
                    <button
                      key={hi.uid}
                      onClick={() => onRestoreHidden(hi.uid)}
                      className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-slate-900/90 text-slate-300 hover:text-white border border-slate-700"
                    >
                      <Eye className="w-2.5 h-2.5 text-amber-400" />
                      {hiLoc.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Group List */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {filteredGrouped.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-500">{t.noSearchResults}</div>
            ) : (
              filteredGrouped.map(([grpName, list]) => {
                const isOpen = search.trim().length > 0 || !!expandedGroups[grpName];
                const grpLabel = t.groupLabels[grpName] || grpName;
                return (
                  <div key={grpName} className="rounded-xl overflow-hidden border border-slate-800/70 bg-slate-900/35">
                    <button
                      onClick={() =>
                        setExpandedGroups((prev) => ({ ...prev, [grpName]: !prev[grpName] }))
                      }
                      className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800/60 transition"
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        {isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span className="truncate">{grpLabel}</span>
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-slate-800 text-slate-400 shrink-0">
                        {list.length}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="px-1.5 pb-1.5 space-y-0.5">
                        {list.map((it) => {
                          const isSel = selectedUid === it.uid;
                          const itLoc = getLocalizedStructure(it.info, lang);
                          const sub = itLoc.alt || (lang !== 'en' && itLoc.en !== itLoc.name ? itLoc.en : itLoc.latin || '');
                          return (
                            <button
                              key={it.uid}
                              onClick={() => onSelectItem(it, true)}
                              className={`w-full text-left px-2.5 py-1.5 rounded-lg transition flex items-center justify-between gap-2 ${
                                isSel
                                  ? 'bg-rose-500/20 text-rose-100 border border-rose-500/40'
                                  : 'hover:bg-slate-800/80 text-slate-300 border border-transparent'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-medium truncate">{itLoc.name}</div>
                                {sub && <div className="text-[10px] text-slate-500 truncate">{sub}</div>}
                              </div>
                              <span
                                className={`w-2 h-2 rounded-full shrink-0 ${
                                  it.category === 'bone'
                                    ? 'bg-amber-300'
                                    : it.category === 'cartilage'
                                    ? 'bg-sky-400'
                                    : it.category === 'tendon'
                                    ? 'bg-stone-300'
                                    : 'bg-rose-400'
                                }`}
                              />
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: KINESIOLOGY SIMULATOR */}
      {activeTab === 'kinesiology' && (
        <div className="flex flex-col flex-1 min-h-0">
          <div className="px-3 py-2.5 border-b border-slate-800/80 bg-slate-900/40">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] text-slate-300 font-medium truncate">
                {t.kineHeader(KINESIOLOGY_PRESETS.length)}
              </p>
              {activeKinesiology && (
                <button
                  onClick={() => onSelectKinesiology(null)}
                  className="text-[10px] px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 shrink-0"
                >
                  {t.kineStop}
                </button>
              )}
            </div>
            <div className="flex items-center gap-3 mt-1.5 text-[10px] text-slate-400">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" /> {t.roleAgonist}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-amber-400" /> {t.roleSynergist}
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-sky-400" /> {t.roleAntagonist}
              </span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {activeKinesiology && activeKineLoc && (
              <div className="p-3 rounded-xl bg-gradient-to-br from-rose-950/40 via-slate-900/90 to-sky-950/30 border border-rose-500/35 space-y-2.5 mb-2">
                <div>
                  <h3 className="text-xs font-bold text-white">{activeKineLoc.title}</h3>
                  {lang !== 'en' && (
                    <p className="text-[10px] text-slate-400 font-mono-code">{activeKinesiology.titleEn}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                  <div className="px-2 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700/60">
                    <div className="text-slate-400">{t.kineJointGeom}</div>
                    <div className="text-sky-300 font-semibold mt-0.5">{activeKineLoc.jointType}</div>
                  </div>
                  <div className="px-2 py-1.5 rounded-lg bg-slate-900/80 border border-slate-700/60">
                    <div className="text-slate-400">{t.kinePlaneRom}</div>
                    <div className="text-amber-200 font-semibold mt-0.5">
                      {activeKineLoc.plane} · {activeKineLoc.rom}
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-200 leading-relaxed">{activeKineLoc.mechanism}</p>

                <div className="p-2 rounded-lg bg-indigo-950/40 border border-indigo-500/25 text-[11px] text-indigo-100">
                  <span className="font-semibold text-indigo-300">{t.kineSurfaceChange} </span>
                  {activeKineLoc.surfaceChangeNote}
                </div>

                {/* Clickable Muscle Breakdown */}
                <div className="space-y-1.5 pt-1">
                  <div>
                    <div className="text-[10px] font-semibold text-rose-300 mb-1">{t.kineAgonistsHeading}</div>
                    <div className="flex flex-wrap gap-1">
                      {activeKinesiology.agonists.map((id) => (
                        <button
                          key={id}
                          onClick={() => onSelectMuscleByInfoId(id)}
                          className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 border border-rose-500/40 transition"
                        >
                          {muscleLabel(id)}
                        </button>
                      ))}
                    </div>
                  </div>
                  {activeKinesiology.synergists.length > 0 && (
                    <div>
                      <div className="text-[10px] font-semibold text-amber-300 mb-1">{t.kineSynergistsHeading}</div>
                      <div className="flex flex-wrap gap-1">
                        {activeKinesiology.synergists.map((id) => (
                          <button
                            key={id}
                            onClick={() => onSelectMuscleByInfoId(id)}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 hover:bg-amber-500/30 text-amber-200 border border-amber-500/35 transition"
                          >
                            {muscleLabel(id)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {activeKinesiology.antagonists.length > 0 && (
                    <div>
                      <div className="text-[10px] font-semibold text-sky-300 mb-1">{t.kineAntagonistsHeading}</div>
                      <div className="flex flex-wrap gap-1">
                        {activeKinesiology.antagonists.map((id) => (
                          <button
                            key={id}
                            onClick={() => onSelectMuscleByInfoId(id)}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 hover:bg-sky-500/30 text-sky-200 border border-sky-500/35 transition"
                          >
                            {muscleLabel(id)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {KINESIOLOGY_PRESETS.map((preset) => {
              const isAct = activeKinesiology?.id === preset.id;
              const pLoc = getLocalizedKinesiology(preset, lang);
              return (
                <button
                  key={preset.id}
                  onClick={() => onSelectKinesiology(isAct ? null : preset)}
                  className={`w-full text-left p-2.5 rounded-xl border transition ${
                    isAct
                      ? 'bg-rose-500/20 border-rose-500/50 text-white'
                      : 'bg-slate-900/50 hover:bg-slate-800/80 border-slate-800 text-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{pLoc.title}</span>
                    <Play className={`w-3 h-3 shrink-0 ${isAct ? 'text-rose-400 fill-rose-400' : 'text-slate-500'}`} />
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[10px] text-slate-400">
                    <span>{pLoc.joint}</span>
                    <span>·</span>
                    <span>{t.kineCountSummary(preset.agonists.length, preset.antagonists.length)}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: QUIZ */}
      {activeTab === 'quiz' && (
        <div className="flex flex-col flex-1 min-h-0 p-3 space-y-3 overflow-y-auto">
          {!quiz.active ? (
            <div className="space-y-3">
              <div className="p-3.5 rounded-xl bg-gradient-to-br from-amber-950/35 to-slate-900/70 border border-amber-500/25">
                <div className="flex items-center gap-2 text-amber-300 font-bold text-sm mb-1">
                  <Trophy className="w-4 h-4" /> {t.quizTitle}
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {atlasMode === 'pbr-muscles' ? t.quizIntroPbr : t.quizIntroFull}
                </p>
              </div>

              <button
                onClick={() => onStartQuiz('name')}
                className="w-full p-3.5 rounded-xl bg-slate-800/80 hover:bg-rose-500/20 border border-slate-700 hover:border-rose-500/50 text-left transition group"
              >
                <div className="text-xs font-bold text-white group-hover:text-rose-200">{t.quizModeNameTitle}</div>
                <p className="text-[11px] text-slate-400 mt-1">{t.quizModeNameDesc}</p>
              </button>

              <button
                onClick={() => onStartQuiz('locate')}
                className="w-full p-3.5 rounded-xl bg-slate-800/80 hover:bg-sky-500/20 border border-slate-700 hover:border-sky-500/50 text-left transition group"
              >
                <div className="text-xs font-bold text-white group-hover:text-sky-200">{t.quizModeLocateTitle}</div>
                <p className="text-[11px] text-slate-400 mt-1">{t.quizModeLocateDesc}</p>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {/* Scorebar */}
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900/80 border border-slate-700/70 text-xs">
                <div className="flex items-center gap-3">
                  <span className="text-emerald-300 font-bold">{t.quizScore(quiz.score, quiz.total)}</span>
                  <span className="text-amber-300 font-semibold">{t.quizStreak(quiz.streak)}</span>
                </div>
                <button onClick={onStopQuiz} className="text-[11px] text-slate-400 hover:text-white">
                  {t.quizExit}
                </button>
              </div>

              {quiz.targetItem && targetLoc && (
                <div className="p-3.5 rounded-xl bg-slate-900/80 border border-amber-500/35 space-y-2.5">
                  <div className="text-[11px] font-semibold text-amber-300">
                    {quiz.mode === 'name' ? t.quizPromptName : t.quizPromptLocate}
                  </div>

                  {quiz.mode === 'locate' && (
                    <div className="p-3 rounded-lg bg-slate-950/80 border border-slate-700/80">
                      <div className="text-base font-bold text-white">{targetLoc.name}</div>
                      {targetLoc.alt && <div className="text-xs text-rose-300 mt-0.5">{targetLoc.alt}</div>}
                      {targetLoc.latin && (
                        <div className="text-[11px] text-slate-400 font-mono-code mt-0.5">{targetLoc.latin}</div>
                      )}
                    </div>
                  )}

                  {quiz.showHint && (
                    <div className="text-[11px] px-2.5 py-2 rounded-lg bg-indigo-950/50 border border-indigo-500/30 text-indigo-200">
                      <Sparkles className="w-3 h-3 inline mr-1 text-indigo-400" />
                      {t.quizHintLabel} <strong>{targetLoc.groupLabel}</strong> · {targetLoc.actions[0]}
                    </div>
                  )}

                  {!quiz.answered && !quiz.showHint && (
                    <button
                      onClick={onToggleQuizHint}
                      className="text-[11px] text-indigo-300 hover:text-indigo-200 underline"
                    >
                      {t.quizHintBtn}
                    </button>
                  )}

                  {quiz.mode === 'name' && (
                    <div className="space-y-1.5 pt-1">
                      {quiz.options.map((opt) => {
                        const optLoc = getLocalizedStructure(opt.info, lang);
                        const isTarget = opt.infoId === quiz.targetItem?.infoId;
                        let cls = 'bg-slate-800/80 hover:bg-slate-700 border-slate-700 text-slate-200';
                        if (quiz.answered) {
                          if (isTarget) cls = 'bg-emerald-500/25 border-emerald-500 text-emerald-100';
                          else cls = 'bg-slate-900/50 border-slate-800 text-slate-500';
                        }
                        return (
                          <button
                            key={opt.uid}
                            disabled={quiz.answered}
                            onClick={() => onAnswerNameQuiz(opt.uid)}
                            className={`w-full text-left px-3 py-2 rounded-lg border text-xs transition ${cls}`}
                          >
                            <div className="font-semibold">{optLoc.name}</div>
                            {optLoc.alt && <div className="text-[10px] opacity-75">{optLoc.alt}</div>}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {quiz.answered && (
                    <div className="pt-2 space-y-2">
                      <div
                        className={`px-3 py-2 rounded-lg text-xs font-semibold ${
                          quiz.wasCorrect
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40'
                            : 'bg-rose-500/20 text-rose-200 border border-rose-500/40'
                        }`}
                      >
                        {quiz.wasCorrect ? t.quizCorrectMsg : t.quizWrongMsg(targetLoc.name, targetLoc.alt)}
                      </div>
                      <button
                        onClick={onNextQuizQuestion}
                        className="w-full py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold transition"
                      >
                        {t.quizNextBtn}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: STUDY NOTES */}
      {activeTab === 'notes' && (
        <div className="flex flex-col flex-1 min-h-0">
          {/* Note Form */}
          <form onSubmit={handleSaveNoteSubmit} className="p-3 border-b border-slate-800/80 space-y-2 bg-slate-900/40">
            <div className="flex items-center justify-between text-[11px] gap-2">
              <div className="flex items-center gap-1 min-w-0">
                <span className="text-slate-300 font-semibold truncate">
                  {t.noteTargetPrefix}{' '}
                  <span className="text-rose-300">
                    {editingNote ? editingNote.structureName : draftLoc ? draftLoc.name : t.noteFreeMemo}
                  </span>
                </span>
                {!editingNote && draftLoc && (
                  <button
                    type="button"
                    onClick={onClearNoteDraft}
                    title={t.noteFreeMemo}
                    aria-label={t.noteFreeMemo}
                    className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 shrink-0 transition"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
              <input
                type="text"
                value={noteFolder}
                onChange={(e) => setNoteFolder(e.target.value)}
                placeholder={t.noteFolderPlaceholder}
                className="w-24 px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-[10px] text-slate-200 focus:outline-none focus:border-rose-500 shrink-0"
              />
            </div>
            <textarea
              rows={2}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder={t.noteContentPlaceholder}
              className="w-full p-2 rounded-xl bg-slate-950/80 border border-slate-700/70 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-rose-500/60 resize-none"
            />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleExportNotes}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
                  title={t.noteExportJson}
                  aria-label={t.noteExportJson}
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                <label
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
                  title={t.noteImportJson}
                  aria-label={t.noteImportJson}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <input type="file" accept="application/json,.json" onChange={handleImportNotesFile} className="hidden" />
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                {editingNoteId && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition"
                  >
                    {t.btnCancel}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!noteContent.trim()}
                  className="px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-40 text-white text-xs font-semibold transition"
                >
                  {editingNoteId ? t.noteSaveEdit : t.noteSave}
                </button>
              </div>
            </div>
          </form>

          {/* Folder pills */}
          <div className="px-3 py-2 flex gap-1 overflow-x-auto border-b border-slate-800/60">
            {noteFolders.map((f) => (
              <button
                key={f.key}
                onClick={() => setNoteFilterFolder(f.key)}
                className={`px-2 py-0.5 rounded-full text-[10px] shrink-0 border transition ${
                  noteFilterFolder === f.key
                    ? 'bg-rose-500/25 text-rose-200 border-rose-500/40'
                    : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {/* Saved Notes List */}
          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {visibleNotes.length === 0 ? (
              <div className="text-center py-10 text-xs text-slate-500 whitespace-pre-line">{t.noteEmpty}</div>
            ) : (
              visibleNotes.map((n) => (
                <div
                  key={n.id}
                  className={`p-2.5 rounded-xl bg-slate-900/70 border space-y-1.5 transition ${
                    editingNoteId === n.id ? 'border-rose-500/60' : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => n.structureId !== 'general' && onJumpToStructureId(n.structureId)}
                      className="text-xs font-bold text-rose-300 hover:underline truncate text-left flex items-center gap-1"
                    >
                      {n.bookmarked && <Bookmark className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />}
                      {n.structureName}
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                        {n.folder}
                      </span>
                      <button
                        onClick={() => handleStartEditNote(n)}
                        title={t.btnEdit}
                        aria-label={t.btnEdit}
                        className="p-1 text-slate-400 hover:text-sky-300 transition"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => {
                          if (editingNoteId === n.id) handleCancelEdit();
                          onDeleteNote(n.id);
                        }}
                        title={t.btnDelete}
                        aria-label={t.btnDelete}
                        className="p-1 text-slate-400 hover:text-rose-400 transition"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  {n.content && <p className="text-[11px] text-slate-300 whitespace-pre-wrap">{n.content}</p>}
                  <div className="text-[10px] text-slate-400">
                    {new Date(n.updatedAt).toLocaleString(LOCALE_MAP[lang])}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </aside>
  );
});
