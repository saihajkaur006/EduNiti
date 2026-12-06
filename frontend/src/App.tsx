import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { StoreProvider, useStore } from './store'
import { LangProvider, LangToggle, useLang } from './i18n'
import { Icon, PageHead } from './components/ui'
import type { IconName } from './components/icons'
import ChatWidget from './components/ChatWidget'
import Home from './pages/Home'
import Stories from './pages/Stories'
import Advisor from './pages/Advisor'
import QnA from './pages/QnA'
import ProfilePage from './pages/Profile'
import Results from './pages/Results'
import Colleges from './pages/Colleges'
import Scholarships from './pages/Scholarships'
import Aptitude from './pages/Aptitude'
import Assessments from './pages/Assessments'
import Assessment from './pages/Assessment'
import StreamFinder from './pages/StreamFinder'
import Resources from './pages/Resources'
import { ForgotPassword, ResetPassword } from './pages/Reset'
import Auth from './pages/Auth'
import Account from './pages/Account'

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" className="wrap" style={{ padding: '150px 0 80px' }}>
        <h1 style={{ fontSize: '2rem' }}>This page stopped working <span lang="hi">/ यह पेज रुक गया</span></h1>
        <p className="lede" style={{ margin: '12px 0 20px' }}>Reload to try again. Your quiz answers are still saved in this browser. <span lang="hi">फिर से कोशिश करने के लिए पेज दोबारा खोलें।</span></p>
        <button type="button" className="btn" onClick={() => location.reload()}>Reload / दोबारा खोलें</button>
      </div>
    )
  }
}

export function Logo() {
  const { t } = useLang()
  return (
    <Link to="/" className="logo" aria-label={t('EduNiti home', 'EduNiti होम')}>
      <img src="/logo.svg" alt="" width="34" height="34" /><span>Edu<b>Niti</b></span>
    </Link>
  )
}

// The main navigation: the original four tabs plus My Plan and Scholarships.
// Each label is [English, Hindi]; short names are used where space is tight.
const TABS: { to: string; label: [string, string]; short?: [string, string]; icon: IconName; pages: string[] }[] = [
  { to: '/', label: ['Home', 'होम'], icon: 'home', pages: ['/'] },
  { to: '/stories', label: ['My Stories', 'कहानियाँ'], short: ['Stories', 'कहानियाँ'], icon: 'book', pages: ['/stories'] },
  { to: '/advisor', label: ['Career Advisor', 'करियर सलाहकार'], short: ['Advisor', 'सलाहकार'], icon: 'brain', pages: ['/advisor', '/assessments', '/assessment', '/stream', '/aptitude', '/colleges', '/resources'] },
  { to: '/plan', label: ['My Plan', 'मेरी योजना'], icon: 'route', pages: ['/profile', '/results'] },
  { to: '/scholarships', label: ['Scholarships', 'छात्रवृत्ति'], short: ['Funding', 'छात्रवृत्ति'], icon: 'award', pages: ['/scholarships'] },
  { to: '/qna', label: ['Q&A', 'सवाल-जवाब'], icon: 'chat', pages: ['/qna'] },
]

