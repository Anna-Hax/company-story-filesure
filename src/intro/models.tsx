import { useContext, type ReactNode } from 'react'
import { at, Block, Hatch, Line, Plate, type Origin } from '../road/iso'

/*
 * Small models of places where companies work, for the opening film.
 * grow(i) says how far part i has come up, from 0 to 1. t is seconds, for things that keep moving.
 * Parts are drawn from the back to the front.
 */
export interface Life { o: Origin; grow: (i: number) => number; t: number }
type Point = [number, number]

const poly = (points: Point[]) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`

function Face({ to, dark = false, hatched = false, q = 1 }: { to: Point[]; dark?: boolean; hatched?: boolean; q?: number }) {
  const id = useContext(Hatch)
  if (q <= 0) return null
  return (
    <g opacity={q} stroke="var(--fg)" strokeWidth={1.25} strokeLinejoin="round">
      <path d={poly(to)} fill={dark ? 'var(--fg)' : 'var(--bg)'} />
      {hatched && <path d={poly(to)} fill={`url(#${id}fg)`} />}
    </g>
  )
}

/** A tank, a silo or a bottle */
function Round({ o, x, y, z = 0, r, h, q = 1, dark = false }: { o: Origin; x: number; y: number; z?: number; r: number; h: number; q?: number; dark?: boolean }) {
  const id = useContext(Hatch)
  if (q <= 0) return null
  const [cx, base] = at(o, x, y, z)
  const top = base - h * o.k
  const [a, b] = [r * o.k * 1.2247, r * o.k * 0.7071]
  return (
    <g stroke="var(--fg)" strokeWidth={1.25} opacity={Math.min(1, q * 4)}>
      <path d={`M${cx - a} ${top}V${base}A${a} ${b} 0 0 0 ${cx + a} ${base}V${top}Z`} fill={dark ? 'var(--fg)' : 'var(--bg)'} />
      <path d={`M${cx - a} ${top}V${base}A${a} ${b} 0 0 0 ${cx - a * 0.1} ${base + b * 0.995}V${top}Z`} fill={`url(#${id}fg)`} stroke="none" />
      <ellipse cx={cx} cy={top} rx={a} ry={b} fill="var(--bg)" />
      {r > 0.8 && <ellipse cx={cx} cy={top} rx={a * 0.62} ry={b * 0.62} fill="none" />}
    </g>
  )
}

/** A wheel that stands on the left side of a truck */
function Wheel({ o, x, y, z, r }: { o: Origin; x: number; y: number; z: number; r: number }) {
  const ring = (s: number) => Array.from({ length: 22 }, (_, i): Point => at(o, x + Math.cos((i / 11) * Math.PI) * s, y, z + Math.sin((i / 11) * Math.PI) * s))
  return <><Face to={ring(r)} dark /><Face to={ring(r * 0.45)} /></>
}

function Carton({ o, x, y, z = 0, s, q }: { o: Origin; x: number; y: number; z?: number; s: number; q: number }) {
  if (q <= 0) return null
  const top = z + s * 0.85 * q
  return (
    <>
      <Block o={o} x={x} y={y} z={z} w={s} h={s * 0.85 * q} q={Math.min(1, q * 4)} />
      <Line to={[at(o, x + s / 2, y, top), at(o, x + s / 2, y + s, top), at(o, x + s / 2, y + s, top - s * 0.25 * q)]} width={3} />
    </>
  )
}

