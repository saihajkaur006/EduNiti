import { useEffect, useState } from 'react'
import { api } from '../api'
import { Alert, CollegeCard, Field, Loading, PageHead, Select, useTitle } from '../components/ui'
import { useLoad } from '../useLoad'
import { useLang } from '../i18n'
import { STREAMS, localise } from './Profile'

export default function Colleges() {
  const { lang, t } = useLang()
  const hi = lang === 'hi'
  useTitle(t('Colleges', 'कॉलेज'))
  const states = useLoad(api.states, 'states')
  const [f, setF] = useState({ state: '', district: '', stream: '', level: '', q: '' })
  const [q, setQ] = useState('') // sent to the server only after typing pauses
  useEffect(() => {
    const timer = setTimeout(() => setQ(f.q.trim()), 300)
    return () => clearTimeout(timer)
  }, [f.q])
  const params = { ...f, q }
  const { data, error, loading, retry } = useLoad((s) => api.colleges(params, s), JSON.stringify(params))
  const districts = states.data?.find((s) => s.code === f.state)?.districts ?? []

  return (
    <div className="pg-colleges">
      <PageHead crumbs={[[t('Career Advisor', 'करियर सलाहकार'), '/advisor'], [t('Colleges', 'कॉलेज')]]} title={hi ? <>पूरे भारत के <span className="grad-text">कॉलेज।</span></> : <>Colleges <span className="grad-text">across India.</span></>}
        lede={states.data && states.data.length > 10
          ? t(`Universities, colleges, polytechnics and more in all ${states.data.length} states and union territories, from the government's AISHE directory, best NIRF rank first. Pick a state and district to narrow it down.`,
              `सरकार की AISHE सूची से सभी ${states.data.length} राज्यों और केंद्र शासित प्रदेशों के विश्वविद्यालय, कॉलेज, पॉलिटेक्निक और बहुत कुछ, सबसे अच्छी NIRF रैंक पहले। सूची छोटी करने के लिए राज्य और ज़िला चुनें।`)
          : t(`Courses, fees and links for colleges in our list. ${states.data ? `We cover ${states.data.map((s) => s.name).join(' and ')} so far.` : ''}`, 'हमारी सूची के कॉलेजों के कोर्स, फ़ीस और लिंक।')}
        art={[['school', 100, 80, 20, ''], ['pin', 64, 232, 124, 't'], ['book', 56, 24, 170, '']]} />
      <section className="light page-body">
        <div className="wrap">
          {states.error && <Alert onRetry={states.retry}>{states.error}</Alert>}
          <div className="card filters">
            <Field label={t('State', 'राज्य')}><Select value={f.state} onChange={(state) => setF({ ...f, state, district: '' })} empty={t('All states', 'सभी राज्य')} options={(states.data ?? []).map((s) => [s.code, s.name])} /></Field>
            <Field label={t('District', 'ज़िला')}><Select value={f.district} onChange={(district) => setF({ ...f, district })} empty={t('All districts', 'सभी ज़िले')} options={districts.map((d) => [d, d])} /></Field>
            <Field label={t('Stream', 'स्ट्रीम')}><Select value={f.stream} onChange={(stream) => setF({ ...f, stream })} empty={t('Any stream', 'कोई भी स्ट्रीम')} options={localise(STREAMS, hi)} /></Field>
            <Field label={t('Course level', 'कोर्स का स्तर')}><Select value={f.level} onChange={(level) => setF({ ...f, level })} empty={t('Any level', 'कोई भी स्तर')} options={[['diploma', t('Diploma after Class 10', 'कक्षा 10 के बाद डिप्लोमा')], ['diploma12', t('Diploma after Class 12', 'कक्षा 12 के बाद डिप्लोमा')], ['ug', t('Degree (UG)', 'डिग्री (UG)')], ['certificate', t('Certificate', 'सर्टिफ़िकेट')], ['pg', t('Postgraduate', 'स्नातकोत्तर')]]} /></Field>
            <Field label={t('Name', 'नाम')}><input type="search" className="input" value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} maxLength={80} /></Field>
          </div>
          {error && <Alert onRetry={retry}>{error}</Alert>}
          {loading && <Loading>{t('Finding colleges…', 'कॉलेज खोजे जा रहे हैं…')}</Loading>}
          {data && !loading && !error && (
            <>
              <p role="status" className="count">{data.length === 0 ? t('No colleges match. Try removing a filter.', 'कोई कॉलेज मेल नहीं खाता। कोई फ़िल्टर हटाकर देखें।') : data.length >= 50 ? t('Showing the top 50, best NIRF rank first. Choose a state, district or course, or type a name, to narrow it down.', 'सबसे ऊपर के 50 दिख रहे हैं, सबसे अच्छी NIRF रैंक पहले। सूची छोटी करने के लिए राज्य, ज़िला या कोर्स चुनें, या नाम लिखें।') : t(`${data.length} college${data.length === 1 ? '' : 's'}`, `${data.length} कॉलेज`)}</p>
              <h2 className="sr">{t('Colleges found', 'मिले कॉलेज')}</h2>
              <ul className="grid g3 list-reset">{data.map((c) => <CollegeCard key={c.id} c={c} />)}</ul>
            </>
          )}
          <p className="note" style={{ marginTop: 26 }}>{t("Institutions from the Ministry of Education's AISHE directory, ranks from NIRF 2025. Courses are AISHE's lists, or estimated where it has none. Check fees and admission rules on each college's website.", 'संस्थान शिक्षा मंत्रालय की AISHE सूची से, रैंक NIRF 2025 से। कोर्स AISHE की सूची के हैं, या जहाँ सूची नहीं है वहाँ अनुमानित। फ़ीस और प्रवेश नियम हर कॉलेज की वेबसाइट पर जाँचें।')}</p>
        </div>
      </section>
    </div>
  )
}
