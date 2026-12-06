import { useEffect, useRef, useState } from 'react'
import type { ChatReply, Language } from '../api'
import { useLang } from '../i18n'
import { useChat } from '../useChat'
import { ExtLink, Icon } from './ui'

const QUICK = ['Tell me about engineering careers', 'Which exam do I need for law?', 'Scholarships for girls in engineering', 'Which colleges offer B.Com?']
const QUICK_HI = ['इंजीनियरिंग करियर के बारे में बताइए', 'क़ानून के लिए कौन-सी परीक्षा चाहिए?', 'इंजीनियरिंग में लड़कियों के लिए छात्रवृत्ति', 'कौन-से कॉलेज B.Com कराते हैं?']

export function Sources({ reply }: { reply: ChatReply }) {
  const { t } = useLang()
  return (
    <>
      {reply.sources.length > 0 && (
        <div className="sources">
          <strong>{t('Sources', 'स्रोत')}</strong>
          <ul>{reply.sources.map((s) => <li key={s.id}><span className="tag grad">{s.kind}</span> {s.title} <ExtLink url={s.url}>{t('Website', 'वेबसाइट')}</ExtLink></li>)}</ul>
        </div>
      )}
      {reply.disclaimers.map((d) => <p key={d} className="note" style={{ marginTop: 8, fontSize: '.8rem' }}>{d}</p>)}
    </>
  )
}

/** The support chat on the Home page: a floating button that opens a sheet. Answers come from the backend's /chat. */
export default function ChatWidget() {
  const [open, setOpen] = useState(false)
  const { lang, t } = useLang()
  const chat = useChat()
  const input = useRef<HTMLTextAreaElement>(null)
  const opener = useRef<HTMLButtonElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const close = () => { setOpen(false); opener.current?.focus() }

  useEffect(() => {
    if (!open) return
    input.current?.focus()
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') close() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open])
  useEffect(() => { if (open) end.current?.scrollIntoView?.({ block: 'nearest' }) }, [open, chat.messages, chat.sending])

  const last = chat.messages.at(-1)?.reply
  const replies = chat.messages.length === 0 ? (lang === 'hi' ? QUICK_HI : QUICK) : (last?.follow_up_questions ?? [])

  return (
    <>
      <button ref={opener} type="button" aria-label={t('Open EduNiti Support chat', 'EduNiti सहायता चैट खोलें')} className="chat-fab no-print" onClick={() => setOpen(true)}>
        <Icon name="chat" />
      </button>
      {open && (
        <div className="chat-backdrop" onClick={(e) => { if (e.target === e.currentTarget) close() }}>
          <div role="dialog" aria-modal="true" aria-label={t('EduNiti Support', 'EduNiti सहायता')} className="chat-sheet glass">
            <div className="chat-head">
              <span className="icon" aria-hidden="true"><Icon name="chat" /></span>
              <div><h2>{t('EduNiti Support', 'EduNiti सहायता')}</h2><p className="note">{t("Answers from EduNiti's data, with sources", 'EduNiti के डेटा से जवाब, स्रोतों के साथ')}</p></div>
              <select aria-label={t('Answer in', 'जवाब की भाषा')} className="input" value={chat.language} onChange={(e) => chat.setLanguage(e.target.value as Language)}>
                <option value="en">English</option><option value="hi">हिन्दी</option>
              </select>
              <button type="button" aria-label={t('Close chat', 'चैट बंद करें')} className="close" onClick={close}><Icon name="x" /></button>
            </div>

            <div className="chat-body" aria-live="polite">
              <p className="bubble bot">{t("Hi! I can help with careers, colleges, scholarships and entrance exams, and I answer only from EduNiti's data. Please don't type personal details such as your phone number, caste or income.", 'नमस्ते! मैं करियर, कॉलेज, छात्रवृत्ति और प्रवेश परीक्षाओं में मदद कर सकता हूँ, और सिर्फ़ EduNiti के डेटा से जवाब देता हूँ। कृपया फ़ोन नंबर, जाति या आय जैसी निजी जानकारी न लिखें।')}</p>
              {chat.messages.map((m, i) => m.role === 'user'
                ? <p key={i} className="bubble me"><span className="sr">{t('You: ', 'आप: ')}</span>{m.text}</p>
                : <div key={i} className="bubble bot">{m.text}{m.reply && <Sources reply={m.reply} />}</div>)}
              {chat.sending && <p className="bubble bot muted">{t('EduNiti is typing…', 'EduNiti लिख रहा है…')}</p>}
              {chat.problem && <p role="alert" className="alert">{chat.problem}</p>}
              <div ref={end} />
            </div>

            {!chat.sending && replies.length > 0 && (
              <div className="chat-suggest" role="group" aria-label={t('Suggested questions', 'सुझाए गए सवाल')}>
                {replies.map((r) => <button key={r} type="button" className="chip" onClick={() => void chat.ask(r)}>{r}</button>)}
              </div>
            )}
            <form className="chat-form" onSubmit={(e) => { e.preventDefault(); void chat.ask(chat.question) }}>
              <textarea ref={input} rows={1} aria-label={t('Your question', 'आपका सवाल')} placeholder={t('Type your message…', 'अपना संदेश लिखें…')} maxLength={500} value={chat.question} className="input"
                onChange={(e) => chat.setQuestion(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void chat.ask(chat.question) } }} />
              <button type="submit" aria-label={t('Send', 'भेजें')} className="btn" disabled={!chat.question.trim() || chat.sending}><Icon name="send" /></button>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
