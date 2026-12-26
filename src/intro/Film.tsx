import { memo, useEffect } from 'react'
import { Mark } from '../name'
import { clamp, Hatch, HatchDefs, Line, move } from '../road/iso'
import { INDUSTRIES, Industry } from './models'
import { rise, useClock, useFrame } from './time'

const START = 900
const EACH = 1700
const WALL = START + EACH * INDUSTRIES.length
const TRAIL = WALL + 1800
const END = TRAIL + 2300

const full = () => 1
/** Each tile is drawn once. The wall only repeats and moves them. */
const Tiles = memo(function Tiles() {
  return (
    <defs>{INDUSTRIES.map((_, which) => <g key={which} id={`tile${which}`}>
      <path d="M-150 -105H132L150 -87V105H-150Z" fill="var(--bg)" stroke="var(--fg)" />
      <Industry which={which} o={{ x: 0, y: 14, k: 10.5 }} grow={full} t={1} />
    </g>)}</defs>
  )
})

/** A row is drawn once and then slides as one picture, which is easy work for a phone */
const Row = memo(function Row({ r, across, scale }: { r: number; across: number; scale: number }) {
  return (
    <svg viewBox={`0 0 ${across * 320} 230`} width={across * 320 * scale} height={230 * scale} overflow="visible">
      {Array.from({ length: across }, (_, c) => (
        <g key={c} className="tile" style={{ animationDelay: `${((r * 3 + c * 5) % 11) * 38}ms` }}>
          <use href={`#tile${(r * 4 + c) % INDUSTRIES.length}`} x={c * 320 + 160} y={115} />
        </g>
      ))}
    </svg>
  )
})

function Wall({ ms, W, H }: { ms: number; W: number; H: number }) {
  const scale = innerWidth / W
  return (
    <div className="wall" aria-hidden="true">
      {Array.from({ length: Math.ceil(H / 230) + 1 }, (_, r) => (
        <div key={r} style={{ top: (r * 230 - 55) * scale, transform: `translateX(${((r % 2 ? -1 : 1) * ms * 0.045 - 220 + (r % 2) * 150) * scale}px)` }}>
          <Row r={r} across={Math.ceil(W / 320) + 2} scale={scale} />
        </div>
      ))}
    </div>
  )
}

/** Papers from both sides ride on fine lines that meet in the middle */
function Papers({ ms, W, H }: { ms: number; W: number; H: number }) {
  const lines = 25
  const mid = H * 0.46
  const spread = H * 0.4
  const y = (u: number, i: number, side: number) => {
    const off = (i / (lines - 1) - 0.5) * 2
    const wide = 0.02 + 0.98 * (1 - Math.max(0, 1 - Math.abs(u)) ** 2.2) ** 1.6
    return mid + off * spread * wide + Math.sin(u * 3.2 + ms / 900 + side) * 34 * Math.abs(u)
  }
  // All lines are one shape, and they grow from the edges to the middle
  const drawn = 1.05 * move(ms, 0, 900)
  const trails = [-1, 1].map((side) => Array.from({ length: lines }, (_, i) => `M${Array.from({ length: 22 }, (_, j) => {
    const u = 1.05 - (j / 21) * drawn
    return `${(W / 2 + side * u * W * 0.5).toFixed(1)} ${y(u, i, side).toFixed(1)}`
  }).join('L')}`).join('')).join('')
  return (
    <>
      <path d={trails} fill="none" stroke="var(--fg)" strokeOpacity={0.42} />
      {Array.from({ length: 26 }, (_, n) => {
        const side = n % 2 ? 1 : -1
        const u = 1.1 - ((ms / 1500 + ((n * 7) % 26) / 26 * 1.3) - 0.35)
        if (u < 0.03 || u > 1.08) return null
        const i = (n * 11) % lines
        const [x, py] = [W / 2 + side * u * W * 0.5, y(u, i, side)]
        const s = 0.35 + u * 1.1
        return (
          <g key={n} transform={`translate(${x} ${py}) rotate(${side * -9 * u + ((n * 5) % 7) - 3}) scale(${s})`} opacity={clamp(u * 8)} stroke="var(--fg)" strokeWidth={1.25 / s}>
            <path d="M-20 -26H10L20 -16V26H-20Z" fill="var(--bg)" />
            <path d="M10 -26V-16H20M-12 -8H12M-12 1H12M-12 10H4" fill="none" />
          </g>
        )
      })}
    </>
  )
}

/** The opening film. It is about 15 seconds and can be skipped at any time. */
export function Film({ onEnd }: { onEnd: () => void }) {
  const ms = useClock(END, onEnd)
  const { W, H, tall } = useFrame()
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onEnd()
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [onEnd])

  const which = Math.floor((ms - START) / EACH)
  const inside = ms >= START && ms < WALL
  const here = ms - START - which * EACH
  const look = ms < START ? 'dark' : inside ? (which % 2 ? 'dark' : 'light') : ms < TRAIL ? 'light' : 'dark'
  const words = ms < START ? '' : inside ? INDUSTRIES[which]!.name : ms < TRAIL ? 'Every company' : 'leaves a paper trail.'
  const o = { x: W / 2, y: tall ? H * 0.47 : 455, k: tall ? 19 : 34 }
  const cross = move(ms, 100, 800)

  return (
    <section className={`film ${look}`} aria-label="Opening film">
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <HatchDefs id="film" />
        <Hatch value="film">
          <Tiles />
          {ms < START && [1, 2, 3, 4, 5].map((r) => <circle key={r} cx={W / 2} cy={o.y} r={r * 75 * move(ms, r * 60, r * 60 + 600)} fill="none" stroke="var(--dim)" />)}
          {ms < START && <Line to={[[W / 2 - W * 0.5 * cross, o.y], [W / 2 + W * 0.5 * cross, o.y]]} faint />}
          {ms < START && <Line to={[[W / 2, o.y - H * 0.6 * cross], [W / 2, o.y + H * 0.6 * cross]]} faint />}
          {inside && <Industry which={which} o={o} grow={rise(here, EACH)} t={here / 1000} />}
          {ms >= TRAIL && <Papers ms={ms - TRAIL} W={W} H={H} />}
        </Hatch>
      </svg>
      {ms >= WALL && ms < TRAIL && <Wall ms={ms - WALL} W={W} H={H} />}
      <p className="caption" aria-hidden="true"><Mark />{words && <span key={words}>{words}</span>}</p>
      <button className="quiet skip" onClick={onEnd}>Skip</button>
    </section>
  )
}