function Factory({ o, grow, t }: Life) {
  const g = grow(1)
  const wall = (x: number, z: number) => at(o, x, -1, z * g)
  return (
    <>
      <Block o={o} x={-5.5} y={-6} w={11} dp={5} h={3 * g} q={Math.min(1, g * 4)} />
      {g > 0 && [0, 1, 2, 3].map((i) => {
        const [a, b, r] = [-5.5 + i * 2.75, -2.75 + i * 2.75, 1.5 * grow(3 + i)]
        const p = (x: number, y: number, z: number) => at(o, x, y, 3 * g + z)
        return (
          <g key={i}>
            <Face to={[p(a, -6, 0), p(b, -6, r), p(b, -1, r), p(a, -1, 0)]} />
            <Face to={[p(a, -1, 0), p(b, -1, r), p(b, -1, 0)]} hatched />
            <Face to={[p(b, -6, r), p(b, -1, r), p(b, -1, 0), p(b, -6, 0)]} />
            {[-5, -4, -3, -2].map((y) => <Line key={y} to={[p(b, y, 0), p(b, y, r)]} width={1} />)}
          </g>
        )
      })}
      {g > 0.5 && [-4.6, -1.2, 2.2].map((x) => <Face key={x} to={[wall(x, 2), wall(x + 2.2, 2), wall(x + 2.2, 0), wall(x, 0)]} dark={x === -1.2} />)}
      <Block o={o} x={-6.4} y={1.3} w={12.8} dp={1.9} h={0.7 * grow(4)} q={Math.min(1, grow(4) * 4)} />
      {[0, 1, 2, 3].map((i) => ({ i, u: (t * 1.7 + i * 2.95) % 11.8 })).sort((a, b) => a.u - b.u).map(({ i, u }) => (
        <Carton key={i} o={o} x={u - 6.2} y={1.6} z={0.7 * grow(4)} s={1.25} q={grow(6) * Math.min(1, u * 3, (11.6 - u) * 3)} />
      ))}
      <Carton o={o} x={0.6} y={4.3} s={1.9} q={grow(7)} />
      <Carton o={o} x={2.9} y={4.3} s={1.9} q={grow(8)} />
      <Carton o={o} x={1.8} y={4.3} z={1.62 * grow(8)} s={1.9} q={grow(9)} />
    </>
  )
}

function Farming({ o, grow }: Life) {
  const g = grow(1)
  const [x, y, w, dp] = [-6, -6.2, 6, 4.6]
  const h = 2.4 * g
  const rise = h + 2.1 * g
  const rows = Array.from({ length: 7 }, (_, i) => i)
  return (
    <>
      <Block o={o} x={x} y={y} w={w} dp={dp} h={h} q={Math.min(1, g * 4)} />
      {g > 0 && (
        <>
          <Face to={[at(o, x, y, h), at(o, x + w, y, h), at(o, x + w, y + dp / 2, rise), at(o, x, y + dp / 2, rise)]} />
          <Face to={[at(o, x + w, y, h), at(o, x + w, y + dp, h), at(o, x + w, y + dp / 2, rise)]} />
          <Face to={[at(o, x, y + dp, h), at(o, x + w, y + dp, h), at(o, x + w, y + dp / 2, rise), at(o, x, y + dp / 2, rise)]} hatched />
          <Face to={[at(o, x + w, y + 1.4, h * 0.8), at(o, x + w, y + 3.2, h * 0.8), at(o, x + w, y + 3.2, 0), at(o, x + w, y + 1.4, 0)]} dark />
        </>
      )}
      <Round o={o} x={2.4} y={-4.6} r={1.25} h={5 * grow(3)} q={grow(3)} />
      <Round o={o} x={5.2} y={-4.6} r={1.25} h={3.8 * grow(4)} q={grow(4)} />
      {rows.map((i) => {
        const [q, row] = [grow(4 + i), -0.6 + i]
        if (q <= 0) return null
        const plants = Array.from({ length: 21 }, (_, j) => {
          const [a, b] = at(o, -6.2 + j * 0.62, row + 0.25, 0.3)
          const s = o.k * 0.55 * q
          return `M${(a - s * 0.4).toFixed(1)} ${(b - s).toFixed(1)}L${a.toFixed(1)} ${b.toFixed(1)}L${(a + s * 0.4).toFixed(1)} ${(b - s).toFixed(1)}M${a.toFixed(1)} ${b.toFixed(1)}v${(-s * 1.3).toFixed(1)}`
        }).join('')
        return (
          <g key={i}>
            <Block o={o} x={-6.5} y={row} w={13} dp={0.5} h={0.3 * q} q={Math.min(1, q * 4)} />
            <path d={plants} fill="none" stroke="var(--fg)" strokeWidth={1.1} />
          </g>
        )
      })}
    </>
  )
}

