import { useEffect, useRef } from 'react'

const LETTERS = [...'SpectraOps']

// The name in the footer. Letters near the mouse grow wide and the others make
// room, so the line always keeps its length.
export function Wordmark() {
  const line = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    const el = line.current
    if (!el || !matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return
    const letters = [...el.children] as HTMLElement[]
    let frame = 0
    let near = 0
    let goal = 0
    let at = 0.5
    const draw = () => {
      near += (goal - near) * 0.12
      const pull = letters.map((_, i) => Math.exp(-(((i + 0.5) / letters.length - at) ** 2) / 0.02))
      const mean = pull.reduce((a, b) => a + b, 0) / pull.length
      letters.forEach((letter, i) => { letter.style.fontStretch = `${Math.min(150, Math.max(50, 95 + near * (pull[i] - mean) * 62)).toFixed(1)}%` })
      frame = Math.abs(goal - near) > 0.004 ? requestAnimationFrame(draw) : 0
    }
    const move = (e: PointerEvent) => {
      const box = el.getBoundingClientRect()
      at = (e.clientX - box.left) / box.width
      goal = 1
      if (!frame) frame = requestAnimationFrame(draw)
    }
    const leave = () => {
      goal = 0
      if (!frame) frame = requestAnimationFrame(draw)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(frame)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
    }
  }, [])
  return <p className="wordmark" ref={line} aria-hidden="true">{LETTERS.map((letter, i) => <span key={i}>{letter}</span>)}</p>
}
