import { useMemo, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { cutsFor } from '../lib/lock'
import { LockView } from './LockView'

// The top of every inner page. Each address has its own key, which slides in
// when the page opens.
export function Intro({ title, plain = false, children }: { title: ReactNode; plain?: boolean; children?: ReactNode }) {
  const place = useLocation().pathname.split('/')[1]
  const cuts = useMemo(() => cutsFor(place, 11), [place])
  return (
    <div className="intro on-brass" data-plain={plain}>
      <div className="intro-text">
        <h1>{title}</h1>
        {children}
      </div>
      {!plain && <div className="intro-lock"><LockView cuts={cuts} pickable /></div>}
    </div>
  )
}
