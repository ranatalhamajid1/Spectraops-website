import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigationType } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Wordmark } from './Wordmark'
import { services } from '../data/services'

const Mark = () => (
  <svg viewBox="0 0 64 70" aria-hidden="true">
    <path d="M32 3c8 5 17 8 28 8v22c0 15-10 26-28 34C14 59 4 48 4 33V11c11 0 20-3 28-8Z" fill="none" stroke="currentColor" strokeWidth="5" />
    <path d="M32 16v40M20 21v26M44 21v26" fill="none" stroke="currentColor" strokeWidth="5" />
  </svg>
)

type Theme = 'light' | 'dark'
const currentTheme = (): Theme => (document.documentElement.dataset.theme as Theme | undefined) ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')

function ThemeButton() {
  const [theme, setTheme] = useState<Theme>(currentTheme)
  const change = () => {
    const next = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    try {
      localStorage.setItem('theme', next)
    } catch {
      // Storage is blocked. The choice lasts until the page closes.
    }
    setTheme(next)
  }
  return (
    <button type="button" className="icon-button" onClick={change} aria-label={theme === 'dark' ? 'Use the light theme' : 'Use the dark theme'}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 4a8 8 0 0 1 0 16Z" fill="currentColor" /></svg>
    </button>
  )
}

function Header() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [servicesOpen, setServicesOpen] = useState(false)
  const header = useRef<HTMLElement>(null)
  const servicesButton = useRef<HTMLButtonElement>(null)
  const { pathname } = useLocation()
  const [lastPath, setLastPath] = useState(pathname)
  if (pathname !== lastPath) {
    setLastPath(pathname)
    setMenuOpen(false)
    setServicesOpen(false)
  }

  useEffect(() => {
    if (!menuOpen && !servicesOpen) return
    const close = () => {
      setMenuOpen(false)
      setServicesOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      close()
      header.current?.querySelector<HTMLElement>('[aria-expanded="true"]')?.focus()
    }
    const onPointer = (e: PointerEvent) => {
      if (!header.current?.contains(e.target as Node)) close()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointer)
    }
  }, [menuOpen, servicesOpen])

  const inServices = services.some((s) => s.path === pathname)
  return (
    <header className="header on-brass" ref={header}>
      <Link viewTransition to="/" className="brand"><Mark />SpectraOps</Link>
      <button type="button" className="menu-button" aria-expanded={menuOpen} aria-controls="menu" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? 'Close' : 'Menu'}</button>
      <nav id="menu" className="nav" data-open={menuOpen} aria-label="Main">
        <div className="services-menu">
          <button ref={servicesButton} type="button" aria-expanded={servicesOpen} aria-controls="services-list" data-current={inServices} onClick={() => setServicesOpen(!servicesOpen)}>
            Services
            <svg viewBox="0 0 12 8" aria-hidden="true"><path d="m1 1.5 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
          </button>
          <AnimatePresence>
            {servicesOpen && (
              <motion.ul id="services-list" initial={{ opacity: 0, clipPath: 'inset(0 0 100% 0)' }} animate={{ opacity: 1, clipPath: 'inset(0 0 0% 0)' }} exit={{ opacity: 0, clipPath: 'inset(0 0 100% 0)' }} transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}>
                {services.map((s) => <li key={s.path}><NavLink viewTransition to={s.path}>{s.name}</NavLink></li>)}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>
        <NavLink viewTransition to="/tools-lab">Free tools</NavLink>
        <NavLink viewTransition to="/blog">Articles</NavLink>
        <NavLink viewTransition to="/team">Team</NavLink>
        <NavLink viewTransition to="/careers">Careers</NavLink>
        <Link viewTransition to="/#contact" className="button small">Contact us</Link>
        <ThemeButton />
      </nav>
    </header>
  )
}

function Footer() {
  return (
    <footer className="footer">
      <Wordmark />
      <div>
        <p className="tagline">Locking down the digital world</p>
        <address>
          Multan and Islamabad, Pakistan<br />
          <a href="mailto:spectraopsofficial@gmail.com">spectraopsofficial@gmail.com</a><br />
          <a href="https://www.linkedin.com/company/spectraops-official/">LinkedIn</a>, <a href="https://www.instagram.com/officialspectraops">Instagram</a>
        </address>
      </div>
      <nav aria-label="Services"><ul>{services.map((s) => <li key={s.path}><Link viewTransition to={s.path}>{s.name}</Link></li>)}</ul></nav>
      <nav aria-label="More">
        <ul>
          <li><Link viewTransition to="/tools-lab">Free tools</Link></li>
          <li><Link viewTransition to="/blog">Articles</Link></li>
          <li><Link viewTransition to="/team">Team</Link></li>
          <li><Link viewTransition to="/careers">Careers</Link></li>
          <li><Link viewTransition to="/admin">Staff sign-in</Link></li>
        </ul>
      </nav>
      <nav aria-label="Legal">
        <ul>
          <li><Link viewTransition to="/privacy">Privacy</Link></li>
          <li><Link viewTransition to="/terms">Terms</Link></li>
          <li><Link viewTransition to="/cookie-policy">Cookies</Link></li>
        </ul>
        <p>Website by <a href="https://talhamajid.me">Rana Talha Majid</a></p>
      </nav>
    </footer>
  )
}

export function Layout() {
  const { pathname, hash } = useLocation()
  const navigation = useNavigationType()
  const main = useRef<HTMLElement>(null)
  const drawnPath = useRef<string | null>(null)
  // Tools share one page, so moving between them keeps the place.
  const place = pathname.startsWith('/tools-lab') ? '/tools-lab' : pathname

  useLayoutEffect(() => {
    const isNewPage = drawnPath.current !== place
    const behavior = isNewPage ? 'instant' : 'auto'
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior })
    else if (navigation !== 'POP' && isNewPage) scrollTo({ top: 0, behavior })
    // Screen readers start from the new page and not from the old link.
    if (isNewPage && drawnPath.current) main.current?.focus({ preventScroll: true })
    drawnPath.current = place
  }, [place, hash, navigation])

  return (
    <>
      <a className="skip" href="#main">Skip to the content</a>
      <Header />
      <main id="main" ref={main} tabIndex={-1}><Outlet /></main>
      <Footer />
    </>
  )
}
