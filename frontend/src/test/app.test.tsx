import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { errorMessage, forgetStates, safeUrl } from '../api'
import { fit } from '../guide'
import { parseRupees } from '../pages/Profile'
import { scoreStream } from '../pages/StreamFinder'
import { toHistory } from '../useChat'
import { forgetGoogle } from '../components/GoogleButton'

const STATES = [{ code: 'JK', name: 'Jammu and Kashmir', districts: ['Baramulla', 'Jammu'] }]
const QUIZ = {
  instructions: 'Read each sentence.',
  scale: { 1: 'No', 2: 'Rarely', 3: 'Unsure', 4: 'Often', 5: 'Yes' },
  questions: Array.from({ length: 30 }, (_, i) => ({ id: `q${String(i + 1).padStart(2, '0')}`, text: `Statement ${i + 1}` })),
}
const QUIZ_RESULT = {
  scores: { R: 25, I: 100, A: 25, S: 25, E: 25, C: 100 }, top_code: 'ICR', suggested_streams: ['science', 'commerce'], answered: 30,
  top_types: [{ code: 'I', name: 'Investigative', description: 'A curious thinker.', score: 100 }],
}
const CAREERS = ['Software Engineer', 'Lawyer', 'Doctor', 'Nurse', 'Teacher', 'Economist', 'Journalist'].map((name, i) => ({
  id: `c${i}`, name, riasec: name === 'Journalist' ? 'AES' : 'IRC', streams: ['science'], exam_ids: ['jee-main'], description: `${name} description`, is_sample: true,
}))
const EXAMS = [{ id: 'jee-main', name: 'JEE Main', conducting_body: 'NTA', level: 'after_12', streams: ['science'], official_url: 'https://nta.ac.in', is_sample: true }]
const COLLEGE = {
  id: 'gcet', name: 'GCET Jammu', state_code: 'JK', district: 'Jammu', kind: 'engineering_college', ownership: 'government',
  website: 'javascript:alert(1)', source: null, is_sample: true, match: { score: 100, reasons: ['In your district (Jammu)'] },
  programs: [{ name: 'B.E. Computer Engineering', level: 'ug', stream: 'science', duration_years: 4, approx_annual_fee_inr: null }],
}
const PRAGATI = {
  id: 'pragati', name: 'Pragati Scholarship', provider: 'AICTE', levels: ['ug'], categories: [], genders: ['female'],
  max_family_income_inr: 800000, eligibility_note: null, benefit: null, application_window: null,
  official_url: 'https://scholarships.gov.in', is_sample: true,
}
const ADVICE = {
  mode: 'class12', state_name: 'Jammu and Kashmir', district: 'Jammu', recommended_path: 'B.E. Computer Engineering', confidence: 0.9,
  rationale: ['Strong in maths'], colleges: [COLLEGE], scholarships: [PRAGATI],
  careers: [{ career_id: 'se', name: 'Software Engineer', riasec: 'IRC', match_score: 75, fit_reason: 'Likes problems', roadmap: [{ title: 'Prepare', detail: 'For JEE' }], exam_ids: ['jee-main'], starter_roles: ['Trainee'] }],
  exams: [{ id: 'jee-main', name: 'JEE Main', conducting_body: 'NTA', official_url: 'https://nta.ac.in', is_sample: true }],
  next_steps_2_weeks: ['Shortlist'], next_steps_3_months: ['Apply'], disclaimers: ['This is guidance.'],
  meta: { provider: 'groq', model: 'm', cached: false },
}

interface Call { path: string; body: Record<string, unknown> | null }
let calls: Call[]
let replies: Record<string, { status?: number; body: unknown }>

beforeEach(() => {
  forgetStates()
  forgetGoogle()
  calls = []
  replies = { '/states': { body: STATES }, '/quiz': { body: QUIZ }, '/careers': { body: CAREERS }, '/exams': { body: EXAMS } }
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    const path = url.replace('/api', '')
    calls.push({ path, body: init?.body ? JSON.parse(String(init.body)) : null })
    const r = replies[path.split('?')[0]] ?? { status: 404, body: { detail: 'Not mocked' } }
    return new Response(r.status === 204 ? null : JSON.stringify(r.body), { status: r.status ?? 200 })
  })
})

const open = (path: string) => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
const sent = (path: string) => calls.find((c) => c.path === path)?.body