function Shops({ o, grow }: Life) {
  return (
    <>
      {[4.6, 6, 5.2].map((tall, i) => {
        const g = grow(1 + i * 2)
        const x = -6.5 + i * 4.4
        const out = grow(3 + i * 2)
        const f = (a: number, z: number, y = 0.4) => at(o, x + a, y, z * g)
        if (g <= 0) return null
        return (
          <g key={i}>
            <Block o={o} x={x} y={-4.6} w={4.1} dp={5} h={tall * g} q={Math.min(1, g * 4)} />
            <Block o={o} x={x + 0.6} y={-3.6} z={tall * g} w={1.1} h={0.7 * out} q={out} />
            <Face to={[f(0.35, tall - 0.4), f(3.75, tall - 0.4), f(3.75, tall - 1.35), f(0.35, tall - 1.35)]} dark />
            {i === 1 && [0.6, 2.4].map((a) => <Face key={a} to={[f(a, 4.2), f(a + 1.1, 4.2), f(a + 1.1, 3.3), f(a, 3.3)]} />)}
            <Face to={[f(0.35, 2.2), f(2.4, 2.2), f(2.4, 0.5), f(0.35, 0.5)]} />
            <Face to={[f(2.7, 2.2), f(3.75, 2.2), f(3.75, 0), f(2.7, 0)]} dark />
            {/* The cloth over the shop front opens outwards */}
            {[0, 1, 2, 3, 4, 5].map((s) => {
              const w = 4.1 / 6
              return <Face key={s} dark={s % 2 === 0} q={out} to={[f(s * w, 3), f((s + 1) * w, 3), f((s + 1) * w, 2.3, 0.4 + 1.5 * out), f(s * w, 2.3, 0.4 + 1.5 * out)]} />
            })}
          </g>
        )
      })}
      <Carton o={o} x={-5.8} y={3.6} s={1.2} q={grow(8)} />
      <Carton o={o} x={-4.3} y={3.6} s={1.2} q={grow(9)} />
      <Carton o={o} x={3.4} y={3.8} s={1.5} q={grow(9)} />
      <Line to={[at(o, -7, 5.4), at(o, 7, 5.4)]} dash="16 12" q={grow(6)} />
    </>
  )
}

function Truck({ o, x, y, g }: { o: Origin; x: number; y: number; g: number }) {
  if (g <= 0) return null
  const z = 0.75
  const side = (a: number, b: number) => at(o, x + a, y + 2.2, z + b * g)
  return (
    <>
      <Block o={o} x={x} y={y} z={z} w={6} dp={2.2} h={2.7 * g} q={Math.min(1, g * 4)} />
      {[1, 2, 3, 4, 5].map((a) => <Line key={a} to={[side(a, 2.7), side(a, 0)]} width={1} />)}
      <Block o={o} x={x + 6.2} y={y} z={z} w={1.7} dp={2.2} h={2 * g} q={Math.min(1, g * 4)} />
      <Face to={[side(6.6, 1.7), side(7.7, 1.7), side(7.7, 0.95), side(6.6, 0.95)]} dark />
      <Face to={[at(o, x + 7.9, y + 0.25, z + 1.7 * g), at(o, x + 7.9, y + 1.95, z + 1.7 * g), at(o, x + 7.9, y + 1.95, z + 0.9 * g), at(o, x + 7.9, y + 0.25, z + 0.9 * g)]} dark />
      {[1.1, 2.6, 6.9].map((a) => <Wheel key={a} o={o} x={x + a} y={y + 2.2} z={0.62} r={0.62} />)}
    </>
  )
}

function Transport({ o, grow, t }: Life) {
  const lane = (y: number, i: number) => <Line to={[at(o, -7, y), at(o, 7, y)]} dash="22 16" q={grow(i)} width={1.5} />
  return (
    <>
      {lane(-2.6, 0)}
      <Truck o={o} x={-6.6 + t * 0.9} y={-6} g={grow(1)} />
      <Truck o={o} x={-3.2 - t * 0.35} y={-1.5} g={grow(3)} />
      {lane(1.9, 1)}
      <Truck o={o} x={-6.4 + t * 1.5} y={3} g={grow(5)} />
    </>
  )
}

