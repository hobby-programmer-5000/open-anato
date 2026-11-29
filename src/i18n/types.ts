export type Lang = 'ko' | 'en' | 'ja' | 'zh' | 'es';

export type LocalizedText = Record<Lang, string>;

export interface LangOption {
  code: Lang;
  shortLabel: string;
  nativeName: string;
  standardRef: string;
}

export const LANG_OPTIONS: LangOption[] = [
  { code: 'ko', shortLabel: 'KO', nativeName: '한국어', standardRef: '대한해부학회 6판' },
  { code: 'en', shortLabel: 'EN', nativeName: 'English', standardRef: 'TA2 / Gray’s' },
  { code: 'ja', shortLabel: 'JA', nativeName: '日本語', standardRef: '日本解剖学会 13版' },
  { code: 'zh', shortLabel: 'ZH', nativeName: '中文(简体)', standardRef: '人体解剖学名词' },
  { code: 'es', shortLabel: 'ES', nativeName: 'Español', standardRef: 'TA / SAE' },
];

export const LANG_STORAGE_KEY = 'open-anato-lang-v1';

export function loadInitialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY) as Lang | null;
    if (saved && ['ko', 'en', 'ja', 'zh', 'es'].includes(saved)) return saved;
  } catch {
    // ignore
  }
  return 'ko';
}
