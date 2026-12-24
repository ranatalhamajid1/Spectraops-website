import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { allTools } from '../data/tools'

const FACES = ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const WHEELS = 11
// What the wheels spell. The full name is written under them.
const WORDS: Record<string, string> = {
  password: 'PASSWORD', headers: 'HEADERS', certificate: 'CERTIFICATE', dns: 'DNS', subdomains: 'SUBDOMAINS', ports: 'PORTS',
  whois: 'WHOIS', blocklists: 'BLOCKLISTS', 'email-headers': 'EMAIL', technologies: 'SOFTWARE', jwt: 'JWT', hash: 'HASH', cvss: 'CVSS', robots: 'ROBOTS', sitemap: 'SITEMAP', base64: 'BASE64',
}
const shown = Object.keys(WORDS).map((id) => allTools.find((tool) => tool.id === id)!)

// A combination lock whose wheels turn until they spell the name of a tool.
export function Wheels() {
  const [at, setAt] = useState<number | null>(null)
  const box = useRef<HTMLDivElement>(null)

  // The wheels start blank and turn once they come into view.
  useEffect(() => {
    const sight = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      setAt(0)
      sight.disconnect()
    }, { threshold: 0.6 })
    if (box.current) sight.observe(box.current)
    return () => sight.disconnect()
  }, [])

  const tool = shown[at ?? 0]
  const word = at === null ? '' : WORDS[tool.id]
  const start = Math.floor((WHEELS - word.length) / 2)
  const turn = (by: number) => setAt((n) => ((n ?? 0) + by + shown.length) % shown.length)

  return (
    <section className="wheels-section" aria-labelledby="wheels-title">
      <h2 id="wheels-title">Try our {allTools.length} free tools</h2>
      <div className="wheels" ref={box} aria-hidden="true">
        {Array.from({ length: WHEELS }, (_, i) => {
          const face = Math.max(0, FACES.indexOf(word[i - start] ?? ' '))
          return (
            <div key={i} className="wheel">
              <div style={{ transform: `translateY(calc(var(--cell) * ${-face}))`, transitionDelay: `${i * 45}ms` }}>
                {[...FACES].map((letter, n) => <span key={n}>{letter}</span>)}
              </div>
            </div>
          )
        })}
      </div>
      <div className="wheels-text">
        <div aria-live="polite">
          <h3>{tool.name}</h3>
          <p>{tool.description}</p>
        </div>
        <div className="wheels-buttons">
          <Link viewTransition className="button" to={`/tools-lab/${tool.id}`}>Open this tool</Link>
          <button type="button" className="button plain" onClick={() => turn(-1)}>Previous</button>
          <button type="button" className="button plain" onClick={() => turn(1)}>Next</button>
        </div>
      </div>
    </section>
  )
}
