import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { api, type User } from '../api'
import { Icon, useTitle } from '../components/ui'
import GoogleButton from '../components/GoogleButton'
import { useLang } from '../i18n'
import { useStore } from '../store'

const EMAIL = /^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/

/** Sign up and log in share one page. The server sets an HttpOnly cookie; nothing secret is kept in the browser. */
export default function Auth({ mode }: { mode: 'login' | 'signup' }) {
  const signup = mode === 'signup'
  const { t } = useLang()
  useTitle(signup ? t('Create your account', 'अपना खाता बनाएँ') : t('Log in', 'लॉग इन'))
  const { user, quiz, signedIn } = useStore()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [problem, setProblem] = useState('')
  const [sending, setSending] = useState(false)
  const first = useRef<HTMLInputElement>(null)

  useEffect(() => { first.current?.focus() }, [mode])
  useEffect(() => { setErrors({}); setProblem('') }, [mode])
  // Already signed in: go straight on.
  useEffect(() => { if (user && !sending) navigate(from ?? '/account', { replace: true }) }, [user])

  const afterGoogle = (u: User) => {
    signedIn(u)
    navigate(from ?? (quiz ? '/assessment?view=result' : '/account'), { replace: true })
  }

  function check(): Record<string, string> {
    const e: Record<string, string> = {}
    if (signup && !name.trim()) e.name = t('Enter your name.', 'अपना नाम लिखें।')
    if (!EMAIL.test(email.trim())) e.email = t('Enter an email address like name@example.com.', 'name@example.com जैसा ईमेल पता लिखें।')
    if (signup && password.length < 8) e.password = t('Use at least 8 characters.', 'कम से कम 8 अक्षर रखें।')
    if (!signup && !password) e.password = t('Enter your password.', 'अपना पासवर्ड लिखें।')
    return e
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault()
    setProblem('')
    const e = check()
    setErrors(e)
    if (Object.keys(e).length) {
      document.getElementById(`auth-${Object.keys(e)[0]}`)?.focus()
      return
    }
    setSending(true)
    try {
      const u = signup
        ? await api.signup({ name: name.trim(), email: email.trim(), password })
        : await api.login({ email: email.trim(), password })
      signedIn(u)
      navigate(from ?? (signup && quiz ? '/assessment?view=result' : '/account'), { replace: true })
    } catch (err) {
      setProblem((err as Error).message)
      setSending(false)
    }
  }

  const field = (id: string, label: string, input: ReactNode, hint?: string) => (
    <div className={`auth-field ${errors[id] ? 'bad' : ''}`}>
      <label htmlFor={`auth-${id}`}>{label}</label>
      {input}
      {errors[id] ? <p className="auth-err" id={`auth-${id}-err`}>{errors[id]}</p> : hint ? <p className="auth-hint" id={`auth-${id}-hint`}>{hint}</p> : null}
    </div>
  )
  const describe = (id: string) => (errors[id] ? `auth-${id}-err` : `auth-${id}-hint`)

  return (
    <div className="pg-auth">
      <section className="auth">
        <div className="auth-art" aria-hidden="true">
          <img src="/hero.jpg" alt="" />
          <div className="auth-art-copy">
            <p className="eyebrow">{t('Your EduNiti account', 'आपका EduNiti खाता')}</p>
            <p className="auth-big">{signup ? t('Keep your road in one place.', 'अपना रास्ता एक जगह रखें।') : t('Welcome back. Pick up where you left off.', 'फिर से स्वागत है। जहाँ छोड़ा था, वहीं से शुरू करें।')}</p>
            <ul className="auth-perks">
              <li><Icon name="target" />{t('Your assessment results, on any device', 'आपके आकलन के नतीजे, किसी भी डिवाइस पर')}</li>
              <li><Icon name="compass" />{t('Saved advice and colleges, ready when you return', 'सेव की गई सलाह और कॉलेज, लौटने पर तैयार')}</li>
              <li><Icon name="lock" />{t('Private: we never ask for your category, income or phone', 'निजी: हम आपका वर्ग, आय या फ़ोन कभी नहीं पूछते')}</li>
            </ul>
          </div>
        </div>

        <div className="auth-panel">
          <form className="auth-card glass" noValidate onSubmit={submit} aria-labelledby="auth-title">
            <img src="/logo.svg" alt="" width="44" height="44" className="auth-logo" />
            <h1 id="auth-title">{signup ? t('Create your account', 'अपना खाता बनाएँ') : t('Log in', 'लॉग इन')}</h1>
            <p className="lede">{signup ? t('Free, and it takes a minute.', 'मुफ़्त, और एक मिनट लगता है।') : t('Use the email and password you signed up with.', 'वही ईमेल और पासवर्ड इस्तेमाल करें जिनसे आपने साइन अप किया था।')}</p>
            <GoogleButton signup={signup} onSignedIn={afterGoogle} />

            {signup && field('name', t('Your name', 'आपका नाम'),
              <input ref={first} id="auth-name" className="input" autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)}
                aria-invalid={!!errors.name} aria-describedby={errors.name ? 'auth-name-err' : undefined} />)}
            {field('email', t('Email', 'ईमेल'),
              <input ref={signup ? undefined : first} id="auth-email" className="input" type="email" autoComplete="email" inputMode="email" maxLength={254}
                value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email} aria-describedby={errors.email ? 'auth-email-err' : undefined} />)}
            {field('password', t('Password', 'पासवर्ड'),
              <div className="pw">
                <input id="auth-password" className="input" type={show ? 'text' : 'password'} autoComplete={signup ? 'new-password' : 'current-password'} maxLength={128}
                  value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!errors.password} aria-describedby={describe('password')} />
                <button type="button" className="pw-toggle" aria-pressed={show} onClick={() => setShow(!show)}>{show ? t('Hide', 'छिपाएँ') : t('Show', 'दिखाएँ')}<span className="sr">{t(' password', ' पासवर्ड')}</span></button>
              </div>, signup ? t('At least 8 characters. A short sentence is easy to remember and hard to guess.', 'कम से कम 8 अक्षर। एक छोटा वाक्य याद रखना आसान और अंदाज़ा लगाना मुश्किल होता है।') : undefined)}

            {!signup && <p className="auth-forgot"><Link to="/forgot">{t('Forgot your password?', 'पासवर्ड भूल गए?')}</Link></p>}
            {problem && <p role="alert" className="alert">{problem}{problem.includes('already exists') && <> <Link to="/login" state={{ from }}>{t('Log in', 'लॉग इन')}</Link></>}</p>}
            <button type="submit" className="btn auth-submit" disabled={sending}>{sending ? (signup ? t('Creating your account…', 'आपका खाता बन रहा है…') : t('Logging in…', 'लॉग इन हो रहा है…')) : (signup ? t('Create account', 'खाता बनाएँ') : t('Log in', 'लॉग इन'))}</button>

            <p className="auth-switch">
              {signup
                ? <>{t('Already have an account?', 'पहले से खाता है?')} <Link to="/login" state={{ from }}>{t('Log in', 'लॉग इन')}</Link></>
                : <>{t('New to EduNiti?', 'EduNiti पर नए हैं?')} <Link to="/signup" state={{ from }}>{t('Create an account', 'खाता बनाएँ')}</Link></>}
            </p>
            <p className="note auth-small">{t('You can use EduNiti without an account. Signing in only saves your results.', 'आप बिना खाते के भी EduNiti इस्तेमाल कर सकते हैं। साइन इन सिर्फ़ आपके नतीजे सेव करता है।')}</p>
          </form>
        </div>
      </section>
    </div>
  )
}
