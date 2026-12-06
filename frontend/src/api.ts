// Types mirror backend/app/schemas.py. Every call to the backend goes through request().

export type Stream = 'science' | 'commerce' | 'arts' | 'vocational'
export type Language = 'en' | 'hi'
export type Scores = Record<string, number>

export interface State { code: string; name: string; districts: string[] }
export interface Quiz {
  instructions: string
  scale: Record<string, string>
  questions: { id: string; text: string }[]
}
export interface QuizResult {
  scores: Scores
  top_code: string
  suggested_streams: string[]
  answered: number
  top_types: { code: string; name: string; description: string; score: number }[]
}
export interface Program {
  name: string; level: string; stream: string
  duration_years: number | null; approx_annual_fee_inr: number | null
  estimated?: boolean
  fee_source_url?: string | null // the official fee document, when the fee is known
  fee_note?: string | null // "official" or "iit_rate", plus ";income_waiver"
}
export interface Source { title: string; url: string | null; last_checked: string | null }
export interface College {
  id: string; name: string; state_code: string; district: string | null; kind: string; ownership: string
  admits?: 'all' | 'women' | 'men'
  website: string | null; programs: Program[]; source: Source | null; is_sample: boolean
  rankings?: { source: string; year: number; category: string; label: string }[]
  match: { score: number; reasons: string[] } | null
}
export interface Scholarship {
  id: string; name: string; provider: string; levels: string[]; categories: string[]; genders: string[]
  max_family_income_inr: number | null; eligibility_note: string | null; benefit: string | null
  application_window: string | null; official_url: string | null; is_sample: boolean
}
export interface Exam { id: string; name: string; conducting_body: string; official_url: string | null; is_sample: boolean }
export interface Career {
  career_id: string; name: string; riasec: string; match_score: number; fit_reason: string
  roadmap: { title: string; detail: string }[]; exam_ids: string[]; starter_roles: string[]
}
export interface CareerPath {
  id: string; name: string; riasec: string; streams: string[]; exam_ids: string[]; description: string | null
}
export interface Profile {
  class_level: '10' | '12'; state: string; district?: string; interests: string[]
  riasec?: Scores; aptitude?: Scores; current_stream?: Stream; preferred_stream?: Stream
  marks: Record<string, number>; language: Language
  category?: string; gender?: string; family_income_inr?: number; max_annual_fee_inr?: number
}
export interface Recommendation {
  mode: string; state_name: string; district: string | null; recommended_path: string; confidence: number
  rationale: string[]; careers: Career[]; colleges: College[]; scholarships: Scholarship[]; exams: Exam[]
  next_steps_2_weeks: string[]; next_steps_3_months: string[]; disclaimers: string[]
  meta: { provider: string; model: string; cached: boolean }
}
export interface User {
  name: string; email: string; created_at: string; quiz_result: QuizResult | null
  has_password?: boolean // false for accounts made with Google that have not set a password
  google?: boolean
}
export interface SavedItem {
  id: number; kind: 'college' | 'advice' | 'stream'; ref: string; title: string
  data: Record<string, unknown> | null; college: College | null; created_at: string
}
export interface ChatTurn { role: 'user' | 'assistant'; content: string }
export interface ChatReply {
  answer: string
  sources: { id: string; kind: string; title: string; url: string | null }[]
  follow_up_questions: string[]
  disclaimers: string[]
  meta: { search: string }
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

const BASE = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '')

/** Turns FastAPI's error body into one readable sentence. */
export function errorMessage(status: number, body: unknown): string {
  const detail = (body as { detail?: unknown } | null)?.detail
  if (status === 503) return 'The AI service is busy or unavailable right now. Please try again in a minute.'
  if (Array.isArray(detail)) {
    return detail
      .map((d: { loc?: (string | number)[]; msg?: string }) => `${String(d.loc?.at(-1) ?? 'input')}: ${d.msg ?? 'not valid'}`)
      .join('. ')
  }
  if (typeof detail === 'string') return detail
  if (status >= 500) return 'The server had a problem. Is the backend running?'
  return `Something went wrong (error ${status}).`
}

async function request<T>(path: string, init: RequestInit = {}, timeoutMs = 20_000): Promise<T> {
  const timer = AbortSignal.timeout(timeoutMs)
  const signal = init.signal ? AbortSignal.any([init.signal, timer]) : timer
  let res: Response
  try {
    // credentials: the sign-in cookie must travel with requests, also when the API is on another address.
    res = await fetch(BASE + path, { credentials: 'include', ...init, signal })
  } catch (e) {
    if (init.signal?.aborted) throw e
    throw new ApiError(
      timer.aborted
        ? 'This took too long. Please try again.'
        : 'Could not reach the server. Check your connection and that the backend is running.',
      0,
    )
  }
  if (res.status === 204) return null as T
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(errorMessage(res.status, body), res.status)
  return body as T
}

