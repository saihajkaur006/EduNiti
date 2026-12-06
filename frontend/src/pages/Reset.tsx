import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api } from '../api'
import { Icon, useTitle } from '../components/ui'
import { useLang } from '../i18n'
import { useStore } from '../store'

const EMAIL = /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/

/** The same two-column layout as log in and sign up. */
function Shell({ title, lede, children }: { title: string; lede: string; children: ReactNode }) {
  const { t } = useLang()
  return (
    <div className="pg-auth">
      <section className="auth">
        <div className="auth-art" aria-hidden="true">
          <img src="/hero.jpg" alt="" />
          <div className="auth-art-copy">
            <p className="eyebrow">{t('Your EduNiti account', 'आपका EduNiti खाता')}</p>
            <p className="auth-big">{t('Back on your road in a minute.', 'एक मिनट में फिर अपने रास्ते पर।')}</p>
            <ul className="auth-perks">
              <li><Icon name="lock" />{t('The link works once, for 30 minutes', 'लिंक सिर्फ़ एक बार, 30 मिनट तक काम करता है')}</li>
              <li><Icon name="check" />{t('Every other device is signed out', 'बाक़ी सभी डिवाइस से साइन आउट हो जाता है')}</li>
            </ul>
          </div>
        </div>
        <div className="auth-panel">
          <div className="auth-card glass">
            <img src="/logo.svg" alt="" width="44" height="44" className="auth-logo" />
            <h1 id="auth-title">{title}</h1>
            <p className="lede">{lede}</p>
            {children}
          </div>
        </div>
      </section>
    </div>
  )
}

/** Step 1: ask for the email. The answer is the same whether or not it has an account. */
export function ForgotPassword() {
  const { lang, t } = useLang()
  useTitle(t('Forgot password', 'पासवर्ड भूल गए'))
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [problem, setProblem] = useState('')
  const [sent, setSent] = useState(false)
  const [sending, setSending] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus() }, [])

  async function submit(e: FormEvent) {
    e.preventDefault()
    setProblem('')
    if (!EMAIL.test(email.trim())) { setError(t('Enter an email address like name@example.com.', 'name@example.com जैसा ईमेल पता लिखें।')); input.current?.focus(); return }
    setError('')
    setSending(true)
    try { await api.forgot(email.trim(), lang); setSent(true) } catch (err) { setProblem((err as Error).message) } finally { setSending(false) }
  }

  return (
    <Shell title={t('Forgot your password?', 'पासवर्ड भूल गए?')}
      lede={t("Enter the email you signed up with and we'll send you a link to choose a new password.", 'वह ईमेल लिखें जिससे आपने साइन अप किया था, हम नया पासवर्ड चुनने का लिंक भेजेंगे।')}>
      {sent
        ? <div role="status" className="note box">
            <p><b>{t('Check your email.', 'अपना ईमेल देखें।')}</b> {t(`If an account uses ${email.trim()}, a link is on its way. It works once, for 30 minutes. Check the spam folder too.`, `अगर ${email.trim()} से कोई खाता है, तो लिंक भेज दिया गया है। यह एक बार, 30 मिनट तक काम करेगा। स्पैम फ़ोल्डर भी देखें।`)}</p>
            <p style={{ marginTop: 10 }}><button type="button" className="link-btn" style={{ color: 'var(--orange-hi)' }} onClick={() => setSent(false)}>{t('Use a different email', 'दूसरा ईमेल इस्तेमाल करें')}</button></p>
          </div>
        : <form noValidate onSubmit={submit} aria-labelledby="auth-title" style={{ display: 'grid', gap: 16 }}>
            <div className={`auth-field ${error ? 'bad' : ''}`}>
              <label htmlFor="forgot-email">{t('Email', 'ईमेल')}</label>
              <input ref={input} id="forgot-email" className="input" type="email" autoComplete="email" inputMode="email" maxLength={254}
                value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error} aria-describedby={error ? 'forgot-email-err' : undefined} />
              {error && <p className="auth-err" id="forgot-email-err">{error}</p>}
            </div>
            {problem && <p role="alert" className="alert">{problem}</p>}
            <button type="submit" className="btn auth-submit" disabled={sending}>{sending ? t('Sending…', 'भेजा जा रहा है…') : t('Send me a link', 'मुझे लिंक भेजें')}</button>
          </form>}
      <p className="auth-switch" style={{ marginTop: 18 }}>{t('Remembered it?', 'याद आ गया?')} <Link to="/login">{t('Log in', 'लॉग इन')}</Link></p>
    </Shell>
  )
}

