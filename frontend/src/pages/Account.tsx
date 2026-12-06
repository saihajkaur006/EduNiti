import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { api, type Recommendation, type SavedItem } from '../api'
import { Alert, CollegeCard, Icon, IconTile, Loading, PageHead, useTitle } from '../components/ui'
import { draft } from '../store'
import { type TypeCode } from '../guide'
import { useGuide, useLang } from '../i18n'
import { useStore } from '../store'

const when = (iso: string, hi = false) => new Date(iso).toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

/** Saved advice, favourite colleges and the Stream Finder result. */
function Saved() {
  const { setResult, savedColleges, savedVersion } = useStore()
  const { lang, t } = useLang()
  const hi = lang === 'hi'
  const navigate = useNavigate()
  const [items, setItems] = useState<SavedItem[] | null>(null)
  const [problem, setProblem] = useState('')
  const load = () => {
    setProblem('')
    api.saved().then(setItems).catch((e: Error) => setProblem(e.message))
  }
  useEffect(load, [savedVersion])
  if (problem) return <Alert onRetry={load}>{problem}</Alert>
  if (!items) return <Loading>{t('Loading what you saved…', 'आपकी सेव की गई चीज़ें लोड हो रही हैं…')}</Loading>
  const advice = items.filter((i) => i.kind === 'advice')
  const colleges = items.filter((i) => i.kind === 'college' && i.college && savedColleges.has(i.ref))
  const stream = items.find((i) => i.kind === 'stream')
  const remove = async (id: number) => {
    try { await api.deleteSaved(id); setItems(items.filter((i) => i.id !== id)) } catch (e) { setProblem((e as Error).message) }
  }
  return (
    <div className="saved">
      <section className="card">
        <h2>{t('Saved advice', 'सेव की गई सलाह')}</h2>
        {advice.length === 0
          ? <p className="note">{t('Nothing yet. After you get your advice, use “Save this advice” to keep it here.', 'अभी कुछ नहीं। सलाह मिलने के बाद उसे यहाँ रखने के लिए “यह सलाह सेव करें” दबाएँ।')}</p>
          : <ul className="list-reset saved-list">
              {advice.map((i) => (
                <li key={i.id}>
                  <span><b>{i.title}</b><small className="note">{t('Saved', 'सेव की गई')} {when(i.created_at, hi)}</small></span>
                  <span className="res-actions">
                    <button type="button" className="btn btn-soft" onClick={() => { setResult(i.data as unknown as Recommendation); navigate('/results') }}>{t('Open', 'खोलें')}</button>
                    <button type="button" className="link-btn" onClick={() => void remove(i.id)} aria-label={t(`Remove saved advice: ${i.title}`, `सेव की गई सलाह हटाएँ: ${i.title}`)}>{t('Remove', 'हटाएँ')}</button>
                  </span>
                </li>
              ))}
            </ul>}
      </section>
      <section className="card">
        <h2>{t('Stream Finder', 'स्ट्रीम फ़ाइंडर')}</h2>
        {stream
          ? <div className="saved-list"><span><b>{t('Your stream:', 'आपकी स्ट्रीम:')} {stream.title}</b><small className="note">{t('Saved', 'सेव की गई')} {when(stream.created_at, hi)}</small></span>
              <button type="button" className="btn btn-soft" onClick={() => { draft.save(stream.data, 'eduniti.stream'); navigate('/stream?view=result') }}>{t('See result', 'नतीजा देखें')}</button></div>
          : <p className="note">{hi ? <>साइन इन रहते हुए <Link className="link" to="/stream">स्ट्रीम फ़ाइंडर</Link> दें, आपका नतीजा यहाँ रहेगा।</> : <>Take the <Link className="link" to="/stream">Stream Finder</Link> while signed in and your result is kept here.</>}</p>}
      </section>
      <section>
        <h2 className="saved-h">{t('Saved colleges', 'सेव किए गए कॉलेज')}</h2>
        {colleges.length === 0
          ? <p className="note">{t('Tap ♡ Save on any college to keep it here.', 'किसी कॉलेज को यहाँ रखने के लिए उस पर ♡ सेव दबाएँ।')}</p>
          : <ul className="grid g2 list-reset">{colleges.map((i) => <CollegeCard key={i.id} c={i.college!} />)}</ul>}
      </section>
    </div>
  )
}

