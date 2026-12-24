import { useEffect, useRef, type RefObject } from 'react'
import { useReducedMotion, type MotionValue } from 'framer-motion'
import { Lock, type Wanted } from '../lib/lock'

interface LockViewProps {
  cuts: number[]
  // Follows the scroll position. Without it the key slides in by itself.
  progress?: MotionValue<number>
  open?: MotionValue<number>
  missing?: ReadonlySet<number>
  highlight?: number | null
  raking?: boolean
  // The mouse becomes a lock pick.
  pickable?: boolean
  keyless?: boolean
  // The part of the parent where the lock goes. The rest is solid metal.
  slot?: RefObject<HTMLElement | null>
}

const NONE: ReadonlySet<number> = new Set()

// Fills its parent, which needs a position of its own.
export function LockView({ cuts, progress, open, missing = NONE, highlight = null, raking = false, pickable = false, keyless = false, slot }: LockViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const still = useReducedMotion() ?? false
  const wanted = useRef<Wanted>({ key: 0, open: 0, lag: 0.07, missing, highlight, pick: null, raking })
  const wake = useRef<() => void>(() => {})

  useEffect(() => {
    Object.assign(wanted.current, { missing, highlight, raking })
    wake.current()
  }, [missing, highlight, raking])

  useEffect(() => {
    const canvas = canvasRef.current
    const stage = canvas?.parentElement
    const context = canvas?.getContext('2d')
    if (!canvas || !stage || !context) return
    const goal = wanted.current
    // -0.2 keeps the key out of sight.
    const start = keyless ? -0.2 : 0
    const lock = new Lock(cuts, still, still && !keyless && !progress ? 1 : start)
    let frame = 0
    let seen = true

    const draw = (now: number) => {
      const scale = Math.min(devicePixelRatio || 1, 2)
      const width = stage.clientWidth
      const height = stage.clientHeight
      if (canvas.width !== Math.round(width * scale) || canvas.height !== Math.round(height * scale)) {
        canvas.width = Math.round(width * scale)
        canvas.height = Math.round(height * scale)
      }
      context.setTransform(scale, 0, 0, scale, 0, 0)
      const top = slot?.current?.offsetTop ?? 0
      const bottom = slot?.current ? top + slot.current.offsetHeight : height
      const moving = lock.frame(context, { width, height, top, bottom }, goal, now, still)
      frame = moving && seen ? requestAnimationFrame(draw) : 0
    }
    const run = () => {
      if (!frame && seen) frame = requestAnimationFrame(draw)
    }
    wake.current = run

    const stops: (() => void)[] = []
    if (keyless) goal.key = start
    else if (progress) {
      goal.key = progress.get()
      goal.lag = 0.07
      stops.push(progress.on('change', (value) => {
        goal.key = value
        run()
      }))
    } else {
      goal.key = still ? 1 : 0
      goal.lag = 0.3
      const timer = setTimeout(() => {
        goal.key = 1
        run()
      }, 700)
      stops.push(() => clearTimeout(timer))
    }
    if (open) stops.push(open.on('change', (value) => {
      goal.open = value
      run()
    }))
    if (pickable && !still) {
      const onMove = (e: PointerEvent) => {
        if (e.pointerType !== 'mouse') return
        goal.pick = e.clientX - stage.getBoundingClientRect().left
        run()
      }
      const onLeave = () => {
        goal.pick = null
        run()
      }
      stage.addEventListener('pointermove', onMove)
      stage.addEventListener('pointerleave', onLeave)
      stops.push(() => {
        stage.removeEventListener('pointermove', onMove)
        stage.removeEventListener('pointerleave', onLeave)
      })
    }
    const sizes = new ResizeObserver(run)
    sizes.observe(stage)
    if (slot?.current) sizes.observe(slot.current)
    // Nothing is drawn while the lock is off screen.
    const sight = new IntersectionObserver(([entry]) => {
      seen = entry.isIntersecting
      run()
    })
    sight.observe(stage)
    run()
    return () => {
      cancelAnimationFrame(frame)
      sizes.disconnect()
      sight.disconnect()
      stops.forEach((stop) => stop())
      wake.current = () => {}
    }
  }, [cuts, keyless, open, pickable, progress, slot, still])

  return <canvas ref={canvasRef} className="lock-canvas" aria-hidden="true" />
}
