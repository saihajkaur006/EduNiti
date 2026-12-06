import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api'
import { Icon, IconTile, useTitle } from '../components/ui'
import { TYPE_ORDER, fit, type TypeCode } from '../guide'
import { useGuide, useLang } from '../i18n'
import { useStore } from '../store'
import { useLoad } from '../useLoad'

// Where each interest type sits in the constellation, and which stars are joined.
const POS: Record<TypeCode, [number, number]> = { R: [18, 64], I: [34, 24], A: [62, 16], S: [82, 42], E: [66, 74], C: [38, 84] }
const LINKS: [TypeCode, TypeCode][] = [['R', 'I'], ['I', 'A'], ['A', 'S'], ['S', 'E'], ['E', 'C'], ['C', 'R'], ['I', 'C'], ['A', 'E']]

function Stars() {
  // Fixed per visit so the sky doesn't jump on re-render.
  const stars = useMemo(() => Array.from({ length: 46 }, () => {
    const z = Math.random()
    return { left: `${(Math.random() * 100).toFixed(1)}%`, top: `${(Math.random() * 62).toFixed(1)}%`, size: z > .85 ? 3 : z > .5 ? 2 : 1.4, delay: `${(Math.random() * 4).toFixed(2)}s, ${(Math.random() * .8).toFixed(2)}s` }
  }), [])
  return <div className="stars" aria-hidden="true">{stars.map((s, i) => <i key={i} style={{ left: s.left, top: s.top, width: s.size, height: s.size, animationDelay: s.delay }} />)}</div>
}

