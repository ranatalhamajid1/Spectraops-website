import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Field } from '../components/Form'
import { Intro } from '../components/Intro'
import { api, messageOf } from '../lib/api'
import { hashFile, type Answer } from '../lib/browserTools'
import { allTools, toolGroups, type Tool, type ToolField } from '../data/tools'

function ToolInput({ field }: { field: ToolField }) {
  if (field.kind === 'checkbox') return <label className="tick"><input type="checkbox" name={field.name} value="yes" required /> {field.label}</label>
  if (field.kind === 'choice') {
    return (
      <Field as="select" label={field.label} name={field.name} defaultValue={field.initial}>
        {field.choices?.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </Field>
    )
  }
  if (field.kind === 'textarea') return <Field as="textarea" label={field.label} name={field.name} rows={6} placeholder={field.placeholder} spellCheck={false} />
  return (
    <Field
      label={field.label} name={field.name} type={field.kind ?? 'text'} placeholder={field.placeholder} defaultValue={field.initial}
      autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete={field.kind === 'password' ? 'new-password' : 'off'}
    />
  )
}

function Bench({ tool, off }: { tool: Tool; off: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [answer, setAnswer] = useState<Answer | null>(null)
  const latest = useRef(0)
  useEffect(() => () => {
    latest.current = -1
  }, [])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const run = ++latest.current
    const values: Record<string, string> = {}
    setBusy(true)
    setError(null)
    setAnswer(null)
    try {
      for (const [name, value] of new FormData(event.currentTarget)) values[name] = value instanceof File ? await hashFile(value) : value
      const result = tool.run ? await tool.run(values) : await api<Answer>(`/tools/${tool.id}`, 'POST', tool.body ? tool.body(values) : values)
      if (latest.current === run) setAnswer(result)
    } catch (err) {
      if (latest.current === run) setError(messageOf(err))
    } finally {
      if (latest.current === run) setBusy(false)
    }
  }

  return (
    <div className="bench">
      <h2>{tool.name}</h2>
      <p>{tool.description}</p>
      {off ? <p className="problem">This tool is switched off right now. It needs a paid data source that isn’t connected.</p> : (
        <form className="form" onSubmit={submit}>
          {tool.fields.map((field) => <ToolInput key={field.name} field={field} />)}
          <button className="button" type="submit" disabled={busy}>{busy ? 'Working…' : tool.button}</button>
        </form>
      )}
      <div aria-live="polite">
        {error && <p className="problem">{error}</p>}
        {answer && (
          <motion.div className="answer" data-verdict={answer.verdict} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
            <p className="answer-message">{answer.message}</p>
            {answer.rows.length > 0 && (
              <dl>
                {answer.rows.map((row, i) => (
                  <div key={i} data-state={row.state} data-single={!row.value}>
                    <dt>{row.label}</dt>
                    {row.value && <dd>{row.value}</dd>}
                  </div>
                ))}
              </dl>
            )}
            {answer.note && <p>{answer.note}</p>}
          </motion.div>
        )}
      </div>
    </div>
  )
}

export default function Tools() {
  const { id } = useParams()
  const tool = allTools.find((t) => t.id === id) ?? allTools[0]
  const [off, setOff] = useState<string[]>([])
  useEffect(() => {
    api<{ switchedOff: string[] }>('/tools').then((r) => setOff(r.switchedOff)).catch(() => {})
  }, [])
  return (
    <>
      <title>{id ? `${tool.name} | SpectraOps tools` : 'Free security tools | SpectraOps'}</title>
      <Intro title="Free security tools">
        <p>{allTools.length} small tools for checking sites, domains, emails and passwords. No account needed, and we don’t keep what you type.</p>
      </Intro>
      <div className="tools">
        <nav aria-label="Tools">
          {toolGroups.map((group) => (
            <div key={group.heading}>
              <h2>{group.heading}</h2>
              <ul>
                {group.tools.map((t) => (
                  <li key={t.id}>
                    <Link viewTransition to={`/tools-lab/${t.id}`} aria-current={t === tool ? 'page' : undefined}>
                      {t === tool && <motion.span layoutId="tool" className="tool-mark" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
                      {t.name}
                      {off.includes(t.id) && <small> Off</small>}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <Bench key={tool.id} tool={tool} off={off.includes(tool.id)} />
      </div>
    </>
  )
}
