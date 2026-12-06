import type { Scores } from './api'
import type { IconName } from './components/icons'
import { CAREER_DESC_HI } from './careerHi'

/* Fixed guidance text shared by the assessments and the Career Advisor.
   Type names and descriptions match backend/data/quiz/riasec.json. This is guidance, not a score. */

export type TypeCode = 'R' | 'I' | 'A' | 'S' | 'E' | 'C'
export const TYPE_ORDER: TypeCode[] = ['R', 'I', 'A', 'S', 'E', 'C']

export const TYPES: Record<TypeCode, {
  name: string; short: string; description: string; field: string; skills: string[]; explore: string; icon: IconName
}> = {
  R: { name: 'Realistic', short: 'Builder', description: 'Practical and hands-on: tools, machines, building and fixing things, working outdoors.',
    field: 'Engineering and technical work', skills: ['Working with tools and machines', 'Technical drawing', 'Practical problem-solving', 'Precision and safety'],
    explore: 'Build, fix or assemble something: a circuit kit, a bicycle repair or a small model.', icon: 'wrench' },
  I: { name: 'Investigative', short: 'Thinker', description: 'A curious thinker: science, maths, research and solving hard problems.',
    field: 'Science and research', skills: ['Analytical thinking', 'Mathematics', 'Research and experiments', 'Scientific reasoning'],
    explore: 'Pick a question that puzzles you and research it, or try olympiad-style practice problems.', icon: 'flask' },
  A: { name: 'Artistic', short: 'Creator', description: 'Creative: art, design, writing, music and new ideas.',
    field: 'Design, media and writing', skills: ['Creative thinking', 'Visual design', 'Writing and storytelling', 'Presenting ideas'],
    explore: 'Keep a sketchbook, start a writing blog, or make a short photo or video project.', icon: 'pen' },
  S: { name: 'Social', short: 'Helper', description: 'A helper: teaching, caring, counselling and working with people.',
    field: 'Teaching, health and social care', skills: ['Clear communication', 'Listening and empathy', 'Teaching and explaining', 'Teamwork'],
    explore: 'Tutor a younger student or volunteer with a local group for a few weeks.', icon: 'people' },
  E: { name: 'Enterprising', short: 'Leader', description: 'A leader: persuading, managing, selling and starting new things.',
    field: 'Business, law and leadership', skills: ['Leadership', 'Persuasion and negotiation', 'Decision-making', 'Public speaking'],
    explore: 'Organise a school event, lead a club activity or try a debate competition.', icon: 'chart' },
  C: { name: 'Conventional', short: 'Organiser', description: 'An organiser: numbers, records, clear rules and careful detail.',
    field: 'Finance, accounts and administration', skills: ['Attention to detail', 'Numbers and accounts', 'Planning and organising', 'Working with data and software'],
    explore: 'Plan a monthly budget or organise your study notes and marks in a spreadsheet.', icon: 'coin' },
}

export type StreamCode = 'science' | 'commerce' | 'arts' | 'vocational'
export const STREAM_INFO: Record<StreamCode, { name: string; note: string }> = {
  science: { name: 'Science', note: 'Physics, Chemistry and Maths or Biology. Leads to engineering, medicine, research and technology.' },
  commerce: { name: 'Commerce', note: 'Accountancy, Business Studies and Economics. Leads to CA, finance, banking and business.' },
  arts: { name: 'Arts (Humanities)', note: 'History, Political Science, languages and more. Leads to law, civil services, media, teaching and design.' },
  vocational: { name: 'Vocational / Diploma', note: 'Skill-based courses, often a polytechnic diploma after Class 10. Leads to technical jobs sooner.' },
}
export const streamName = (s: string) => STREAM_INFO[s as StreamCode]?.name ?? s

/** School subjects, the icon for each, and the streams they belong to. */
export const SUBJECTS: [string, string, IconName, StreamCode[]][] = [
  ['maths', 'Maths', 'calc', ['science', 'commerce']],
  ['physics', 'Physics', 'atom', ['science']],
  ['chemistry', 'Chemistry', 'flask', ['science']],
  ['biology', 'Biology', 'leaf', ['science']],
  ['cs', 'Computer Science', 'cpu', ['science', 'vocational']],
  ['accounts', 'Accountancy', 'coin', ['commerce']],
  ['economics', 'Economics', 'chart', ['commerce', 'arts']],
  ['business', 'Business Studies', 'briefcase', ['commerce']],
  ['history', 'History', 'landmark', ['arts']],
  ['polsci', 'Political Science', 'scale', ['arts']],
  ['geography', 'Geography', 'globe', ['arts']],
  ['english', 'English and Literature', 'book', ['arts']],
  ['languages', 'Hindi and other languages', 'chat', ['arts']],
  ['art', 'Art and Design', 'palette', ['arts', 'vocational']],
  ['pe', 'Physical Education', 'ball', []],
]

