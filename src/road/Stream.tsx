import { useLayoutEffect, useRef, useState } from 'react'
import type { Year } from '../lib/types'
import { shapeRoad, type Step } from './shape'

const LINES = 36
const TALL = 168
/** The road laid on its side for the first screen. Each year sits above its name in the menu. */
export function Stream({ years, most }: { years: Year[]; most: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const watch = new ResizeObserver(() => setW(ref.current?.clientWidth ?? 0))
    watch.observe(ref.current!)
    setW(ref.current!.clientWidth)
    return () => watch.disconnect()
  }, [])
  const col = w / years.length
  // Built running down the page, then drawn with x and y swapped
  const ends = [{ x: 0, y: 0, year: years[0]! }, ...years.map((year, i) => ({ x: 0, y: col * (i + 0.5), year })), { x: 0, y: w, year: years.at(-1)! }]
  const { stretches } = w ? shapeRoad(ends, most, TALL - 8) : { stretches: [] }
  const mid = TALL / 2
  const path = (steps: Step[], off: (s: Step) => number) => `M${steps.map((s) => `${s.y.toFixed(1)} ${(mid + off(s)).toFixed(1)}`).join('L')}`
  const band = (steps: Step[], sign: number) => {
    const size = (s: Step) => Math.max(0, s.profit * sign) / 2
    if (!steps.some((s) => size(s) > 0)) return ''
    return `${path(steps, size)}L${path([...steps].reverse(), (s) => -size(s)).slice(1)}Z`
  }
  return (
    <div className="stream" ref={ref} aria-hidden="true">
      {w > 0 && (
        <svg width={w} height={TALL}>
          {stretches.map((r, k) =>
            r.kind === 'known' ? (
              <g key={k}>
                {Array.from({ length: LINES }, (_, j) => <path key={j} className="draw" pathLength={1} style={{ animationDelay: `${j * 14}ms` }} d={path(r.steps, (s) => (j / (LINES - 1) - 0.5) * s.sales)} />)}
                <path className="gain" d={band(r.steps, 1)} />
                <path className="lost" d={band(r.steps, -1)} />
              </g>
            ) : r.kind === 'unclear' ? (
              <g key={k} className="unsure">{r.readings.flatMap((n) => [-0.5, 0.5].map((s) => <path key={`${n}${s}`} d={path(r.steps, () => n * s)} />))}</g>
            ) : (
              <path key={k} className="gone" d={path(r.steps, () => 0)} />
            ),
          )}
        </svg>
      )}
    </div>
  )
}
