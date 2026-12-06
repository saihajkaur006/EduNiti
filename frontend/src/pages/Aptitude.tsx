import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import Flow, { type Answers, type Step } from '../components/Flow'
import { Icon, PageHead, useTitle } from '../components/ui'
import { useLang } from '../i18n'
import { draft } from '../store'

/* A short practice aptitude test: 8 numerical, 8 verbal and 8 logical questions, written for EduNiti.
   It is scored here in the browser; nothing is sent anywhere. The time taken is shown but not enforced. */

type Part = 'numerical' | 'verbal' | 'logical'
interface Q { id: string; part: Part; q: string; options: string[]; answer: number; why: string; hi?: { q: string; options?: string[]; why: string } }

const PARTS: Record<Part, { name: string; strong: string; leads: string[]; hi: { name: string; strong: string; leads: string[] } }> = {
  numerical: { name: 'Numerical', strong: 'You work well with numbers, percentages and ratios.',
    leads: ['Chartered Accountant', 'Data Scientist', 'Engineer', 'Actuary'],
    hi: { name: 'संख्यात्मक', strong: 'आप संख्याओं, प्रतिशत और अनुपात के साथ अच्छा काम करते हैं।', leads: ['चार्टर्ड अकाउंटेंट', 'डेटा साइंटिस्ट', 'इंजीनियर', 'एक्चुअरी'] } },
  verbal: { name: 'Verbal', strong: 'You understand words, meanings and sentences well.',
    leads: ['Lawyer', 'Journalist', 'Teacher', 'Content Writer'],
    hi: { name: 'भाषिक', strong: 'आप शब्दों, अर्थों और वाक्यों को अच्छी तरह समझते हैं।', leads: ['वकील', 'पत्रकार', 'शिक्षक', 'कंटेंट राइटर'] } },
  logical: { name: 'Logical', strong: 'You spot patterns and reason step by step.',
    leads: ['Software Engineer', 'Engineer', 'Lawyer', 'Data Scientist'],
    hi: { name: 'तार्किक', strong: 'आप पैटर्न पहचानते हैं और क़दम-दर-क़दम तर्क करते हैं।', leads: ['सॉफ़्टवेयर इंजीनियर', 'इंजीनियर', 'वकील', 'डेटा साइंटिस्ट'] } },
}
const part = (p: Part, hi: boolean) => (hi ? PARTS[p].hi : PARTS[p])
const qText = (q: Q, hi: boolean) => ({ q: hi && q.hi ? q.hi.q : q.q, options: hi && q.hi?.options ? q.hi.options : q.options, why: hi && q.hi ? q.hi.why : q.why })

