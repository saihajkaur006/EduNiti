import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Language } from '../api'
import { Sources } from '../components/ChatWidget'
import { Icon, PageHead, useTitle } from '../components/ui'
import { useLang } from '../i18n'
import { useChat } from '../useChat'

// Plain answers to common questions, in English and Hindi. Links point to EduNiti pages or official websites.
// [topic, question, answer]
type F = [string, string, ReactNode]
const faq = (hi: boolean): F[] => hi ? [
  ['स्ट्रीम', 'कक्षा 10 के बाद स्ट्रीम कैसे चुनें?', <>दूसरे क्या चुनते हैं, उससे नहीं, जो आपको पसंद है उससे शुरू करें। गणित और प्रयोग पसंद हों तो विज्ञान, संख्याएँ और व्यापार पसंद हों तो वाणिज्य, पढ़ना, लिखना और समाज पसंद हो तो कला, और जल्दी काम शुरू करना चाहने वाले हाथ से सीखने वालों के लिए डिप्लोमा। <Link to="/stream">स्ट्रीम फ़ाइंडर</Link> में दो मिनट लगते हैं।</>],
  ['स्ट्रीम', 'क्या मैं बाद में स्ट्रीम बदल सकता/सकती हूँ?', 'अक्सर हाँ, लेकिन जितनी देर करेंगे उतना मुश्किल होगा। कुछ स्कूल कक्षा 11 की शुरुआत में बदलने देते हैं। कक्षा 12 के बाद कई कोर्स (जैसे BA, B.Com या क़ानून) किसी भी स्ट्रीम के छात्रों को लेते हैं। अपने स्कूल से उसके नियम पूछें।'],
  ['स्ट्रीम', 'क्या कक्षा 10 के बाद डिप्लोमा अच्छा विकल्प है?', 'हो सकता है। पॉलिटेक्निक डिप्लोमा लगभग तीन साल में एक तकनीकी हुनर सिखाता है और टेक्नीशियन या साइट सुपरवाइज़र जैसी नौकरियों तक ले जाता है। कई डिप्लोमा धारक बाद में लेटरल एंट्री से B.Tech में भी जाते हैं।'],
  ['परीक्षाएँ', 'CUET क्या है?', <>कॉमन यूनिवर्सिटी एंट्रेंस टेस्ट (UG) नेशनल टेस्टिंग एजेंसी कराती है। कई विश्वविद्यालय स्नातक कोर्स में प्रवेश के लिए इसका उपयोग करते हैं। तारीख़ों और शामिल विश्वविद्यालयों के लिए <a href="https://nta.ac.in" target="_blank" rel="noreferrer">nta.ac.in</a> देखें।</>],
  ['परीक्षाएँ', 'इंजीनियरिंग या मेडिकल के लिए कौन-सी परीक्षा चाहिए?', 'ज़्यादातर इंजीनियरिंग कॉलेज JEE Main से प्रवेश देते हैं। MBBS जैसे मेडिकल कोर्स NEET (UG) से। दोनों नेशनल टेस्टिंग एजेंसी कराती है। कुछ राज्य कॉलेजों की अपनी परीक्षाएँ भी होती हैं।'],
  ['परीक्षाएँ', 'क्या प्रवेश परीक्षा के लिए कोचिंग ज़रूरी है?', <>नहीं। कोचिंग कुछ छात्रों की मदद करती है, लेकिन बहुत से छात्र NCERT किताबों, पुराने पेपरों और <Link to="/resources">सरकारी साधनों</Link> के मुफ़्त कोर्स से ख़ुद तैयारी करते हैं। कोचिंग से ज़्यादा ज़रूरी एक नियमित योजना है।</>],
  ['कॉलेज', 'EduNiti कॉलेजों को क्रम में कैसे लगाता है?', 'साफ़ नियमों से जिन्हें आप जाँच सकते हैं: कोर्स आपके करियर से कितना जुड़ा है, कॉलेज की NIRF 2025 रैंक, आपके बजट के मुक़ाबले फ़ीस, और सरकारी या निजी। कॉलेज पूरे भारत से आते हैं, आपके ज़िले तक सीमित नहीं। हर कॉलेज को 100 में से अंक और कारण मिलते हैं।'],
  ['कॉलेज', 'सरकारी या निजी कॉलेज: कौन बेहतर है?', 'सरकारी कॉलेज आम तौर पर बहुत कम ख़र्च वाले होते हैं और कई की अच्छी साख है। निजी कॉलेजों में बहुत फ़र्क़ होता है। कोर्स, फ़ीस, शिक्षक और प्लेसमेंट की तुलना करें, और देखें कि कॉलेज सही संस्था से मान्य है (जैसे तकनीकी कोर्स के लिए AICTE)।'],
  ['छात्रवृत्ति', 'EduNiti कौन-सी छात्रवृत्तियाँ दिखाता है?', <>अभी केंद्र सरकार की योजनाएँ, जैसे सेंट्रल सेक्टर स्कीम और पोस्ट मैट्रिक छात्रवृत्तियाँ। राज्य की योजनाएँ बाद में जोड़ी जाएँगी। <Link to="/scholarships">छात्रवृत्ति</Link> देखें।</>],
  ['छात्रवृत्ति', 'आम तौर पर कौन-से दस्तावेज़ चाहिए?', 'आम तौर पर मार्कशीट, आय प्रमाण पत्र, लागू हो तो जाति प्रमाण पत्र, आधार से जुड़ा बैंक खाता और हाल की फ़ोटो। हर योजना अपने सही दस्तावेज़ नेशनल स्कॉलरशिप पोर्टल पर बताती है।'],
  ['करियर', 'मैं उलझन में हूँ। अपने लिए करियर कैसे खोजूँ?', <>यह आम है, और ज़्यादातर छात्र यहीं से शुरू करते हैं। <Link to="/assessment">रुचि प्रोफ़ाइल</Link> दें: 30 छोटे कथन बताते हैं कि आपको किस तरह का काम पसंद है और आपके लिए करियर क्रम में लगाते हैं। फिर किसी करियर को खोलकर उसकी स्ट्रीम, परीक्षाएँ और कौशल देखें।</>],
  ['करियर', 'हॉलैंड कोड क्या है?', <>यह छह में से आपकी शीर्ष तीन रुचियाँ हैं: व्यावहारिक, खोजी, कलात्मक, सामाजिक, उद्यमी और व्यवस्थित। करियर के भी कोड होते हैं, इसलिए इन्हें मिलाकर पता चलता है कि कौन-से करियर आपको पसंद आ सकते हैं। अपना कोड <Link to="/assessment">रुचि प्रोफ़ाइल</Link> में पाएँ।</>],
  ['करियर', 'अगर सबसे अच्छा मेल ऐसा करियर हो जो मुझे पसंद नहीं?', 'कोई बात नहीं। मेल सिर्फ़ यह बताता है कि आपको क्या पसंद आ सकता है। इसे खोजने के लिए इस्तेमाल करें, करियर का विवरण खोलें, और उस क्षेत्र के लोगों से बात करें। आप ऐसे करियर भी देख सकते हैं जिनमें आपके तीन में से दो अक्षर हों।'],
  ['EduNiti के बारे में', 'क्या मेरा डेटा निजी है?', 'आपके आकलन के जवाब आपके ब्राउज़र में रहते हैं, और साइन इन करने पर आपके खाते में, जिसे आप कभी भी हटा सकते हैं। वर्ग, लिंग, पारिवारिक आय और बजट सिर्फ़ हमारे अपने नियम इस्तेमाल करते हैं और ये AI के निर्देशों में कभी नहीं लिखे जाते। चैट में आप जो लिखते हैं वह जवाब देने के लिए भेजा जाता है, इसलिए वहाँ निजी जानकारी न लिखें।'],
  ['EduNiti के बारे में', 'जानकारी कहाँ से आती है?', 'कॉलेज और कोर्स शिक्षा मंत्रालय की AISHE निर्देशिका से, रैंक NIRF 2025 से, और करियर के रुचि कोड O*NET से आते हैं। फ़ीस, तारीख़ें और योग्यता बदलती रहती हैं, इसलिए फ़ैसला करने से पहले उन्हें हमेशा आधिकारिक वेबसाइट पर जाँचें।'],
] : [
  ['Streams', 'How do I choose a stream after Class 10?', <>Start from what you enjoy, not what others pick. Science suits students who like Maths and experiments, Commerce suits numbers and business, Arts suits reading, writing and society, and a diploma suits hands-on learners who want to work sooner. The <Link to="/stream">Stream Finder</Link> takes two minutes.</>],
  ['Streams', 'Can I change my stream later?', 'Often yes, but it gets harder the later you leave it. Some schools allow a change early in Class 11. After Class 12, many courses (like BA, B.Com or law) accept students from any stream. Ask your school about its rules.'],
  ['Streams', 'Is a diploma after Class 10 a good option?', 'It can be. A polytechnic diploma teaches a technical skill in about three years and leads to jobs like technician or site supervisor. Many diploma holders also join a B.Tech later through lateral entry.'],
  ['Exams', 'What is CUET?', <>The Common University Entrance Test (UG) is run by the National Testing Agency. Many universities use it for admission to undergraduate courses. Check <a href="https://nta.ac.in" target="_blank" rel="noreferrer">nta.ac.in</a> for dates and the participating universities.</>],
  ['Exams', 'Which exam do I need for engineering or medicine?', 'Most engineering colleges admit through JEE Main. Medical courses like MBBS admit through NEET (UG). Both are run by the National Testing Agency. Some state colleges also have their own exams.'],
  ['Exams', 'Do I need coaching to clear entrance exams?', <>No. Coaching helps some students, but many prepare on their own using NCERT books, past papers and free courses from <Link to="/resources">official resources</Link>. A steady plan matters more than coaching.</>],
  ['Colleges', 'How does EduNiti rank colleges?', 'With plain rules you can check: how relevant the course is to your career, the college\'s NIRF 2025 rank, the fees against your budget, and whether it is government or private. Colleges come from all of India, not just your district. Every college gets a score out of 100 with the reasons.'],
  ['Colleges', 'Government or private college: which is better?', 'Government colleges usually cost much less and many are well respected. Private colleges vary widely. Compare the course, fees, faculty and placements, and check that the college is approved by the right body (for example AICTE for technical courses).'],
  ['Scholarships', 'Which scholarships does EduNiti cover?', <>Central government schemes for now, such as the Central Sector Scheme and the Post Matric scholarships. State schemes will be added later. See <Link to="/scholarships">Scholarships</Link>.</>],
  ['Scholarships', 'What documents are usually needed?', 'Usually marksheets, an income certificate, a category certificate if it applies, an Aadhaar-linked bank account and a recent photo. Each scheme lists its exact documents on the National Scholarship Portal.'],
  ['Careers', 'I am confused. How do I find a career that suits me?', <>That's normal, and it's where most students start. Take the <Link to="/assessment">Interest Profile</Link>: 30 short statements show the kind of work you enjoy and rank careers for you. Then open a career to see its stream, exams and skills.</>],
  ['Careers', 'What is a Holland code?', <>It is your top three interest types out of six: Realistic, Investigative, Artistic, Social, Enterprising and Conventional. Careers have codes too, so matching them shows which careers you may enjoy. Get yours in the <Link to="/assessment">Interest Profile</Link>.</>],
  ['Careers', 'What if my best match is not a career I like?', 'That is fine. A match only shows what you may enjoy. Use it to explore, open the career details, and talk to people in that field. You can also look at careers that share two of your three letters.'],
  ['About EduNiti', 'Is my data private?', "Your assessment answers stay in your browser, and in your account if you sign in, which you can delete at any time. Category, gender, family income and budget are used only by our own rules and are never written into the AI's instructions. Anything you type in the chat is sent to answer it, so don't type personal details there."],
  ['About EduNiti', 'Where does the information come from?', 'Colleges and courses come from the Ministry of Education\'s AISHE directory, ranks from NIRF 2025, and career interest codes from O*NET. Fees, dates and eligibility change, so always confirm them on the official website before you decide.'],
]
const text = (n: ReactNode): string => typeof n === 'string' ? n : Array.isArray(n) ? n.map(text).join('') : (n && typeof n === 'object' && 'props' in n) ? text((n as { props: { children?: ReactNode } }).props.children) : ''