/** How each interest type points to Class 11 streams: the same weights as backend/app/services/quiz.py. */
const STREAM_WEIGHTS: Record<TypeCode, Partial<Record<StreamCode, number>>> = {
  R: { vocational: 1, science: 0.5 }, I: { science: 1 }, A: { arts: 1 }, S: { arts: 0.7, science: 0.3 }, E: { commerce: 1, arts: 0.3 }, C: { commerce: 1 },
}
export function streamScore(scores: Scores, stream: StreamCode): number {
  let total = 0, weight = 0
  for (const t of TYPE_ORDER) { const w = STREAM_WEIGHTS[t][stream]; if (w) { total += w * (scores[t] ?? 0); weight += w } }
  return weight ? Math.round(total / weight) : 0
}

/** How well a career's interest code fits the student's scores, out of 100. The first letter counts most. */
export function fit(code: string, scores: Scores): number {
  const w = [3, 2, 1]
  let s = 0
  ;[...code].slice(0, 3).forEach((c, i) => { s += w[i] * (scores[c] ?? 0) })
  return Math.round(s / 6)
}

export const CAREER_ICON: Record<string, IconName> = {
  'software-engineer': 'code', 'data-scientist': 'chart', 'civil-engineer': 'build', 'mechanical-engineer': 'wrench', doctor: 'heart', nurse: 'heart',
  'chartered-accountant': 'coin', 'financial-analyst': 'chart', 'bank-officer': 'coin', lawyer: 'scale', 'graphic-designer': 'pen', journalist: 'pen',
  teacher: 'people', psychologist: 'people', 'social-worker': 'people', 'research-scientist': 'flask', 'defence-officer': 'shield', entrepreneur: 'rocket',
}
export const careerIcon = (id: string, code: string): IconName => CAREER_ICON[id] ?? TYPES[code[0] as TypeCode]?.icon ?? 'star'

/* ---------- Hindi ---------- */

const TYPES_HI: Record<TypeCode, { name: string; short: string; description: string; field: string; skills: string[]; explore: string }> = {
  R: { name: 'व्यावहारिक', short: 'निर्माता', description: 'हाथ से काम करने वाले: औज़ार, मशीनें, चीज़ें बनाना और ठीक करना, बाहर काम करना।',
    field: 'इंजीनियरिंग और तकनीकी काम', skills: ['औज़ारों और मशीनों के साथ काम', 'तकनीकी ड्रॉइंग', 'व्यावहारिक समस्या-समाधान', 'सटीकता और सुरक्षा'],
    explore: 'कुछ बनाएँ, जोड़ें या ठीक करें: सर्किट किट, साइकिल की मरम्मत या छोटा मॉडल।' },
  I: { name: 'जिज्ञासु', short: 'विचारक', description: 'जिज्ञासु सोच वाले: विज्ञान, गणित, शोध और कठिन सवाल हल करना।',
    field: 'विज्ञान और शोध', skills: ['विश्लेषण करने की सोच', 'गणित', 'शोध और प्रयोग', 'वैज्ञानिक तर्क'],
    explore: 'कोई सवाल चुनें जो आपको उलझाता है और उस पर खोज करें, या ओलंपियाड जैसे सवाल हल करें।' },
  A: { name: 'रचनात्मक', short: 'सर्जक', description: 'रचनात्मक: कला, डिज़ाइन, लेखन, संगीत और नए विचार।',
    field: 'डिज़ाइन, मीडिया और लेखन', skills: ['रचनात्मक सोच', 'विज़ुअल डिज़ाइन', 'लेखन और कहानी कहना', 'विचार प्रस्तुत करना'],
    explore: 'स्केचबुक रखें, लेखन ब्लॉग शुरू करें, या छोटा फ़ोटो या वीडियो प्रोजेक्ट बनाएँ।' },
  S: { name: 'सामाजिक', short: 'सहायक', description: 'मदद करने वाले: पढ़ाना, देखभाल, सलाह देना और लोगों के साथ काम करना।',
    field: 'शिक्षा, स्वास्थ्य और सामाजिक सेवा', skills: ['साफ़ बातचीत', 'सुनना और सहानुभूति', 'पढ़ाना और समझाना', 'टीम में काम'],
    explore: 'किसी छोटे छात्र को पढ़ाएँ या कुछ हफ़्ते किसी स्थानीय संस्था में स्वयंसेवा करें।' },
  E: { name: 'उद्यमी', short: 'नेता', description: 'नेतृत्व करने वाले: मनाना, संभालना, बेचना और नई चीज़ें शुरू करना।',
    field: 'व्यापार, क़ानून और नेतृत्व', skills: ['नेतृत्व', 'मनाना और मोलभाव', 'फ़ैसले लेना', 'मंच पर बोलना'],
    explore: 'स्कूल का कोई कार्यक्रम आयोजित करें, किसी क्लब का नेतृत्व करें या वाद-विवाद में भाग लें।' },
  C: { name: 'व्यवस्थित', short: 'संयोजक', description: 'व्यवस्था करने वाले: संख्याएँ, रिकॉर्ड, साफ़ नियम और बारीक़ ध्यान।',
    field: 'वित्त, लेखा और प्रशासन', skills: ['बारीक़ी पर ध्यान', 'संख्याएँ और हिसाब', 'योजना और व्यवस्था', 'डेटा और सॉफ़्टवेयर के साथ काम'],
    explore: 'महीने का बजट बनाएँ या अपने नोट्स और अंक एक स्प्रेडशीट में व्यवस्थित करें।' },
}

