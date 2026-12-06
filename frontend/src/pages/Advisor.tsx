import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, safeUrl, type CareerPath, type Exam } from '../api'
import { Alert, Icon, IconTile, Loading, PageHead, useTitle } from '../components/ui'
import { CAREER_HI, TYPE_ORDER, careerIcon, fit, type TypeCode } from '../guide'
import { useGuide, useLang } from '../i18n'
import { useStore } from '../store'
import { useLoad } from '../useLoad'

type Stage = '10' | '12' | 'x'
// [heading, text, link, button] in English, then Hindi
type G = [string, string, string, string]
const GUIDES: Record<Stage, [G, G][]> = {
  '10': [
    [['Choose your stream', 'Science, Commerce, Arts or a diploma? Seven questions, two minutes.', '/stream', 'Stream Finder'],
     ['अपनी स्ट्रीम चुनें', 'विज्ञान, वाणिज्य, कला या डिप्लोमा? सात सवाल, दो मिनट।', '/stream', 'स्ट्रीम फ़ाइंडर']],
    [['Find what you enjoy', 'Your interest code shows which careers fit you, before you commit to a stream.', '/assessment', 'Interest Profile'],
     ['जानें आपको क्या पसंद है', 'स्ट्रीम चुनने से पहले, आपका रुचि कोड बताता है कि कौन-से करियर आपसे मेल खाते हैं।', '/assessment', 'रुचि प्रोफ़ाइल']],
    [['See where it leads', 'Browse careers by stream, with the exams each one needs.', '#explore', 'Explore careers'],
     ['देखें यह कहाँ ले जाती है', 'स्ट्रीम के हिसाब से करियर देखें, हर एक की ज़रूरी परीक्षाओं के साथ।', '#explore', 'करियर देखें']],
  ],
  '12': [
    [['Match careers to you', 'Rank every career by how well it fits your interests.', '/assessment', 'Interest Profile'],
     ['करियर को अपने से मिलाएँ', 'हर करियर को इस क्रम में देखें कि वह आपकी रुचियों से कितना मेल खाता है।', '/assessment', 'रुचि प्रोफ़ाइल']],
    [['Get your advice', 'Careers, the best colleges across India, exams and scholarships, with reasons.', '/profile', 'Get my advice'],
     ['अपनी सलाह पाएँ', 'करियर, पूरे भारत के सबसे अच्छे कॉलेज, परीक्षाएँ और छात्रवृत्ति, कारणों के साथ।', '/profile', 'मेरी सलाह पाएँ']],
    [['Pay for your studies', 'Central scholarship schemes you may qualify for.', '/scholarships', 'Scholarships'],
     ['पढ़ाई का ख़र्च', 'केंद्र की छात्रवृत्ति योजनाएँ जिनके लिए आप योग्य हो सकते हैं।', '/scholarships', 'छात्रवृत्ति']],
  ],
  x: [
    [['Learn about yourself', 'Thirty everyday activities reveal the kind of work you enjoy.', '/assessment', 'Interest Profile'],
     ['ख़ुद को जानें', 'रोज़ की तीस गतिविधियाँ बताती हैं कि आपको किस तरह का काम पसंद है।', '/assessment', 'रुचि प्रोफ़ाइल']],
    [['Browse freely', 'Every career, with what it involves and how to get there.', '#explore', 'Explore careers'],
     ['खुलकर देखें', 'हर करियर, उसमें क्या होता है और वहाँ कैसे पहुँचें।', '#explore', 'करियर देखें']],
    [['Read real paths', 'Stories of how students chose their road.', '/stories', 'My Stories'],
     ['असली रास्ते पढ़ें', 'छात्रों ने अपना रास्ता कैसे चुना, उसकी कहानियाँ।', '/stories', 'कहानियाँ']],
  ],
}
const TOOLS: [Parameters<typeof IconTile>[0]['name'], [string, string], [string, string], string][] = [
  ['target', ['Assessments', 'आकलन'], ['Interest Profile, Stream Finder, Aptitude', 'रुचि प्रोफ़ाइल, स्ट्रीम फ़ाइंडर, एप्टीट्यूड'], '/assessments'],
  ['route', ['Get my advice', 'मेरी सलाह पाएँ'], ['Careers, colleges and steps', 'करियर, कॉलेज और क़दम'], '/profile'],
  ['school', ['Colleges', 'कॉलेज'], ['Across India, NIRF ranked', 'पूरे भारत के, NIRF रैंक के साथ'], '/colleges'],
  ['award', ['Scholarships', 'छात्रवृत्ति'], ['Central schemes', 'केंद्र की योजनाएँ'], '/scholarships'],
  ['library', ['Resources', 'साधन'], ['Free official material', 'मुफ़्त सरकारी सामग्री'], '/resources'],
]
const STAGE_KEY = 'eduniti.stage'
const jump = () => document.getElementById('explore')?.scrollIntoView?.({ behavior: 'smooth' })

