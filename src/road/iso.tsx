import { createContext, useContext, type ReactNode } from 'react'

/*
 * A small kit for technical drawings seen from above at an angle.
 * x runs down to the right, y runs down to the left and z runs up.
 */
export const K = 23
const COS = Math.cos(Math.PI / 6)
export interface Origin { x: number; y: number; k: number }
export const at = (o: Origin, x: number, y: number, z = 0): [number, number] => [o.x + (x - y) * COS * o.k, o.y + (x + y) * 0.5 * o.k - z * o.k]
const d = (points: [number, number][], close = true) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}${close ? 'Z' : ''}`

export const clamp = (n: number) => Math.min(1, Math.max(0, n))
/** Fast at first, then settles. Used for every move so the drawings feel like one set. */
export const move = (p: number, from: number, to: number) => { const t = clamp((p - from) / (to - from)); return t === 1 ? 1 : 1 - 2 ** (-10 * t) }

export type Tone = 'fg' | 'up' | 'down' | 'warn'
const color = (t: Tone) => `var(--${t})`
/** Each drawing has its own hatch patterns, because the colours change from band to band */
export const Hatch = createContext('')
const useHatch = () => { const id = useContext(Hatch); return (t: Tone) => `url(#${id}${t})` }

export function HatchDefs({ id }: { id: string }) {
  return (
    <defs>
      {(['fg', 'up', 'down', 'warn'] as const).map((t) => (
        <pattern key={t} id={`${id}${t}`} width={5} height={5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0V5" stroke={color(t)} strokeWidth={t === 'fg' ? 1 : 2} />
        </pattern>
      ))}
    </defs>
  )
}

/** A line that draws itself. q is how much of it is drawn. */
export function Line({ to, q = 1, tone = 'fg', width = 1.25, dash, close = false, faint = false, soft = false }: { to: [number, number][]; q?: number; tone?: Tone; width?: number; dash?: string; close?: boolean; faint?: boolean; soft?: boolean }) {
  if (q <= 0) return null
  return dash
    ? <path d={d(to, close)} fill="none" stroke={faint ? 'var(--dim)' : color(tone)} strokeWidth={width} strokeDasharray={dash} opacity={q} />
    : <path d={d(to, close)} fill="none" stroke={faint ? 'var(--dim)' : color(tone)} strokeWidth={width} pathLength={1} strokeDasharray={q < 1 ? '1 1' : undefined} strokeDashoffset={1 - q} strokeOpacity={soft ? 0.42 : undefined} />
}

/** A solid block. The left side is hatched so its height is easy to see. */
export function Block({ o, x, y, z = 0, w, dp = w, h, tone = 'fg', full = false, wire = false, q = 1 }: { o: Origin; x: number; y: number; z?: number; w: number; dp?: number; h: number; tone?: Tone; full?: boolean; wire?: boolean; q?: number }) {
  const hatch = useHatch()
  if (q <= 0) return null
  const p = (a: number, b: number, c: number) => at(o, x + a * w, y + b * dp, z + c * h)
  const top = [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)]
  const left = [p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0)]
  const right = [p(1, 0, 1), p(1, 1, 1), p(1, 1, 0), p(1, 0, 0)]
  const line = { stroke: color(tone), strokeWidth: 1.25, strokeLinejoin: 'round' as const, strokeDasharray: wire ? '5 4' : undefined }
  return (
    <g opacity={q}>
      <path d={d(left)} fill="var(--bg)" />
      <path d={d(left)} fill={wire ? 'none' : hatch(tone)} {...line} />
      <path d={d(right)} fill={full ? color(tone) : 'var(--bg)'} {...line} />
      <path d={d(top)} fill={full ? color(tone) : 'var(--bg)'} {...line} />
      {full && <path d={`${d([p(0, 1, 1), p(1, 1, 1), p(1, 1, 0)], false)}${d([p(1, 1, 1), p(1, 0, 1)], false)}`} fill="none" stroke="var(--bg)" strokeWidth={1} />}
    </g>
  )
}

/** The base every drawing stands on. It hides the road that passes under it. */
export function Plate({ o, size, z = 0, q = 1, cells = 5, hatched = false, dash = false }: { o: Origin; size: number; z?: number; q?: number; cells?: number; hatched?: boolean; dash?: boolean }) {
  const hatch = useHatch()
  const s = size / 2
  const edge = [at(o, -s, -s, z), at(o, s, -s, z), at(o, s, s, z), at(o, -s, s, z)]
  const step = size / cells
  return (
    <g>
      <path d={d(edge)} fill="var(--bg)" opacity={clamp(q * 3)} />
      {hatched && <path d={d(edge)} fill={hatch('fg')} opacity={q * 0.5} />}
      {Array.from({ length: cells - 1 }, (_, i) => -s + step * (i + 1)).map((v) => (
        <g key={v}>
          <Line to={[at(o, v, -s, z), at(o, v, s, z)]} q={q} faint width={1} />
          <Line to={[at(o, -s, v, z), at(o, s, v, z)]} q={q} faint width={1} />
        </g>
      ))}
      <Line to={edge} q={q} close dash={dash ? '5 4' : undefined} />
      {q === 1 && edge.map(([x, y], i) => <path key={i} d={`M${x - 3.5} ${y}l3.5 -3.5 3.5 3.5 -3.5 3.5Z`} fill="var(--fg)" />)}
    </g>
  )
}

/** Small capitals in the technical font, or a larger plain value */
export function Label({ x, y, mono = false, size, tone = 'fg', end, q = 1, children }: { x: number; y: number; mono?: boolean; size?: number; tone?: Tone; end?: 'start' | 'middle' | 'end'; q?: number; children: ReactNode }) {
  return (
    <text x={x} y={y} className={mono ? 'mono' : undefined} fontSize={size ?? (mono ? 15 : 21)} fontWeight={mono ? 500 : 550} fill={color(tone)} textAnchor={end ?? 'middle'} opacity={q} stroke="var(--bg)" strokeWidth={5} paintOrder="stroke" strokeLinejoin="round">
      {children}
    </text>
  )
}
