// A pin tumbler lock, cut open and seen from the side.
//
// Each chamber holds a spring, a driver pin and a key pin. With no key, the
// drivers hang across the shear line and hold the lock shut. The right key
// lifts every pin so that all the gaps meet at that line, and it can open.

export const COLOURS = {
  shell: '#eeb02c',
  plug: '#f6c95c',
  hollow: '#14202a',
  pin: '#eeb02c',
  ink: '#14202a',
  steel: '#e6edf0',
  edge: '#9fb0ba',
  empty: '#c2321b',
}

// Everything is a share of the height of the lock.
const CHAMBER = 0.02
export const SHEAR = 0.5
const KEYWAY = [0.63, 0.9]
const REST = 0.85
const CUT = [0.69, 0.8]
const BLADE_END = 0.875
const DRIVER = 0.19

// A key of its own for every name, always the same one.
export function cutsFor(name: string, count: number): number[] {
  let seed = 2166136261
  for (const letter of name) seed = Math.imul(seed ^ letter.charCodeAt(0), 16777619)
  let previous = -1
  return Array.from({ length: count }, () => {
    let step: number
    do {
      seed = Math.imul(seed ^ (seed >>> 15), 2246822519) + 1
      step = (seed >>> 8) % 5
    } while (step === previous)
    previous = step
    return step / 4
  })
}

export interface Wanted {
  // 0 is a key just peeking in, 1 is fully inserted.
  key: number
  // 0 is shut, 1 has slid apart out of view.
  open: number
  // Seconds that the key takes to catch up.
  lag: number
  missing: ReadonlySet<number>
  highlight: number | null
  pick: number | null
  raking: boolean
}

interface Area { width: number; height: number; top: number; bottom: number }
interface Pin { tip: number; speed: number; release: number; gone: boolean }

export class Lock {
  private cuts: number[]
  private pins: Pin[]
  private key: number
  private pickAt = 0
  private pickIn = 0
  private last = 0
  private born = 0

  constructor(cuts: number[], still: boolean, startKey: number) {
    this.cuts = cuts
    this.key = startKey
    this.pins = cuts.map((_, i) => ({ tip: still ? Infinity : -Infinity, speed: 0, release: still ? 0 : 250 + i * 60, gone: false }))
  }

