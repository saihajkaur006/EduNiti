import { useEffect, useRef, useState } from 'react'
import { api, type ChatReply, type ChatTurn, type Language } from './api'
import { useLang } from './i18n'

export interface Message { role: 'user' | 'assistant'; text: string; reply?: ChatReply }

/** The last 3 questions and answers, within the limits the backend accepts. */
export function toHistory(messages: Message[]): ChatTurn[] {
  return messages.slice(-6).map((m) => ({ role: m.role, content: m.text.slice(0, 2000) }))
}

export function useChat() {
  const [messages, setMessages] = useState<Message[]>([])
  const [question, setQuestion] = useState('')
  const { lang, t } = useLang()
  const [language, setLanguage] = useState<Language>(lang)
  useEffect(() => { setLanguage(lang) }, [lang]) // answers follow the site language unless changed here
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState('')
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  async function ask(text: string) {
    const q = text.trim()
    if (sending) return
    if (q.length < 3) { setProblem(t('Type a question first.', 'पहले एक सवाल लिखें।')); return }
    const before = messages
    const asked: Message[] = [...before, { role: 'user', text: q }]
    setProblem('')
    setQuestion('')
    setMessages(asked)
    setSending(true)
    try {
      const reply = await api.chat({ question: q, language, history: toHistory(before) })
      if (alive.current) setMessages([...asked, { role: 'assistant', text: reply.answer, reply }])
    } catch (e) {
      if (!alive.current) return
      setMessages(before) // the question goes back in the box, so nothing is lost
      setQuestion(q)
      setProblem((e as Error).message)
    } finally {
      if (alive.current) setSending(false)
    }
  }
  return { messages, question, setQuestion, language, setLanguage, sending, problem, ask }
}