const QUESTIONS: Q[] = [
  { id: 'n1', part: 'numerical', q: 'What is 15% of 240?', options: ['24', '36', '30', '40'], answer: 1, why: '10% of 240 is 24 and 5% is 12, so 15% is 36.', hi: { q: '240 का 15% कितना है?', why: '240 का 10% है 24 और 5% है 12, इसलिए 15% है 36।' } },
  { id: 'n2', part: 'numerical', q: 'A shirt costs ₹800 after a 20% discount. What was the price before the discount?', options: ['₹960', '₹1,040', '₹1,000', '₹1,200'], answer: 2, why: '₹800 is 80% of the price, so the price is 800 ÷ 0.8 = ₹1,000.', hi: { q: '20% छूट के बाद एक शर्ट ₹800 की है। छूट से पहले उसकी क़ीमत क्या थी?', why: '₹800 असली क़ीमत का 80% है, इसलिए क़ीमत = 800 ÷ 0.8 = ₹1,000।' } },
  { id: 'n3', part: 'numerical', q: 'What comes next? 3, 7, 15, 31, …', options: ['47', '62', '64', '63'], answer: 3, why: 'Each number is double the one before, plus 1: 31 × 2 + 1 = 63.', hi: { q: 'आगे क्या आएगा? 3, 7, 15, 31, …', why: 'हर संख्या पिछली की दुगुनी है, फिर 1 जोड़ें: 31 × 2 + 1 = 63।' } },
  { id: 'n4', part: 'numerical', q: 'Boys and girls in a class of 40 are in the ratio 3 : 5. How many girls are there?', options: ['25', '15', '24', '30'], answer: 0, why: 'There are 3 + 5 = 8 parts, each of 40 ÷ 8 = 5 students. Girls: 5 × 5 = 25.', hi: { q: '40 छात्रों की कक्षा में लड़कों और लड़कियों का अनुपात 3 : 5 है। कितनी लड़कियाँ हैं?', why: 'कुल 3 + 5 = 8 भाग हैं, हर भाग 40 ÷ 8 = 5 छात्र। लड़कियाँ: 5 × 5 = 25।' } },
  { id: 'n5', part: 'numerical', q: 'A train covers 180 km in 3 hours. At the same speed, how far does it go in 5 hours?', options: ['270 km', '300 km', '320 km', '360 km'], answer: 1, why: 'Speed is 180 ÷ 3 = 60 km an hour, so 5 hours is 300 km.', hi: { q: 'एक ट्रेन 3 घंटे में 180 किमी जाती है। उसी गति से 5 घंटे में कितनी दूर जाएगी?', options: ['270 किमी', '300 किमी', '320 किमी', '360 किमी'], why: 'गति = 180 ÷ 3 = 60 किमी प्रति घंटा, इसलिए 5 घंटे में 300 किमी।' } },
  { id: 'n6', part: 'numerical', q: 'What is the average of 12, 18, 20 and 30?', options: ['18', '19', '21', '20'], answer: 3, why: 'The total is 80, and 80 ÷ 4 = 20.', hi: { q: '12, 18, 20 और 30 का औसत क्या है?', why: 'कुल 80 है, और 80 ÷ 4 = 20।' } },
  { id: 'n7', part: 'numerical', q: '4 pens cost ₹60. How much do 7 pens cost?', options: ['₹95', '₹105', '₹100', '₹110'], answer: 1, why: 'One pen costs ₹15, so 7 pens cost ₹105.', hi: { q: '4 पेन ₹60 के हैं। 7 पेन कितने के होंगे?', why: 'एक पेन ₹15 का है, इसलिए 7 पेन ₹105 के।' } },
  { id: 'n8', part: 'numerical', q: 'What is the simple interest on ₹5,000 at 8% a year for 2 years?', options: ['₹800', '₹400', '₹850', '₹1,000'], answer: 0, why: '8% of ₹5,000 is ₹400 a year, so ₹800 for 2 years.', hi: { q: '₹5,000 पर 8% सालाना दर से 2 साल का साधारण ब्याज कितना होगा?', why: '₹5,000 का 8% = ₹400 हर साल, इसलिए 2 साल में ₹800।' } },

  { id: 'v1', part: 'verbal', q: 'Which word is closest in meaning to "rapid"?', options: ['Calm', 'Late', 'Quick', 'Rough'], answer: 2, why: '"Rapid" means fast, so "quick".', hi: { q: '"शीघ्र" शब्द का अर्थ किसके सबसे क़रीब है?', options: ['शांत', 'देर से', 'जल्दी', 'खुरदुरा'], why: '"शीघ्र" का अर्थ है तेज़ी से, यानी "जल्दी"।' } },
  { id: 'v2', part: 'verbal', q: 'Which word is the opposite of "generous"?', options: ['Selfish', 'Kind', 'Wealthy', 'Honest'], answer: 0, why: 'A generous person gives freely; a selfish person does not.', hi: { q: '"उदार" का विलोम शब्द कौन-सा है?', options: ['स्वार्थी', 'दयालु', 'अमीर', 'ईमानदार'], why: 'उदार व्यक्ति खुलकर देता है; स्वार्थी नहीं देता।' } },
  { id: 'v3', part: 'verbal', q: 'Book is to reading as fork is to …', options: ['cooking', 'kitchen', 'spoon', 'eating'], answer: 3, why: 'A book is used for reading; a fork is used for eating.', hi: { q: 'किताब का संबंध पढ़ने से है, वैसे ही काँटे (फ़ोर्क) का संबंध है …', options: ['पकाने से', 'रसोई से', 'चम्मच से', 'खाने से'], why: 'किताब पढ़ने के लिए होती है; काँटा खाने के लिए।' } },
  { id: 'v4', part: 'verbal', q: 'Which word is spelled correctly?', options: ['Neccessary', 'Necessary', 'Necesary', 'Nesessary'], answer: 1, why: '"Necessary" has one c and a double s.', hi: { q: 'कौन-सा शब्द सही वर्तनी में लिखा है?', options: ['आशीरवाद', 'आशीर्वाद', 'आर्शीवाद', 'आशिर्वाद'], why: 'सही वर्तनी "आशीर्वाद" है: "र" का आधा रूप "व" के ऊपर आता है।' } },
  { id: 'v5', part: 'verbal', q: 'She was so tired that she could ___ keep her eyes open.', options: ['nearly', 'easily', 'hardly', 'always'], answer: 2, why: '"Hardly" means almost not, which fits being very tired.', hi: { q: 'वह इतनी थकी थी कि आँखें ___ खुली रख पा रही थी।', options: ['लगभग', 'आसानी से', 'मुश्किल से', 'हमेशा'], why: '"मुश्किल से" यानी लगभग नहीं, जो बहुत थकान से मेल खाता है।' } },
  { id: 'v6', part: 'verbal', q: 'Which word does not belong with the others?', options: ['Apple', 'Mango', 'Banana', 'Carrot'], answer: 3, why: 'A carrot is a vegetable; the others are fruits.', hi: { q: 'कौन-सा शब्द बाक़ियों से अलग है?', options: ['सेब', 'आम', 'केला', 'गाजर'], why: 'गाजर सब्ज़ी है; बाक़ी सब फल हैं।' } },
  { id: 'v7', part: 'verbal', q: 'Which sentence is correct?', options: ["He don't like tea.", "He doesn't like tea.", 'He not like tea.', "He doesn't likes tea."], answer: 1, why: 'With "he", use "doesn\'t" and the plain verb "like".', hi: { q: 'कौन-सा वाक्य सही है?', options: ['वह चाय पसंद नहीं करता हैं।', 'वह चाय पसंद नहीं करता।', 'वह चाय नहीं पसंद करते है।', 'वह चाय पसंद नहीं करती हूँ।'], why: '"वह" (एक व्यक्ति) के साथ "करता" या "करता है" आता है, "हैं" या "हूँ" नहीं।' } },
  { id: 'v8', part: 'verbal', q: 'What does "break the ice" mean?', options: ['Destroy something', 'Be very cold', 'Start talking when people feel awkward', 'Stop a fight'], answer: 2, why: 'To "break the ice" is to get a conversation going in an awkward or new situation.', hi: { q: '"आँखें खुलना" मुहावरे का अर्थ क्या है?', options: ['सोकर उठना', 'बहुत ग़ुस्सा होना', 'सच्चाई समझ में आना', 'रो पड़ना'], why: '"आँखें खुलना" यानी असलियत या सच्चाई का पता चलना।' } },

  { id: 'l1', part: 'logical', q: 'What comes next? 2, 6, 12, 20, 30, …', options: ['36', '40', '44', '42'], answer: 3, why: 'The gaps grow by 2 (4, 6, 8, 10), so the next gap is 12: 30 + 12 = 42.', hi: { q: 'आगे क्या आएगा? 2, 6, 12, 20, 30, …', why: 'अंतर 2-2 बढ़ता है (4, 6, 8, 10), इसलिए अगला अंतर 12: 30 + 12 = 42।' } },
  { id: 'l2', part: 'logical', q: 'Every student in the class passed. Ravi is in the class. Which must be true?', options: ['Ravi passed', 'Ravi came first', 'Some students failed', 'Ravi missed the exam'], answer: 0, why: 'If every student passed and Ravi is a student in the class, Ravi passed.', hi: { q: 'कक्षा के सभी छात्र पास हुए। रवि उसी कक्षा में है। कौन-सी बात ज़रूर सच है?', options: ['रवि पास हुआ', 'रवि प्रथम आया', 'कुछ छात्र फ़ेल हुए', 'रवि ने परीक्षा नहीं दी'], why: 'अगर सभी छात्र पास हुए और रवि उसी कक्षा का छात्र है, तो रवि पास हुआ।' } },
  { id: 'l3', part: 'logical', q: 'In a code, CAT is written DBU. How is DOG written?', options: ['EOH', 'DPH', 'EPH', 'FQI'], answer: 2, why: 'Each letter moves one place forward: D→E, O→P, G→H.', hi: { q: 'एक कोड में CAT को DBU लिखा जाता है। DOG को कैसे लिखा जाएगा?', why: 'हर अक्षर एक स्थान आगे जाता है: D→E, O→P, G→H।' } },
  { id: 'l4', part: 'logical', q: 'Which number does not belong? 9, 16, 25, 30, 36', options: ['16', '30', '25', '36'], answer: 1, why: 'All the others are squares (3², 4², 5², 6²); 30 is not.', hi: { q: 'कौन-सी संख्या बाक़ियों से अलग है? 9, 16, 25, 30, 36', why: 'बाक़ी सब वर्ग संख्याएँ हैं (3², 4², 5², 6²); 30 नहीं।' } },
  { id: 'l5', part: 'logical', q: 'You face north, turn right, then turn right again. Which way do you face?', options: ['East', 'West', 'South', 'North'], answer: 2, why: 'North → right is east → right again is south.', hi: { q: 'आप उत्तर की ओर मुँह करके खड़े हैं, दाएँ मुड़ते हैं, फिर दोबारा दाएँ मुड़ते हैं। अब आपका मुँह किस ओर है?', options: ['पूर्व', 'पश्चिम', 'दक्षिण', 'उत्तर'], why: 'उत्तर → दाएँ = पूर्व → फिर दाएँ = दक्षिण।' } },
  { id: 'l6', part: 'logical', q: 'Arun is taller than Bina. Bina is taller than Chetan. Who is the shortest?', options: ['Chetan', 'Arun', 'Bina', "Can't tell"], answer: 0, why: 'Arun > Bina > Chetan, so Chetan is the shortest.', hi: { q: 'अरुण बीना से लंबा है। बीना चेतन से लंबी है। सबसे छोटा कौन है?', options: ['चेतन', 'अरुण', 'बीना', 'पता नहीं चल सकता'], why: 'अरुण > बीना > चेतन, इसलिए चेतन सबसे छोटा है।' } },
  { id: 'l7', part: 'logical', q: 'What is the angle between the hands of a clock at 3:00?', options: ['60°', '120°', '90°', '180°'], answer: 2, why: 'The hands are 3 hours apart, and each hour is 30°: 3 × 30° = 90°.', hi: { q: '3:00 बजे घड़ी की सुइयों के बीच का कोण कितना है?', why: 'सुइयाँ 3 घंटे दूर हैं, और हर घंटा 30° का है: 3 × 30° = 90°।' } },
  { id: 'l8', part: 'logical', q: 'Today is Monday. What day is it 10 days from now?', options: ['Wednesday', 'Thursday', 'Friday', 'Tuesday'], answer: 1, why: 'After 7 days it is Monday again; 3 more days is Thursday.', hi: { q: 'आज सोमवार है। 10 दिन बाद कौन-सा दिन होगा?', options: ['बुधवार', 'गुरुवार', 'शुक्रवार', 'मंगलवार'], why: '7 दिन बाद फिर सोमवार; 3 दिन और यानी गुरुवार।' } },
]