describe('helpers', () => {
  it('only allows real web links', () => {
    expect(safeUrl('https://nta.ac.in')).toBe('https://nta.ac.in/')
    expect(safeUrl('javascript:alert(1)')).toBeNull()
    expect(safeUrl(null)).toBeNull()
  })
  it('explains server errors in plain words', () => {
    expect(errorMessage(503, { detail: 'groq: key invalid' })).toMatch(/AI service is busy/)
    expect(errorMessage(422, { detail: [{ loc: ['body', 'marks'], msg: 'too high' }] })).toBe('marks: too high')
    expect(errorMessage(404, { detail: 'Unknown state' })).toBe('Unknown state')
  })
  it('reads rupee amounts and rejects anything else', () => {
    expect(parseRupees('2,50,000')).toBe(250000)
    expect(parseRupees('')).toBeUndefined()
    expect(() => parseRupees('2.5 lakh')).toThrow(/whole rupees/)
    expect(() => parseRupees('-5')).toThrow()
  })
  it('keeps chat history within the backend limits', () => {
    const many = Array.from({ length: 10 }, (_, i) => ({ role: i % 2 ? 'assistant' as const : 'user' as const, text: 'x'.repeat(3000) }))
    expect(toHistory(many)).toHaveLength(6)
    expect(toHistory(many)[0].content).toHaveLength(2000)
  })
  it('weights the first interest letter most when matching careers', () => {
    expect(fit('ICR', QUIZ_RESULT.scores)).toBe(Math.round((3 * 100 + 2 * 100 + 25) / 6))
    expect(fit('ICR', QUIZ_RESULT.scores)).toBeGreaterThan(fit('RCI', QUIZ_RESULT.scores))
  })
  it('lists the careers closest to what excites the student first', () => {
    const r = scoreStream({ subjects: ['biology'], maths: 2, excite: 'health', learn: 'exp', time: 'long', marks: '75' })
    expect(r.like).toMatchObject({ S: 2, I: 2 })
  })
  it('explains every Stream Finder point', () => {
    const r = scoreStream({ subjects: ['biology'], maths: 5, excite: 'health', learn: 'exp', time: 'long', marks: 'na' })
    expect(r.order[0]).toBe('science')
    expect(r.why.reduce((n, [, s, v]) => n + (s === 'science' ? v : 0), 0)).toBe(r.pts.science)
  })
})

/** Answers the four "About you" questions of the Interest Profile. */
async function aboutYou(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: 'Start the profile' }))
  await user.click(screen.getByRole('button', { name: 'Skip' }))
  await user.click(await screen.findByRole('radio', { name: /Finished Class 10/ }))
  await user.click(await screen.findByRole('button', { name: /Maths/ }))
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  await user.click(await screen.findByRole('radio', { name: /A studio/ }))
}

describe('interest profile', () => {
  it('asks one question at a time, scores on the server, and remembers the result', async () => {
    replies['/quiz/score'] = { body: QUIZ_RESULT }
    const user = userEvent.setup()
    const { unmount } = open('/assessment')
    await aboutYou(user)
    for (let i = 1; i <= 30; i++) {
      expect(await screen.findByText(`Statement ${i}`, { selector: 'h2' })).toBeInTheDocument()
      await user.click(screen.getByRole('radio', { name: '5: Yes' }))
    }
    await user.click(await screen.findByRole('button', { name: 'See my results' }))
    expect(await screen.findByText('Your six interest scores')).toBeInTheDocument()
    expect(Object.keys((sent('/quiz/score') as { answers: object }).answers)).toHaveLength(30) // only the 30 statements
    unmount()
    open('/assessment?view=result')
    expect(screen.getByText('Your six interest scores')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Retake' }))
    expect(await screen.findByText('First, what should we call you?')).toBeInTheDocument()
  })
  it('lets you go back, and carries on where you stopped', async () => {
    const user = userEvent.setup()
    const first = open('/assessment')
    await user.click(await screen.findByRole('button', { name: 'Start the profile' }))
    await user.click(screen.getByRole('button', { name: 'Skip' }))
    await user.click(await screen.findByRole('radio', { name: /Finished Class 12/ }))
    await screen.findByText('Which subjects do you enjoy most?')
    expect(screen.getByRole('button', { name: 'Continue' })).toBeDisabled() // a subject is needed first
    await user.click(screen.getByRole('button', { name: 'Back' }))
    expect(screen.getByRole('radio', { name: /Finished Class 12/ })).toHaveAttribute('aria-checked', 'true')
    first.unmount()
    open('/assessment')
    await user.click(await screen.findByRole('button', { name: 'Continue where you left off' }))
    expect(await screen.findByText('Which subjects do you enjoy most?')).toBeInTheDocument()
  })
  it('keeps the answers if scoring fails', async () => {
    localStorage.setItem('eduniti.profileDraft', JSON.stringify({ stage: 'after12', subjects: ['maths'], setting: 'I', ...Object.fromEntries(QUIZ.questions.map((q) => [q.id, 3])) }))
    replies['/quiz/score'] = { status: 500, body: null }
    const user = userEvent.setup()
    open('/assessment')
    await user.click(await screen.findByRole('button', { name: 'Continue where you left off' }))
    await user.click(await screen.findByRole('button', { name: 'See my results' }))
    expect(await screen.findByText(/backend running/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'See my results' })).toBeEnabled()
    expect(JSON.parse(localStorage.getItem('eduniti.profileDraft')!).q01).toBe(3)
  })
})

