import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { services } from '../data/services'
import { cutsFor, keyOutline } from '../lib/lock'

const keys = services.map((service) => keyOutline(cutsFor(service.path.slice(1), 7)))

// Each service has its own key. It slides in on the row that you point at or,
// on a touch screen, on the row in the middle.
export function ServiceKeys() {
  const [active, setActive] = useState(0)
  const list = useRef<HTMLUListElement>(null)

  useEffect(() => {
    if (matchMedia('(hover: hover)').matches || !list.current) return
    const rows = [...list.current.children]
    const middle = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) setActive(rows.indexOf(entry.target))
    }, { rootMargin: '-45% 0px -45% 0px' })
    rows.forEach((row) => middle.observe(row))
    return () => middle.disconnect()
  }, [])

  return (
    <section className="services" id="services" aria-labelledby="services-title">
      <div className="services-head">
        <h2 id="services-title">What we do</h2>
        <p>We test software for security problems, build it, and set up the companies behind it.</p>
      </div>
      <ul ref={list}>
        {services.map((service, i) => (
          <li key={service.path} data-active={i === active}>
            <Link viewTransition to={service.path} onPointerEnter={(e) => e.pointerType === 'mouse' && setActive(i)} onFocus={() => setActive(i)}>
              <h3>{service.name}</h3>
              <div className="service-more"><p>{service.short}</p></div>
              <svg viewBox="-4 -12 340 106" aria-hidden="true"><path d={keys[i]} fillRule="evenodd" /></svg>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
