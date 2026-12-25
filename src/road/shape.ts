import type { Year } from '../lib/types'

export interface Point { x: number; y: number }
/** A place the road passes through. Year is null once the years are over. */
export interface Knot extends Point { year: Year | null }

/** A point on the road, the direction across it, and how wide each part is there */
export interface Step extends Point { nx: number; ny: number; sales: number; profit: number }
export interface Stretch {
  kind: 'known' | 'unclear' | 'missing' | 'after'
  steps: Step[]
  /** Width of each reading, for a year that is unclear */
  readings: number[]
}

const STEPS = 28
const smooth = (t: number) => t * t * (3 - 2 * t)

/** Points from a to b, leaving and arriving straight down so the bends join up */
function curve(a: Point, b: Point): Point[] {
  const mid = (a.y + b.y) / 2
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS
    const [p, q, r, s] = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t * t, t ** 3]
    return { x: a.x * (p + q) + b.x * (r + s), y: a.y * p + mid * (q + r) + b.y * s }
  })
}

/**
 * The road is as wide as sales, on one straight scale for the whole file.
 * A year with missing or unclear sales never counts as known road.
 */
export function shapeRoad(knots: Knot[], most: number, widest: number): { stretches: Stretch[]; points: Point[] } {
  const wide = (rupees: number) => (rupees / most) * widest
  const out: Stretch[] = []
  const points: Point[] = []
  const add = (kind: Stretch['kind'], line: Point[], size: (i: number) => { revenue: number; profit: number }, readings: number[] = []) => {
    const steps = line.map((p, i) => {
      const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(line.length - 1, i + 1)]!]
      const long = Math.hypot(b.x - a.x, b.y - a.y) || 1
      const f = size(i)
      return { ...p, nx: -(b.y - a.y) / long, ny: (b.x - a.x) / long, sales: kind === 'known' ? Math.max(1, wide(f.revenue)) : 0, profit: wide(f.profit) }
    })
    const last = out.at(-1)
    // Join known road to known road, so no seam shows
    if (kind === 'known' && last?.kind === 'known' && last.steps.at(-1)!.y === steps[0]!.y) last.steps.push(...steps.slice(1))
    else out.push({ kind, steps, readings })
  }
  const none = () => ({ revenue: 0, profit: 0 })
  const half = STEPS / 2
  for (let i = 0; i + 1 < knots.length; i++) {
    const [a, b] = [knots[i]!, knots[i + 1]!]
    const line = curve(a, b)
    points.push(...(i ? line.slice(1) : line))
    const [fa, fb] = [a.year?.figures, b.year?.figures]
    if (fa && fb) {
      add('known', line, (k) => {
        const t = smooth(k / STEPS)
        return { revenue: fa.revenue + (fb.revenue - fa.revenue) * t, profit: fa.profit + (fb.profit - fa.profit) * t }
      })
      continue
    }
    for (const [year, part] of [[a.year, line.slice(0, half + 1)], [b.year, line.slice(half)]] as const) {
      if (year?.figures) add('known', part, () => year.figures!)
      else if (!year) add('after', part, none)
      else if (year.readings.length) add('unclear', part, none, year.readings.map((r) => Math.max(1, wide(r.figures.revenue))))
      else add('missing', part, none)
    }
  }
  return { stretches: out, points }
}

/** Where the middle of the road is at a given height */
export function xAt(points: Point[], y: number): number {
  let [lo, hi] = [0, points.length - 1]
  if (hi < 0) return 0
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (points[mid]!.y <= y) lo = mid
    else hi = mid
  }
  const [a, b] = [points[lo]!, points[hi]!]
  const t = b.y === a.y ? 0 : Math.min(1, Math.max(0, (y - a.y) / (b.y - a.y)))
  return a.x + (b.x - a.x) * t
}
