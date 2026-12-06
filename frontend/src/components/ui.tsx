import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { nice, rupees, safeUrl, type College, type Scholarship } from '../api'
import { useLang } from '../i18n'
import { useStore } from '../store'
import { PATHS, type IconName } from './icons'

export function useTitle(title: string) {
  useEffect(() => { document.title = title === 'EduNiti' ? 'EduNiti' : `${title} | EduNiti` }, [title])
}

/** A duotone line icon: a soft filled layer under the line drawing. Always decorative. */
export function Icon({ name, className }: { name: IconName; className?: string }) {
  const d = PATHS[name] ?? PATHS.star
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <g className="duo" fill="currentColor" stroke="none" dangerouslySetInnerHTML={{ __html: d }} />
      <g dangerouslySetInnerHTML={{ __html: d }} />
    </svg>
  )
}

/** An icon inside a glass tile. `soft` uses the teal tone. */
export function IconTile({ name, soft, className = '' }: { name: IconName; soft?: boolean; className?: string }) {
  return <span className={`icon ${soft ? 'soft' : ''} ${className}`} aria-hidden="true"><Icon name={name} /></span>
}

export type Art = [IconName, number, number, number, '' | 't']

/** The dark page heading used by every inner page, with a few floating glass icons that say what the page is about. */
export function PageHead({ title, crumbs, eyebrow, lede, art, children }: {
  title: ReactNode; crumbs?: [string, string?][]; eyebrow?: string; lede?: ReactNode; art?: Art[]; children?: ReactNode
}) {
  const { t } = useLang()
  return (
    <section className="dark page-head">
      <div className="glow" aria-hidden="true" />
      <div className="wrap">
        {crumbs && (
          <nav className="crumbs" aria-label={t('Breadcrumb', 'आप यहाँ हैं')}>
            {crumbs.map(([label, to], i) => (
              <span key={label} style={{ display: 'contents' }}>
                {i > 0 && <span aria-hidden="true">/</span>}
                {to ? <Link to={to}>{label}</Link> : <span aria-current="page">{label}</span>}
              </span>
            ))}
          </nav>
        )}
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {lede && <p className="lede">{lede}</p>}
        {children}
      </div>
      {art && (
        <div className="head-art" aria-hidden="true">
          {art.map(([ic, size, x, y, tone], i) => (
            <span key={i} className={`orb glass ${tone}`} style={{ width: size, height: size, left: x, top: y, ['--rot' as string]: `${[-6, 8, -4][i]}deg` }}>
              <Icon name={ic} />
            </span>
          ))}
        </div>
      )}
    </section>
  )
}

export function Alert({ children, onRetry }: { children: ReactNode; onRetry?: () => void }) {
  const { t } = useLang()
  return (
    <div role="alert" className="alert">
      <p>{children}</p>
      {onRetry && <button type="button" onClick={onRetry}>{t('Try again', 'फिर कोशिश करें')}</button>}
    </div>
  )
}

export function Note({ children }: { children: ReactNode }) {
  return <div className="note box" style={{ margin: '16px 0' }}>{children}</div>
}

export function Loading({ children }: { children?: ReactNode }) {
  const { t } = useLang()
  return <p role="status" className="loading">{children ?? t('Loading…', 'लोड हो रहा है…')}</p>
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
      {hint && <small className="note">{hint}</small>}
    </label>
  )
}

export function Select({ value, onChange, options, empty }: {
  value: string; onChange: (v: string) => void; options: [string, string][]; empty?: string
}) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  )
}

export function ExtLink({ url, children }: { url: string | null | undefined; children: ReactNode }) {
  const href = safeUrl(url)
  if (!href) return null
  return <a className="ext" href={href} target="_blank" rel="noreferrer">{children}<Icon name="link" /></a>
}

export function ScoreBadge({ score }: { score: number }) {
  const { t } = useLang()
  return <span className="fit" title={t('Score out of 100', '100 में से अंक')}>{score}<span className="sr">{t(' out of 100', ' / 100')}</span></span>
}

function SampleTag({ show }: { show: boolean }) {
  const { t } = useLang()
  return show ? <span className="sample-tag">{t('Not verified yet', 'अभी जाँचा नहीं गया')}</span> : null
}