function Building({ o, grow, t }: Life) {
  const mast = 8.6 * grow(1)
  const arm = grow(5)
  const reach = 4.7 - 10.5 * arm
  const hook = 0.5 + 0.5 * Math.sin(t * 1.6)
  const load = 4.7 - (4 + 4 * hook) * arm
  const zig = (from: Point, to: Point, wide: number, n: number): Point[] =>
    Array.from({ length: n + 1 }, (_, i): Point => [from[0] + ((to[0] - from[0]) * i) / n + (i % 2 ? wide : 0), from[1] + ((to[1] - from[1]) * i) / n + (i % 2 && !wide ? -o.k * 0.55 : 0)])
  const [foot, head] = [at(o, 4.7, -5), at(o, 4.7, -5, mast)]
  const w = o.k * 0.6
  return (
    <>
      {mast > 0.2 && (
        <>
          <Line to={[foot, head]} /><Line to={[[foot[0] + w, foot[1]], [head[0] + w, head[1]]]} />
          <Line to={zig(foot, head, w, 22)} width={1} />
        </>
      )}
      {arm > 0.05 && (
        <>
          <Line to={[at(o, 6.6, -5, mast), at(o, reach, -5, mast)]} />
          <Line to={[at(o, 6.6, -5, mast + 0.55), at(o, reach, -5, mast + 0.55)]} />
          <Line to={zig(at(o, 6.6, -5, mast), at(o, reach, -5, mast), 0, 26)} width={1} />
          <Line to={[at(o, 6.6, -5, mast + 0.5), at(o, 4.7, -5, mast + 2), at(o, reach + 2, -5, mast + 0.5)]} width={1} />
          <Block o={o} x={5.8} y={-5.4} z={mast - 0.9} w={0.9} h={0.9} full />
        </>
      )}
      {[0, 1, 2, 3].map((i) => {
        const g = grow(2 + i * 1.4)
        if (g <= 0) return null
        const z = i * 1.75 * grow(2 + (i - 1) * 1.4)
        const post = (x: number, y: number) => <Block key={`${x}${y}`} o={o} x={x} y={y} z={z} w={0.35} h={1.4 * g} />
        return (
          <g key={i}>
            {post(-5.6, -3)}{post(-2.6, -3)}{post(0.5, -3)}
            {post(-5.6, 0)}{post(0.5, 0)}
            {post(-5.6, 3)}{post(-2.6, 3)}{post(0.5, 3)}
            <Block o={o} x={-6} y={-3.4} z={z + 1.4 * g} w={7.2} dp={7.1} h={0.35 * g} q={Math.min(1, g * 4)} />
          </g>
        )
      })}
      {arm > 0.6 && <Line to={[at(o, load, -5, mast), at(o, load, -5, mast - 1.7)]} width={1} />}
      {arm > 0.6 && <Block o={o} x={load - 1} y={-5.4} z={mast - 2.1} w={2} dp={0.8} h={0.35} full />}
      <Carton o={o} x={3} y={2.6} s={1.3} q={grow(8)} />
      <Carton o={o} x={4.6} y={2.6} s={1.3} q={grow(9)} />
      <Carton o={o} x={3.8} y={2.6} z={1.1 * grow(9)} s={1.3} q={grow(10)} />
    </>
  )
}

function Medicine({ o, grow, t }: Life) {
  const tanks: [number, number, number][] = [[-4.4, 4.6, 1], [0, 6, 2], [4.4, 3.8, 3]]
  const pipe = grow(6)
  return (
    <>
      {tanks.map(([x, h, i]) => <Round key={i} o={o} x={x} y={-4} r={1.75} h={h * grow(i)} q={grow(i)} />)}
      <Line to={[at(o, -4.4, -4, 4.6 * grow(1)), at(o, -4.4, -4, 7), at(o, 0, -4, 7), at(o, 0, -4, 6 * grow(2))]} q={pipe} width={3} />
      <Line to={[at(o, 0, -4, 6 * grow(2)), at(o, 0, -4, 7.6), at(o, 4.4, -4, 7.6), at(o, 4.4, -4, 3.8 * grow(3))]} q={pipe} width={3} />
      <Block o={o} x={-6.4} y={0.9} w={12.8} dp={1.9} h={0.8 * grow(4)} q={Math.min(1, grow(4) * 4)} />
      {[0, 1, 2, 3, 4, 5].map((i) => ({ i, u: (t * 1.5 + i * 2) % 12 })).sort((a, b) => a.u - b.u).map(({ i, u }) => {
        const q = grow(6) * Math.min(1, u * 3, (11.9 - u) * 3)
        return q > 0 && (
          <g key={i}>
            <Round o={o} x={u - 6} y={1.85} z={0.8 * grow(4)} r={0.48} h={1.15 * q} q={q} />
            <Round o={o} x={u - 6} y={1.85} z={0.8 * grow(4) + 1.15 * q} r={0.3} h={0.35 * q} q={q} dark />
          </g>
        )
      })}
      <Carton o={o} x={-3.8} y={4.3} s={1.8} q={grow(7)} />
      <Carton o={o} x={-1.6} y={4.3} s={1.8} q={grow(8)} />
      <Carton o={o} x={0.6} y={4.3} s={1.8} q={grow(9)} />
    </>
  )
}