/** Change the password while signed in. Other devices are signed out; this one stays in. */
function ChangePassword() {
  const { t } = useLang()
  const { user, signedIn } = useStore()
  const first = user?.has_password === false // made with Google: no password yet
  const [open, setOpen] = useState(false)
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [problem, setProblem] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setProblem('')
    if (!first && !current) { setProblem(t('Enter your current password.', 'अपना मौजूदा पासवर्ड लिखें।')); return }
    if (next.length < 8) { setProblem(t('Use at least 8 characters for the new password.', 'नए पासवर्ड में कम से कम 8 अक्षर रखें।')); return }
    setBusy(true)
    try { await api.changePassword(current, next); if (first) signedIn(await api.me()); setDone(true); setOpen(false); setCurrent(''); setNext('') } catch (err) { setProblem((err as Error).message) } finally { setBusy(false) }
  }
  if (!open) return (
    <>
      {done && <p role="status" className="note" style={{ color: 'var(--teal)', marginTop: 12 }}>{t('Password saved. Other devices were signed out.', 'पासवर्ड सेव हो गया। बाक़ी डिवाइस से साइन आउट कर दिया गया।')}</p>}
      <button type="button" className="link-btn" style={{ color: 'var(--orange-hi)', marginTop: 12 }} onClick={() => { setOpen(true); setDone(false) }}>{first ? t('Set a password', 'पासवर्ड बनाएँ') : t('Change my password', 'मेरा पासवर्ड बदलें')}</button>
    </>
  )
  return (
    <form className="pw-change" noValidate onSubmit={submit} aria-label={t('Change my password', 'मेरा पासवर्ड बदलें')}>
      {first
        ? <p className="note">{t('You sign in with Google. A password lets you also log in with your email.', 'आप Google से साइन इन करते हैं। पासवर्ड से आप ईमेल से भी लॉग इन कर पाएँगे।')}</p>
        : <div className="auth-field"><label htmlFor="pw-current">{t('Current password', 'मौजूदा पासवर्ड')}</label>
            <input id="pw-current" className="input" type="password" autoComplete="current-password" maxLength={128} autoFocus value={current} onChange={(e) => setCurrent(e.target.value)} /></div>}
      <div className="auth-field"><label htmlFor="pw-new">{t('New password', 'नया पासवर्ड')}</label>
        <input id="pw-new" className="input" type="password" autoComplete="new-password" maxLength={128} value={next} onChange={(e) => setNext(e.target.value)} aria-describedby="pw-new-hint" />
        <p className="auth-hint" id="pw-new-hint">{t('At least 8 characters.', 'कम से कम 8 अक्षर।')}</p></div>
      {problem && <p role="alert" className="alert">{problem}</p>}
      <div className="res-actions">
        <button type="submit" className="btn" disabled={busy}>{busy ? t('Saving…', 'सेव हो रहा है…') : t('Save new password', 'नया पासवर्ड सेव करें')}</button>
        <button type="button" className="btn btn-soft" onClick={() => { setOpen(false); setProblem('') }}>{t('Cancel', 'रद्द करें')}</button>
      </div>
    </form>
  )
}