  // Moves everything to where it should be at this moment, draws it, and says
  // whether anything is still moving.
  frame(c: CanvasRenderingContext2D, area: Area, wanted: Wanted, now: number, still: boolean): boolean {
    this.born ||= now
    const dt = Math.min(0.033, (now - (this.last || now)) / 1000)
    this.last = now
    const h = area.bottom - area.top
    const y = (share: number) => area.top + share * h
    const pitch = area.width / this.cuts.length
    const x = (i: number) => (i + 0.5) * pitch
    const cutAt = this.cuts.map((cut) => y(CUT[0] + (CUT[1] - CUT[0]) * cut))
    const peak = (i: number) => Math.min(cutAt[Math.max(0, i)], cutAt[Math.min(cutAt.length - 1, i + 1)]) - 0.04 * h
    const tipX = area.width + pitch * 0.35

    let moving = false
    const follow = (value: number, target: number, lag: number) => {
      if (still || Math.abs(target - value) < 0.0004) return target
      moving = true
      return value + (target - value) * (1 - Math.exp(-dt / lag))
    }
    this.key = follow(this.key, wanted.key, wanted.lag)
    const peek = Math.min(1.45 * pitch, area.width * 0.12)
    const offset = -(1 - this.key) * (tipX - peek)

    // The top edge of the key above any point of the lock.
    const bladeTop = (at: number) => {
      const local = at - offset
      if (local > tipX) return Infinity
      const slope = pitch * 0.75
      const near = Math.min(this.cuts.length - 1, Math.max(0, Math.round(local / pitch - 0.5)))
      const from = local - x(near)
      const side = Math.min(1, Math.max(0, (Math.abs(from) - 0.2 * pitch) / (0.3 * pitch)))
      const edge = cutAt[near] + (peak(from < 0 ? near - 1 : near) - cutAt[near]) * side
      if (local < tipX - slope) return edge
      return Math.max(edge, y(BLADE_END) - ((tipX - local) / slope) * (y(BLADE_END) - y(CUT[0])))
    }

    const picking = wanted.raking || (wanted.pick !== null && wanted.key < 0.04)
    const pickGoal = wanted.raking ? area.width * (0.5 + 0.5 * Math.sin(now / 330)) : wanted.pick ?? this.pickAt
    if (this.pickIn < 0.01) this.pickAt = pickGoal
    this.pickAt = Math.abs(pickGoal - this.pickAt) < 0.3 ? pickGoal : follow(this.pickAt, pickGoal, 0.06)
    this.pickIn = follow(this.pickIn, picking ? 1 : 0, 0.09)
    if (wanted.raking) moving = true
    const pickTop = (at: number) => y(REST) + 0.03 * h - this.pickIn * (0.21 * h - Math.min(0.21 * h, ((at - this.pickAt) / pitch) ** 2 * 0.1 * h))

    this.pins.forEach((pin, i) => {
      const missing = wanted.missing.has(i)
      if (missing !== pin.gone) {
        pin.gone = missing
        pin.speed = missing ? -0.9 * h : 0
        if (!missing) pin.tip = -Infinity
      }
      const raised = wanted.highlight === i ? y(CUT[0]) : Infinity
      const support = missing ? Infinity : Math.min(y(REST), bladeTop(x(i)), pickTop(x(i)), raised)
      if (still) {
        pin.tip = missing ? Infinity : support
        return
      }
      if (now - this.born < pin.release) {
        pin.tip = -Infinity
        moving = true
        return
      }
      if (pin.tip === -Infinity) pin.tip = y(CHAMBER)
      if (missing && pin.tip > area.height + h) return
      if (pin.tip < support || pin.speed < 0) {
        pin.speed += 9 * h * dt
        pin.tip += pin.speed * dt
        moving = true
      }
      if (pin.tip >= support) {
        // The key pushes a pin up without delay. A falling pin bounces.
        pin.speed = pin.speed > 0.9 * h ? -pin.speed * 0.3 : 0
        pin.tip = support
      }
    })

    const scene = () => {
      c.fillStyle = COLOURS.shell
      c.fillRect(0, 0, area.width, y(SHEAR))
      c.fillStyle = COLOURS.plug
      c.fillRect(0, y(SHEAR), area.width, area.height - y(SHEAR))
      const pinWidth = Math.min(pitch * 0.5, h * 0.17)
      const slot = pinWidth + Math.max(4, pinWidth * 0.16)
      this.cuts.forEach((_, i) => {
        c.fillStyle = this.pins[i].gone ? COLOURS.empty : COLOURS.hollow
        c.fillRect(x(i) - slot / 2, y(CHAMBER), slot, y(KEYWAY[0]) - y(CHAMBER) + 1)
      })
      c.fillStyle = COLOURS.hollow
      c.fillRect(0, y(KEYWAY[0]), area.width, y(KEYWAY[1]) - y(KEYWAY[0]))

      // The key
      c.beginPath()
      c.moveTo(Math.min(0, offset) - 10, y(BLADE_END))
      c.lineTo(Math.min(0, offset) - 10, y(CUT[0]))
      this.cuts.forEach((_, i) => {
        c.lineTo(offset + x(i) - 0.2 * pitch, bladeTop(offset + x(i) - 0.2 * pitch))
        c.lineTo(offset + x(i) + 0.2 * pitch, bladeTop(offset + x(i) + 0.2 * pitch))
        if (i < this.cuts.length - 1) c.lineTo(offset + x(i) + 0.5 * pitch, peak(i))
      })
      c.lineTo(offset + tipX, y(BLADE_END))
      c.closePath()
      c.fillStyle = COLOURS.steel
      c.fill()
      c.fillStyle = COLOURS.edge
      c.fillRect(-10, y(0.826), Math.max(0, offset + tipX - pitch * 0.35 + 10), 0.018 * h)

      // The pick
      if (this.pickIn > 0.01) {
        const slide = (1 - this.pickIn) * (area.width - this.pickAt + 80)
        const hook = pickTop(this.pickAt)
        const line = Math.max(3, 0.028 * h)
        c.strokeStyle = COLOURS.steel
        c.lineWidth = line
        c.lineCap = 'round'
        c.lineJoin = 'round'
        c.beginPath()
        c.moveTo(area.width + 40, y(0.872))
        c.lineTo(this.pickAt + slide + pitch * 0.75, y(0.872))
        c.quadraticCurveTo(this.pickAt + slide + pitch * 0.05, y(0.872), this.pickAt + slide, hook + line * 0.6)
        c.stroke()
      }

      this.pins.forEach((pin, i) => {
        if (!Number.isFinite(pin.tip)) return
        const left = x(i) - pinWidth / 2
        const meet = pin.tip - (cutAt[i] - y(SHEAR))
        const top = meet - DRIVER * h
        const cone = Math.min(pinWidth * 0.32, 0.06 * h)
        const floor = y(CHAMBER)
        c.save()
        c.beginPath()
        c.rect(left - 6, floor, pinWidth + 12, area.height + h)
        c.clip()
        if (!pin.gone && top > floor + 3) {
          const turns = 5
          c.strokeStyle = COLOURS.edge
          c.lineWidth = Math.max(1.5, pinWidth * 0.07)
          c.lineJoin = 'round'
          c.beginPath()
          for (let t = 0; t <= turns * 2; t += 1) c.lineTo(t % 2 ? left + pinWidth * 0.88 : left + pinWidth * 0.12, floor + ((top - floor) * t) / (turns * 2))
          c.stroke()
        }
        c.fillStyle = COLOURS.steel
        c.fillRect(left, top, pinWidth, DRIVER * h - 1)
        c.fillStyle = COLOURS.edge
        c.fillRect(left, top + 0.03 * h, pinWidth, 0.02 * h)
        c.fillStyle = COLOURS.pin
        c.beginPath()
        c.moveTo(left, meet + 1)
        c.lineTo(left + pinWidth, meet + 1)
        c.lineTo(left + pinWidth, pin.tip - cone)
        c.lineTo(left + pinWidth * 0.68, pin.tip)
        c.lineTo(left + pinWidth * 0.32, pin.tip)
        c.lineTo(left, pin.tip - cone)
        c.closePath()
        c.fill()
        c.restore()
      })
    }

    c.clearRect(0, 0, area.width, area.height)
    const half = (from: number, to: number, shift: number) => {
      c.save()
      c.translate(0, shift)
      c.beginPath()
      c.rect(0, from, area.width, to - from)
      c.clip()
      scene()
      c.restore()
    }
    const shear = Math.round(y(SHEAR))
    if (wanted.open <= 0) scene()
    else if (wanted.open < 1) {
      half(0, shear, -wanted.open * shear)
      half(shear, area.height, wanted.open * (area.height - shear))
    }
    if (wanted.open < 1) {
      c.fillStyle = COLOURS.ink
      c.fillRect(0, shear - 1 - Math.max(0, wanted.open) * shear, area.width, 2)
      if (wanted.open > 0) c.fillRect(0, shear + wanted.open * (area.height - shear), area.width, 2)
    }
    return moving
  }
}

// The outline of a key, for drawings that aren't part of a lock. The blade
// points left.
export function keyOutline(cuts: number[]): string {
  const step = 200 / cuts.length
  const top = (cut: number) => 24 + cut * 18
  let path = 'M0 62 L14 34'
  cuts.forEach((cut, i) => {
    const middle = 24 + i * step
    path += ` L${middle.toFixed(1)} ${top(cut)} h${(step * 0.4).toFixed(1)}`
    if (i < cuts.length - 1) path += ` L${(middle + step * 0.7).toFixed(1)} ${top(Math.min(cut, cuts[i + 1])) - 7}`
  })
  // Shoulder, bow with a hole, and back along the bottom.
  return `${path} L232 24 V12 H244 V24 C250 -8 330 -8 330 43 C330 94 250 94 244 64 V74 H232 V62 Z M306 43 a11 11 0 1 0 -22 0 a11 11 0 1 0 22 0 Z`
}
