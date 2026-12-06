import { IconTile, Icon, PageHead, useTitle } from '../components/ui'
import type { IconName } from '../components/icons'
import { useLang } from '../i18n'

// [icon, heading, items], each text as [English, Hindi]
type B = [string, string]
const GROUPS: [IconName, B, [B, B, string][]][] = [
  ['file', ['Entrance exams', 'प्रवेश परीक्षाएँ'], [
    [['National Testing Agency', 'नेशनल टेस्टिंग एजेंसी'], ['Notices and registration for JEE Main, NEET (UG) and CUET (UG).', 'JEE Main, NEET (UG) और CUET (UG) की सूचनाएँ और पंजीकरण।'], 'https://nta.ac.in'],
    [['Consortium of NLUs', 'NLU कंसोर्टियम'], ['CLAT, the entrance exam for national law universities.', 'CLAT, राष्ट्रीय विधि विश्वविद्यालयों की प्रवेश परीक्षा।'], 'https://consortiumofnlus.ac.in'],
    [['UPSC', 'UPSC'], ['NDA and other exams run by the Union Public Service Commission.', 'संघ लोक सेवा आयोग की NDA और अन्य परीक्षाएँ।'], 'https://upsc.gov.in'],
  ]],
  ['book', ['Free study material', 'मुफ़्त पढ़ाई सामग्री'], [
    [['NCERT textbooks', 'NCERT किताबें'], ['Free textbooks for Class 1 to 12, the base for most entrance exams.', 'कक्षा 1 से 12 की मुफ़्त किताबें, ज़्यादातर प्रवेश परीक्षाओं की नींव।'], 'https://ncert.nic.in/textbook.php'],
    [['SWAYAM', 'स्वयं (SWAYAM)'], ['Free online courses from Indian universities and IITs.', 'भारतीय विश्वविद्यालयों और IIT के मुफ़्त ऑनलाइन कोर्स।'], 'https://swayam.gov.in'],
    [['DIKSHA', 'दीक्षा (DIKSHA)'], ['Lessons, practice and videos for school students.', 'स्कूली छात्रों के लिए पाठ, अभ्यास और वीडियो।'], 'https://diksha.gov.in'],
  ]],
  ['award', ['Scholarships and colleges', 'छात्रवृत्ति और कॉलेज'], [
    [['National Scholarship Portal', 'नेशनल स्कॉलरशिप पोर्टल'], ['Apply for central scholarship schemes in one place.', 'केंद्र की छात्रवृत्ति योजनाओं के लिए एक ही जगह आवेदन करें।'], 'https://scholarships.gov.in'],
    [['AICTE', 'AICTE'], ['Approved technical colleges and the AICTE scholarships.', 'मान्य तकनीकी कॉलेज और AICTE छात्रवृत्तियाँ।'], 'https://www.aicte-india.org'],
  ]],
  ['compass', ['Career information', 'करियर की जानकारी'], [
    [['National Career Service', 'नेशनल करियर सर्विस'], ['Job listings, career guidance and counselling from the Ministry of Labour.', 'श्रम मंत्रालय से नौकरियाँ, करियर मार्गदर्शन और परामर्श।'], 'https://www.ncs.gov.in'],
  ]],
]

export default function Resources() {
  const { lang, t } = useLang()
  const L = lang === 'hi' ? 1 : 0
  useTitle(t('Learning resources', 'पढ़ाई के साधन'))
  return (
    <div className="pg-resources">
      <PageHead crumbs={[[t('Career Advisor', 'करियर सलाहकार'), '/advisor'], [t('Learning resources', 'पढ़ाई के साधन')]]} title={L ? <>सीखें और तैयारी करें, <span className="grad-text">मुफ़्त में।</span></> : <>Learn and prepare, <span className="grad-text">for free.</span></>}
        lede={t('Official government websites for exams, scholarships, free courses and career information.', 'परीक्षाओं, छात्रवृत्ति, मुफ़्त कोर्स और करियर की जानकारी के लिए सरकारी वेबसाइटें।')}
        art={[['library', 100, 80, 20, ''], ['book', 64, 232, 124, 't'], ['bulb', 56, 24, 170, '']]} />
      <section className="light page-body">
        <div className="wrap">
          {GROUPS.map(([ic, h, items]) => (
            <div key={h[0]} className="group">
              <h2 className="rv"><IconTile name={ic} soft />{h[L]}</h2>
              <div className="grid g3">
                {items.map(([n, d, u], i) => (
                  <a key={u} className="card res rv" style={{ ['--d' as string]: `${i * 70}ms` }} href={u} target="_blank" rel="noreferrer">
                    <h3>{n[L]}</h3><p>{d[L]}</p><span className="host"><Icon name="link" />{new URL(u).hostname.replace(/^www\./, '')}</span>
                  </a>
                ))}
              </div>
            </div>
          ))}
          <p className="note box">{t('These are official websites. EduNiti is not connected to them.', 'ये आधिकारिक वेबसाइटें हैं। EduNiti इनसे जुड़ा नहीं है।')}</p>
        </div>
      </section>
    </div>
  )
}