describe('career advisor', () => {
  it('searches careers and passes the chosen one to the advice form', async () => {
    const user = userEvent.setup()
    open('/advisor')
    await screen.findByText('Software Engineer')
    await user.type(screen.getByLabelText('Search careers'), 'journal')
    expect(screen.getByText('Journalist')).toBeInTheDocument()
    expect(screen.queryByText('Lawyer')).toBeNull()
    await user.click(screen.getByText('Journalist'))
    expect(await screen.findByRole('heading', { name: 'Journalist', level: 2 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'JEE Main' })).toHaveAttribute('href', 'https://nta.ac.in/')
    await user.click(screen.getByRole('button', { name: 'Build my roadmap' }))
    expect(await screen.findByLabelText(/Your interests/)).toHaveValue('Journalist')
  })
})

describe('original format', () => {
  it('has the six tabs and the profile menu', async () => {
    const user = userEvent.setup()
    open('/')
    expect(screen.getByRole('heading', { name: 'Discover your path. Shape your future.' })).toBeInTheDocument()
    const tabs = within(screen.getByRole('navigation', { name: 'Main' }))
    for (const name of ['Home', 'My Stories', 'Career Advisor', 'My Plan', 'Scholarships', 'Q&A']) expect(tabs.getByRole('link', { name })).toBeInTheDocument()
    expect(tabs.getByRole('link', { name: 'My Plan' })).toHaveAttribute('href', '/profile')
    await user.click(tabs.getByRole('link', { name: 'Scholarships' }))
    expect(await screen.findByRole('heading', { name: /Scholarships/, level: 1 })).toBeInTheDocument()
    expect(tabs.getByRole('link', { name: 'Scholarships' })).toHaveAttribute('aria-current', 'page')
    await user.click(tabs.getByRole('link', { name: 'My Plan' }))
    expect(tabs.getByRole('link', { name: 'My Plan' })).toHaveAttribute('aria-current', 'page')
    expect(tabs.getByRole('link', { name: 'Career Advisor' })).not.toHaveAttribute('aria-current')
    await user.click(screen.getByRole('button', { name: 'Profile menu' }))
    await user.click(screen.getByRole('link', { name: 'My details' }))
    expect(screen.getByRole('heading', { name: 'Get my advice', level: 1 })).toBeInTheDocument()
  })
  it('switches the whole site to Hindi and back, and remembers the choice', async () => {
    const user = userEvent.setup()
    open('/stories')
    await user.click(screen.getByRole('button', { name: /switch to Hindi/ }))
    const tabs = within(screen.getByRole('navigation', { name: 'Main' }))
    expect(tabs.getByRole('link', { name: 'करियर सलाहकार' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('hi')
    expect(localStorage.getItem('eduniti.lang')).toBe('hi')
    expect(screen.getByRole('status')).toHaveTextContent('6 में से 6 उदाहरण कहानियाँ')
    await user.click(screen.getByRole('button', { name: 'विज्ञान' }))
    expect(screen.getByRole('status')).toHaveTextContent('6 में से 1')
    await user.click(tabs.getByRole('link', { name: 'सवाल-जवाब' }))
    expect(await screen.findByRole('heading', { name: /सच में पूछते हैं/, level: 1 })).toBeInTheDocument()
    expect(screen.getByLabelText('जवाब की भाषा')).toHaveValue('hi') // the chat answers in Hindi too
    await user.click(screen.getByRole('button', { name: /Switch to English/ }))
    expect(tabs.getByRole('link', { name: 'Q&A' })).toBeInTheDocument()
    expect(document.documentElement.lang).toBe('en')
  })
  it('says that the stories are examples, and filters them', async () => {
    const user = userEvent.setup()
    open('/stories')
    expect(screen.getByText(/made-up characters/)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Showing 6 of 6')
    await user.click(screen.getByRole('button', { name: 'Science' }))
    expect(screen.getByRole('status')).toHaveTextContent('Showing 1 of 6')
  })
})

describe('advice', () => {
  it('sends the profile, shows the result, and stores no private details', async () => {
    localStorage.setItem('eduniti.quiz', JSON.stringify(QUIZ_RESULT))
    replies['/recommend'] = { body: ADVICE }
    const user = userEvent.setup()
    open('/profile')
    await user.selectOptions(await screen.findByLabelText('State'), 'JK')
    await user.selectOptions(screen.getByLabelText('District (optional)'), 'Jammu')
    await user.selectOptions(screen.getByLabelText('Your Class 12 stream'), 'science')
    await user.type(screen.getByLabelText('Subject 1'), 'Maths')
    await user.type(screen.getByLabelText('Percent 1'), '92')
    await user.selectOptions(screen.getByLabelText('Category'), 'sc')
    await user.type(screen.getByLabelText('Family income a year (₹)'), '2,00,000')
    const saved = vi.spyOn(localStorage, 'setItem')
    await user.click(screen.getByRole('button', { name: 'Get my advice' }))

    expect(await screen.findByRole('heading', { name: 'Software Engineer' })).toBeInTheDocument()
    expect(sent('/recommend')).toMatchObject({
      class_level: '12', state: 'JK', district: 'Jammu', current_stream: 'science', marks: { Maths: 92 },
      riasec: QUIZ_RESULT.scores, category: 'sc', family_income_inr: 200000,
    })
    expect(saved).not.toHaveBeenCalled()
    expect(screen.getByText('In your district (Jammu)')).toBeInTheDocument()
    expect(screen.getByText(/Exams:/).parentElement).toHaveTextContent('JEE Main')
    // The unsafe college website must not become a link.
    expect(screen.queryByRole('link', { name: 'College website' })).toBeNull()
    expect(screen.getByText('This is guidance.')).toBeInTheDocument()
  })
  it('checks the form before calling the server', async () => {
    const user = userEvent.setup()
    open('/profile')
    const button = await screen.findByRole('button', { name: 'Get my advice' })
    await user.click(button)
    expect(screen.getByRole('alert')).toHaveTextContent('Choose your state')
    await user.selectOptions(screen.getByLabelText('State'), 'JK')
    await user.selectOptions(screen.getByLabelText('Your Class 12 stream'), 'arts')
    await user.type(screen.getByLabelText('Subject 1'), 'History')
    await user.type(screen.getByLabelText('Percent 1'), '140')
    await user.click(button)
    expect(screen.getByRole('alert')).toHaveTextContent('0 to 100')
    expect(sent('/recommend')).toBeUndefined()
  })
  it('keeps the form when the AI is unavailable', async () => {
    replies['/recommend'] = { status: 503, body: { detail: 'all failed' } }
    const user = userEvent.setup()
    open('/profile')
    await user.selectOptions(await screen.findByLabelText('State'), 'JK')
    await user.selectOptions(screen.getByLabelText('Your Class 12 stream'), 'arts')
    await user.click(screen.getByRole('button', { name: 'Get my advice' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('busy')
    expect(screen.getByLabelText('State')).toHaveValue('JK')
    expect(screen.getByRole('button', { name: 'Get my advice' })).toBeEnabled()
  })
  it('explains an empty results page', () => {
    open('/results')
    expect(screen.getByRole('alert')).toHaveTextContent('only kept if you save it')
  })
})

describe('browsing', () => {
  it('fetches the states once for all pages', async () => {
    replies['/colleges'] = { body: [] }
    const user = userEvent.setup()
    open('/profile')
    await screen.findByLabelText('State')
    await user.click(screen.getAllByRole('link', { name: 'Home' })[0])
    await user.click(screen.getAllByRole('link', { name: 'Colleges' })[0])
    await screen.findByText(/No colleges match/)
    expect(calls.filter((c) => c.path === '/states')).toHaveLength(1)
  })
  it('filters colleges', async () => {
    replies['/colleges'] = { body: [COLLEGE] }
    const user = userEvent.setup()
    open('/colleges')
    await screen.findByText('GCET Jammu')
    await user.selectOptions(screen.getByLabelText('Stream'), 'science')
    await waitFor(() => expect(calls.at(-1)?.path).toBe('/colleges?stream=science'))
  })
  it('shows an official fee with its document and the waiver it states', async () => {
    const IIT = { ...COLLEGE, id: 'iitd', name: 'IIT Delhi', website: 'https://home.iitd.ac.in', programs: [
      { name: 'B.Tech.', level: 'ug', stream: 'science', duration_years: 4, approx_annual_fee_inr: 200000,
        fee_source_url: 'https://home.iitd.ac.in/fees.pdf', fee_note: 'official;income_waiver' }] }
    replies['/colleges'] = { body: [IIT, COLLEGE] }
    open('/colleges')
    await screen.findByText('IIT Delhi')
    expect(screen.getByText(/tuition ₹2,00,000 a year/)).toBeInTheDocument()
    expect(screen.getByText(/official 2025-26 fee document/)).toBeInTheDocument()
    expect(screen.getByText(/No tuition for SC\/ST\/PwD/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Fee document/ })).toHaveAttribute('href', 'https://home.iitd.ac.in/fees.pdf')
    expect(screen.getAllByText(/Fee not listed/).length).toBeGreaterThan(0) // no guess for the other college
  })
  it('puts the course for your career and its rank first, and folds long course lists', async () => {
    const BHU = { ...COLLEGE, id: 'bhu', name: 'BHU',
      rankings: [{ source: 'NIRF', year: 2025, category: 'Agriculture', label: '4' }, { source: 'NIRF', year: 2025, category: 'University', label: '6' }],
      match: { score: 90, reasons: ['NIRF 2025: #6 in Universities', 'Offers M.B.B.S., a path to Doctor'] },
      programs: ['B.A.', 'B.Com.', 'Diploma in Telugu', 'Diploma in Jyotisha', 'B.Sc.', 'B.F.A.', 'B.Agri.', 'M.B.B.S.']
        .map((name) => ({ name, level: 'ug', stream: 'science', duration_years: 3, approx_annual_fee_inr: null })) }
    replies['/colleges'] = { body: [BHU] }
    const user = userEvent.setup()
    open('/colleges')
    const card = (await screen.findByText('BHU')).closest('li')!
    const courses = within(card).getByRole('list', { name: 'Courses' })
    expect(within(courses).getAllByRole('listitem')).toHaveLength(6)
    expect(within(courses).getAllByRole('listitem')[0]).toHaveTextContent('M.B.B.S.')
    expect(card.querySelector('.rank-tag')).toHaveTextContent('#6 Universit') // the rank that counted comes first...
    expect(within(card).queryByText('NIRF 2025: #6 in Universities')).toBeNull() // ...and is not repeated
    await user.click(within(card).getByRole('button', { name: 'Show all 8 courses' }))
    expect(within(courses).getAllByRole('listitem')).toHaveLength(8)
  })
  it('says that more schemes appear with a category and gender', async () => {
    replies['/scholarships/match'] = { body: [PRAGATI] }
    open('/scholarships')
    await screen.findByText('Pragati Scholarship')
    expect(screen.getByText(/Choose your category and gender above/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'National Scholarship Portal' })).toHaveAttribute('href', 'https://scholarships.gov.in')
  })
  it('never puts private scholarship details in the address', async () => {
    replies['/scholarships/match'] = { body: [PRAGATI] }
    const user = userEvent.setup()
    open('/scholarships')
    await screen.findByText('Pragati Scholarship')
    await user.selectOptions(screen.getByLabelText('Category'), 'sc')
    await waitFor(() => expect(calls.at(-1)?.body).toMatchObject({ category: 'sc' }))
    expect(calls.every((c) => !c.path.includes('category'))).toBe(true)
  })
  it('offers a retry when the server is down', async () => {
    replies['/colleges'] = { status: 500, body: null }
    open('/colleges')
    const alert = await screen.findByRole('alert')
    replies['/colleges'] = { body: [COLLEGE] }
    fireEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('GCET Jammu')).toBeInTheDocument()
  })
})

describe('chat', () => {
  const reply = {
    answer: 'Yes, Pragati. <b>not html</b>', follow_up_questions: ['How do I apply?'], disclaimers: [], meta: { search: 'vector' },
    sources: [{ id: 's', kind: 'scholarship', title: 'Pragati Scholarship', url: 'https://scholarships.gov.in' }],
  }
  it('opens, shows the answer as plain text with sources, and sends history next time', async () => {
    replies['/chat'] = { body: reply }
    const user = userEvent.setup()
    open('/')
    await user.click(screen.getByRole('button', { name: /Open EduNiti Support/ }))
    const dialog = screen.getByRole('dialog', { name: 'EduNiti Support' })
    expect(screen.getByLabelText('Your question')).toHaveFocus()
    await user.keyboard('Scholarship for girls?{Enter}')
    expect(await within(dialog).findByText(/not html/)).toHaveTextContent('<b>not html</b>')
    expect(dialog.querySelector('b')).toBeNull()
    expect(within(dialog).getByRole('link', { name: 'Website' })).toHaveAttribute('href', 'https://scholarships.gov.in/')
    await user.click(screen.getByRole('button', { name: 'How do I apply?' }))
    await waitFor(() => expect(calls.filter((x) => x.path === '/chat')).toHaveLength(2))
    expect(calls.filter((x) => x.path === '/chat')[1].body?.history).toHaveLength(2)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
  it('gives the question back when it fails', async () => {
    replies['/chat'] = { status: 503, body: {} }
    const user = userEvent.setup()
    open('/')
    await user.click(screen.getByRole('button', { name: /Open EduNiti Support/ }))
    await user.keyboard('Which exam?{Enter}')
    expect(await screen.findByRole('alert')).toHaveTextContent('busy')
    expect(screen.getByLabelText('Your question')).toHaveValue('Which exam?')
  })
  it('filters the Q&A and answers your own question from the server', async () => {
    replies['/chat'] = { body: reply }
    const user = userEvent.setup()
    open('/qna')
    await user.click(screen.getByRole('button', { name: /^Exams/ }))
    expect(screen.getByRole('status')).toHaveTextContent('3 questions')
    await user.click(screen.getByRole('button', { name: /^All/ }))
    await user.type(screen.getByLabelText('Search questions'), 'confused')
    expect(screen.getByText(/I am confused/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Your question'), 'Is there a B.Sc. college?')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText(/not html/)).toBeInTheDocument()
    expect(sent('/chat')).toMatchObject({ question: 'Is there a B.Sc. college?' })
  })
})

describe('accounts', () => {
  const USER = { name: 'Asha Devi', email: 'asha@example.com', created_at: '2026-12-02T10:00:00Z', quiz_result: null }

  it('checks the sign-up form, then creates the account and opens it', async () => {
    replies['/auth/signup'] = { status: 201, body: USER }
    const user = userEvent.setup()
    open('/signup')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByText('Enter your name.')).toBeInTheDocument()
    expect(screen.getByText(/name@example.com/)).toBeInTheDocument()
    expect(sent('/auth/signup')).toBeUndefined()
    await user.type(screen.getByLabelText('Your name'), 'Asha Devi')
    await user.type(screen.getByLabelText('Email'), 'asha@example.com')
    await user.type(screen.getByLabelText('Password'), 'short')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(screen.getByText(/at least 8 characters/)).toBeInTheDocument()
    await user.type(screen.getByLabelText('Password'), ' but longer now')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText(/Signed in as asha@example.com/)).toBeInTheDocument()
    expect(sent('/auth/signup')).toEqual({ name: 'Asha Devi', email: 'asha@example.com', password: 'short but longer now' })
    expect(screen.getByRole('button', { name: /signed in as Asha Devi/ })).toBeInTheDocument()
    // The password is never kept in the browser.
    expect(JSON.stringify({ ...localStorage })).not.toContain('longer now')
  })

  it('sends a reset link without saying whether the email has an account', async () => {
    replies['/auth/forgot'] = { status: 202, body: { detail: 'ok' } }
    const user = userEvent.setup()
    open('/login')
    await user.click(screen.getByRole('link', { name: 'Forgot your password?' }))
    await user.click(await screen.findByRole('button', { name: 'Send me a link' }))
    expect(screen.getByText(/name@example.com/)).toBeInTheDocument()
    expect(sent('/auth/forgot')).toBeUndefined()
    await user.type(screen.getByLabelText('Email'), 'asha@example.com')
    await user.click(screen.getByRole('button', { name: 'Send me a link' }))
    expect(await screen.findByText(/If an account uses asha@example.com/)).toBeInTheDocument()
    expect(sent('/auth/forgot')).toEqual({ email: 'asha@example.com', lang: 'en' })
  })

  it('sets a new password from the emailed link and hides the token', async () => {
    replies['/auth/reset'] = { body: USER }
    replies['/me/saved'] = { body: [] }
    window.history.replaceState(null, '', '/reset#token=abc123token456')
    const user = userEvent.setup()
    open('/reset')
    expect(window.location.hash).toBe('') // removed from the address bar
    await user.type(screen.getByLabelText('New password'), 'short')
    await user.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(screen.getByText('Use at least 8 characters.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('New password'), ' but longer now')
    await user.click(screen.getByRole('button', { name: 'Save new password' }))
    expect(await screen.findByText(/Your new password is saved/)).toBeInTheDocument()
    expect(sent('/auth/reset')).toEqual({ token: 'abc123token456', password: 'short but longer now' })
  })

  it('signs in with Google when the server has a client ID', async () => {
    replies['/auth/config'] = { body: { google_client_id: 'test-client.apps.googleusercontent.com' } }
    replies['/auth/google'] = { body: { ...USER, google: true, has_password: false } }
    replies['/me/saved'] = { body: [] }
    let callback: ((r: { credential: string }) => void) | undefined
    let options: Record<string, unknown> = {}
    window.google = { accounts: { id: {
      initialize: (o) => { callback = o.callback; expect(o.client_id).toBe('test-client.apps.googleusercontent.com') },
      renderButton: (el, o) => { options = o; el.innerHTML = '<button type="button">Continue with Google</button>' },
    } } }
    const user = userEvent.setup()
    open('/login')
    await user.click(await screen.findByRole('button', { name: 'Continue with Google' }))
    expect(options.text).toBe('continue_with')
    callback?.({ credential: 'id-token-from-google' })
    expect(await screen.findByText(/Signed in as asha@example.com/)).toBeInTheDocument()
    expect(sent('/auth/google')).toEqual({ credential: 'id-token-from-google' })
    // a Google-only account sets its first password without a current one
    await user.click(screen.getByRole('button', { name: 'Set a password' }))
    expect(screen.queryByLabelText('Current password')).toBeNull()
    delete window.google
  })

  it('hides the Google button when the server has no client ID', async () => {
    replies['/auth/config'] = { body: { google_client_id: null } }
    open('/login')
    await waitFor(() => expect(calls.some((c) => c.path === '/auth/config')).toBe(true))
    expect(screen.queryByText(/or with email/)).toBeNull()
  })

  it('says so when the reset link has no token', () => {
    window.history.replaceState(null, '', '/reset')
    open('/reset')
    expect(screen.getByRole('heading', { name: 'This link is not complete' })).toBeInTheDocument()
  })

  it('saves a college from its card when signed in', async () => {
    replies['/auth/me'] = { body: USER }
    replies['/me/saved'] = { body: [] }
    replies['/colleges'] = { body: [COLLEGE] }
    replies['/me/saved/colleges/gcet'] = { body: { id: 1, kind: 'college', ref: 'gcet', title: 'GCET Jammu', data: null, college: COLLEGE, created_at: '2026-12-03T10:00:00Z' } }
    const user = userEvent.setup()
    open('/colleges')
    const save = await screen.findByRole('button', { name: 'Save GCET Jammu' })
    expect(save).toHaveAttribute('aria-pressed', 'false')
    await user.click(save)
    expect(screen.getByRole('button', { name: 'Remove GCET Jammu from saved colleges' })).toHaveAttribute('aria-pressed', 'true')
    expect(calls.some((c) => c.path === '/me/saved/colleges/gcet')).toBe(true)
  })

  it('asks signed-out students to log in before saving', async () => {
    replies['/colleges'] = { body: [COLLEGE] }
    open('/colleges')
    expect(await screen.findByRole('link', { name: 'Log in to save GCET Jammu' })).toHaveAttribute('href', '/login')
  })

  it('lists saved advice in the account and opens it', async () => {
    replies['/auth/me'] = { body: USER }
    replies['/me/saved'] = { body: [
      { id: 7, kind: 'advice', ref: '1', title: 'B.E. Computer Engineering', data: ADVICE, college: null, created_at: '2026-12-03T10:00:00Z' },
      { id: 8, kind: 'college', ref: 'gcet', title: 'GCET Jammu', data: null, college: COLLEGE, created_at: '2026-12-03T10:00:00Z' },
    ] }
    const user = userEvent.setup()
    open('/account')
    expect(await screen.findByRole('heading', { name: 'Saved advice' })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'GCET Jammu' })).toBeInTheDocument() // saved college card
    await user.click(screen.getByRole('button', { name: 'Open' }))
    expect(await screen.findByRole('heading', { name: 'B.E. Computer Engineering', level: 1 })).toBeInTheDocument()
  })

  it("shows the server's message when the password is wrong", async () => {
    replies['/auth/login'] = { status: 401, body: { detail: "That email and password don't match." } }
    const user = userEvent.setup()
    open('/login')
    await user.type(screen.getByLabelText('Email'), 'asha@example.com')
    await user.type(screen.getByLabelText('Password'), 'wrong one')
    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent("don't match")
    expect(screen.getByRole('button', { name: 'Log in' })).toBeEnabled()
  })

  it('logs out on the server and forgets the saved result in this browser', async () => {
    replies['/auth/me'] = { body: { ...USER, quiz_result: QUIZ_RESULT } }
    replies['/auth/logout'] = { status: 204, body: null }
    const user = userEvent.setup()
    open('/account')
    expect(await screen.findByText('See my full result')).toBeInTheDocument() // the account's result arrived
    expect(JSON.parse(localStorage.getItem('eduniti.quiz')!).top_code).toBe('ICR')
    await user.click(screen.getAllByRole('button', { name: 'Log out' }).at(-1)!) // the one on the account page
    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
    expect(calls.some((c) => c.path === '/auth/logout')).toBe(true)
    expect(localStorage.getItem('eduniti.quiz')).toBeNull()
  })

  it("saves this browser's Stream Finder result to the account after signing in", async () => {
    localStorage.setItem('eduniti.stream', JSON.stringify(scoreStream({ subjects: ['biology'], maths: 2, excite: 'health', learn: 'exp', time: 'long', marks: '75' })))
    replies['/auth/me'] = { body: USER }
    replies['/me/saved'] = { body: [] }
    replies['/me/saved/stream'] = { body: { id: 1, kind: 'stream', ref: 'stream', title: 'Science' } }
    open('/')
    await waitFor(() => expect(sent('/me/saved/stream')).toMatchObject({ pts: { science: expect.any(Number) } }))
  })
  it("saves this browser's quiz result to the account after signing in", async () => {
    localStorage.setItem('eduniti.quiz', JSON.stringify(QUIZ_RESULT))
    replies['/auth/me'] = { body: USER }
    replies['/me/quiz'] = { body: { ...USER, quiz_result: QUIZ_RESULT } }
    open('/')
    await waitFor(() => expect(sent('/me/quiz')).toMatchObject({ top_code: 'ICR' }))
  })
})

describe('aptitude test', () => {
  it('scores each part and explains every answer', async () => {
    const { scoreAptitude } = await import('../pages/Aptitude')
    // n1 correct (index 1), n2 wrong, v1 correct (index 2), l1 correct (index 3)
    const r = scoreAptitude({ n1: '1', n2: '0', v1: '2', l1: '3' }, 90)
    expect(r.scores).toEqual({ numerical: 1, verbal: 1, logical: 1 })
    expect(r.seconds).toBe(90)
    localStorage.setItem('eduniti.aptitude', JSON.stringify(r))
    open('/aptitude?view=result')
    expect(screen.getByRole('heading', { name: 'Every answer explained' })).toBeInTheDocument()
    expect(screen.getByText(/3 of 24 correct/)).toBeInTheDocument()
    expect(screen.getByText(/not an official psychometric test/)).toBeInTheDocument()
  })

  it('is offered on the assessments page instead of "coming soon"', () => {
    localStorage.removeItem('eduniti.aptitude')
    open('/assessments')
    expect(screen.queryByText('Coming soon')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Start Aptitude Test/ })).toHaveAttribute('href', '/aptitude')
  })
})

describe('accessibility (axe)', () => {
  // Structure checks only: the test browser cannot measure colours, so contrast is checked in a real browser.
  it.each(['/', '/stories', '/advisor', '/assessments', '/stream', '/aptitude', '/qna', '/profile', '/results', '/scholarships', '/login', '/signup', '/forgot'])(
    'has no accessibility violations on %s', async (path) => {
      replies['/scholarships/match'] = { body: [PRAGATI] }
      const axe = (await import('axe-core')).default
      const { container } = open(path)
      await new Promise((r) => setTimeout(r, 50))
      const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } })
      expect(result.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([])
    })
})