const STREAM_INFO_HI: Record<StreamCode, { name: string; note: string }> = {
  science: { name: 'विज्ञान', note: 'भौतिकी, रसायन और गणित या जीव विज्ञान। इंजीनियरिंग, चिकित्सा, शोध और तकनीक की ओर ले जाता है।' },
  commerce: { name: 'वाणिज्य', note: 'लेखाशास्त्र, व्यवसाय अध्ययन और अर्थशास्त्र। CA, वित्त, बैंकिंग और व्यापार की ओर ले जाता है।' },
  arts: { name: 'कला (मानविकी)', note: 'इतिहास, राजनीति विज्ञान, भाषाएँ और बहुत कुछ। क़ानून, सिविल सेवा, मीडिया, शिक्षण और डिज़ाइन की ओर ले जाता है।' },
  vocational: { name: 'व्यावसायिक / डिप्लोमा', note: 'कौशल पर आधारित कोर्स, अक्सर कक्षा 10 के बाद पॉलिटेक्निक डिप्लोमा। जल्दी तकनीकी नौकरी की ओर ले जाता है।' },
}

const SUBJECTS_HI: Record<string, string> = {
  maths: 'गणित', physics: 'भौतिकी', chemistry: 'रसायन', biology: 'जीव विज्ञान', cs: 'कंप्यूटर विज्ञान', accounts: 'लेखाशास्त्र',
  economics: 'अर्थशास्त्र', business: 'व्यवसाय अध्ययन', history: 'इतिहास', polsci: 'राजनीति विज्ञान', geography: 'भूगोल',
  english: 'अंग्रेज़ी और साहित्य', languages: 'हिन्दी और अन्य भाषाएँ', art: 'कला और डिज़ाइन', pe: 'शारीरिक शिक्षा',
}