export default function Advisor() {
  const { lang, t } = useLang()
  const hi = lang === 'hi'
  const g = useGuide()
  const TYPES = g.types
  useTitle(t('Career Advisor', 'करियर सलाहकार'))
  const { quiz } = useStore()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const careers = useLoad(api.careers, 'careers')
  const exams = useLoad(api.exams, 'exams')
  const [stage, setStage] = useState<Stage>(() => (localStorage.getItem(STAGE_KEY) as Stage | null) ?? '10')
  const [q, setQ] = useState('')
  const [stream, setStream] = useState('')
  const [type, setType] = useState<'' | TypeCode>('')
  const [sort, setSort] = useState(quiz ? 'fit' : 'az')
  const dialog = useRef<HTMLDialogElement>(null)

  const chooseStage = (s: Stage) => { setStage(s); try { localStorage.setItem(STAGE_KEY, s) } catch { /* storage blocked */ } }
  const all = (careers.data ?? []).map((c) => ({ ...c, f: quiz ? fit(c.riasec, quiz.scores) : null }))
  const find = q.trim().toLowerCase()
  let list = all.filter((c) => (!find || `${c.name} ${c.description ?? ''} ${CAREER_HI[c.id] ?? ''} ${g.careerDesc(c.id, '')}`.toLowerCase().includes(find)) && (!stream || c.streams.includes(stream)) && (!type || c.riasec[0] === type))
  list = sort === 'fit' && quiz ? [...list].sort((a, b) => (b.f ?? 0) - (a.f ?? 0)) : [...list].sort((a, b) => g.careerName(a.id, a.name).localeCompare(g.careerName(b.id, b.name), hi ? 'hi' : 'en'))
  const examName = (id: string) => exams.data?.find((e) => e.id === id)?.name ?? id.replace(/-/g, ' ').toUpperCase()

  const openId = params.get('career')
  const open = all.find((c) => c.id === openId) ?? null
  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '') }
    if (!open && d.open) { if (typeof d.close === 'function') d.close(); else d.removeAttribute('open') }
  }, [open])
  const show = (id: string) => setParams({ career: id }, { replace: true })
  const hide = () => setParams({}, { replace: true })

  return (
    <div className="pg-advisor">
      <PageHead eyebrow={t('Career Advisor', 'करियर सलाहकार')} title={hi ? <>वह करियर खोजें जो <span className="grad-text">आपसे मेल खाए।</span></> : <>Find the career that <span className="grad-text">fits you.</span></>}
        lede={t("Tell us where you are, and we'll show you the next three steps. Or jump straight into every career path below.", 'बताइए आप कहाँ हैं, हम आपको अगले तीन क़दम दिखाएँगे। या सीधे नीचे सभी करियर देखें।')}
        art={[['compass', 104, 60, 0, ''], ['briefcase', 72, 210, 120, 't'], ['rocket', 58, 20, 170, '']]}>
        <div className="stage-tabs" role="tablist" aria-label={t('Where are you?', 'आप कहाँ हैं?')}>
          {(['10', '12', 'x'] as Stage[]).map((s) => (
            <button key={s} type="button" role="tab" aria-selected={stage === s} onClick={() => chooseStage(s)}>
              {s === '10' ? t('After Class 10', 'कक्षा 10 के बाद') : s === '12' ? t('After Class 12', 'कक्षा 12 के बाद') : t('Just exploring', 'बस देख रहे हैं')}
            </button>
          ))}
        </div>
        <div className="guide" role="tabpanel" key={stage}>
          {GUIDES[stage].map((pair, i) => {
            const [h, p, to, cta] = pair[hi ? 1 : 0]
            const inner = <><span className="n">{t(`Step ${i + 1}`, `क़दम ${i + 1}`)}</span><b>{h}</b><p>{p}</p><span className="go">{cta} <Icon name="arrow" /></span></>
            return to.startsWith('#')
              ? <a key={h} className="gstep" href={to} style={{ animationDelay: `${i * 70}ms` }} onClick={(e) => { e.preventDefault(); jump() }}>{inner}</a>
              : <Link key={h} className="gstep" to={to} style={{ animationDelay: `${i * 70}ms` }}>{inner}</Link>
          })}
        </div>
      </PageHead>

      <section className="light page-body">
        <div className="wrap">
          <div className="tools">
            {TOOLS.map(([ic, h, s, to], k) => <Link key={to} className="card tool rv" style={{ ['--d' as string]: `${k * 50}ms` }} to={to}><IconTile name={ic} /><b>{h[hi ? 1 : 0]}</b><small>{s[hi ? 1 : 0]}</small></Link>)}
          </div>
          <div id="explore">
            <div className="sec-head">
              <span className="eyebrow">{t('Explore careers', 'करियर देखें')}</span>
              <h2>{careers.data ? t(`${careers.data.length} career paths, explained.`, `${careers.data.length} करियर, समझाए गए।`) : t('Career paths, explained.', 'करियर, समझाए गए।')}</h2>
              <p className="lede">{t('Open any career to see what it involves, the stream and exams it needs, the skills it uses and the road to get there.', 'कोई भी करियर खोलें और देखें उसमें क्या होता है, कौन-सी स्ट्रीम और परीक्षाएँ चाहिए, कौन-से कौशल लगते हैं और वहाँ तक का रास्ता।')}</p>
            </div>
            {quiz
              ? <div className="card mine"><IconTile name="star" /><div><small className="note">{t('Your interest code', 'आपका रुचि कोड')}</small><div className="code">{quiz.top_code}</div></div>
                  <p className="note" style={{ flex: '1 1 260px' }}>{[...quiz.top_code].map((c) => TYPES[c as TypeCode].name).join(', ')}. {t('Careers are sorted by how well they fit you.', 'करियर इस क्रम में हैं कि वे आपसे कितना मेल खाते हैं।')}</p>
                  <Link className="link" to="/assessment?view=result">{t('My full result', 'मेरा पूरा नतीजा')} <Icon name="arrow" /></Link></div>
              : <p className="note box" style={{ marginBottom: 24 }}>{hi ? <><Link className="link" to="/assessment">रुचि प्रोफ़ाइल</Link> दें, फिर हर करियर बताएगा कि वह आपसे कितना मेल खाता है।</> : <>Take the <Link className="link" to="/assessment">Interest Profile</Link> and each career will show how well it fits you.</>}</p>}
            <div className="toolbar">
              <label className="search"><span className="sr">{t('Search careers', 'करियर खोजें')}</span><Icon name="search" /><input className="input" type="search" placeholder={t('Search, e.g. doctor, design, data', 'खोजें, जैसे डॉक्टर, डिज़ाइन, डेटा')} maxLength={80} value={q} onChange={(e) => setQ(e.target.value)} /></label>
              <select className="input" aria-label={t('Class 12 stream', 'कक्षा 12 की स्ट्रीम')} value={stream} onChange={(e) => setStream(e.target.value)}>
                <option value="">{t('Any stream', 'कोई भी स्ट्रीम')}</option>{(['science', 'commerce', 'arts', 'vocational'] as const).map((s) => <option key={s} value={s}>{g.streamName(s)}</option>)}
              </select>
              <select className="input" aria-label={t('Sort', 'क्रम')} value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="fit" disabled={!quiz}>{t('Best fit first', 'सबसे अच्छा मेल पहले')}</option><option value="az">{t('A to Z', 'अक्षर क्रम')}</option>
              </select>
            </div>
            <div className="chips" role="group" aria-label={t('Filter by career field', 'करियर क्षेत्र से छाँटें')} style={{ marginBottom: 22 }}>
              <button type="button" className="chip" aria-pressed={type === ''} onClick={() => setType('')}>{t('All fields', 'सभी क्षेत्र')}</button>
              {TYPE_ORDER.map((c) => <button key={c} type="button" className="chip" aria-pressed={type === c} onClick={() => setType(c)}>{TYPES[c].field}</button>)}
            </div>
            {careers.loading && <Loading>{t('Loading careers…', 'करियर लोड हो रहे हैं…')}</Loading>}
            {careers.error && <Alert onRetry={careers.retry}>{careers.error}</Alert>}
            {careers.data && <p className="count" role="status">{t(`${list.length} career${list.length === 1 ? '' : 's'}`, `${list.length} करियर`)}</p>}
            <div className="grid g3">
              {list.map((c, i) => (
                <button key={c.id} type="button" className="card hover career rv" style={{ ['--d' as string]: `${(i % 3) * 50}ms` }} aria-haspopup="dialog" onClick={() => show(c.id)}>
                  <span className="top"><IconTile name={careerIcon(c.id, c.riasec)} soft />
                    <span><b className="ct">{g.careerName(c.id, c.name)}</b><span className="cd">{g.careerDesc(c.id, c.description)}</span></span>
                    {c.f !== null && <span className="fit" title={t('Fit with your interests, out of 100', 'आपकी रुचियों से मेल, 100 में से')}>{c.f}</span>}</span>
                  <span className="meta">{c.streams.map((s) => <span key={s} className="tag">{g.streamName(s)}</span>)}</span>
                  <span className="foot-row"><span>{c.exam_ids.length ? c.exam_ids.map(examName).join(', ') : t('No entrance exam', 'कोई प्रवेश परीक्षा नहीं')}</span><b>{t('Details', 'विवरण')} <Icon name="arrow" /></b></span>
                </button>
              ))}
            </div>
            {careers.data && list.length === 0 && (
              <div className="empty">{t('No careers match.', 'कोई करियर मेल नहीं खाता।')} <button type="button" className="link-btn" style={{ color: 'var(--orange-hi)' }} onClick={() => { setQ(''); setStream(''); setType('') }}>{t('Clear the filters', 'फ़िल्टर हटाएँ')}</button></div>
            )}
          </div>
        </div>
      </section>

      <dialog className="detail" ref={dialog} aria-labelledby="d-title" onClose={hide} onClick={(e) => { if (e.target === dialog.current) hide() }}>
        {open && <CareerDetail c={open} examsList={exams.data ?? []} hasQuiz={!!quiz} quizCode={quiz?.top_code ?? ''} onClose={hide}
          onPlan={() => navigate('/profile', { state: { interest: open.name } })} />}
      </dialog>
    </div>
  )
}

