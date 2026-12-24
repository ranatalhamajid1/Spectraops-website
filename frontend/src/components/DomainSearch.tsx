import { useState, type FormEvent } from 'react'
import { motion } from 'framer-motion'
import { api, messageOf } from '../lib/api'

type Found = { domain: string; available: boolean | null }[]

export function DomainSearch() {
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [found, setFound] = useState<Found | null>(null)

  const search = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      setFound((await api<{ results: Found }>('/domains/search', 'POST', { name })).results)
    } catch (err) {
      setFound(null)
      setError(messageOf(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="domain-search">
      <form className="checker-form" onSubmit={search}>
        <label htmlFor="name">Name</label>
        <div>
          <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="my-company" required autoCapitalize="none" autoCorrect="off" spellCheck={false} />
          <button className="button" type="submit" disabled={busy}>{busy ? 'Asking…' : 'Search'}</button>
        </div>
      </form>
      <div aria-live="polite">
        {error && <p className="problem">{error}</p>}
        {found && (
          <motion.ul key={found[0].domain} initial="hidden" animate="shown" transition={{ staggerChildren: 0.05 }}>
            {found.map((f) => (
              <motion.li key={f.domain} variants={{ hidden: { opacity: 0, x: -10 }, shown: { opacity: 1, x: 0 } }}>
                <strong>{f.domain}</strong>
                <span data-state={f.available === null ? undefined : f.available ? 'good' : 'bad'}>{f.available === null ? 'Couldn’t ask this registry' : f.available ? 'Free' : 'Taken'}</span>
              </motion.li>
            ))}
          </motion.ul>
        )}
      </div>
    </div>
  )
}
