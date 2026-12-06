import { useState, type ReactNode } from 'react'
import { api } from '../api'
import { Link } from 'react-router-dom'
import { Alert, CollegeCard, ExtLink, Icon, IconTile, PageHead, ScholarshipCard, ScoreBadge, useTitle } from '../components/ui'
import type { IconName } from '../components/icons'
import { useLang } from '../i18n'
import { useStore } from '../store'

function Section({ title, icon, children }: { title: string; icon: IconName; children: ReactNode }) {
  return (
    <section className="r-block">
      <h2 className="r-h"><IconTile name={icon} soft />{title}</h2>
      {children}
    </section>
  )
}

/** Keep this advice in the account. The student chooses to: its scholarships can reflect private details. */
function SaveAdvice() {
  const { user, result } = useStore()
  const [state, setState] = useState<'idle' | 'saving' | 'saved'>('idle')
  const [problem, setProblem] = useState('')
  const { t } = useLang()
  if (!result) return null
  if (!user) return <Link className="btn btn-soft" to="/login" state={{ from: '/results' }}>{t('Log in to save this advice', 'यह सलाह सेव करने के लिए लॉग इन करें')}</Link>
  const save = async () => {
    setState('saving')
    setProblem('')
    try { await api.saveAdvice(result); setState('saved') } catch (e) { setProblem((e as Error).message); setState('idle') }
  }
  return (
    <>
      <button type="button" className="btn btn-soft" disabled={state !== 'idle'} onClick={() => void save()}>
        <Icon name={state === 'saved' ? 'check' : 'heart'} />{state === 'saved' ? t('Saved to your account', 'आपके खाते में सेव हुई') : state === 'saving' ? t('Saving…', 'सेव हो रही है…') : t('Save this advice', 'यह सलाह सेव करें')}
      </button>
      {state === 'saved' && <Link className="link" to="/account">{t('See saved advice', 'सेव की गई सलाह देखें')}</Link>}
      {problem && <Alert>{problem}</Alert>}
    </>
  )
}