function CareerDetail({ c, examsList, hasQuiz, quizCode, onClose, onPlan }: {
  c: CareerPath & { f: number | null }; examsList: Exam[]; hasQuiz: boolean; quizCode: string; onClose: () => void; onPlan: () => void
}) {
  const { t: tr } = useLang()
  const g = useGuide()
  const TYPES = g.types
  const ex = c.exam_ids.map((id) => examsList.find((e) => e.id === id)).filter((e): e is Exam => !!e)
  const types = [...c.riasec].slice(0, 3) as TypeCode[]
  const shared = types.filter((t) => quizCode.includes(t))
  const name = g.careerName(c.id, c.name)
  const path = [tr('Class 10', 'कक्षा 10'), `${tr('Class 12', 'कक्षा 12')} ${c.streams.map(g.streamName).join(' / ')}`, ...(ex.length ? [ex.map((x) => x.name).join(tr(' or ', ' या '))] : []), tr('Degree or diploma', 'डिग्री या डिप्लोमा'), name]
  return (
    <>
      <div className="d-head"><IconTile name={careerIcon(c.id, c.riasec)} /><div><h2 id="d-title">{name}</h2><span className="note">{TYPES[types[0]]?.field}</span></div>
        <button type="button" className="close" aria-label={tr('Close', 'बंद करें')} onClick={onClose}><Icon name="x" /></button></div>
      <div className="d-body">
        <div>
          <p style={{ color: 'var(--text)', fontSize: '1.05rem' }}>{g.careerDesc(c.id, c.description)}</p>
          {hasQuiz && c.f !== null && <p className="note" style={{ marginTop: 10 }}>{tr('Fit with your interests:', 'आपकी रुचियों से मेल:')} <b style={{ color: 'var(--teal)' }}>{tr(`${c.f} of 100`, `100 में से ${c.f}`)}</b>. {shared.length ? tr(`It shares ${shared.map((t) => TYPES[t].name).join(' and ')} with your code ${quizCode}.`, `इसमें आपके कोड ${quizCode} से ${shared.map((t) => TYPES[t].name).join(' और ')} साझा है।`) : tr('It shares none of your top three interest types.', 'इसमें आपकी शीर्ष तीन रुचियों में से कोई साझा नहीं है।')}</p>}
        </div>
        <div><h3>{tr('Qualifications', 'योग्यता')}</h3><div className="quals">
          <div><b>{tr('Class 12 stream', 'कक्षा 12 की स्ट्रीम')}</b>{c.streams.map(g.streamName).join(tr(' or ', ' या ')) || tr('Any', 'कोई भी')}</div>
          <div><b>{tr('Entrance exam', 'प्रवेश परीक्षा')}</b>{ex.length ? ex.map((x, i) => <span key={x.id}>{i > 0 && ', '}{safeUrl(x.official_url) ? <a href={safeUrl(x.official_url)!} target="_blank" rel="noreferrer">{x.name}</a> : x.name}</span>) : tr('Usually admission on marks', 'आम तौर पर अंकों पर प्रवेश')}</div>
          <div><b>{tr('Interest types', 'रुचि के प्रकार')}</b>{types.map((t) => TYPES[t]?.name).join(', ')}</div>
        </div></div>
        <div><h3>{tr('Skills it uses', 'इसमें लगने वाले कौशल')}</h3><div className="meta">{[...new Set(types.slice(0, 2).flatMap((t) => TYPES[t]?.skills ?? []))].map((s) => <span key={s} className="tag">{s}</span>)}</div>
          <p className="note" style={{ marginTop: 10 }}>{TYPES[types[0]]?.explore}</p></div>
        <div><h3>{tr('Typical path', 'आम रास्ता')}</h3><div className="path">{path.map((p, i) => <span key={i} style={{ display: 'contents' }}>{i > 0 && <i aria-hidden="true">→</i>}<span>{p}</span></span>)}</div></div>
        <div className="d-actions">
          <button type="button" className="btn" onClick={onPlan}>{tr('Build my roadmap', 'मेरा रोडमैप बनाएँ')}</button>
          <Link className="btn btn-soft" to="/colleges">{tr('Find colleges', 'कॉलेज खोजें')}</Link>
          {!hasQuiz && <Link className="btn btn-soft" to="/assessment">{tr('Check my fit', 'मेरा मेल जाँचें')}</Link>}
        </div>
        <p className="note">{tr("Interest code from O*NET (U.S. Department of Labor). Streams and exams are EduNiti's guide: check them on official websites.", 'रुचि कोड O*NET (अमेरिकी श्रम विभाग) से। स्ट्रीम और परीक्षाएँ EduNiti का मार्गदर्शन हैं: इन्हें आधिकारिक वेबसाइटों पर जाँचें।')}</p>
      </div>
    </>
  )
}
