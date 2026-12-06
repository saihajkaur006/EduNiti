import { useEffect, useRef, useState } from 'react'
import { api, type User } from '../api'
import { useLang } from '../i18n'

/* "Continue with Google", drawn by Google's own script (Google Identity Services).
   Shown only when the server has a Google client ID. Google gives the page an ID token, which the
   server checks with Google before signing the student in. */

interface Gsi {
  accounts: { id: {
    initialize: (o: { client_id: string; callback: (r: { credential: string }) => void; ux_mode?: string }) => void
    renderButton: (el: HTMLElement, o: Record<string, unknown>) => void
  } }
}
declare global { interface Window { google?: Gsi } }

const SCRIPT = 'https://accounts.google.com/gsi/client'
let configOnce: Promise<string | null> | null = null
let scriptOnce: Promise<void> | null = null

export const forgetGoogle = () => { configOnce = null; scriptOnce = null } // for tests
const clientId = () => (configOnce ??= api.authConfig().then((c) => c.google_client_id).catch(() => { configOnce = null; return null }))
const loadScript = () => (scriptOnce ??= window.google ? Promise.resolve() : new Promise<void>((resolve, reject) => {
  const s = document.createElement('script')
  s.src = SCRIPT
  s.async = true
  s.onload = () => resolve()
  s.onerror = () => { scriptOnce = null; reject(new Error('Google sign-in could not load.')) }
  document.head.appendChild(s)
}))

export default function GoogleButton({ signup, onSignedIn }: { signup: boolean; onSignedIn: (u: User) => void }) {
  const { lang, t } = useLang()
  const box = useRef<HTMLDivElement>(null)
  const [id, setId] = useState<string | null>(null)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const done = useRef(onSignedIn)
  done.current = onSignedIn

  useEffect(() => { let live = true; void clientId().then((c) => { if (live) setId(c) }); return () => { live = false } }, [])

  useEffect(() => {
    if (!id || !box.current) return
    let live = true
    loadScript().then(() => {
      if (!live || !box.current || !window.google) return
      window.google.accounts.id.initialize({
        client_id: id,
        callback: async ({ credential }) => {
          setProblem('')
          setBusy(true)
          try { done.current(await api.google(credential)) } catch (e) { setProblem((e as Error).message); setBusy(false) }
        },
      })
      box.current.innerHTML = ''
      window.google.accounts.id.renderButton(box.current, {
        theme: 'filled_black', size: 'large', shape: 'pill', width: 320,
        text: signup ? 'signup_with' : 'continue_with', locale: lang,
      })
    }).catch((e: Error) => { if (live) setProblem(e.message) })
    return () => { live = false }
  }, [id, signup, lang])

  if (!id) return null
  return (
    <div className="google-signin">
      <div ref={box} className="google-btn" aria-busy={busy} />
      {problem && <p role="alert" className="alert">{problem}</p>}
      <p className="or" aria-hidden="true"><span>{t('or with email', 'या ईमेल से')}</span></p>
    </div>
  )
}