const buildSteps = (hi: boolean): Step[] => [
  ...QUESTIONS.map((q, i): Step => {
    const x = qText(q, hi)
    return {
      id: q.id, section: part(q.part, hi).name, type: 'choice', title: x.q, eyebrow: hi ? `सवाल ${i + 1} / ${QUESTIONS.length}` : `Question ${i + 1} of ${QUESTIONS.length}`,
      options: x.options.map((label, j) => ({ v: String(j), label })),
    }
  }),
  { id: 'review', section: hi ? 'समीक्षा' : 'Review', type: 'review', title: hi ? 'अपने जवाब जाँचें' : 'Check your answers', short: hi ? 'समीक्षा' : 'Review' },
]

export interface AptitudeResult { scores: Record<Part, number>; answers: Record<string, number>; seconds: number; at: number }

export function scoreAptitude(a: Answers, seconds: number): AptitudeResult {
  const scores: Record<Part, number> = { numerical: 0, verbal: 0, logical: 0 }
  const answers: Record<string, number> = {}
  for (const q of QUESTIONS) {
    const v = a[q.id]
    if (v === undefined) continue
    answers[q.id] = Number(v)
    if (Number(v) === q.answer) scores[q.part] += 1
  }
  return { scores, answers, seconds, at: Date.now() }
}