const KIND: Record<string, [string, string]> = {
  engineering_college: ['Engineering', 'इंजीनियरिंग'], degree_college: ['Degree college', 'डिग्री कॉलेज'], polytechnic: ['Polytechnic', 'पॉलिटेक्निक'],
  university: ['University', 'विश्वविद्यालय'], medical_college: ['Medical', 'मेडिकल'], dental_college: ['Dental', 'डेंटल'],
  ayush_college: ['Ayurveda / Homoeopathy', 'आयुर्वेद / होम्योपैथी'], nursing_college: ['Nursing college', 'नर्सिंग कॉलेज'],
  nursing_school: ['Nursing school', 'नर्सिंग स्कूल'], pharmacy_college: ['Pharmacy', 'फ़ार्मेसी'], pharmacy_school: ['Pharmacy (diploma)', 'फ़ार्मेसी (डिप्लोमा)'],
  law_college: ['Law', 'क़ानून'], education_college: ['Teacher education', 'शिक्षक शिक्षा'], teacher_training: ['Teacher training', 'शिक्षक प्रशिक्षण'],
  management_college: ['Management', 'मैनेजमेंट'], pgdm_institute: ['PGDM institute', 'PGDM संस्थान'], agriculture_college: ['Agriculture', 'कृषि'],
  hotel_college: ['Hotel management', 'होटल मैनेजमेंट'], design_college: ['Design', 'डिज़ाइन'], paramedical: ['Paramedical', 'पैरामेडिकल'],
  other: ['Institute', 'संस्थान'],
}
const RANK_NAME: Record<string, [string, string]> = {
  College: ['Colleges', 'कॉलेज'], University: ['Universities', 'विश्वविद्यालय'], Overall: ['Overall', 'कुल मिलाकर'],
  Engineering: ['Engineering', 'इंजीनियरिंग'], Medical: ['Medical', 'मेडिकल'], Management: ['Management', 'मैनेजमेंट'],
  Law: ['Law', 'क़ानून'], Pharmacy: ['Pharmacy', 'फ़ार्मेसी'], Dental: ['Dental', 'डेंटल'], Architecture: ['Architecture', 'आर्किटेक्चर'],
  Agriculture: ['Agriculture', 'कृषि'],
}
const OWNER: Record<string, [string, string]> = {
  government: ['Government', 'सरकारी'], government_aided: ['Government-aided', 'सरकारी सहायता प्राप्त'], private: ['Private', 'निजी'],
  unknown: ['Management not listed', 'प्रबंधन दर्ज नहीं'],
}

