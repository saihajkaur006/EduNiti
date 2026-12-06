import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, type QuizResult, type Recommendation, type User } from './api'

// Quiz answers and scores stay in this browser, so a refresh does not lose them. When a student is
// signed in, the quiz result is also saved to their account so it follows them to other devices.
// The profile and the recommendation are kept in memory only: they can include or reveal private
// details (category, income), which must not be left behind on a shared computer.

function read<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null
  } catch {
    return null
  }
}

function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage can be blocked; the app still works without it.
  }
}

/** Answers to an assessment that is not finished yet, so a student can carry on later. */
export const draft = {
  load: <T = Record<string, unknown>>(key = 'eduniti.profileDraft') => read<T>(key) ?? ({} as T),
  save: (value: unknown, key = 'eduniti.profileDraft') => write(key, value),
}

/** What the student told us about themselves in the Interest Profile (no private details). */
export interface QuizProfile { name: string; stage?: string; subjects: string[]; setting?: string; at: number }
export const quizProfile = {
  load: () => read<QuizProfile>('eduniti.quizProfile'),
  save: (p: QuizProfile | null) => write('eduniti.quizProfile', p),
}

interface Store {
  quiz: QuizResult | null
  setQuiz: (q: QuizResult | null) => void
  result: Recommendation | null
  setResult: (r: Recommendation | null) => void
  /** undefined while checking the sign-in, null when signed out. */
  user: User | null | undefined
  signedIn: (u: User) => void
  signOut: () => Promise<void>
  forgetAccount: () => void
  /** Ids of the colleges the signed-in student saved. */
  savedColleges: Set<string>
  toggleCollege: (id: string) => Promise<void>
  /** Goes up when the sign-in moved something from this browser to the account, so lists reload. */
  savedVersion: number
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [quiz, setQuizState] = useState<QuizResult | null>(() => read('eduniti.quiz'))
  const [result, setResult] = useState<Recommendation | null>(null)
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [savedColleges, setSavedColleges] = useState<Set<string>>(new Set())
  const [savedVersion, setSavedVersion] = useState(0)

  const keepQuiz = (q: QuizResult | null) => { setQuizState(q); write('eduniti.quiz', q) }

  /** After a sign-in: use the account's saved result, or save this browser's result to the account. */
  const signedIn = (u: User) => {
    setUser(u)
    api.saved().then((items) => {
      setSavedColleges(new Set(items.filter((i) => i.kind === 'college').map((i) => i.ref)))
      // A Stream Finder result taken before signing in moves to the account too, like the quiz.
      const stream = read<Record<string, unknown>>('eduniti.stream')
      if (stream?.pts && !items.some((i) => i.kind === 'stream')) api.saveStream(stream).then(() => setSavedVersion((v) => v + 1)).catch(() => { /* kept in the browser */ })
    }).catch(() => { /* favourites load again on the next visit */ })
    if (u.quiz_result) keepQuiz(u.quiz_result)
    else if (quiz) api.saveQuiz(quiz).then(setUser).catch(() => { /* kept in the browser; saved next time */ })
  }

  useEffect(() => {
    const ctl = new AbortController()
    api.me(ctl.signal)
      .then((u) => { if (!ctl.signal.aborted) signedIn(u) })
      .catch(() => { if (!ctl.signal.aborted) setUser(null) }) // not signed in, or the server is down
    return () => ctl.abort()
    // Checked once when the app opens.
  }, [])

  const setQuiz = (q: QuizResult | null) => {
    keepQuiz(q)
    if (q && user) api.saveQuiz(q).then(setUser).catch(() => { /* kept in the browser */ })
  }
  const forgetAccount = () => { setUser(null); keepQuiz(null); quizProfile.save(null); setResult(null); setSavedColleges(new Set()) }
  const toggleCollege = async (id: string) => {
    const saved = savedColleges.has(id)
    const next = new Set(savedColleges)
    if (saved) next.delete(id)
    else next.add(id)
    setSavedColleges(next) // show it at once; undo if the server says no
    try {
      if (saved) await api.unsaveCollege(id)
      else await api.saveCollege(id)
    } catch (e) {
      setSavedColleges(savedColleges)
      throw e
    }
  }
  const signOut = async () => {
    // Forget the account here even if the server can't be reached; its sign-in then simply expires.
    try { await api.logout() } catch { /* offline: nothing more to do */ } finally { forgetAccount() }
  }

  return <Ctx.Provider value={{ quiz, setQuiz, result, setResult, user, signedIn, signOut, forgetAccount, savedColleges, toggleCollege, savedVersion }}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore must be used inside StoreProvider')
  return s
}