export default function Account() {
  const { lang, t } = useLang()
  const hi = lang === 'hi'
  const TYPES = useGuide().types
  useTitle(t('My account', 'मेरा खाता'))
  const { user, quiz, signOut, forgetAccount } = useStore()
  const resetDone = (useLocation().state as { notice?: string } | null)?.notice === 'password'
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  if (user === undefined) return <div className="wrap page-body" style={{ paddingTop: 150 }}><Loading>{t('Checking your sign-in…', 'आपका साइन इन जाँचा जा रहा है…')}</Loading></div>
  if (user === null) return <Navigate to="/login" replace state={{ from: '/account' }} />

  const remove = async () => {
    setBusy(true)
    setProblem('')
    try { await api.deleteAccount(); forgetAccount() } catch (e) { setProblem((e as Error).message); setBusy(false) }
  }
  const since = new Date(user.created_at).toLocaleDateString(hi ? 'hi-IN' : 'en-IN', { day: 'numeric', month: 'long', year: 'numeric' })

  return (
    <div className="pg-account">
      <PageHead eyebrow={t('My account', 'मेरा खाता')} title={<>{t('Hi,', 'नमस्ते,')} <span className="grad-text">{user.name.split(' ')[0]}</span></>}
        lede={t(`Signed in as ${user.email}. Member since ${since}.`, `${user.email} से साइन इन। ${since} से सदस्य।`)}
        art={[['user', 96, 90, 20, ''], ['lock', 62, 232, 124, 't'], ['star', 56, 24, 170, '']]} />
      <section className="light page-body">
        {resetDone && <div className="wrap" style={{ marginBottom: 20 }}><p role="status" className="note box">{t('Your new password is saved and you are signed in. Every other device was signed out.', 'आपका नया पासवर्ड सेव हो गया और आप साइन इन हैं। बाक़ी सभी डिवाइस से साइन आउट कर दिया गया।')}</p></div>}
        <div className="wrap acct">
          <div className="card acct-main">
            <h2>{t('Your Interest Profile', 'आपकी रुचि प्रोफ़ाइल')}</h2>
            {quiz
              ? <>
                  <div className="acct-code">{[...quiz.top_code].map((c) => <span key={c}><b>{c}</b><small>{TYPES[c as TypeCode]?.name}</small></span>)}</div>
                  <p className="note">{t("Saved to your account, so it's here on any device you sign in on.", 'आपके खाते में सेव है, इसलिए जिस भी डिवाइस पर साइन इन करें, यहाँ मिलेगी।')}</p>
                  <div className="res-actions"><Link className="btn" to="/assessment?view=result">{t('See my full result', 'मेरा पूरा नतीजा देखें')}</Link><Link className="btn btn-soft" to="/profile">{t('Get my advice', 'मेरी सलाह पाएँ')}</Link></div>
                </>
              : <>
                  <p className="lede" style={{ margin: '8px 0 18px' }}>{t("You haven't taken it yet. It takes about 7 minutes and ranks careers for you.", 'आपने अभी इसे नहीं दिया है। इसमें लगभग 7 मिनट लगते हैं और यह आपके लिए करियर क्रम में लगाती है।')}</p>
                  <Link className="btn" to="/assessment">{t('Start the Interest Profile', 'रुचि प्रोफ़ाइल शुरू करें')}</Link>
                </>}
          </div>
          <div className="acct-side">
            <Link className="card hover side-link" to="/advisor"><IconTile name="compass" soft /><span><b>{t('Explore careers', 'करियर देखें')}</b><small className="note">{t('Sorted by your fit', 'आपके मेल के क्रम में')}</small></span></Link>
            <Link className="card hover side-link" to="/scholarships"><IconTile name="award" soft /><span><b>{t('Scholarships', 'छात्रवृत्ति')}</b><small className="note">{t('Central schemes to check', 'देखने लायक़ केंद्र की योजनाएँ')}</small></span></Link>
            <div className="card">
              <h3 style={{ marginBottom: 6 }}>{t('Privacy', 'निजता')}</h3>
              <p className="note">{t('We store your name, email, a scrambled (hashed) password, your quiz and Stream Finder results, and the colleges and advice you choose to save. Never your category, income or advice form, though saved advice lists the scholarships that matched them.', 'हम आपका नाम, ईमेल, एक बदला हुआ (हैश किया) पासवर्ड, आपके क्विज़ और स्ट्रीम फ़ाइंडर के नतीजे, और आपके चुने हुए सेव किए कॉलेज और सलाह रखते हैं। आपका वर्ग, आय या सलाह फ़ॉर्म कभी नहीं, हालाँकि सेव की गई सलाह में उनसे मेल खाती छात्रवृत्तियाँ होती हैं।')}</p>
              <div className="res-actions" style={{ marginTop: 14 }}>
                <button type="button" className="btn btn-soft" onClick={() => void signOut()}><Icon name="arrow" />{t('Log out', 'लॉग आउट')}</button>
                {!confirming && <button type="button" className="link-btn danger" onClick={() => setConfirming(true)}>{t('Delete my account', 'मेरा खाता हटाएँ')}</button>}
              </div>
              <ChangePassword />
              {confirming && (
                <div className="confirm" role="group" aria-label={t('Confirm deleting your account', 'खाता हटाने की पुष्टि करें')}>
                  <p>{t("This deletes your account and everything saved in it for good. It can't be undone.", 'इससे आपका खाता और उसमें सेव की गई हर चीज़ हमेशा के लिए हट जाएगी। इसे वापस नहीं लाया जा सकता।')}</p>
                  {problem && <Alert>{problem}</Alert>}
                  <div className="res-actions">
                    <button type="button" className="btn danger-btn" disabled={busy} onClick={() => void remove()}>{busy ? t('Deleting…', 'हटाया जा रहा है…') : t('Yes, delete my account', 'हाँ, मेरा खाता हटाएँ')}</button>
                    <button type="button" className="btn btn-soft" onClick={() => setConfirming(false)}>{t('Keep my account', 'मेरा खाता रखें')}</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="wrap" style={{ marginTop: 28 }}><Saved /></div>
      </section>
    </div>
  )
}
