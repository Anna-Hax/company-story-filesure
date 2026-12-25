import type { Stretch } from './shape'

export interface Colors { bg: string; fg: string; dim: string; up: string; down: string; warn: string }
export const DARK: Colors = { bg: '#1b201b', fg: '#f4f1ea', dim: '#4a5249', up: '#a9cc97', down: '#ff8263', warn: '#edc265' }
export const LIGHT: Colors = { bg: '#f4f1ea', fg: '#1b201b', dim: '#c4c2b6', up: '#3f6b35', down: '#bb3517', warn: '#825b00' }

/** Paints the road as a bundle of fine lines that spreads as wide as sales */
export function paintRoad(c: CanvasRenderingContext2D, stretches: Stretch[], from: number, to: number, look: Colors, lines: number) {
  for (const { kind, steps: all, readings } of stretches) {
    if (all[0]!.y > to || all.at(-1)!.y < from) continue
    const a = Math.max(0, all.findIndex((s) => s.y >= from) - 1)
    const end = all.findIndex((s) => s.y > to)
    const steps = all.slice(a, end < 0 ? undefined : end + 1)
    const trace = (off: (i: number) => number) => {
      c.beginPath()
      steps.forEach((s, i) => { const o = off(i); c.lineTo(s.x + s.nx * o, s.y + s.ny * o) })
    }
    c.setLineDash([])
    c.lineWidth = 1
    c.strokeStyle = look.fg
    if (kind === 'known') {
      for (let j = 0; j < lines; j++) {
        const share = lines === 1 ? 0 : j / (lines - 1) - 0.5
        trace((i) => share * steps[i]!.sales)
        c.stroke()
      }
      for (const [sign, color] of [[1, look.up], [-1, look.down]] as const) {
        const size = (i: number) => Math.max(0, steps[i]!.profit * sign) / 2
        if (!steps.some((_, i) => size(i) > 0)) continue
        c.beginPath()
        steps.forEach((s, i) => c.lineTo(s.x + s.nx * size(i), s.y + s.ny * size(i)))
        for (let i = steps.length - 1; i >= 0; i--) c.lineTo(steps[i]!.x - steps[i]!.nx * size(i), steps[i]!.y - steps[i]!.ny * size(i))
        c.fillStyle = color
        c.fill()
      }
    } else if (kind === 'unclear') {
      c.strokeStyle = look.warn
      c.lineWidth = 1.5
      c.setLineDash([7, 6])
      for (const w of readings) for (const sign of [-0.5, 0.5]) { trace(() => w * sign); c.stroke() }
    } else {
      if (kind === 'missing') { c.lineWidth = 2.5; c.lineCap = 'round'; c.setLineDash([1, 9]) }
      trace(() => 0)
      c.stroke()
      c.lineCap = 'butt'
    }
  }
}

/** A square of map contours that repeats without a seam */
export function contours(stroke: string, size = 760): string {
  const n = 84
  const T = Math.PI * 2
  const height = (x: number, y: number) =>
    Math.sin(T * (x + 0.35 * Math.sin(T * y))) + Math.cos(T * (2 * y + 0.22 * Math.sin(T * 2 * x))) * 0.8 + Math.sin(T * (2 * x + 3 * y) + 1.3) * 0.45 + Math.cos(T * (4 * x - 2 * y) + 0.4) * 0.28
  const grid = Array.from({ length: n + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => height((i % n) / n, (j % n) / n)))
  const s = size / n
  let path = ''
  for (let level = -1.8; level <= 1.8; level += 0.36) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const [a, b, c, d] = [grid[j]![i]!, grid[j]![i + 1]!, grid[j + 1]![i + 1]!, grid[j + 1]![i]!]
      const cuts: string[] = []
      const cross = (p: number, q: number, x: number, y: number, dx: number, dy: number) => {
        if (p > level === q > level) return
        const t = (level - p) / (q - p)
        cuts.push(`${((x + dx * t) * s).toFixed(1)} ${((y + dy * t) * s).toFixed(1)}`)
      }
      cross(a, b, i, j, 1, 0); cross(b, c, i + 1, j, 0, 1); cross(d, c, i, j + 1, 1, 0); cross(a, d, i, j, 0, 1)
      for (let k = 0; k + 1 < cuts.length; k += 2) path += `M${cuts[k]}L${cuts[k + 1]}`
    }
  }
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><path d="${path}" fill="none" stroke="${stroke}" stroke-width="1"/></svg>`)}")`
}