function query(params: Record<string, string | undefined>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v) q.set(k, v)
  const s = q.toString()
  return s ? `?${s}` : ''
}

function post<T>(path: string, body: unknown, timeoutMs?: number): Promise<T> {
  return request<T>(
    path,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
    timeoutMs,
  )
}

const AI_TIMEOUT = 150_000 // a backup AI model can take over 30 seconds

let statesOnce: Promise<State[]> | null = null
export const forgetStates = () => { statesOnce = null } // for tests

export const api = {
  // Every page needs the list of states, so it is fetched once and shared. The request is
  // not tied to one page's signal: leaving that page must not cancel it for the next one.
  states: () => (statesOnce ??= request<State[]>('/states').catch((e) => { statesOnce = null; throw e })),
  quiz: (signal?: AbortSignal, lang: 'en' | 'hi' = 'en') => request<Quiz>(lang === 'hi' ? '/quiz?lang=hi' : '/quiz', { signal }),
  scoreQuiz: (answers: Record<string, number>) => post<QuizResult>('/quiz/score', { answers }),
  careers: (signal?: AbortSignal) => request<CareerPath[]>('/careers', { signal }),
  exams: (signal?: AbortSignal) => request<Exam[]>('/exams', { signal }),
  recommend: (profile: Profile) => post<Recommendation>('/recommend', profile, AI_TIMEOUT),
  colleges: (
    p: { state?: string; district?: string; stream?: string; level?: string; q?: string },
    signal?: AbortSignal,
  ) => request<College[]>('/colleges' + query(p), { signal }),
  // POST, not GET: category, gender and income must not end up in a web address, because
  // addresses are kept in browser history and server logs.
  matchScholarships: (
    body: { state?: string; level?: string; category?: string; gender?: string; family_income_inr?: number },
    signal?: AbortSignal,
  ) =>
    request<Scholarship[]>('/scholarships/match', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
    }),
  chat: (body: { question: string; state?: string; language: Language; history: ChatTurn[] }) =>
    post<ChatReply>('/chat', body, AI_TIMEOUT),
  // Accounts. The server keeps the sign-in in an HttpOnly cookie that this code cannot read.
  signup: (body: { name: string; email: string; password: string }) => post<User>('/auth/signup', body),
  login: (body: { email: string; password: string }) => post<User>('/auth/login', body),
  logout: () => post<null>('/auth/logout', {}),
  authConfig: () => request<{ google_client_id: string | null }>('/auth/config'),
  google: (credential: string) => post<User>('/auth/google', { credential }),
  forgot: (email: string, lang: 'en' | 'hi') => post<{ detail: string }>('/auth/forgot', { email, lang }),
  resetPassword: (token: string, password: string) => post<User>('/auth/reset', { token, password }),
  changePassword: (current_password: string, new_password: string) =>
    request<null>('/me/password', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current_password, new_password }) }),
  me: (signal?: AbortSignal) => request<User>('/auth/me', { signal, cache: 'no-store' }),
  saveQuiz: (result: QuizResult) => request<User>('/me/quiz', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(result) }),
  deleteAccount: () => request<null>('/me', { method: 'DELETE' }),
  saved: (signal?: AbortSignal) => request<SavedItem[]>('/me/saved', { signal, cache: 'no-store' }),
  saveCollege: (id: string) => request<SavedItem>(`/me/saved/colleges/${encodeURIComponent(id)}`, { method: 'PUT' }),
  unsaveCollege: (id: string) => request<null>(`/me/saved/colleges/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  saveAdvice: (r: Recommendation) => post<SavedItem>('/me/saved/advice', r),
  saveStream: (r: unknown) => request<SavedItem>('/me/saved/stream', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(r) }),
  deleteSaved: (id: number) => request<null>(`/me/saved/${id}`, { method: 'DELETE' }),
}

/** Only real web links become clickable (blocks things like "javascript:"). */
export function safeUrl(url: string | null | undefined): string | null {
  try {
    const u = new URL(url ?? '')
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null
  } catch {
    return null
  }
}

export const rupees = (n: number) => '₹' + n.toLocaleString('en-IN')

export function nice(s: string): string {
  const t = s.replace(/_/g, ' ')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