const band = (n: number, hi: boolean) => (n >= 7 ? (hi ? 'मज़बूत' : 'Strong') : n >= 5 ? (hi ? 'अच्छा' : 'Good') : (hi ? 'अभ्यास करें' : 'Worth practising'))
const minutes = (s: number, hi: boolean) => (s < 60 ? (hi ? `${s} सेकंड` : `${s} seconds`) : (hi ? `${Math.round(s / 60)} मिनट` : `${Math.round(s / 60)} minutes`))

export default function Aptitude() {
  const { lang, t } = useLang()
  const hi = lang === 'hi'
  useTitle(t('Aptitude Test', 'एप्टीट्यूड टेस्ट'))
  const [params, setParams] = useSearchParams()
  const saved = draft.load<AptitudeResult | Record<string, never>>('eduniti.aptitude')
  const [result, setResult] = useState<AptitudeResult | null>(() => (params.get('view') === 'result' && 'scores' in saved ? saved as AptitudeResult : null))
  const [answers, setAnswers] = useState<Answers>(() => draft.load<Answers>('eduniti.aptitudeDraft'))
  const [started] = useState(() => Date.now())
  const change = (a: Answers) => { setAnswers(a); draft.save(a, 'eduniti.aptitudeDraft') }
  useEffect(() => { if (result) window.scrollTo?.({ top: 0, behavior: 'smooth' }) }, [result])
  const canFinish = (a: Answers) => QUESTIONS.some((q) => a[q.id] === undefined) ? t('Please answer every question. A guess is fine.', 'कृपया हर सवाल का जवाब दें। अंदाज़ा भी चलेगा।') : ''

  return (
    <div className="pg-stream pg-aptitude">
      <PageHead crumbs={[[t('Career Advisor', 'करियर सलाहकार'), '/advisor'], [t('Assessments', 'आकलन'), '/assessments'], [t('Aptitude Test', 'एप्टीट्यूड टेस्ट')]]}
        title={hi ? (result ? <>आपके एप्टीट्यूड <span className="grad-text">नतीजे</span></> : <>एप्टीट्यूड <span className="grad-text">टेस्ट</span></>) : (result ? <>Your aptitude <span className="grad-text">results</span></> : <>Aptitude <span className="grad-text">Test</span></>)}
        lede={result ? t('How you did in each part, what that points to, and every answer explained.', 'हर हिस्से में आपने कैसा किया, उसका क्या मतलब है, और हर जवाब की व्याख्या।') : t('24 short questions in three parts: numerical, verbal and logical. About 15 minutes. Answer every question; a guess is fine.', 'तीन हिस्सों में 24 छोटे सवाल: संख्यात्मक, भाषिक और तार्किक। लगभग 15 मिनट। हर सवाल का जवाब दें; अंदाज़ा भी चलेगा।')}
        art={[['calc', 96, 90, 20, ''], ['puzzle', 62, 230, 120, 't'], ['book', 56, 30, 170, '']]} />
      <section className="light page-body">
        <div className="wrap">
          {result
            ? <AptitudeResultView r={result} onAgain={() => { change({}); setResult(null); setParams({}, { replace: true }) }} />
            : <Flow steps={buildSteps(hi)} answers={answers} onChange={change} canFinish={canFinish} finishLabel={t('See my results', 'मेरे नतीजे देखें')}
                onFinish={() => {
                  const r = scoreAptitude(answers, Math.round((Date.now() - started) / 1000))
                  draft.save(r, 'eduniti.aptitude'); draft.save(null, 'eduniti.aptitudeDraft'); setResult(r); setParams({ view: 'result' }, { replace: true })
                }} />}
        </div>
      </section>
    </div>
  )
}

