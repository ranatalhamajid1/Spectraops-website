import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { motion, useMotionValue, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { Link } from 'react-router-dom'
import { api, messageOf } from '../lib/api'
import { cutsFor, SHEAR } from '../lib/lock'
import { LockView } from './LockView'

interface Check {
  id: string
  group: 'connection' | 'browser' | 'email'
  name: string
  passed: boolean | null
  fix: string | null
}

interface Result {
  domain: string
  checks: Check[]
  passed: number
  missing: number
  unknown: number
}

const GROUPS = [
  ['connection', 'Connection'],
  ['browser', 'Browser protection'],
  ['email', 'Email and domain'],
] as const
const CUTS = cutsFor('spectraops', 15)
// The key is in after this share of the scroll, and then the lock opens.
const SEATED = 0.5
const OPENS = 0.58

const stateName = (passed: boolean | null) => (passed === null ? 'Couldn’t check' : passed ? 'In place' : 'Missing')

function summary({ domain, passed, missing, unknown }: Result) {
  const rest = unknown ? ` We couldn’t check ${unknown}.` : ''
  if (!missing) return `${domain} has ${unknown ? `all ${passed} pins that we could check` : 'all 15 pins'}.${rest}`
  return `${domain} is missing ${missing} of 15 pins.${rest}`
}

function Results({ result, missing }: { result: Result; missing: ReadonlySet<number> }) {
  const [highlight, setHighlight] = useState<number | null>(null)
  const section = useRef<HTMLElement>(null)

  // Let the pins fall first, then bring the explanation into view, unless the
  // visitor has already started scrolling.
  useEffect(() => {
    const from = scrollY
    const timer = setTimeout(() => {
      if (Math.abs(scrollY - from) < 4) section.current?.scrollIntoView()
    }, 1900)
    return () => clearTimeout(timer)
  }, [])

  return (
    <motion.section ref={section} className="results" aria-labelledby="results-title" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5, duration: 0.4 }}>
      <h2 id="results-title">{summary(result)}</h2>
      <div className="results-lock"><LockView cuts={CUTS} missing={missing} highlight={highlight} keyless /></div>
      <div className="result-groups">
        {GROUPS.map(([id, heading]) => (
          <div key={id}>
            <h3>{heading}</h3>
            <ul>
              {result.checks.map((check, i) => check.group === id && (
                <li key={check.id} data-state={stateName(check.passed)} data-dim={highlight !== null && highlight !== i} onPointerEnter={() => setHighlight(i)} onPointerLeave={() => setHighlight(null)}>
                  <svg viewBox="0 0 12 26" aria-hidden="true"><path d="M1 1h10v17l-3 7H4l-3-7Z" /></svg>
                  <div>
                    <p><strong>{check.name}</strong> <span className="quiet">{stateName(check.passed)}</span></p>
                    {check.fix && <p>{check.fix}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <p className="after-results">
        These checks look at settings from the outside. They can’t find problems inside your app. <Link viewTransition to="/cybersecurity">That’s what our testing is for.</Link>
      </p>
    </motion.section>
  )
}

export function Hero() {
  const [domain, setDomain] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<Result | null>(null)
  const [fits, setFits] = useState(false)
  const track = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const still = useReducedMotion() ?? false
  const missing = useMemo(() => new Set(result?.checks.flatMap((c, i) => (c.passed === false ? [i] : []))), [result])

  // The lock opens as you scroll only when it all fits on the screen.
  const scene = fits && !still && !result && !checking
  useLayoutEffect(() => {
    const measure = () => setFits((stage.current?.offsetHeight ?? Infinity) <= innerHeight + 2)
    measure()
    addEventListener('resize', measure)
    return () => removeEventListener('resize', measure)
  }, [])

  const { scrollYProgress } = useScroll({ target: track, offset: ['start start', 'end end'] })
  const sceneOn = useMotionValue(0)
  useEffect(() => sceneOn.set(scene ? 1 : 0), [scene, sceneOn])
  const key = useTransform([scrollYProgress, sceneOn], ([at, on]: number[]) => on * Math.min(1, at / SEATED))
  const open = useTransform([scrollYProgress, sceneOn], ([at, on]: number[]) => on * Math.min(1, Math.max(0, (at - OPENS) / (1 - OPENS))))
  // Once it opens, clicks belong to the section behind it.
  const [opened, setOpened] = useState(false)
  useMotionValueEvent(open, 'change', (amount) => setOpened(amount > 0.02))
  const lift = useTransform(open, (amount) => {
    const box = slot.current
    return box ? -amount * (box.offsetTop + box.offsetHeight * SHEAR) : 0
  })

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setChecking(true)
    setError(null)
    setResult(null)
    scrollTo({ top: 0 })
    try {
      setResult((await api<{ result: Result }>('/tools/site-check', 'POST', { domain })).result)
    } catch (err) {
      setError(messageOf(err))
    } finally {
      setChecking(false)
    }
  }

  return (
    <>
      <section className="hero" ref={track} data-scene={scene} data-opened={opened} aria-labelledby="hero-title">
        <div className="hero-stage on-brass" ref={stage} onFocusCapture={() => opened && scrollTo({ top: 0 })}>
          <LockView cuts={CUTS} progress={key} open={open} missing={missing} raking={checking} pickable slot={slot} />
          <motion.div className="hero-text" style={{ y: lift }}>
            <h1 id="hero-title" aria-label="Your website is a lock. Are its pins missing?">
              <span aria-hidden="true">Your website</span>
              <span aria-hidden="true">is a lock. Are its</span>
              <span aria-hidden="true">pins missing?</span>
            </h1>
            <div className="hero-side">
              <p>A lock with fewer pins is easier to pick. We check your site for 15 protections and show you each one that isn’t there.</p>
              <form className="checker-form" onSubmit={submit}>
                <label htmlFor="domain">Your domain</label>
                <div>
                  <input id="domain" name="domain" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="example.com" required inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false} />
                  <button className="button" type="submit" disabled={checking}>{checking ? 'Checking…' : 'Check my site'}</button>
                </div>
              </form>
              {error ? <p className="problem" role="alert">{error}</p> : <p className="hint">We only read what your site sends to every visitor, and its public DNS records.</p>}
            </div>
          </motion.div>
          <div className="lock-slot" ref={slot} />
        </div>
      </section>
      <div aria-live="polite">{result && <Results key={result.domain + result.passed} result={result} missing={missing} />}</div>
    </>
  )
}
