import { useEffect, useId, useRef, useState, type ComponentPropsWithoutRef, type FormEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { api, messageOf } from '../lib/api'

type FieldProps = { label: string; hint?: string; optional?: boolean } & (
  | ({ as?: 'input' } & ComponentPropsWithoutRef<'input'>)
  | ({ as: 'textarea' } & ComponentPropsWithoutRef<'textarea'>)
  | ({ as: 'select' } & ComponentPropsWithoutRef<'select'>)
)

export function Field({ label, hint, optional = false, as = 'input', ...props }: FieldProps) {
  const id = useId()
  const Tag = as as 'input'
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {optional && <span className="quiet"> (optional)</span>}
      </label>
      <Tag id={id} required={!optional} aria-describedby={hint ? `${id}-hint` : undefined} {...(props as ComponentPropsWithoutRef<'input'>)} />
      {hint && <p className="hint" id={`${id}-hint`}>{hint}</p>}
    </div>
  )
}

declare global {
  interface Window {
    turnstile?: {
      render: (el: HTMLElement, options: Record<string, unknown>) => string
      reset: (id: string) => void
      remove: (id: string) => void
    }
  }
}

let siteKey: Promise<string | null> | null = null
const getSiteKey = () => {
  siteKey ??= api<{ turnstileSiteKey: string | null }>('/config').then((c) => c.turnstileSiteKey).catch(() => {
    siteKey = null
    return null
  })
  return siteKey
}

let script: Promise<void> | null = null
const loadTurnstile = () => {
  script ??= new Promise((resolve, reject) => {
    const tag = document.createElement('script')
    tag.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    tag.onload = () => resolve()
    tag.onerror = () => {
      script = null
      reject(new Error('blocked'))
    }
    document.head.append(tag)
  })
  return script
}

// Cloudflare's "I'm human" check. Shown only when the server asks for it.
// A new attempt number starts it again, because each answer works once.
function HumanCheck({ onToken, attempt }: { onToken: (token: string | null) => void; attempt: number }) {
  const box = useRef<HTMLDivElement>(null)
  const report = useRef(onToken)
  const [blocked, setBlocked] = useState(false)
  useEffect(() => {
    report.current = onToken
  })
  useEffect(() => {
    let gone = false
    let widget: string | undefined
    getSiteKey().then(async (key) => {
      if (!key || gone) return
      await loadTurnstile()
      if (gone || !box.current) return
      widget = window.turnstile?.render(box.current, {
        sitekey: key,
        callback: (token: string) => report.current(token),
        'expired-callback': () => report.current(null),
        'error-callback': () => report.current(null),
      })
    }).catch(() => setBlocked(true))
    return () => {
      gone = true
      if (widget) window.turnstile?.remove(widget)
    }
  }, [attempt])
  return (
    <>
      <div ref={box} />
      {blocked && <p className="hint">The “I’m human” check was blocked. Turn off your ad blocker for this page, or email <a href="mailto:spectraopsofficial@gmail.com">spectraopsofficial@gmail.com</a>.</p>}
    </>
  )
}

interface SendFormProps {
  // Turns the filled form into the body of the request.
  toBody: (values: Record<string, string>, form: FormData) => unknown
  endpoint: string
  button: string
  sent: (reference: string) => ReactNode
  children: ReactNode
}

export function SendForm({ toBody, endpoint, button, sent, children }: SendFormProps) {
  const [state, setState] = useState<'ready' | 'sending' | 'sent'>('ready')
  const [error, setError] = useState<string | null>(null)
  const [reference, setReference] = useState('')
  const [attempt, setAttempt] = useState(0)
  const token = useRef<string | null>(null)
  const done = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (state === 'sent') done.current?.focus()
  }, [state])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const values = Object.fromEntries([...form].filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
    setState('sending')
    setError(null)
    try {
      const result = await api<{ reference: string }>(endpoint, 'POST', { ...(toBody(values, form) as object), turnstileToken: token.current })
      setReference(result.reference)
      setState('sent')
    } catch (err) {
      setError(messageOf(err))
      setState('ready')
      token.current = null
      setAttempt((n) => n + 1)
    }
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {state === 'sent' ? (
        <motion.div key="sent" ref={done} tabIndex={-1} className="sent" role="status" initial={{ opacity: 0, scaleX: 0.96 }} animate={{ opacity: 1, scaleX: 1 }} transition={{ duration: 0.35 }}>
          {sent(reference)}
        </motion.div>
      ) : (
        <motion.form key="form" className="form" onSubmit={submit} exit={{ opacity: 0 }} transition={{ duration: 0.15 }}>
          {children}
          <HumanCheck attempt={attempt} onToken={(value) => { token.current = value }} />
          {error && <p className="problem" role="alert">{error}</p>}
          <button className="button" type="submit" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : button}</button>
        </motion.form>
      )}
    </AnimatePresence>
  )
}

export const Sent = ({ reference, children }: { reference: string; children?: ReactNode }) => (
  <>
    <svg className="padlock" viewBox="0 0 48 60" aria-hidden="true"><path d="M12 32V18a12 12 0 0 1 24 0v14" /><rect x="3" y="28" width="42" height="30" rx="5" /></svg>
    <h3>Sent. We have your message.</h3>
    <p>{children ?? 'One of us will reply by email within a working day.'} Your reference is <strong>{reference}</strong>.</p>
  </>
)