/** College reasons come from the server in English with a fixed shape; names inside them stay as they are. */
export function useReason() {
  const { lang } = useLang()
  return (r: string) => {
    if (lang !== 'hi') return r
    let m = r.match(/^Offers (.+), a (path|general route) to (.+)$/)
    if (m) return `${m[1]} पढ़ाता है, ${m[3]} बनने का ${m[2] === 'path' ? 'रास्ता' : 'एक सामान्य रास्ता'}`
    m = r.match(/^NIRF (\d+): (#?[\d-]+) in (.+)$/)
    if (m) return `NIRF ${m[1]}: ${m[3]} में ${m[2]}`
    m = r.match(/^In your district \((.+)\)$/)
    if (m) return `आपके ज़िले में (${m[1]})`
    const fixed: Record<string, string> = {
      'In your state': 'आपके राज्य में', 'Government college': 'सरकारी कॉलेज', 'Women-only college': 'केवल महिलाओं का कॉलेज',
      'Men-only college': 'केवल पुरुषों का कॉलेज', 'Within your fee budget': 'आपके फ़ीस बजट में', 'Above your fee budget': 'आपके फ़ीस बजट से ज़्यादा',
      'Tuition within your fee budget': 'ट्यूशन फ़ीस आपके बजट में', 'Tuition above your fee budget': 'ट्यूशन फ़ीस आपके बजट से ज़्यादा',
      'No tuition for SC/ST students here': 'यहाँ SC/ST छात्रों की ट्यूशन फ़ीस नहीं लगती',
      'No tuition at your family income': 'आपकी पारिवारिक आय पर ट्यूशन फ़ीस नहीं लगती',
      'Two-thirds of tuition waived at your family income': 'आपकी पारिवारिक आय पर ट्यूशन फ़ीस का दो-तिहाई माफ़',
    }
    return fixed[r] ?? r
  }
}

/** Heart button to keep a college in the student's account; signed-out students are sent to log in. */
export function SaveCollege({ c }: { c: College }) {
  const { user, savedColleges, toggleCollege } = useStore()
  const { pathname, search } = useLocation()
  const [problem, setProblem] = useState('')
  const { t } = useLang()
  if (!user) {
    return <Link className="save-btn" to="/login" state={{ from: pathname + search }} aria-label={t(`Log in to save ${c.name}`, `${c.name} सेव करने के लिए लॉग इन करें`)}><Icon name="heart" />{t('Save', 'सेव करें')}</Link>
  }
  const saved = savedColleges.has(c.id)
  return (
    <button type="button" className={`save-btn ${saved ? 'on' : ''}`} aria-pressed={saved}
      aria-label={saved ? t(`Remove ${c.name} from saved colleges`, `${c.name} को सेव किए कॉलेजों से हटाएँ`) : t(`Save ${c.name}`, `${c.name} सेव करें`)} title={problem || undefined}
      onClick={() => { setProblem(''); toggleCollege(c.id).catch((e: Error) => setProblem(e.message)) }}>
      <Icon name="heart" />{saved ? t('Saved', 'सेव किया') : t('Save', 'सेव करें')}
    </button>
  )
}

/** Where a known fee comes from, what it leaves out, and the waiver its document states. */
function FeeNote({ programs }: { programs: College['programs'] }) {
  const { t } = useLang()
  const p = programs.find((x) => x.fee_source_url)
  if (!p) return null
  const rate = p.fee_note?.startsWith('iit_rate')
  return (
    <p className="note fee-note">
      <Icon name="coin" />
      <span>
        {rate
          ? t("Tuition is the IIT rate in the 2025-26 fee documents of IIT Delhi, IIT (BHU) and IIT Palakkad; check this IIT's own fee page.", 'ट्यूशन फ़ीस IIT दिल्ली, IIT (BHU) और IIT पलक्कड़ के 2025-26 फ़ीस दस्तावेज़ों वाली IIT दर है; इस IIT का अपना फ़ीस पेज भी देखें।')
          : t("Tuition from the institute's official 2025-26 fee document.", 'ट्यूशन फ़ीस संस्थान के आधिकारिक 2025-26 फ़ीस दस्तावेज़ से।')}
        {' '}{t('Hostel, mess and other charges are extra.', 'हॉस्टल, मेस और बाक़ी शुल्क अलग से।')}
        {p.fee_note?.includes('income_waiver') && <>{' '}{t('No tuition for SC/ST/PwD students or family income under ₹1 lakh; one third for ₹1–5 lakh.', 'SC/ST/PwD छात्रों या ₹1 लाख से कम पारिवारिक आय पर ट्यूशन फ़ीस नहीं; ₹1–5 लाख पर एक-तिहाई।')}</>}
        {' '}<ExtLink url={p.fee_source_url ?? null}>{t('Fee document', 'फ़ीस दस्तावेज़')}</ExtLink>
      </span>
    </p>
  )
}

const COURSES_SHOWN = 6

export function CollegeCard({ c }: { c: College }) {
  const { t, lang } = useLang()
  const reason = useReason()
  const [allCourses, setAllCourses] = useState(false)
  const pick = (pair: [string, string] | undefined, fallback: string) => (pair ? pair[lang === 'hi' ? 1 : 0] : fallback)
  const reasons = c.match?.reasons ?? []
  // The rank that counted for this student is shown as the first tag, so its reason is not repeated.
  const rankReason = reasons.find((r) => /^NIRF \d{4}: .+ in \w+$/.test(r))
  const rankCat = rankReason ? ({ Colleges: 'College', Universities: 'University' } as Record<string, string>)[rankReason.split(' in ').pop()!] ?? rankReason.split(' in ').pop()! : null
  const ranks = [...(c.rankings ?? [])].sort((a, b) => Number(b.category === rankCat) - Number(a.category === rankCat)).slice(0, 2)
  const shownReasons = reasons.filter((r) => r !== rankReason || !ranks.some((x) => x.category === rankCat))
  // Courses that lead to the student's careers come first; long lists are folded.
  const offered = reasons.map((r) => r.match(/^Offers (.+), a (?:general route|path) to /)?.[1]).filter(Boolean)
  const progs = [...c.programs].sort((a, b) => Number(offered.includes(b.name)) - Number(offered.includes(a.name)))
  const visible = allCourses ? progs : progs.slice(0, COURSES_SHOWN)
  return (
    <li className="card hover college">
      <div className="top">
        <IconTile name="school" soft />
        <div style={{ flex: 1 }}>
          <h3>{c.name}</h3>
          <span className="where"><Icon name="pin" />{[c.district, c.state_code].filter(Boolean).join(', ')}</span>
        </div>
        {c.match && <ScoreBadge score={c.match.score} />}
      </div>
      <div className="meta">
        <span className="tag grad">{pick(KIND[c.kind], nice(c.kind))}</span>
        <span className="tag">{pick(OWNER[c.ownership], nice(c.ownership))}</span>
        {ranks.map((r) => (
          <span key={r.category} className="tag rank-tag" title={t(`${r.source} ${r.year} ranking`, `${r.source} ${r.year} रैंकिंग`)}>
            <Icon name="award" />{r.source} {r.year}: {/^\d+$/.test(r.label) ? `#${r.label}` : r.label} {pick(RANK_NAME[r.category], r.category)}
          </span>
        ))}
        {c.admits === 'women' && <span className="tag">{t('Women only', 'केवल महिलाएँ')}</span>}
        {c.admits === 'men' && <span className="tag">{t('Men only', 'केवल पुरुष')}</span>}
      </div>
      {shownReasons.length > 0 && (
        <ul className="reasons">{shownReasons.map((r) => <li key={r}><Icon name="check" />{reason(r)}</li>)}</ul>
      )}
      {c.programs.some((p) => p.estimated) && (
        <p className="note est-note"><Icon name="bulb" />{t('Likely courses, estimated from the type of institution. Check the college website for the real list and fees.', 'संभावित कोर्स, संस्थान के प्रकार से अनुमानित। असली सूची और फ़ीस कॉलेज की वेबसाइट पर देखें।')}</p>
      )}
      <ul className="progs" aria-label={c.programs.some((p) => p.estimated) ? t('Likely courses', 'संभावित कोर्स') : t('Courses', 'कोर्स')}>
        {visible.map((p) => (
          <li key={p.name}>
            <b>{p.name}</b>
            <span>{[p.duration_years ? t(`${p.duration_years} yrs`, `${p.duration_years} साल`) : '', p.approx_annual_fee_inr ? (p.fee_source_url ? t(`tuition ${rupees(p.approx_annual_fee_inr)} a year`, `ट्यूशन ${rupees(p.approx_annual_fee_inr)} सालाना`) : t(`about ${rupees(p.approx_annual_fee_inr)} a year`, `लगभग ${rupees(p.approx_annual_fee_inr)} सालाना`)) : t('Fee not listed', 'फ़ीस दर्ज नहीं')].filter(Boolean).join(', ')}</span>
          </li>
        ))}
      </ul>
      {progs.length > COURSES_SHOWN && (
        <button type="button" className="link-btn more-courses" aria-expanded={allCourses} onClick={() => setAllCourses(!allCourses)}>
          {allCourses ? t('Show fewer courses', 'कम कोर्स दिखाएँ') : t(`Show all ${progs.length} courses`, `सभी ${progs.length} कोर्स दिखाएँ`)}
        </button>)}
      <FeeNote programs={c.programs} />
      <p className="end"><SampleTag show={c.is_sample} /><ExtLink url={c.website}>{t('College website', 'कॉलेज की वेबसाइट')}</ExtLink><SaveCollege c={c} /></p>
    </li>
  )
}

export function ScholarshipCard({ s }: { s: Scholarship }) {
  const { t } = useLang()
  return (
    <li className="card hover schol">
      <IconTile name="award" />
      <div>
        <h3>{s.name}</h3>
        <p className="by">{s.provider}</p>
        <div className="facts">
          {s.eligibility_note && <div className="kv"><b>{t('Who can apply', 'कौन आवेदन कर सकता है')}</b>{s.eligibility_note}</div>}
          {s.benefit && <div className="kv"><b>{t('Benefit', 'लाभ')}</b>{s.benefit}</div>}
          {s.max_family_income_inr !== null && <div className="kv"><b>{t('Family income', 'पारिवारिक आय')}</b>{t(`Up to ${rupees(s.max_family_income_inr)} a year`, `${rupees(s.max_family_income_inr)} सालाना तक`)}</div>}
          {s.application_window && <div className="kv"><b>{t('How to apply', 'आवेदन कैसे करें')}</b>{s.application_window}</div>}
        </div>
        <p className="end"><SampleTag show={s.is_sample} /><ExtLink url={s.official_url}>{t('Official website', 'आधिकारिक वेबसाइट')}</ExtLink></p>
      </div>
    </li>
  )
}
