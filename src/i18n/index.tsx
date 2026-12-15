import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { zh } from './dictionary';

export type Language = 'en' | 'zh';

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  tx: (text: string, vars?: Record<string, string | number>) => string;
}

const STORAGE_KEY = 'quantlab-language';
let currentLanguage: Language = 'zh';

export function translate(text: string, vars?: Record<string, string | number>): string {
  const hasChinese = /[\u4e00-\u9fa5]/.test(text);
  const result = currentLanguage === 'zh'
    ? (hasChinese ? text : (zh[text] ?? text))
    : (hasChinese ? (zh[text] ?? text) : text);
  if (!vars) return result;
  return result.replace(/\{(\w+)\}/g, (match, key: string) => String(vars[key] ?? match));
}

const I18nContext = createContext<I18nContextValue>({
  lang: currentLanguage,
  setLang: () => undefined,
  tx: translate,
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    return stored === 'en' || stored === 'zh' ? stored : 'zh';
  });

  currentLanguage = lang;

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    localStorage.setItem(STORAGE_KEY, lang);
  }, [lang]);

  const setLang = useCallback((next: Language) => setLangState(next), []);
  const value = useMemo<I18nContextValue>(() => ({ lang, setLang, tx: translate }), [lang, setLang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

export function useTx() {
  return useI18n().tx;
}