export default function Home() {
  useTitle('EduNiti')
  const { quiz } = useStore()
  const { t: tr } = useLang()
  const g = useGuide()
  const careers = useLoad(api.careers, 'careers')
  const [type, setType] = useState<TypeCode>((quiz?.top_code[0] as TypeCode) ?? 'I')
  const scene = useRef<HTMLDivElement>(null)
  const journey = useRef<HTMLDivElement>(null)
  const hero = useRef<HTMLElement>(null)

  // Depth: the photo, the journey and the scroll move at different speeds.
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !matchMedia('(min-width: 861px)').matches) return
    let mx = 0, my = 0, tick = false
    const apply = () => {
      tick = false
      const sy = Math.min(scrollY, innerHeight)
      scene.current?.style.setProperty('--px', `${mx * -10}px`); scene.current?.style.setProperty('--py', `${my * -8 + sy * .12}px`)
      journey.current?.style.setProperty('--jx', `${mx * 16}px`); journey.current?.style.setProperty('--jy', `${my * 12 + sy * .22}px`)
    }
    const queue = () => { if (!tick) { tick = true; requestAnimationFrame(apply) } }
    const move = (e: PointerEvent) => { mx = e.clientX / innerWidth - .5; my = e.clientY / innerHeight - .5; queue() }
    const h = hero.current
    h?.addEventListener('pointermove', move)
    addEventListener('scroll', queue, { passive: true })
    return () => { h?.removeEventListener('pointermove', move); removeEventListener('scroll', queue) }
  }, [])

  const all = careers.data ?? []
  const sample = ['doctor', 'graphic-designer', 'lawyer'].map((id) => all.find((c) => c.id === id)).filter(Boolean)
  const ofType = all.filter((c) => c.riasec[0] === type).map((c) => ({ ...c, f: quiz ? fit(c.riasec, quiz.scores) : null }))
  const t = g.types[type]

  return (
    <div className="pg-home">
      <section className="hero" ref={hero}>
        <div className="sky" aria-hidden="true" />
        <Stars />
        <div className="dawnline" aria-hidden="true" />
        <div className="scene" ref={scene} aria-hidden="true"><img src="/hero.jpg" alt="" fetchPriority="high" /></div>
        <div className="veil" aria-hidden="true" />
        <div className="journey" ref={journey} aria-label={tr('An example journey: interest code IRC, Science stream, JEE Main, then software engineer', 'एक उदाहरण सफ़र: रुचि कोड IRC, विज्ञान स्ट्रीम, JEE Main, फिर सॉफ़्टवेयर इंजीनियर')} role="img">
          <svg className="path" viewBox="0 0 1800 1192" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="tg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#2DD4BF" /><stop offset=".5" stopColor="#FF8A3D" /><stop offset="1" stopColor="#FFC857" /></linearGradient></defs>
            <path className="trail" d="M260 1080 C 520 1000, 640 860, 820 760 S 1060 520, 1140 430 S 1420 200, 1560 120" />
            <path className="trail-draw" d="M260 1080 C 520 1000, 640 860, 820 760 S 1060 520, 1140 430 S 1420 200, 1560 120" />
          </svg>
          <div className="jc glass" aria-hidden="true"><IconTile name="target" soft /><div><small>{tr('Your interest code', 'आपका रुचि कोड')}</small><b>IRC</b></div></div>
          <div className="jc glass" aria-hidden="true"><IconTile name="book" soft /><div><small>{tr('Stream', 'स्ट्रीम')}</small><b>{tr('Science', 'विज्ञान')}</b></div></div>
          <div className="jc glass" aria-hidden="true"><IconTile name="clipboard" soft /><div><small>{tr('Entrance exam', 'प्रवेश परीक्षा')}</small><b>JEE Main</b></div></div>
          <div className="jc glass" aria-hidden="true"><IconTile name="briefcase" /><div><small>{tr('Your goal', 'आपका लक्ष्य')}</small><b>{tr('Software Engineer', 'सॉफ़्टवेयर इंजीनियर')}</b></div></div>
          <p className="caption" aria-hidden="true">{tr('An example journey', 'एक उदाहरण सफ़र')}</p>
        </div>

        <div className="wrap">
          <div className="hero-copy">
            <span className="eyebrow fade-up" style={{ animationDelay: '.05s' }}>{tr('Career guidance after Class 10 and 12', 'कक्षा 10 और 12 के बाद करियर मार्गदर्शन')}</span>
            <h1 aria-label={tr('Discover your path. Shape your future.', 'अपना रास्ता खोजें। अपना भविष्य गढ़ें।')}>
              <span className="l" aria-hidden="true"><span>{tr('Discover your path.', 'अपना रास्ता खोजें।')}</span></span>
              <span className="l" aria-hidden="true"><span>{tr('Shape your future', 'अपना भविष्य गढ़ें')}<i className="star" /></span></span>
            </h1>
            <p className="lede fade-up" style={{ animationDelay: '.45s' }}>{tr('EduNiti helps you discover your strengths, explore career possibilities and find the right direction for your future.', 'EduNiti आपकी ताक़त पहचानने, करियर के रास्ते देखने और अपने भविष्य की सही दिशा चुनने में मदद करता है।')}</p>
            <div className="ctas fade-up" style={{ animationDelay: '.6s' }}>
              <Link className="btn" to="/advisor">{tr('Explore your career', 'अपना करियर देखें')}</Link>
              <Link className="btn btn-ghost" to="/assessments">{tr('Get started', 'शुरू करें')}</Link>
            </div>
            <p className="reassure fade-up" style={{ animationDelay: '.75s' }}><Icon name="check" />{tr('Free, and no sign-up needed.', 'मुफ़्त है, साइन अप की ज़रूरत नहीं।')}</p>
          </div>
        </div>
      </section>

      <section className="sec" style={{ paddingTop: 60 }}>
        <div className="wrap">
          <div className="sec-head">
            <span className="eyebrow rv">{tr('What you can do here', 'यहाँ आप क्या कर सकते हैं')}</span>
            <h2 className="rv" style={{ maxWidth: '20ch' }}>{tr('Four ways to find your direction.', 'अपनी दिशा खोजने के चार तरीक़े।')}</h2>
          </div>
          <div className="ways">
            <Link className="card hover way big rv" to="/assessments">
              <IconTile name="puzzle" />
              <h3>{tr('Know yourself first', 'पहले ख़ुद को जानें')}</h3>
              <p>{tr('Short assessments, the Interest Profile, the Stream Finder and the Aptitude Test, turn your answers into careers, a stream and next steps.', 'छोटे आकलन (रुचि प्रोफ़ाइल, स्ट्रीम फ़ाइंडर और एप्टीट्यूड टेस्ट) आपके जवाबों से करियर, स्ट्रीम और अगले क़दम बताते हैं।')}</p>
              <div className="mock glass" aria-hidden="true">
                <small>{tr('Statement 12 of 30', 'कथन 12 / 30')}</small>
                <p>{tr('I enjoy solving tricky maths or science problems.', 'मुझे गणित या विज्ञान के कठिन सवाल हल करना पसंद है।')}</p>
                <div className="dots"><span>1</span><span>2</span><span>3</span><span className="on">4</span><span>5</span></div>
                <div className="bar"><i /></div>
              </div>
              <span className="go">{tr('Take an assessment', 'आकलन दें')} <Icon name="arrow" /></span>
            </Link>
            <Link className="card hover way rv" style={{ ['--d' as string]: '80ms' }} to="/advisor">
              <IconTile name="compass" soft />
              <h3>{tr('Explore careers', 'करियर देखें')}</h3>
              <p>{all.length ? tr(`All ${all.length} careers with their stream, exams and skills.`, `सभी ${all.length} करियर, उनकी स्ट्रीम, परीक्षाएँ और कौशल के साथ।`) : tr('Every career with its stream, exams and skills.', 'हर करियर, उसकी स्ट्रीम, परीक्षाएँ और कौशल के साथ।')}</p>
              <div className="mini-list" aria-hidden="true">
                {sample.map((c) => <div key={c!.id}>{g.careerName(c!.id, c!.name)}<span className="tag grad">{c!.streams[0] ? g.streamName(c!.streams[0]) : ''}</span></div>)}
              </div>
              <span className="go">{tr('Open the explorer', 'करियर सूची खोलें')} <Icon name="arrow" /></span>
            </Link>
            <Link className="card hover way rv" style={{ ['--d' as string]: '160ms' }} to="/profile">
              <IconTile name="route" soft />
              <h3>{tr('Plan the road', 'रास्ते की योजना बनाएँ')}</h3>
              <p>{tr('Stream, exam, colleges and scholarships, in the order you need them.', 'स्ट्रीम, परीक्षा, कॉलेज और छात्रवृत्ति, उसी क्रम में जिसमें आपको चाहिए।')}</p>
              <div className="mini-road" aria-hidden="true"><span>{tr('Class 12', 'कक्षा 12')}</span><i /><span>JEE Main</span><i /><span>B.Tech</span><i /><span>{tr('Engineer', 'इंजीनियर')}</span></div>
              <span className="go">{tr('Get my advice', 'मेरी सलाह पाएँ')} <Icon name="arrow" /></span>
            </Link>
            <Link className="card hover way wide rv" style={{ ['--d' as string]: '240ms' }} to="/qna">
              <div className="txt"><IconTile name="chat" soft /><h3>{tr('Ask anything', 'कुछ भी पूछें')}</h3><p>{tr('Plain answers about streams, exams and scholarships, with the source shown.', 'स्ट्रीम, परीक्षाओं और छात्रवृत्तियों पर सीधे जवाब, स्रोत के साथ।')}</p><span className="go">{tr('Open Q&A', 'सवाल-जवाब खोलें')} <Icon name="arrow" /></span></div>
              <div className="bubbles" aria-hidden="true"><span className="me">{tr('Which exam for MBBS?', 'MBBS के लिए कौन-सी परीक्षा?')}</span><span className="bot">{tr('NEET (UG), run by the National Testing Agency.', 'NEET (UG), जिसे नेशनल टेस्टिंग एजेंसी आयोजित करती है।')}</span></div>
            </Link>
          </div>
        </div>
      </section>

      <section className="sec band sky-sec">
        <div className="wrap const">
          <div>
            <div className="sec-head" style={{ marginBottom: 24 }}>
              <span className="eyebrow rv">{tr('Six kinds of interest', 'छह तरह की रुचियाँ')}</span>
              <h2 className="rv">{tr('Which stars do you follow?', 'आप किन सितारों के पीछे चलते हैं?')}</h2>
              <p className="lede rv">{tr('Every career mixes six interest types. Pick one to see the careers it leads to.', 'हर करियर में छह तरह की रुचियाँ मिली होती हैं। कोई एक चुनें और देखें वह किन करियर की ओर ले जाती है।')}</p>
            </div>
            <div className="cmap rv" role="group" aria-label={tr('Interest types', 'रुचि के प्रकार')}>
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                {LINKS.map(([a, b]) => <line key={a + b} className={`ln ${a === type || b === type ? 'on' : ''}`} x1={POS[a][0]} y1={POS[a][1]} x2={POS[b][0]} y2={POS[b][1]} vectorEffect="non-scaling-stroke" />)}
              </svg>
              {TYPE_ORDER.map((c) => (
                <button key={c} type="button" className="node" aria-pressed={type === c} style={{ left: `${POS[c][0]}%`, top: `${POS[c][1]}%` }} onClick={() => setType(c)}>
                  <span className="s" />{g.types[c].short}
                </button>
              ))}
            </div>
          </div>
          <div className="card cpanel rv" aria-live="polite">
            <div className="swap" key={type} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <IconTile name={t.icon} />
              <h3>{tr(`${t.name}, the ${t.short.toLowerCase()}`, `${t.name}: ${t.short}`)}</h3>
              <p className="lede">{t.description}</p>
              <p className="note">{tr(`Leads to ${t.field.toLowerCase()}.`, `${t.field} की ओर ले जाता है।`)}{quiz && <> {tr('Your score:', 'आपका स्कोर:')} <b style={{ color: 'var(--text)' }}>{tr(`${Math.round(quiz.scores[type] ?? 0)} of 100`, `100 में से ${Math.round(quiz.scores[type] ?? 0)}`)}</b>.</>}</p>
              {careers.loading && <p className="loading">{tr('Loading careers…', 'करियर लोड हो रहे हैं…')}</p>}
              <ul>
                {ofType.slice(0, 5).map((c) => (
                  <li key={c.id}><Link to={`/advisor?career=${encodeURIComponent(c.id)}`}><span>{g.careerName(c.id, c.name)}</span>{c.f !== null ? <span className="fit">{c.f}</span> : <small>{tr('Details', 'विवरण')}</small>}</Link></li>
                ))}
              </ul>
              {!careers.loading && ofType.length === 0 && !careers.error && <p className="note">{tr('No careers of this type in our list yet.', 'हमारी सूची में अभी इस प्रकार के करियर नहीं हैं।')}</p>}
              <Link className="link" to="/assessment" style={{ marginTop: 6 }}>{quiz ? tr('See my full profile', 'मेरी पूरी प्रोफ़ाइल देखें') : tr('Find my strongest types', 'मेरे सबसे मज़बूत प्रकार खोजें')} <Icon name="arrow" /></Link>
            </div>
          </div>
        </div>
      </section>

      <section className="sec">
        <div className="wrap">
          <div className="sec-head center">
            <span className="eyebrow rv">{tr('How it works', 'यह कैसे काम करता है')}</span>
            <h2 className="rv">{tr('Three steps, about ten minutes.', 'तीन क़दम, लगभग दस मिनट।')}</h2>
          </div>
          <div className="steps rv">
            <span className="bar" aria-hidden="true" />
            <div className="step"><span className="n glass">1</span><h3>{tr('Take an assessment', 'आकलन दें')}</h3><p>{tr('Find your interest code and the stream that suits you.', 'अपना रुचि कोड और अपने लिए सही स्ट्रीम जानें।')}</p></div>
            <div className="step"><span className="n glass">2</span><h3>{tr('Explore your matches', 'अपने मेल देखें')}</h3><p>{tr('Careers ranked for you, with skills and qualifications.', 'आपके लिए क्रम में लगे करियर, कौशल और योग्यता के साथ।')}</p></div>
            <div className="step"><span className="n">3</span><h3>{tr('Get your advice', 'अपनी सलाह पाएँ')}</h3><p>{tr('Careers, colleges, exams and scholarships, with reasons.', 'करियर, कॉलेज, परीक्षाएँ और छात्रवृत्ति, कारणों के साथ।')}</p></div>
          </div>
        </div>
      </section>

      <section className="sunrise">
        <div className="narrow" style={{ position: 'relative' }}>
          <h2 className="rv">{tr('Your first step takes seven minutes.', 'आपका पहला क़दम सिर्फ़ सात मिनट का है।')}</h2>
          <p className="lede rv" style={{ marginInline: 'auto' }}>{tr('Start with the Interest Profile. Your answers stay in your browser.', 'रुचि प्रोफ़ाइल से शुरू करें। आपके जवाब आपके ब्राउज़र में ही रहते हैं।')}</p>
          <div className="ctas rv">
            <Link className="btn" to="/assessment">{tr('Start the Interest Profile', 'रुचि प्रोफ़ाइल शुरू करें')}</Link>
            <Link className="btn btn-ghost" to="/advisor">{tr('Explore careers first', 'पहले करियर देखें')}</Link>
          </div>
        </div>
      </section>
    </div>
  )
}