function AptitudeResultView({ r, onAgain }: { r: AptitudeResult; onAgain: () => void }) {
  const { lang, t } = useLang()
  const hi = lang === 'hi'
  const [grown, setGrown] = useState(false)
  useEffect(() => { const t = requestAnimationFrame(() => requestAnimationFrame(() => setGrown(true))); return () => cancelAnimationFrame(t) }, [])
  const parts = Object.keys(PARTS) as Part[]
  const best = [...parts].sort((a, b) => r.scores[b] - r.scores[a])[0]
  const total = parts.reduce((n, p) => n + r.scores[p], 0)
  return (
    <div className="results show">
      <div className="card win">
        <div>
          <span className="eyebrow">{t('Your strongest part', 'आपका सबसे मज़बूत हिस्सा')}</span>
          <h2>{part(best, hi).name}</h2>
          <p className="lede" style={{ fontSize: '1rem' }}>{part(best, hi).strong} {t(`Careers that use this a lot include ${PARTS[best].leads.join(', ')}.`, `जिन करियर में इसका ज़्यादा इस्तेमाल होता है: ${PARTS[best].hi.leads.join(', ')}।`)}</p>
          <p className="note" style={{ marginTop: 12 }}>{t(`${total} of ${QUESTIONS.length} correct${r.seconds ? `, in ${minutes(r.seconds, false)}` : ''}. This is a short practice test written for EduNiti, not an official psychometric test. Use it alongside your Interest Profile.`,
            `${QUESTIONS.length} में से ${total} सही${r.seconds ? `, ${minutes(r.seconds, true)} में` : ''}। यह EduNiti के लिए बनाया गया छोटा अभ्यास टेस्ट है, कोई आधिकारिक मनोवैज्ञानिक टेस्ट नहीं। इसे अपनी रुचि प्रोफ़ाइल के साथ इस्तेमाल करें।`)}</p>
          <div className="res-actions"><Link className="btn" to="/assessment">{t('Take the Interest Profile', 'रुचि प्रोफ़ाइल दें')}</Link><button type="button" className="btn btn-soft" onClick={onAgain}>{t('Retake', 'दोबारा दें')}</button></div>
        </div>
        <div>
          <h3 style={{ marginBottom: 14 }}>{t('Score in each part (out of 8)', 'हर हिस्से में अंक (8 में से)')}</h3>
          <div className="bars">{parts.map((p) => (
            <div key={p} className={p === best ? 'top' : ''}><span>{part(p, hi).name}</span><i><b style={{ width: grown ? `${r.scores[p] / 8 * 100}%` : 0 }} /></i><em>{r.scores[p]}</em></div>
          ))}</div>
          <ul className="why" style={{ marginTop: 14 }}>{parts.map((p) => <li key={p}><span>{part(p, hi).name}</span><b>{band(r.scores[p], hi)}</b></li>)}</ul>
        </div>
      </div>
      <section className="card" style={{ marginTop: 22 }}>
        <h2 style={{ marginBottom: 12 }}>{t('Every answer explained', 'हर जवाब की व्याख्या')}</h2>
        <ol className="apt-review">
          {QUESTIONS.map((q) => {
            const mine = r.answers[q.id]
            const right = mine === q.answer
            const x = qText(q, hi)
            return (
              <li key={q.id} className={right ? 'right' : 'wrong'}>
                <p><b>{x.q}</b></p>
                <p><Icon name={right ? 'check' : 'x'} /><span className="sr">{right ? t('Correct.', 'सही।') : t('Not correct.', 'ग़लत।')}</span>
                  {' '}{t('Your answer:', 'आपका जवाब:')} {mine === undefined ? t('none', 'कोई नहीं') : x.options[mine]}{!right && <> · {t('Correct:', 'सही:')} <b>{x.options[q.answer]}</b></>}</p>
                <p className="note">{x.why}</p>
              </li>
            )
          })}
        </ol>
      </section>
    </div>
  )
}
