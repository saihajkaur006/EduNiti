import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon, IconTile, PageHead, useTitle } from '../components/ui'
import type { IconName } from '../components/icons'
import { useGuide, useLang } from '../i18n'
import type { AptitudeResult } from './Aptitude'
import { draft, useStore } from '../store'
import type { StreamResult } from './StreamFinder'

const ADVICE: Record<string, [string, string, string]> = {
  '10': ['Start with the Stream Finder (2 minutes), then take the Interest Profile to see careers.', 'stream', 'स्ट्रीम फ़ाइंडर (2 मिनट) से शुरू करें, फिर करियर देखने के लिए रुचि प्रोफ़ाइल दें।'],
  '12': ['Take the Interest Profile. It ranks careers for you and leads straight to your advice.', 'profile', 'रुचि प्रोफ़ाइल दें। यह आपके लिए करियर क्रम में लगाती है और सीधे आपकी सलाह तक ले जाती है।'],
  x: ['The Interest Profile is the best place to begin. It shows what kind of work you enjoy.', 'profile', 'शुरुआत के लिए रुचि प्रोफ़ाइल सबसे अच्छी है। यह बताती है कि आपको किस तरह का काम पसंद है।'],
}

export default function Assessments() {
  const { lang, t } = useLang()
  const g = useGuide()
  useTitle(t('Assessments', 'आकलन'))
  const { quiz } = useStore()
  const [stage, setStage] = useState('')
  const answered = Object.keys(draft.load()).filter((k) => /^q\d+$/.test(k)).length
  const stream = draft.load<StreamResult | Record<string, never>>('eduniti.stream') as StreamResult | Record<string, never>
  const streamDone = 'order' in stream
  const apt = draft.load<AptitudeResult | Record<string, never>>('eduniti.aptitude')
  const aptDone = 'scores' in apt
  const aptTotal = aptDone ? Object.values((apt as AptitudeResult).scores).reduce((a, b) => a + b, 0) : 0
  const aptAnswered = Object.keys(draft.load<Record<string, unknown>>('eduniti.aptitudeDraft')).length

  const tests: { id: string; icon: IconName; title: string; time: string; qs: string; who: string; desc: string; status?: ReactNode; cta?: string; to?: string; again?: string; soon?: boolean }[] = [
    { id: 'profile', icon: 'target', title: t('Career Interest Profile', 'करियर रुचि प्रोफ़ाइल'), time: t('7 min', '7 मिनट'), qs: t('34 questions', '34 सवाल'), who: t('Everyone', 'सभी के लिए'),
      desc: t('Rate 30 everyday activities to find your interest code. You get careers ranked for you, a stream suggestion, skills to build and next steps.', 'रोज़ की 30 गतिविधियों को रेट करके अपना रुचि कोड जानें। आपको क्रम में लगे करियर, स्ट्रीम का सुझाव, बढ़ाने लायक़ कौशल और अगले क़दम मिलते हैं।'),
      status: quiz ? <>{t('Done, your code', 'पूरा, आपका कोड')} <b>{quiz.top_code}</b></> : answered ? <>{t(`In progress, ${answered} of 30 statements`, `जारी है, 30 में से ${answered} कथन`)}</> : t('Not started', 'शुरू नहीं किया'),
      cta: quiz ? t('See my result', 'मेरा नतीजा देखें') : answered ? t('Continue', 'आगे बढ़ें') : t('Start', 'शुरू करें'), to: quiz ? '/assessment?view=result' : '/assessment', again: quiz ? '/assessment' : undefined },
    { id: 'stream', icon: 'flag', title: t('Stream Finder', 'स्ट्रीम फ़ाइंडर'), time: t('2 min', '2 मिनट'), qs: t('7 questions', '7 सवाल'), who: t('After Class 10', 'कक्षा 10 के बाद'),
      desc: t('Science, Commerce, Arts or Vocational? Answer seven quick questions and see exactly how each answer adds up.', 'विज्ञान, वाणिज्य, कला या व्यावसायिक? सात छोटे सवालों के जवाब दें और देखें हर जवाब कैसे जुड़ता है।'),
      status: streamDone ? <>{t('Done,', 'पूरा,')} <b>{g.streamName(stream.order[0])}</b></> : t('Not started', 'शुरू नहीं किया'), cta: streamDone ? t('See my result', 'मेरा नतीजा देखें') : t('Start', 'शुरू करें'), to: streamDone ? '/stream?view=result' : '/stream', again: streamDone ? '/stream' : undefined },
    { id: 'aptitude', icon: 'calc', title: t('Aptitude Test', 'एप्टीट्यूड टेस्ट'), time: t('15 min', '15 मिनट'), qs: t('24 questions', '24 सवाल'), who: t('Everyone', 'सभी के लिए'),
      desc: t('Numerical, verbal and logical reasoning. See your strongest part, what it points to, and every answer explained.', 'संख्यात्मक, भाषिक और तार्किक सोच। अपना सबसे मज़बूत हिस्सा, उसका मतलब और हर जवाब की व्याख्या देखें।'),
      status: aptDone ? <>{t('Done,', 'पूरा,')} <b>{t(`${aptTotal} of 24`, `24 में से ${aptTotal}`)}</b> {t('correct', 'सही')}</> : aptAnswered ? <>{t(`In progress, ${aptAnswered} of 24`, `जारी है, 24 में से ${aptAnswered}`)}</> : t('Not started', 'शुरू नहीं किया'),
      cta: aptDone ? t('See my result', 'मेरा नतीजा देखें') : aptAnswered ? t('Continue', 'आगे बढ़ें') : t('Start', 'शुरू करें'), to: aptDone ? '/aptitude?view=result' : '/aptitude', again: aptDone ? '/aptitude' : undefined },
  ]

  const tr = t
  return (
    <div className="pg-assessments">
      <PageHead crumbs={[[t('Career Advisor', 'करियर सलाहकार'), '/advisor'], [t('Assessments', 'आकलन')]]} title={lang === 'hi' ? <>पहले ख़ुद को <span className="grad-text">जानें।</span></> : <>Know yourself <span className="grad-text">first.</span></>}
        lede={t('Short, honest assessments that turn your answers into careers, streams and next steps. No right or wrong answers, nothing to sign up for.', 'छोटे, ईमानदार आकलन जो आपके जवाबों से करियर, स्ट्रीम और अगले क़दम बताते हैं। कोई जवाब सही या ग़लत नहीं, साइन अप की ज़रूरत नहीं।')}
        art={[['puzzle', 100, 70, 10, ''], ['clipboard', 72, 220, 110, 't'], ['bulb', 58, 30, 168, '']]}>
        <div className="helper" role="group" aria-label={t('Where are you?', 'आप कहाँ हैं?')}>
          <span>{t('Not sure where to start? I have…', 'कहाँ से शुरू करें, पक्का नहीं? मैंने…')}</span>
          {([['10', t('finished Class 10', 'कक्षा 10 पूरी की')], ['12', t('finished Class 12', 'कक्षा 12 पूरी की')], ['x', t('no plan yet', 'अभी कोई योजना नहीं')]] as const).map(([s, l]) => (
            <button key={s} type="button" className="chip" aria-pressed={stage === s} onClick={() => setStage(s)}>{l}</button>
          ))}
        </div>
        <p className="advice" aria-live="polite">{stage && ADVICE[stage][lang === 'hi' ? 2 : 0]}</p>
      </PageHead>
      <section className="light page-body">
        <div className="wrap">
          <h2 className="sr">{t('Assessments', 'आकलन')}</h2>
          <div className="tests">
            {tests.map((t, i) => (
              <article key={t.id} className={`card ${t.soon ? 'soon' : 'hover'} test rv`} style={{ ['--d' as string]: `${i * 80}ms`, borderColor: stage && ADVICE[stage][1] === t.id ? 'rgba(255,138,61,.6)' : undefined }}>
                <IconTile name={t.icon} />
                <div><h3>{t.title}</h3><p>{t.desc}</p>
                  <div className="meta"><span className="tag"><Icon name="timer" />{t.time}</span><span className="tag"><Icon name="list" />{t.qs}</span><span className="tag grad">{t.who}</span></div></div>
                <div className="side">
                  {t.soon ? <span className="tag">{tr('Coming soon', 'जल्द आ रहा है')}</span> : <>
                    <span className="status">{t.status}</span>
                    <Link className="btn" to={t.to!} aria-label={`${t.cta} ${t.title}`}>{t.cta}</Link>
                    {t.again && <Link className="link" to={t.again}>{tr('Start again', 'फिर से शुरू करें')}</Link>}
                  </>}
                </div>
              </article>
            ))}
          </div>
          <div className="sec-head" style={{ margin: '70px 0 22px' }}><span className="eyebrow">{tr('How it works', 'यह कैसे काम करता है')}</span><h2>{tr('Results you can trust', 'भरोसेमंद नतीजे')}</h2></div>
          <div className="how">
            {([['list', tr('Your answers decide', 'आपके जवाब तय करते हैं'), tr('Results are calculated from what you choose, using fixed rules. Nothing is random and no AI guesses your scores.', 'नतीजे आपके चुने जवाबों से, तय नियमों से निकाले जाते हैं। कुछ भी अनियमित नहीं, और कोई AI आपके स्कोर का अंदाज़ा नहीं लगाता।')],
              ['check', tr('Review before you finish', 'ख़त्म करने से पहले जाँचें'), tr('Every assessment ends with a summary of your answers, so you can change anything first.', 'हर आकलन के अंत में आपके जवाबों का सार दिखता है, ताकि आप पहले कुछ भी बदल सकें।')],
              ['lock', tr('Private by default', 'शुरू से निजी'), tr('Answers stay in this browser. If you sign in, your results are also kept in your account; you can delete it at any time.', 'जवाब इसी ब्राउज़र में रहते हैं। साइन इन करने पर नतीजे आपके खाते में भी रहते हैं; आप उसे कभी भी हटा सकते हैं।')]] as const).map(([ic, h, p], k) => (
              <div key={h} className="card rv" style={{ ['--d' as string]: `${k * 80}ms` }}><IconTile name={ic} soft /><h3 style={{ marginTop: 14 }}>{h}</h3><p>{p}</p></div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