function Tabs({ className }: { className: string }) {
  const { pathname } = useLocation()
  const { result } = useStore()
  const { lang } = useLang()
  const pick = (pair: [string, string]) => (lang === 'hi' ? pair[1] : pair[0])
  return (
    <ul className={className}>
      {TABS.map(({ to, label: labels, short: shorts, icon, pages }) => {
        const label = pick(labels)
        const short = shorts ? pick(shorts) : undefined
        // My Plan opens your advice when you have it this visit, otherwise the form to make it.
        const href = to === '/plan' ? (result ? '/results' : '/profile') : to
        const active = pages.includes(pathname)
        return (
          <li key={to}>
            <Link to={href} aria-current={active ? 'page' : undefined} aria-label={short ? label : undefined}>
              <Icon name={icon} /><span className="t-long">{label}</span>{short && <span className="t-short" aria-hidden="true">{short}</span>}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function Header() {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const { pathname } = useLocation()
  const menu = useRef<HTMLDivElement>(null)
  const { user, signOut } = useStore()
  const { t } = useLang()
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    const onScroll = () => setScrolled(scrollY > 30)
    onScroll()
    addEventListener('scroll', onScroll, { passive: true })
    return () => removeEventListener('scroll', onScroll)
  }, [])
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const click = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node)) setOpen(false) }
    addEventListener('keydown', key)
    document.addEventListener('click', click)
    return () => { removeEventListener('keydown', key); document.removeEventListener('click', click) }
  }, [open])
  return (
    <header className={`topbar ${scrolled ? 'scrolled' : ''}`}>
      <div className="wrap bar">
        <Logo />
        <nav aria-label="Main"><Tabs className="tabs" /></nav>
        <LangToggle />
        <div className="profile" data-open={open} ref={menu}>
          <button type="button" aria-label={user ? t(`Profile menu, signed in as ${user.name}`, `प्रोफ़ाइल मेनू, ${user.name} के रूप में साइन इन`) : t('Profile menu', 'प्रोफ़ाइल मेनू')} aria-expanded={open} aria-haspopup="true" onClick={() => setOpen(!open)}>
            {user ? <span className="avatar" aria-hidden="true">{user.name.trim()[0]?.toUpperCase()}</span> : <Icon name="user" />}<span className="chev"><Icon name="chev" /></span>
          </button>
          <nav className="menu" aria-label={t('Profile', 'प्रोफ़ाइल')}>
            {user
              ? <>
                  <p className="menu-who"><b>{user.name}</b><small>{user.email}</small></p>
                  <Link to="/account"><Icon name="star" />{t('My account', 'मेरा खाता')}</Link>
                </>
              : <div className="menu-auth">
                  <Link className="btn" to="/signup" state={{ from: pathname }}>{t('Create account', 'खाता बनाएँ')}</Link>
                  <Link className="btn btn-soft" to="/login" state={{ from: pathname }}>{t('Log in', 'लॉग इन')}</Link>
                </div>}
            <Link to="/profile"><Icon name="user" />{t('My details', 'मेरी जानकारी')}</Link>
            <Link to="/assessment?view=result"><Icon name="target" />{t('Quiz result', 'क्विज़ का नतीजा')}</Link>
            <Link to="/results"><Icon name="file" />{t('My advice', 'मेरी सलाह')}</Link>
            <hr />
            <Link to="/colleges"><Icon name="school" />{t('Colleges', 'कॉलेज')}</Link>
            <Link to="/scholarships"><Icon name="award" />{t('Scholarships', 'छात्रवृत्ति')}</Link>
            {user && <><hr /><button type="button" className="menu-btn" onClick={() => { setOpen(false); void signOut() }}><Icon name="arrow" />{t('Log out', 'लॉग आउट')}</button></>}
          </nav>
        </div>
      </div>
    </header>
  )
}

function Footer() {
  const { t } = useLang()
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="cols">
          <div><Logo /><p style={{ marginTop: 14, maxWidth: '34ch' }}>{t('Career guidance for students after Class 10 and 12, for every Indian state.', 'कक्षा 10 और 12 के बाद छात्रों के लिए करियर मार्गदर्शन, भारत के हर राज्य के लिए।')}</p></div>
          <div><h2>{t('Discover', 'खोजें')}</h2><ul><li><Link to="/assessments">{t('Assessments', 'आकलन')}</Link></li><li><Link to="/advisor">{t('Explore careers', 'करियर देखें')}</Link></li><li><Link to="/profile">{t('Get my advice', 'मेरी सलाह पाएँ')}</Link></li></ul></div>
          <div><h2>{t('Plan', 'योजना')}</h2><ul><li><Link to="/colleges">{t('Colleges', 'कॉलेज')}</Link></li><li><Link to="/scholarships">{t('Scholarships', 'छात्रवृत्ति')}</Link></li><li><Link to="/resources">{t('Learning resources', 'पढ़ाई के साधन')}</Link></li></ul></div>
          <div><h2>{t('Community', 'समुदाय')}</h2><ul><li><Link to="/stories">{t('My Stories', 'कहानियाँ')}</Link></li><li><Link to="/qna">{t('Q&A', 'सवाल-जवाब')}</Link></li></ul></div>
        </div>
        <div className="small"><span>{t('EduNiti is a student project. Institutions come from the government\'s AISHE directory and rankings from NIRF.', 'EduNiti एक छात्र प्रोजेक्ट है। संस्थान सरकार की AISHE सूची से और रैंकिंग NIRF से ली गई है।')}</span><span>{t('Check every fee, date and rule on the official website.', 'हर फ़ीस, तारीख़ और नियम आधिकारिक वेबसाइट पर ज़रूर जाँचें।')}</span></div>
      </div>
    </footer>
  )
}

