import { useState } from 'react'
import { Link } from 'react-router-dom'
import { PageHead, useTitle } from '../components/ui'
import { useLang } from '../i18n'

// Example stories, written to show how a road can look. They are not real students, so the page says so.
// Replace them with real, consented student stories.
type Story = { av: string; name: [string, string]; place: [string, string]; stream: string; quote: [string, string]; road: [string, string][] }
const STORIES: Story[] = [
  { av: 'AK', name: ['Aman', 'अमन'], place: ['Jammu', 'जम्मू'], stream: 'science',
    quote: ['I liked maths but had no idea which exams mattered. Seeing JEE Main and two good colleges, with fees, made it real.', 'मुझे गणित पसंद था पर पता नहीं था कि कौन-सी परीक्षाएँ मायने रखती हैं। JEE Main और फ़ीस के साथ दो अच्छे कॉलेज देखकर सब साफ़ हो गया।'],
    road: [['Science', 'विज्ञान'], ['JEE Main', 'JEE Main'], ['B.E.', 'B.E.'], ['Software Engineer', 'सॉफ़्टवेयर इंजीनियर']] },
  { av: 'PS', name: ['Priya', 'प्रिया'], place: ['Delhi', 'दिल्ली'], stream: 'commerce',
    quote: ["The quiz said I'm Enterprising and Artistic. I had never thought about marketing as a career. Now I have a plan.", 'क्विज़ ने बताया कि मैं उद्यमी और कलात्मक हूँ। मैंने मार्केटिंग को करियर के रूप में कभी सोचा ही नहीं था। अब मेरे पास एक योजना है।'],
    road: [['Commerce', 'वाणिज्य'], ['CUET', 'CUET'], ['BBA', 'BBA'], ['Marketing Manager', 'मार्केटिंग मैनेजर']] },
  { av: 'RM', name: ['Rohan', 'रोहन'], place: ['Srinagar', 'श्रीनगर'], stream: 'vocational',
    quote: ['I wanted to start working sooner. A diploma after Class 10 leads to electrician and site jobs, and that suits me.', 'मैं जल्दी काम शुरू करना चाहता था। कक्षा 10 के बाद डिप्लोमा इलेक्ट्रीशियन और साइट की नौकरियों तक ले जाता है, और यह मेरे लिए ठीक है।'],
    road: [['Class 10', 'कक्षा 10'], ['Diploma', 'डिप्लोमा'], ['Electrical Technician', 'इलेक्ट्रिकल टेक्नीशियन']] },
  { av: 'SF', name: ['Sana', 'सना'], place: ['Anantnag', 'अनंतनाग'], stream: 'arts',
    quote: ["I asked about scholarships in Hindi and got the official link. My family didn't know these schemes existed.", 'मैंने हिन्दी में छात्रवृत्ति के बारे में पूछा और आधिकारिक लिंक मिला। मेरे परिवार को पता ही नहीं था कि ऐसी योजनाएँ हैं।'],
    road: [['Arts', 'कला'], ['CLAT', 'CLAT'], ['BA LLB', 'BA LLB'], ['Lawyer', 'वकील']] },
  { av: 'NK', name: ['Neha', 'नेहा'], place: ['North Delhi', 'उत्तरी दिल्ली'], stream: 'commerce',
    quote: ['I was good with numbers and liked order. CA Foundation felt scary, but the road broke it into steps.', 'मैं संख्याओं में अच्छी थी और मुझे व्यवस्था पसंद थी। CA Foundation डरावना लगता था, पर रोडमैप ने उसे क़दमों में बाँट दिया।'],
    road: [['Commerce', 'वाणिज्य'], ['CA Foundation', 'CA Foundation'], ['Chartered Accountant', 'चार्टर्ड अकाउंटेंट']] },
  { av: 'IB', name: ['Irfan', 'इरफ़ान'], place: ['Baramulla', 'बारामूला'], stream: 'arts',
    quote: ['Teaching was always my thing. The road showed a degree college to aim for and a central scholarship to check.', 'पढ़ाना हमेशा से मेरी पसंद था। रोडमैप ने एक डिग्री कॉलेज और देखने लायक़ एक केंद्रीय छात्रवृत्ति दिखाई।'],
    road: [['Arts', 'कला'], ['CUET', 'CUET'], ['B.A.', 'B.A.'], ['Teacher', 'शिक्षक']] },
]
const FILTERS: [string, string, string][] = [['', 'All stories', 'सभी कहानियाँ'], ['science', 'Science', 'विज्ञान'], ['commerce', 'Commerce', 'वाणिज्य'], ['arts', 'Arts', 'कला'], ['vocational', 'Vocational', 'व्यावसायिक']]