/** Step 2: the emailed link opens /reset#token=…; the token stays out of server logs. */
export function ResetPassword() {
  const { t } = useLang()
  useTitle(t('Choose a new password', 'नया पासवर्ड चुनें'))
  const { signedIn } = useStore()
  const navigate = useNavigate()
  // Read the token once, then remove it from the address bar so it is not bookmarked or shared.
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token') ?? '')
  useEffect(() => { if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname) }, [])
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [problem, setProblem] = useState('')
  const [sending, setSending] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setProblem('')
    if (password.length < 8) { setError(t('Use at least 8 characters.', 'कम से कम 8 अक्षर रखें।')); document.getElementById('reset-password')?.focus(); return }
    setError('')
    setSending(true)
    try {
      signedIn(await api.resetPassword(token, password))
      navigate('/account', { replace: true, state: { notice: 'password' } })
    } catch (err) { setProblem((err as Error).message); setSending(false) }
  }

  if (!token) {
    return (
      <Shell title={t('This link is not complete', 'यह लिंक पूरा नहीं है')} lede={t('Open the link from the email again, or ask for a new one.', 'ईमेल वाला लिंक फिर से खोलें, या नया लिंक माँगें।')}>
        <Link className="btn auth-submit" to="/forgot">{t('Send me a new link', 'मुझे नया लिंक भेजें')}</Link>
      </Shell>
    )
  }
  return (
    <Shell title={t('Choose a new password', 'नया पासवर्ड चुनें')} lede={t('After this, every other device is signed out and you are signed in here.', 'इसके बाद बाक़ी सभी डिवाइस से साइन आउट हो जाएगा और आप यहाँ साइन इन होंगे।')}>
      <form noValidate onSubmit={submit} aria-labelledby="auth-title" style={{ display: 'grid', gap: 16 }}>
        <div className={`auth-field ${error ? 'bad' : ''}`}>
          <label htmlFor="reset-password">{t('New password', 'नया पासवर्ड')}</label>
          <div className="pw">
            <input id="reset-password" className="input" type={show ? 'text' : 'password'} autoComplete="new-password" maxLength={128} autoFocus
              value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!error} aria-describedby={error ? 'reset-err' : 'reset-hint'} />
            <button type="button" className="pw-toggle" aria-pressed={show} onClick={() => setShow(!show)}>{show ? t('Hide', 'छिपाएँ') : t('Show', 'दिखाएँ')}<span className="sr">{t(' password', ' पासवर्ड')}</span></button>
          </div>
          {error ? <p className="auth-err" id="reset-err">{error}</p> : <p className="auth-hint" id="reset-hint">{t('At least 8 characters. A short sentence is easy to remember and hard to guess.', 'कम से कम 8 अक्षर। एक छोटा वाक्य याद रखना आसान और अंदाज़ा लगाना मुश्किल होता है।')}</p>}
        </div>
        {problem && <p role="alert" className="alert">{problem}{problem.includes('expired') && <> <Link to="/forgot">{t('Ask for a new link', 'नया लिंक माँगें')}</Link></>}</p>}
        <button type="submit" className="btn auth-submit" disabled={sending}>{sending ? t('Saving…', 'सेव हो रहा है…') : t('Save new password', 'नया पासवर्ड सेव करें')}</button>
      </form>
    </Shell>
  )
}