/** Shared motion: reveal-on-scroll for .rv elements, light that follows the cursor on cards, buttons that lean towards it. */
function useAmbient() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  useEffect(() => {
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('in'); io?.unobserve(e.target) }
    }), { threshold: 0.12, rootMargin: '0px 0px -40px 0px' })
    const scan = () => document.querySelectorAll('.rv:not(.in)').forEach((n) => (io ? io.observe(n) : n.classList.add('in')))
    scan()
    const mo = typeof MutationObserver === 'undefined' ? null : new MutationObserver(scan)
    mo?.observe(document.body, { childList: true, subtree: true })
    const fine = matchMedia('(pointer: fine)').matches && !reduce
    const move = (e: PointerEvent) => {
      const t = e.target as Element | null
      const card = t?.closest?.('.card') as HTMLElement | null
      if (card) { const r = card.getBoundingClientRect(); card.style.setProperty('--mx', `${e.clientX - r.left}px`); card.style.setProperty('--my', `${e.clientY - r.top}px`) }
      const btn = t?.closest?.('.btn:not(.btn-soft)') as HTMLElement | null
      if (btn) { const r = btn.getBoundingClientRect(); btn.style.setProperty('--tx', `${((e.clientX - r.left - r.width / 2) * 0.12).toFixed(1)}px`); btn.style.setProperty('--ty', `${((e.clientY - r.top - r.height / 2) * 0.2).toFixed(1)}px`) }
    }
    const out = (e: PointerEvent) => {
      const btn = (e.target as Element | null)?.closest?.('.btn') as HTMLElement | null
      if (btn && !btn.contains(e.relatedTarget as Node)) { btn.style.setProperty('--tx', '0px'); btn.style.setProperty('--ty', '0px') }
    }
    if (fine) { document.addEventListener('pointermove', move, { passive: true }); document.addEventListener('pointerout', out) }
    return () => { io?.disconnect(); mo?.disconnect(); document.removeEventListener('pointermove', move); document.removeEventListener('pointerout', out) }
  }, [])
}

function NotFound() {
  const { t } = useLang()
  return (
    <>
      <PageHead title={t('Page not found', 'पेज नहीं मिला')} lede={t("That address doesn't exist.", 'यह पता मौजूद नहीं है।')} />
      <div className="wrap page-body"><Link className="btn" to="/">{t('Go to Home', 'होम पर जाएँ')}</Link></div>
    </>
  )
}

export default function App() {
  return <LangProvider><Shell /></LangProvider>
}

function Shell() {
  const { pathname } = useLocation()
  const { t } = useLang()
  useAmbient()
  return (
    <StoreProvider>
      <a href="#main" className="skip">{t('Skip to content', 'मुख्य सामग्री पर जाएँ')}</a>
      <Header />
      <main id="main">
        <ErrorBoundary key={pathname}>
          <div className="route" key={pathname}>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/stories" element={<Stories />} />
              <Route path="/advisor" element={<Advisor />} />
              <Route path="/assessments" element={<Assessments />} />
              <Route path="/assessment" element={<Assessment />} />
              <Route path="/stream" element={<StreamFinder />} />
              <Route path="/aptitude" element={<Aptitude />} />
              <Route path="/qna" element={<QnA />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/results" element={<Results />} />
              <Route path="/colleges" element={<Colleges />} />
              <Route path="/scholarships" element={<Scholarships />} />
              <Route path="/resources" element={<Resources />} />
              <Route path="/login" element={<Auth mode="login" />} />
              <Route path="/signup" element={<Auth mode="signup" />} />
              <Route path="/forgot" element={<ForgotPassword />} />
              <Route path="/reset" element={<ResetPassword />} />
              <Route path="/account" element={<Account />} />
              <Route path="/home" element={<Navigate to="/" replace />} />
              <Route path="*" element={<NotFound />} />
            </Routes>
          </div>
        </ErrorBoundary>
      </main>
      <Footer />
      {pathname === '/' && <ChatWidget />}
      <nav aria-label={t('Main menu', 'मुख्य मेनू')} className="bottom-nav"><Tabs className="bottom-tabs" /></nav>
    </StoreProvider>
  )
}