/** One glass block of an office. Windows light up floor by floor. */
function Glass({ o, x, y, w, dp, h, floors, g, lit }: { o: Origin; x: number; y: number; w: number; dp: number; h: number; floors: number; g: number; lit: number }) {
  if (g <= 0) return null
  const step = (h - 0.5) / floors
  const front = (a: number, z: number) => at(o, x + a, y + dp, z * g)
  const right = (b: number, z: number) => at(o, x + w, y + b, z * g)
  return (
    <>
      <Block o={o} x={x} y={y} w={w} dp={dp} h={h * g} q={Math.min(1, g * 4)} />
      {Array.from({ length: floors }, (_, i) => {
        const [low, top] = [0.35 + i * step, 0.35 + i * step + step * 0.62]
        const q = Math.min(1, Math.max(0, lit * floors - i))
        return (
          <g key={i}>
            <Face to={[front(0.3, top), front(w - 0.3, top), front(w - 0.3, low), front(0.3, low)]} dark q={q} />
            <Face to={[right(0.3, top), right(dp - 0.3, top), right(dp - 0.3, low), right(0.3, low)]} q={q} />
            {[1, 2, 3].map((n) => <Line key={n} to={[right(0.3 + (n * (dp - 0.6)) / 4, top), right(0.3 + (n * (dp - 0.6)) / 4, low)]} width={1} q={q} />)}
          </g>
        )
      })}
    </>
  )
}

function Tree({ o, x, y, q }: { o: Origin; x: number; y: number; q: number }) {
  if (q <= 0) return null
  const [a, b] = at(o, x, y)
  const s = o.k * q
  return (
    <g stroke="var(--fg)" strokeWidth={1.25}>
      <path d={`M${a} ${b}V${b - s}`} />
      <circle cx={a} cy={b - s * 1.45} r={s * 0.62} fill="var(--bg)" />
    </g>
  )
}

/** An office such as an IT company has */
function Office({ o, grow }: Life) {
  const [tall, low] = [grow(1), grow(3)]
  return (
    <>
      <Glass o={o} x={-5.6} y={-5.4} w={5.4} dp={5.2} h={7} floors={7} g={tall} lit={grow(4)} />
      <Block o={o} x={-4.6} y={-4.4} z={7 * tall} w={1.5} h={0.7 * grow(6)} q={grow(6)} />
      <Block o={o} x={-2.3} y={-4.4} z={7 * tall} w={1.1} h={0.45 * grow(7)} q={grow(7)} />
      <Glass o={o} x={0.4} y={-4.4} w={5.6} dp={5} h={3.8} floors={3} g={low} lit={grow(6)} />
      <Block o={o} x={1.6} y={-3.2} z={3.8 * low} w={2.6} dp={1.6} h={0.4 * grow(7)} q={grow(7)} />
      {/* The way in, with a small roof over it */}
      <Block o={o} x={-4} y={-0.2} z={1.1 * grow(7)} w={2.4} dp={1.3} h={0.2} q={grow(7)} />
      <Line to={[at(o, -7, 2.6), at(o, 7, 2.6)]} q={grow(2)} width={1.5} />
      <Line to={[at(o, -7, 5), at(o, 7, 5)]} q={grow(3)} width={1.5} />
      <Line to={[at(o, -7, 3.8), at(o, 7, 3.8)]} dash="16 12" q={grow(4)} />
      {[-6.2, 1, 3.4, 5.8].map((x, i) => <Tree key={x} o={o} x={x} y={1.9} q={grow(6 + i)} />)}
    </>
  )
}

/** The film shows the first three. All of them appear together on its wall. None is named. */
export const PLACES: ((life: Life) => ReactNode)[] = [Factory, Office, Shops, Farming, Transport, Building, Medicine]

/** One place on its base */
export function Place({ which, ...life }: Life & { which: number }) {
  const Model = PLACES[which % PLACES.length]!
  return <><Plate o={life.o} size={15} cells={6} q={life.grow(0)} /><Model {...life} /></>
}
