import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { guideFor } from './guide'

/* English / Hindi. Each piece of text is written in both languages where it is used:
   t('Get my advice', 'मेरी सलाह पाएँ'). Official data (college, scheme and exam names) stays as published. */

export type Lang = 'en' | 'hi'
type T = (en: string, hi: string) => string

interface LangState { lang: Lang; setLang: (l: Lang) => void; t: T }

const KEY = 'eduniti.lang'
const read = (): Lang => {
  try { return localStorage.getItem(KEY) === 'hi' ? 'hi' : 'en' } catch { return 'en' }
}

const Ctx = createContext<LangState>({ lang: 'en', setLang: () => {}, t: (en) => en })

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(read)
  useEffect(() => {
    document.documentElement.lang = lang // screen readers pronounce the right language
  }, [lang])
  const setLang = (l: Lang) => {
    setLangState(l)
    try { localStorage.setItem(KEY, l) } catch { /* storage blocked: the choice lasts this visit */ }
  }
  const t: T = (en, hi) => (lang === 'hi' ? hi : en)
  return <Ctx.Provider value={{ lang, setLang, t }}>{children}</Ctx.Provider>
}

export const useLang = () => useContext(Ctx)

/** The navbar switch: shows the other language, written in that language. */
export function LangToggle() {
  const { lang, setLang } = useLang()
  const next: Lang = lang === 'en' ? 'hi' : 'en'
  return (
    <button type="button" className="lang-toggle" onClick={() => setLang(next)}
      aria-label={next === 'hi' ? 'हिन्दी में देखें (switch to Hindi)' : 'Switch to English (अंग्रेज़ी में देखें)'}>
      <span lang={next}>{next === 'hi' ? 'हिन्दी' : 'English'}</span>
    </button>
  )
}

/** Interest types, streams, subjects and career names in the chosen language. */
export function useGuide() {
  const { lang } = useLang()
  return guideFor(lang)
}