/** Hindi names for EduNiti's careers (the data itself is in English). */
export const CAREER_HI: Record<string, string> = {
  'software-engineer': 'सॉफ़्टवेयर इंजीनियर', 'data-scientist': 'डेटा साइंटिस्ट', 'cyber-security-analyst': 'साइबर सुरक्षा विश्लेषक',
  'web-developer': 'वेब डेवलपर', 'ux-designer': 'UX / इंटरफ़ेस डिज़ाइनर', 'civil-engineer': 'सिविल इंजीनियर', 'mechanical-engineer': 'मैकेनिकल इंजीनियर',
  'electrical-engineer': 'इलेक्ट्रिकल इंजीनियर', 'electronics-engineer': 'इलेक्ट्रॉनिक्स इंजीनियर', 'chemical-engineer': 'केमिकल इंजीनियर',
  'aerospace-engineer': 'एयरोस्पेस इंजीनियर', 'biomedical-engineer': 'बायोमेडिकल इंजीनियर', 'environmental-engineer': 'पर्यावरण इंजीनियर',
  architect: 'वास्तुकार (आर्किटेक्ट)', 'electrical-technician': 'इलेक्ट्रीशियन', 'civil-site-supervisor': 'सिविल साइट सुपरवाइज़र',
  'mechanical-draughtsman': 'मैकेनिकल ड्राफ़्ट्समैन', 'automobile-technician': 'ऑटोमोबाइल तकनीशियन', doctor: 'डॉक्टर (MBBS)', dentist: 'दंत चिकित्सक',
  nurse: 'नर्स', pharmacist: 'फ़ार्मासिस्ट', physiotherapist: 'फ़िज़ियोथेरेपिस्ट', 'medical-lab-technologist': 'मेडिकल लैब टेक्नोलॉजिस्ट',
  'radiology-technologist': 'रेडियोलॉजी टेक्नोलॉजिस्ट', optometrist: 'ऑप्टोमेट्रिस्ट', dietitian: 'आहार विशेषज्ञ', veterinarian: 'पशु चिकित्सक',
  psychologist: 'मनोवैज्ञानिक', counsellor: 'करियर / स्कूल काउंसलर', 'research-scientist': 'शोध वैज्ञानिक (भौतिकी)', chemist: 'रसायनज्ञ',
  biotechnologist: 'जैव-प्रौद्योगिकीविद', microbiologist: 'सूक्ष्मजीव वैज्ञानिक', statistician: 'सांख्यिकीविद', actuary: 'एक्चुअरी',
  'environmental-scientist': 'पर्यावरण वैज्ञानिक', geologist: 'भूविज्ञानी', 'agriculture-officer': 'कृषि अधिकारी', 'farm-manager': 'फ़ार्म मैनेजर',
  'forest-officer': 'वन अधिकारी', 'food-technologist': 'फ़ूड टेक्नोलॉजिस्ट', 'chartered-accountant': 'चार्टर्ड अकाउंटेंट', 'financial-analyst': 'वित्तीय विश्लेषक',
  'bank-officer': 'बैंक अधिकारी', 'company-secretary': 'कंपनी सचिव', economist: 'अर्थशास्त्री', entrepreneur: 'उद्यमी', 'marketing-manager': 'मार्केटिंग मैनेजर',
  'hr-manager': 'HR मैनेजर', 'logistics-manager': 'लॉजिस्टिक्स / सप्लाई चेन मैनेजर', 'digital-marketer': 'डिजिटल मार्केटर', 'event-manager': 'इवेंट मैनेजर',
  lawyer: 'वकील', 'civil-services': 'सिविल सेवा अधिकारी (IAS/IPS)', 'police-officer': 'पुलिस अधिकारी', 'defence-officer': 'रक्षा अधिकारी', teacher: 'शिक्षक',
  'special-educator': 'विशेष शिक्षक', librarian: 'पुस्तकालयाध्यक्ष', 'social-worker': 'सामाजिक कार्यकर्ता', journalist: 'पत्रकार',
  'content-writer': 'लेखक / कंटेंट राइटर', translator: 'अनुवादक / दुभाषिया', 'graphic-designer': 'ग्राफ़िक डिज़ाइनर', 'fashion-designer': 'फ़ैशन डिज़ाइनर',
  'interior-designer': 'इंटीरियर डिज़ाइनर', animator: 'एनिमेटर / VFX कलाकार', photographer: 'फ़ोटोग्राफ़र', 'film-editor': 'फ़िल्म और वीडियो एडिटर',
  musician: 'संगीतकार / गायक', actor: 'अभिनेता / रंगमंच कलाकार', historian: 'इतिहासकार', archaeologist: 'पुरातत्वविद / मानवविज्ञानी', geographer: 'भूगोलवेत्ता',
  'political-scientist': 'राजनीति वैज्ञानिक', sociologist: 'समाजशास्त्री', 'hotel-manager': 'होटल मैनेजर', chef: 'शेफ़', 'travel-consultant': 'यात्रा और पर्यटन सलाहकार',
  pilot: 'पायलट', 'air-traffic-controller': 'एयर ट्रैफ़िक कंट्रोलर', 'merchant-navy-officer': 'मर्चेंट नेवी अधिकारी', 'sports-coach': 'खेल प्रशिक्षक',
  'fitness-trainer': 'फ़िटनेस ट्रेनर / योग प्रशिक्षक',
}

/** The guidance text in the chosen language. */
export function guideFor(lang: 'en' | 'hi') {
  const hi = lang === 'hi'
  const types = hi
    ? Object.fromEntries(TYPE_ORDER.map((c) => [c, { ...TYPES[c], ...TYPES_HI[c] }])) as typeof TYPES
    : TYPES
  const streams = hi ? STREAM_INFO_HI : STREAM_INFO
  return {
    types,
    streams,
    streamName: (s: string) => streams[s as StreamCode]?.name ?? s,
    subjectName: (id: string, en: string) => (hi ? SUBJECTS_HI[id] ?? en : en),
    careerName: (id: string, en: string) => (hi ? CAREER_HI[id] ?? en : en),
    careerDesc: (id: string, en: string | null) => (hi ? CAREER_DESC_HI[id] ?? en : en),
  }
}