export default function Stories() {
  const { lang, t } = useLang()
  const L = lang === 'hi' ? 1 : 0
  useTitle(t('My Stories', 'कहानियाँ'))
  const [f, setF] = useState('')
  const shown = STORIES.filter((s) => !f || s.stream === f)
  return (
    <div className="pg-stories">
      <PageHead eyebrow={t('My Stories', 'कहानियाँ')} title={L ? <>दूसरे छात्रों के <span className="grad-text">चुने रास्ते।</span></> : <>Roads other <span className="grad-text">students took.</span></>}
        lede={t('How students chose a stream, an exam and a college. These are example stories with made-up characters, written to show how a road can look.', 'छात्रों ने स्ट्रीम, परीक्षा और कॉलेज कैसे चुने। ये काल्पनिक पात्रों वाली उदाहरण कहानियाँ हैं, यह दिखाने के लिए कि एक रास्ता कैसा दिख सकता है।')}
        art={[['quote', 100, 80, 20, ''], ['cap', 70, 230, 120, 't'], ['star', 56, 20, 168, '']]} />
      <section className="light page-body">
        <div className="wrap">
          <h2 className="sr">{t('Stories', 'कहानियाँ')}</h2>
          <article className="card featured rv">
            <div className="side">
              <span className="tag grad">{t('Featured example', 'ख़ास उदाहरण')}</span>
              <blockquote>“{t("Biology was my favourite subject, but I didn't know the steps. The road showed NEET, how long to prepare, and nursing as a second option.", 'जीवविज्ञान मेरा पसंदीदा विषय था, पर मुझे क़दम नहीं पता थे। रोडमैप ने NEET, तैयारी में कितना समय लगेगा, और दूसरे विकल्प के रूप में नर्सिंग दिखाई।')}”</blockquote>
              <div className="who"><span className="av" aria-hidden="true">VT</span><div><b>{t('Vikram', 'विक्रम')}</b><small>{t('Kathua, Jammu and Kashmir. Class 12 Science.', 'कठुआ, जम्मू और कश्मीर। कक्षा 12 विज्ञान।')}</small></div></div>
            </div>
            <div className="art"><div className="glow" aria-hidden="true" />
              <ol className="trail list-reset" aria-label={t("Vikram's road", 'विक्रम का रास्ता')}><li><i>1</i>{t('Class 12 Science', 'कक्षा 12 विज्ञान')}</li><li><i>2</i>NEET (UG)</li><li><i>3</i>MBBS</li><li><i aria-hidden="true">★</i>{t('Doctor', 'डॉक्टर')}</li></ol>
            </div>
          </article>
          <div className="chips" role="group" aria-label={t('Filter stories by stream', 'स्ट्रीम से कहानियाँ छाँटें')} style={{ marginBottom: 22 }}>
            {FILTERS.map(([k, en, hi]) => <button key={k} type="button" className="chip" aria-pressed={f === k} onClick={() => setF(k)}>{L ? hi : en}</button>)}
          </div>
          <p className="count" role="status">{t(`Showing ${shown.length} of ${STORIES.length} example stories`, `${STORIES.length} में से ${shown.length} उदाहरण कहानियाँ`)}</p>
          <div className="stories-grid">
            {shown.map((s, i) => (
              <article key={s.av} className="card hover story rv" style={{ ['--d' as string]: `${(i % 3) * 70}ms` }}>
                <div className="who"><span className="av" aria-hidden="true">{s.av}</span><div><b>{s.name[L]}</b><small>{s.place[L]}. {t('Example', 'उदाहरण')}</small></div></div>
                <blockquote>“{s.quote[L]}”</blockquote>
                <div className="steps-mini">{s.road.map((r, k) => <span key={r[0]} style={{ display: 'contents' }}>{k > 0 && <span aria-hidden="true">→</span>}<span className={`tag ${k === s.road.length - 1 ? 'grad' : ''}`}>{r[L]}</span></span>)}</div>
              </article>
            ))}
          </div>
          <div className="card share rv">
            <div><h3>{t('Start your own story', 'अपनी कहानी शुरू करें')}</h3><p className="note">{t('Take the Interest Profile and see where your road could lead.', 'रुचि प्रोफ़ाइल दें और देखें आपका रास्ता कहाँ ले जा सकता है।')}</p></div>
            <Link className="btn" to="/assessment">{t('Start the Interest Profile', 'रुचि प्रोफ़ाइल शुरू करें')}</Link>
          </div>
        </div>
      </section>
    </div>
  )
}