function Steps({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null
  return (
    <div className="card">
      <h3 style={{ marginBottom: 12 }}>{title}</h3>
      <ul className="reasons">{items.map((s, i) => <li key={i}><Icon name="check" />{s}</li>)}</ul>
    </div>
  )
}

const DISCLAIMER_HI: Record<string, string> = {
  'This is guidance, not a guarantee of admission or funding.': 'यह मार्गदर्शन है, प्रवेश या आर्थिक मदद की गारंटी नहीं।',
  'Check fees, dates and eligibility on the official website before applying.': 'आवेदन से पहले फ़ीस, तारीख़ें और योग्यता आधिकारिक वेबसाइट पर जाँचें।',
  'Some colleges, careers or scholarships shown are sample data that has not been verified yet.': 'दिखाए गए कुछ कॉलेज, करियर या छात्रवृत्तियाँ नमूना डेटा हैं, जिन्हें अभी जाँचा नहीं गया है।',
}

export default function Results() {
  const { lang, t } = useLang()
  useTitle(t('Your advice', 'आपकी सलाह'))
  const { result: r, user } = useStore()
  if (!r) {
    return (
      <div className="pg-results">
        <PageHead crumbs={[[t('My Plan', 'मेरी योजना'), '/profile'], [t('Your advice', 'आपकी सलाह')]]} title={t('Your advice', 'आपकी सलाह')} />
        <div className="wrap page-body">
          <Alert>{t('There is no advice to show. Advice is only kept if you save it to your account, so a page refresh clears it.', 'दिखाने के लिए कोई सलाह नहीं है। सलाह तभी रहती है जब आप उसे अपने खाते में सेव करें, इसलिए पेज रिफ़्रेश करने पर वह हट जाती है।')}</Alert>
          <div className="res-actions">
            <Link className="btn" to="/profile">{t('Get my advice', 'मेरी सलाह पाएँ')}</Link>
            {user && <Link className="btn btn-soft" to="/account">{t('Open saved advice', 'सेव की गई सलाह खोलें')}</Link>}
          </div>
        </div>
      </div>
    )
  }
  const exams = new Map(r.exams.map((e) => [e.id, e.name]))
  return (
    <div className="pg-results">
      <PageHead crumbs={[[t('My Plan', 'मेरी योजना'), '/profile'], [t('Your advice', 'आपकी सलाह')]]}
        eyebrow={t(`After Class ${r.mode === 'class10' ? '10' : '12'}, ${r.district ? `${r.district}, ` : ''}${r.state_name}`, `कक्षा ${r.mode === 'class10' ? '10' : '12'} के बाद, ${r.district ? `${r.district}, ` : ''}${r.state_name}`)}
        title={r.recommended_path}
        art={[['route', 100, 80, 20, ''], ['flag', 64, 232, 124, 't'], ['trend', 56, 24, 170, '']]}>
        <ul className="rationale">{r.rationale.map((x, i) => <li key={i}><Icon name="check" />{x}</li>)}</ul>
      </PageHead>
      <div className="wrap page-body">
        <div className="note box"><ul className="list-reset" style={{ display: 'grid', gap: 4 }}>{r.disclaimers.map((d) => <li key={d}>{lang === 'hi' ? DISCLAIMER_HI[d] ?? d : d}</li>)}</ul></div>

        <Section title={t('Career roadmap', 'करियर रोडमैप')} icon="route">
          <ul className="list-reset" style={{ display: 'grid', gap: 22 }}>
            {r.careers.map((c) => (
              <li key={c.career_id} className="card career-road">
                <div className="cr-head">
                  <div><h3>{c.name}</h3><p className="note">{c.fit_reason}</p></div>
                  <ScoreBadge score={c.match_score} />
                </div>
                <ol className="road list-reset">
                  {c.roadmap.map((s, i) => (
                    <li key={i} className={`stage ${i === c.roadmap.length - 1 ? 'goal' : ''}`}>
                      <span className="pin" aria-hidden="true">{i + 1}</span>
                      <h4>{s.title}</h4><p>{s.detail}</p>
                    </li>
                  ))}
                </ol>
                {c.exam_ids.length > 0 && <p className="note"><strong>{t('Exams:', 'परीक्षाएँ:')}</strong> {c.exam_ids.map((e) => exams.get(e) ?? e).join(', ')}</p>}
                {c.starter_roles.length > 0 && <p className="note"><strong>{t('First jobs:', 'पहली नौकरियाँ:')}</strong> {c.starter_roles.join(', ')}</p>}
              </li>
            ))}
          </ul>
        </Section>

        <Section title={t('Colleges', 'कॉलेज')} icon="school">
          {r.colleges.length === 0
            ? <p className="empty">{t('No college in our list teaches a course for these careers yet. Try the Colleges page to search by course.', 'हमारी सूची में अभी कोई कॉलेज इन करियर का कोर्स नहीं पढ़ाता। कोर्स से खोजने के लिए कॉलेज पेज देखें।')}</p>
            : <ul className="grid g2 list-reset">{r.colleges.map((c) => <CollegeCard key={c.id} c={c} />)}</ul>}
        </Section>

        <Section title={t('Scholarships to check', 'देखने लायक़ छात्रवृत्तियाँ')} icon="award">
          {r.scholarships.length === 0
            ? <p className="empty">{t('None matched. Adding category and gender can show schemes meant for specific groups.', 'कोई मेल नहीं मिला। वर्ग और लिंग जोड़ने से ख़ास समूहों की योजनाएँ दिख सकती हैं।')}</p>
            : <ul className="list-reset" style={{ display: 'grid', gap: 16 }}>{r.scholarships.map((s) => <ScholarshipCard key={s.id} s={s} />)}</ul>}
        </Section>

        {r.exams.length > 0 && (
          <Section title={t('Entrance exams', 'प्रवेश परीक्षाएँ')} icon="clipboard">
            <ul className="list-reset" style={{ display: 'grid', gap: 10 }}>
              {r.exams.map((e) => (
                <li key={e.id} className="card exam-row">
                  <span><b>{e.name}</b> <span className="note">{e.conducting_body}</span></span>
                  <ExtLink url={e.official_url}>{t('Official website', 'आधिकारिक वेबसाइट')}</ExtLink>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section title={t('What to do next', 'आगे क्या करें')} icon="flag">
          <div className="grid g2">
            <Steps title={t('In the next 2 weeks', 'अगले 2 हफ़्तों में')} items={r.next_steps_2_weeks} />
            <Steps title={t('In the next 3 months', 'अगले 3 महीनों में')} items={r.next_steps_3_months} />
          </div>
        </Section>

        <div className="no-print res-actions" style={{ marginTop: 36 }}>
          <button type="button" className="btn" onClick={() => window.print()}>{t('Print or save as PDF', 'प्रिंट करें या PDF में सेव करें')}</button>
          <SaveAdvice />
          <Link className="btn btn-soft" to="/profile">{t('Change my details', 'मेरी जानकारी बदलें')}</Link>
        </div>
      </div>
    </div>
  )
}