export default function QnA() {
  const { lang, t } = useLang()
  const hi = lang === 'hi'
  useTitle(t('Q&A', 'सवाल-जवाब'))
  const FAQ = faq(hi)
  const ALL = t('All', 'सभी')
  const TOPICS = [ALL, ...new Set(FAQ.map((f) => f[0]))]
  const SUGGEST = hi ? ['MBBS के लिए कौन-सी परीक्षा?', 'इंजीनियरिंग में लड़कियों के लिए छात्रवृत्ति', 'कौन-से कॉलेज B.Com कराते हैं?'] : ['Which exam for MBBS?', 'Scholarships for girls in engineering', 'Which colleges offer B.Com?']
  const [topicPick, setTopic] = useState('')
  const topic = TOPICS.includes(topicPick) ? topicPick : ALL
  const [find, setFind] = useState('')
  const chat = useChat()
  const msgs = useRef<HTMLDivElement>(null)
  useEffect(() => { msgs.current?.scrollTo?.({ top: 1e6 }) }, [chat.messages, chat.sending])

  const q = find.trim().toLowerCase()
  const list = FAQ.filter(([cat, title, ans]) => (topic === ALL || cat === topic) && (!q || `${title} ${text(ans)}`.toLowerCase().includes(q)))
  const last = chat.messages.at(-1)?.reply
  const replies = chat.messages.length === 0 ? SUGGEST : (last?.follow_up_questions ?? [])

  return (
    <div className="pg-qna">
      <PageHead eyebrow={t('Q&A', 'सवाल-जवाब')} title={hi ? <>सवाल जो छात्र <span className="grad-text">सच में पूछते हैं।</span></> : <>Questions students <span className="grad-text">actually ask.</span></>}
        lede={t('Streams, exams, colleges, scholarships and careers, answered plainly. Search, browse a topic, or ask EduNiti.', 'स्ट्रीम, परीक्षाएँ, कॉलेज, छात्रवृत्ति और करियर, सीधे जवाब। खोजें, कोई विषय चुनें, या EduNiti से पूछें।')}
        art={[['chat', 100, 80, 20, ''], ['bulb', 66, 230, 128, 't'], ['search', 56, 26, 168, '']]}>
        <label className="big-search"><span className="sr">{t('Search questions', 'सवाल खोजें')}</span><Icon name="search" /><input type="search" placeholder={t('Search, e.g. CUET, change stream, documents', 'खोजें, जैसे CUET, स्ट्रीम बदलना, दस्तावेज़')} maxLength={80} value={find} onChange={(e) => setFind(e.target.value)} /></label>
      </PageHead>
      <section className="light page-body">
        <div className="wrap qa">
          <nav className="topics" aria-label={t('Topics', 'विषय')}>
            {TOPICS.map((tp) => <button key={tp} type="button" aria-pressed={topic === tp} onClick={() => setTopic(tp)}><span>{tp}</span><small>{tp === ALL ? FAQ.length : FAQ.filter((f) => f[0] === tp).length}</small></button>)}
          </nav>
          <div>
            <p className="count" role="status">{q ? t(`${list.length} answer${list.length === 1 ? '' : 's'} for “${find.trim()}”`, `“${find.trim()}” के लिए ${list.length} जवाब`) : t(`${list.length} questions`, `${list.length} सवाल`)}</p>
            <div className="faq">
              {list.map(([cat, title, ans], i) => (
                <details key={title} open={!!q && i < 2}>
                  <summary><span className="t">{title}</span><span className="cat">{cat}</span></summary>
                  <div className="ans">{ans}</div>
                </details>
              ))}
              {list.length === 0 && <div className="empty">{t('No answers match that yet. Try fewer words, or ask EduNiti.', 'अभी इससे कोई जवाब मेल नहीं खाता। कम शब्द आज़माएँ, या EduNiti से पूछें।')}</div>}
            </div>
          </div>
          <aside className="card chat" aria-label={t('Ask EduNiti', 'EduNiti से पूछें')}>
            <div className="chat-top"><span className="live" aria-hidden="true" /><b>{t('Ask EduNiti', 'EduNiti से पूछें')}</b>
              <select aria-label={t('Answer in', 'जवाब की भाषा')} className="input" style={{ width: 'auto', padding: '6px 10px', marginLeft: 'auto' }} value={chat.language} onChange={(e) => chat.setLanguage(e.target.value as Language)}>
                <option value="en">English</option><option value="hi">हिन्दी</option>
              </select></div>
            <div className="msgs" ref={msgs} aria-live="polite">
              <div className="msg bot">{t("Hi! I answer from EduNiti's data and show the sources. Please don't type personal details such as your phone number, caste or income.", 'नमस्ते! मैं EduNiti के डेटा से जवाब देता हूँ और स्रोत दिखाता हूँ। कृपया फ़ोन नंबर, जाति या आय जैसी निजी जानकारी न लिखें।')}</div>
              {chat.messages.map((m, i) => m.role === 'user'
                ? <div key={i} className="msg me"><span className="sr">{t('You: ', 'आप: ')}</span>{m.text}</div>
                : <div key={i} className="msg bot" style={{ whiteSpace: 'pre-line' }}>{m.text}{m.reply && <Sources reply={m.reply} />}</div>)}
              {chat.sending && <div className="msg bot"><span className="typing" aria-label={t('EduNiti is typing', 'EduNiti लिख रहा है')}><i /><i /><i /></span></div>}
              {chat.problem && <p role="alert" className="alert">{chat.problem}</p>}
            </div>
            {!chat.sending && replies.length > 0 && (
              <div className="suggest" role="group" aria-label={t('Suggested questions', 'सुझाए गए सवाल')}>
                {replies.map((r) => <button key={r} type="button" className="chip" onClick={() => void chat.ask(r)}>{r}</button>)}
              </div>
            )}
            <form className="ask" onSubmit={(e) => { e.preventDefault(); void chat.ask(chat.question) }}>
              <label className="sr" htmlFor="qna-q">{t('Your question', 'आपका सवाल')}</label>
              <input className="input" id="qna-q" placeholder={t('Ask about a career, exam or scholarship', 'करियर, परीक्षा या छात्रवृत्ति के बारे में पूछें')} autoComplete="off" maxLength={500} value={chat.question} onChange={(e) => chat.setQuestion(e.target.value)} />
              <button className="btn" type="submit" aria-label={t('Send', 'भेजें')} disabled={chat.sending || !chat.question.trim()}><Icon name="send" /></button>
            </form>
          </aside>
        </div>
      </section>
    </div>
  )
}
