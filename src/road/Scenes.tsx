import { useId } from 'react'
import { count, money, rupees2, times as timesText } from '../lib/format'
import type { Status } from '../lib/types'
import { at, Block, clamp, Hatch, HatchDefs, K, Label, Line, move, Plate, type Origin, type Tone } from './iso'
import type { Scene } from './plan'

/*
 * Every picture is 480 by 460 and is drawn from the filings.
 * p runs from 0 to 1 once, when the reader arrives. At 1 it matches the filed figures.
 */
const O: Origin = { x: 240, y: 326, k: K }
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s)
const TALL = 7.6

/** Two or three towers side by side, all on one scale and one ground line */
function Tower({ slot, of, h, name, value, tone = 'fg', wire, q, aside = false }: { slot: number; of: number; h: number; name: string; value: string; tone?: Tone; wire?: boolean; q: number; aside?: boolean }) {
  const wide = of > 2 ? 2 : 2.5
  const s = (slot - (of - 1) / 2) * (of > 2 ? 2.75 : 2.4)
  const [x] = at(O, s, -s)
  const y = at(O, s - wide / 2, -s - wide / 2, h)[1]
  // Beside the tower instead of above it, for when the next label would be too close
  const edge = at(O, s - wide / 2, -s + wide / 2, h)[0]
  return (
    <>
      <Block o={O} x={s - wide / 2} y={-s - wide / 2} w={wide} h={Math.max(0.05, h * q)} tone={tone} wire={wire} q={clamp(q * 4)} />
      {aside && <Line to={[[edge, y + 28], [edge - 22, y + 28]]} tone={tone} q={q} />}
      <Label x={aside ? edge - 28 : x} y={aside ? y + 25 : y - 34} mono end={aside ? 'end' : 'middle'} tone={tone} q={clamp(q * 2 - 1)}>{name}</Label>
      <Label x={aside ? edge - 28 : x} y={aside ? y + 46 : y - 12} end={aside ? 'end' : 'middle'} size={aside ? 18 : 21} tone={tone} q={clamp(q * 2 - 1)}>{value}</Label>
    </>
  )
}

/** The name in two rows, sized to fit the side of the building */
function rows(name: string) {
  const words = cut(name, 52).split(' ')
  let a = ''
  while (words.length > 1 && (a + words[0]).length <= Math.min(name.length, 52) / 2 + 3) a += (a && ' ') + words.shift()
  return [a, words.join(' ')].filter(Boolean)
}

function Opening({ company, people, p }: { company: string; people: string[]; p: number }) {
  const o = { ...O, y: 268 }
  const up = move(p, 0.15, 0.55)
  const [w, dp, h] = [9, 5.6, 4.6 * up]
  const [x, y] = [-w / 2, -dp / 2 - 0.4]
  const face = (a: number, z: number) => at(o, x + a, y + dp, z)
  const [sx, sy] = face(0.45, 4.6)
  const text = rows(company)
  const size = Math.min(19, 330 / Math.max(...text.map((r) => r.length)))
  const open = move(p, 0.6, 0.95)
  const shown = people.slice(0, 3)
  return (
    <>
      <Plate o={o} size={11} q={move(p, 0, 0.35)} cells={6} />
      <Block o={o} x={x} y={y} w={w} dp={dp} h={h} q={clamp(up * 4)} />
      {up > 0.97 && (
        <>
          <Block o={o} x={x + 1} y={y + 1} z={4.6} w={1.6} h={0.6} />
          <Block o={o} x={x + 3.6} y={y + 1} z={4.6} w={1.6} h={0.6} />
          <path d={`M${[face(0.3, 4.3), face(8.7, 4.3), face(8.7, 2.3), face(0.3, 2.3)].map((q) => q.join(' ')).join('L')}Z`} fill="var(--fg)" opacity={clamp((p - 0.5) * 8)} />
          <g transform={`matrix(${Math.cos(Math.PI / 6)} .5 0 1 ${sx} ${sy})`} opacity={clamp((p - 0.55) * 8)}>
            {text.map((r, i) => <text key={i} x={4} y={(text.length === 1 ? 36 : 25) + i * 21} fontSize={size} fontWeight={600} fill="var(--bg)">{r}</text>)}
          </g>
          {/* The shutter rises as the company opens */}
          <path d={`M${[face(3.1, 1.9), face(5.9, 1.9), face(5.9, 0), face(3.1, 0)].map((q) => q.join(' ')).join('L')}Z`} fill="var(--bg)" stroke="var(--fg)" strokeWidth={1.25} />
          {Array.from({ length: 7 }, (_, i) => 1.75 - i * 0.26).filter((z) => z > 1.9 * open - 0.1).map((z) => <Line key={z} to={[face(3.1, z), face(5.9, z)]} width={1} />)}
        </>
      )}
      {shown.map((n, i) => {
        const x = 240 + (i - (shown.length - 1) / 2) * 156
        const q = move(p, 0.65 + i * 0.08, 0.95)
        return (
          <g key={i} opacity={q}>
            <path d={`M${x - 6} 412l6 -6 6 6 -6 6Z`} fill="var(--fg)" />
            <Line to={[[x, 406], [x, 406 - 34 * q]]} />
            <Label x={x} y={440} size={19}>{cut(n, 15)}</Label>
          </g>
        )
      })}
      {people.length > shown.length && <Label x={240} y={458} mono>and {people.length - shown.length} more</Label>}
    </>
  )
}

function Loss({ sales, costs, p }: { sales: number; costs: number; p: number }) {
  const [a, b] = [(sales / costs) * TALL, TALL]
  const [qa, qb, more] = [move(p, 0.2, 0.55), move(p, 0.35, 0.7), move(p, 0.65, 0.95)]
  const s = 1.2
  const right = at(O, s + 1.25, -s - 1.25, (a + b) / 2)
  return (
    <>
      <Plate o={O} size={9.4} q={move(p, 0, 0.35)} />
      <Tower slot={0} of={2} h={a} name="SALES" value={money(sales)} q={qa} aside />
      <Block o={O} x={s - 1.25} y={-s - 1.25} w={2.5} h={Math.max(0.05, a * qb)} q={clamp(qb * 4)} />
      {more > 0 && <Block o={O} x={s - 1.25} y={-s - 1.25} z={a} w={2.5} h={Math.max(0.05, (b - a) * more)} tone="down" full q={clamp(more * 4)} />}
      <Label x={at(O, s, -s)[0]} y={at(O, s - 1.25, -s - 1.25, b)[1] - 34} mono q={qb}>COSTS</Label>
      <Label x={at(O, s, -s)[0]} y={at(O, s - 1.25, -s - 1.25, b)[1] - 12} q={qb}>{money(costs)}</Label>
      <Line to={[right, [right[0] + 26, right[1]]]} tone="down" q={more} />
      <Label x={right[0] + 32} y={right[1] - 3} mono tone="down" end="start" q={more}>LOSS</Label>
      <Label x={right[0] + 32} y={right[1] + 18} size={18} tone="down" end="start" q={more}>{money(costs - sales)}</Label>
    </>
  )
}

function Growth({ times, from, to, p }: { times: number; from: string; to: string; p: number }) {
  const h = Math.min(1.6, TALL / times)
  const n = Math.ceil(times - 0.001)
  const s = 1.2
  const top = at(O, s - 1.25, -s - 1.25, h * times)[1]
  return (
    <>
      <Plate o={O} size={9.4} q={move(p, 0, 0.35)} />
      <Tower slot={0} of={2} h={h * 0.88} name={from} value="Sales" q={move(p, 0.15, 0.4)} />
      {Array.from({ length: n }, (_, i) => {
        const q = move(p, 0.3 + (i / n) * 0.4, 0.55 + (i / n) * 0.4)
        return <Block key={i} o={O} x={s - 1.25} y={-s - 1.25} z={i * h + (1 - q) * 4} w={2.5} h={Math.max(0.04, Math.min(1, times - i) * h * 0.88)} tone="up" full q={clamp(q * 3)} />
      })}
      <Label x={at(O, s, -s)[0]} y={top - 40} mono q={move(p, 0.7, 1)}>{to}</Label>
      <Label x={at(O, s, -s)[0]} y={top - 12} size={29} tone="up" q={move(p, 0.7, 1)}>{timesText(times)}</Label>
    </>
  )
}

function Hundred({ kept, p }: { kept: number; p: number }) {
  const o = { ...O, y: 268, k: 24 }
  const s = 5
  const [lx, ly] = at(o, 0, 5.4)
  return (
    <>
      <Plate o={o} size={10.8} q={move(p, 0, 0.35)} cells={1} />
      {Array.from({ length: 100 }, (_, i) => {
        // Counted from the front row, and drawn from the back so nearer tiles cover farther ones
        const k = 99 - i
        const [x, y] = [9 - (k % 10), 9 - Math.floor(k / 10)]
        const share = clamp(kept - (y === 9 - Math.floor(k / 10) ? Math.floor(k / 10) * 10 + (9 - (k % 10)) : 0))
        const seen = move(p, 0.15 + ((x + y) / 18) * 0.25, 0.4 + ((x + y) / 18) * 0.25)
        const q = move(p, 0.5 + (x / 10) * 0.25, 0.75 + (x / 10) * 0.25)
        return (
          <g key={k} opacity={seen}>
            <Line to={[at(o, x - s + 0.1, y - s + 0.1), at(o, x - s + 0.9, y - s + 0.1), at(o, x - s + 0.9, y - s + 0.9), at(o, x - s + 0.1, y - s + 0.9)]} close width={1} soft={share < 1} />
            {share > 0 && <Block o={o} x={x - s + 0.1} y={y - s + 0.1} w={0.8 * share} dp={0.8} h={Math.max(0.03, 1.7 * q)} tone="up" full q={clamp(q * 4)} />}
          </g>
        )
      })}
      <Line to={[[lx, ly + 6], [lx, 410]]} tone="up" q={move(p, 0.8, 1)} />
      <Label x={240} y={106} mono q={move(p, 0.2, 0.5)}>EVERY ₹100 OF SALES</Label>
      <Label x={lx} y={438} size={29} tone="up" q={move(p, 0.8, 1)}>{rupees2(kept)} kept</Label>
    </>
  )
}

function Paper({ o, z, q, struck = 0, solid = false }: { o: Origin; z: number; q: number; struck?: number; solid?: boolean }) {
  return (
    <g opacity={clamp(q * 3)}>
      <Block o={o} x={-3.4} y={-2.6} z={z} w={6.8} dp={5.2} h={0.16} />
      {[-1.7, -0.7, 0.3, 1.3].map((y, i) => <Line key={y} to={[at(o, -2.6, y, z + 0.16), at(o, i === 3 ? 0.4 : 2.6, y, z + 0.16)]} q={q} faint={!solid} width={solid ? 2 : 1.25} />)}
      {struck > 0 && <Line to={[at(o, -3, 1.9, z + 0.16), at(o, 3, -1.9, z + 0.16)]} tone="down" width={2} q={struck} />}
    </g>
  )
}

function Revised({ before, after, p }: { before: number | null; after: number; p: number }) {
  const o = { ...O, x: 206, y: 336 }
  const down = move(p, 0.45, 0.85)
  const a = at(o, 3.4, -2.6, 0)
  const b = at(o, 3.4, -2.6, 5.2)
  const tag = (y: number, name: string, value: string, q: number, tone: Tone) => (
    <>
      <Line to={[[a[0], y], [a[0] + 28, y]]} tone={tone} q={q} />
      <Label x={a[0] + 34} y={y - 4} mono end="start" tone={tone} q={q}>{name}</Label>
      <Label x={a[0] + 34} y={y + 19} end="start" size={20} tone={tone} q={q}>{value}</Label>
    </>
  )
  return (
    <>
      <Plate o={o} size={8.8} q={move(p, 0, 0.35)} />
      <Paper o={o} z={0.1} q={move(p, 0.15, 0.4)} struck={move(p, 0.75, 0.95)} />
      {down > 0 && [[-3.4, 2.6], [3.4, 2.6], [3.4, -2.6]].map(([x, y]) => <Line key={`${x}${y}`} to={[at(o, x!, y!, 0.2), at(o, x!, y!, 5.2)]} dash="2 5" q={down} />)}
      <Paper o={o} z={5.2 + (1 - down) * 3} q={down} solid />
      {tag(a[1] - 6, 'FIRST', before === null ? 'Not given' : money(before), move(p, 0.3, 0.5), 'fg')}
      {tag(b[1], 'REVISED', money(after), move(p, 0.75, 1), 'up')}
    </>
  )
}

function Readings({ bars, p }: { bars: { label: string; value: number; sure: boolean }[]; p: number }) {
  const most = Math.max(...bars.map((b) => b.value), 1)
  return (
    <>
      <Plate o={O} size={10.6} q={move(p, 0, 0.35)} cells={6} />
      {bars.map((b, i) => (
        <Tower key={i} slot={i} of={Math.max(2, bars.length)} h={Math.max(0.06, (b.value / most) * TALL)} name={cut(b.label, 10).toUpperCase()} value={money(b.value)} tone={b.sure ? 'fg' : 'warn'} wire={!b.sure} q={move(p, 0.2 + i * 0.22, 0.5 + i * 0.22)} />
      ))}
    </>
  )
}

/** A round number of shares for each card, so there are never more than 18 cards */
function perCard(shares: number) {
  const ten = 10 ** Math.floor(Math.log10(Math.max(1, shares / 18)))
  return Math.max(1, ([1, 2, 5, 10].find((n) => n * ten >= shares / 18) ?? 10) * ten)
}

function Shares({ shares, p }: { shares: number; p: number }) {
  const each = perCard(shares)
  const n = Math.ceil(shares / each)
  const cards = Array.from({ length: n }, (_, i) => {
    const q = move(p, 0.1 + (i / n) * 0.4, 0.45 + (i / n) * 0.5)
    const a = (i / n) * 2 * Math.PI + (1 - q) * 1.6 + Math.PI / 2
    return { i, q, x: 240 + Math.cos(a) * 178, y: 236 + Math.sin(a) * 118, turn: Math.cos(a) * -14, near: 0.86 + Math.sin(a) * 0.2, full: Math.min(1, shares / each - i) }
  }).sort((a, b) => a.y - b.y)
  return (
    <>
      {[1, 0.74, 0.5].map((r, i) => <ellipse key={r} cx={240} cy={236} rx={178 * r} ry={118 * r} fill={i ? 'none' : 'var(--bg)'} stroke="var(--dim)" opacity={move(p, i * 0.08, 0.4)} />)}
      {cards.map((c) => (
        <g key={c.i} transform={`translate(${c.x} ${c.y}) rotate(${c.turn}) scale(${c.near})`} opacity={clamp(c.q * 3)}>
          <path d={`M-29 -20H20L29 -11V20H-29Z`} fill="var(--bg)" stroke="var(--fg)" strokeWidth={1.3} strokeDasharray={c.full < 1 ? '4 3' : undefined} />
          <circle cx={-15} cy={-4} r={6} fill="none" stroke="var(--fg)" /><circle cx={-15} cy={-4} r={2.5} fill="var(--fg)" />
          <path d="M0 -7H18M0 0H18M-22 11H18" stroke="var(--fg)" strokeWidth={1.2} opacity={0.6} />
        </g>
      ))}
      <Label x={240} y={240} size={40} q={move(p, 0.5, 0.8)}>{shares.toLocaleString('en-IN')}</Label>
      <Label x={240} y={264} mono q={move(p, 0.5, 0.8)}>NEW SHARES</Label>
      {each > 1 && <Label x={240} y={420} mono q={move(p, 0.7, 1)}>1 card is {each.toLocaleString('en-IN')} shares</Label>}
    </>
  )
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
function Dates({ pages, unclear, days, p }: { pages: { date: string | null; label: string }[]; unclear: boolean; days: number | null; p: number }) {
  const n = pages.length
  const wide = n > 2 ? 104 : 136
  const step = n > 2 ? 158 : 256
  const x = (i: number) => 240 + (i - (n - 1) / 2) * step
  const tone: Tone = unclear ? 'warn' : 'fg'
  return (
    <>
      {pages.map((d, i) => {
        const q = move(p, i * 0.3, 0.4 + i * 0.3)
        const [y, m, day] = (d.date ?? '').split('-').map(Number)
        const h = wide / 2
        return (
          <g key={i}>
            {[1.75, 1.4].map((r) => <circle key={r} cx={x(i)} cy={226} r={h * r * (0.6 + 0.4 * q)} fill="none" stroke="var(--dim)" opacity={q} />)}
            {i > 0 && <Line to={[[x(i - 1) + h, 226], [x(i - 1) + h + (step - wide) * move(p, i * 0.3 + 0.05, i * 0.3 + 0.35), 226]]} tone={tone} dash={unclear ? '6 5' : undefined} width={1.5} />}
            {i > 0 && <path d={`M${x(i) - h - 9} 220l8 6 -8 6`} fill="none" stroke={`var(--${tone})`} strokeWidth={1.5} opacity={q} />}
            <g transform={`translate(${x(i)} ${226 + (1 - q) * 26})`} opacity={clamp(q * 3)}>
              <path d={`M${-h} ${-h}H${h - 18}L${h} ${-h + 18}V${h}H${-h}Z`} fill="var(--bg)" stroke="var(--fg)" strokeWidth={1.3} />
              <path d={`M${-h} ${-h}H${h - 18}L${h} ${-h + 18}V${-h + 34}H${-h}Z`} fill="var(--fg)" />
              <text x={-6} y={-h + 23} className="mono" fontSize={n > 2 ? 13 : 16} fontWeight={600} fill="var(--bg)" textAnchor="middle">{d.date ? `${MONTHS[m! - 1]} ${y}` : 'No date'}</text>
              <text y={h - (n > 2 ? 18 : 24)} fontSize={n > 2 ? 48 : 68} fontWeight={500} fill="var(--fg)" textAnchor="middle">{d.date ? day : '?'}</text>
            </g>
            <Label x={x(i)} y={226 + h + 34} size={n > 2 ? 17 : 20} q={q}>{cut(d.label, n > 2 ? 14 : 18)}</Label>
          </g>
        )
      })}
      {days !== null && days > 0 && (
        <>
          <Line to={[[x(0), 226 - wide / 2 - 14], [x(0), 112], [x(1), 112], [x(1), 226 - wide / 2 - 14]]} tone={tone} dash={unclear ? '6 5' : undefined} q={move(p, 0.7, 0.95)} />
          <Label x={240} y={96} size={25} tone={tone} q={move(p, 0.75, 1)}>{count(days, 'day')} later</Label>
        </>
      )}
    </>
  )
}

function Board({ stayed, left, joined, p }: { stayed: string[]; left: string[]; joined: string[]; p: number }) {
  const groups = [
    { names: left, label: 'LEFT', tone: 'fg' as Tone, wire: true, lift: 0 },
    { names: stayed, label: 'ON THE BOARD', tone: 'fg' as Tone, wire: false, lift: 0 },
    { names: joined, label: 'JOINED', tone: 'up' as Tone, wire: false, lift: 1 },
  ].filter((g) => g.names.length)
  return (
    <>
      <Plate o={O} size={10.6} q={move(p, 0, 0.35)} cells={6} />
      {groups.map((g, i) => {
        const s = (i - (groups.length - 1) / 2) * 2.85
        const q = move(p, 0.2 + i * 0.22, 0.5 + i * 0.22)
        const z = g.lift * (1 - q) * 5
        const [x] = at(O, s, -s)
        const top = at(O, s - 1, -s - 1, 1.7)[1]
        const y = top - 74 - (i % 2 ? 44 : 0)
        return (
          <g key={g.label}>
            {g.names.length > 1 && <Block o={O} x={s - 1.5} y={-s - 1.5} z={z} w={2} h={1.7} wire={g.wire} q={q * 0.6} />}
            <Block o={O} x={s - 1} y={-s - 1} z={z} w={2} h={1.7} tone={g.tone} wire={g.wire} full={g.tone === 'up'} q={clamp(q * 3)} />
            <Line to={[[x, top + 20], [x, y + 28]]} tone={g.tone} q={q} dash={g.wire ? '4 4' : undefined} />
            <Label x={x} y={y - 2} mono tone={g.tone} q={q}>{g.label}</Label>
            <Label x={x} y={y + 21} size={18} tone={g.tone} q={q}>{cut(g.names[0]!, 13)}{g.names.length > 1 ? ` +${g.names.length - 1}` : ''}</Label>
          </g>
        )
      })}
    </>
  )
}

function Empty({ p }: { p: number }) {
  const q = move(p, 0.3, 0.8)
  return (
    <>
      <Plate o={O} size={9.4} q={move(p, 0, 0.4)} dash />
      <Block o={O} x={-2.2} y={-2.2} w={4.4} h={5 * Math.max(0.02, q)} wire q={clamp(q * 3)} />
      <Label x={240} y={at(O, -2.2, -2.2, 5)[1] - 18} mono q={move(p, 0.6, 1)}>NOT IN THIS FILE</Label>
    </>
  )
}

const NAMES: Record<Status, string> = { used: 'used as filed', duplicate: 'repeated', replaced: 'replaced', unclear: 'unclear' }
function Records({ counts, p }: { counts: Record<Status, number>; p: number }) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0)
  const each = Math.max(1, Math.ceil(total / 60))
  const kinds = (['unclear', 'duplicate', 'replaced', 'used'] as const).filter((k) => counts[k])
  const gap = 5.1 * move(p, 0.3, 0.8)
  const o = { x: 164, y: 246 + ((kinds.length - 1) * 5.1 * 17.5) / 2, k: 17.5 }
  return (
    <>
      <Line to={[at(o, 0, 0, -3), at(o, 0, 0, (kinds.length - 1) * gap + 3)]} dash="2 5" q={move(p, 0.3, 0.6)} />
      {kinds.map((k, i) => {
        const z = i * gap
        const n = Math.ceil(counts[k] / each)
        const side = Math.max(4, Math.ceil(Math.sqrt(n)))
        const step = 6.4 / side
        const tone: Tone = k === 'unclear' ? 'warn' : 'fg'
        const [x, y] = at(o, 3.6, -3.6, z)
        const q = move(p, 0.5 + i * 0.08, 0.9)
        return (
          <g key={k}>
            <Plate o={o} size={7.2} z={z} q={move(p, i * 0.06, 0.35)} cells={1} />
            {Array.from({ length: n }, (_, j) => {
              // Filled from the front, where the plate above cannot hide them
              const m = n - 1 - j
              const [a, b] = [3.2 - ((m % side) + 1) * step, 3.2 - (Math.floor(m / side) + 1) * step]
              return <Block key={j} o={o} x={a + step * 0.12} y={b + step * 0.12} z={z} w={step * 0.76} h={0.22} tone={tone} full={k === 'used' || k === 'unclear'} q={move(p, 0.1 + (j / n) * 0.3, 0.4 + (j / n) * 0.3)} />
            })}
            <Line to={[[x + 4, y], [x + 34, y]]} tone={tone} q={q} />
            <Label x={x + 42} y={y - 2} size={27} end="start" tone={tone} q={q}>{counts[k].toLocaleString('en-IN')}</Label>
            <Label x={x + 42} y={y + 18} mono end="start" tone={tone} q={q}>{NAMES[k]}</Label>
          </g>
        )
      })}
      {each > 1 && <Label x={240} y={456} mono>1 tile is {each} filings</Label>}
    </>
  )
}

function Questions({ n, p }: { n: number; p: number }) {
  const rings = Math.min(8, Math.max(3, n))
  return (
    <>
      <circle cx={240} cy={230} r={186} fill="var(--bg)" />
      {Array.from({ length: rings }, (_, i) => {
        const r = 74 + (i / Math.max(1, rings - 1)) * 112
        const wob = Array.from({ length: 72 }, (_, k) => {
          const a = (k / 72) * 2 * Math.PI
          const rr = r * (1 + 0.06 * Math.sin(a * 3 + i * 0.5) + 0.04 * Math.sin(a * 5 + 1.7))
          return [240 + Math.cos(a) * rr, 230 + Math.sin(a) * rr] as [number, number]
        })
        return <Line key={i} to={wob} close q={move(p, i * 0.07, 0.5 + i * 0.07)} faint={i > 0} />
      })}
      <Label x={240} y={250} size={84} q={move(p, 0.2, 0.6)}>{n}</Label>
      <Label x={240} y={278} mono q={move(p, 0.3, 0.7)}>{n === 1 ? 'question' : 'questions'}</Label>
    </>
  )
}

function draw(s: Scene, p: number) {
  switch (s.kind) {
    case 'opening': return <Opening {...s} p={p} />
    case 'loss': return <Loss {...s} p={p} />
    case 'growth': return <Growth {...s} p={p} />
    case 'hundred': return <Hundred {...s} p={p} />
    case 'revised': return <Revised {...s} p={p} />
    case 'readings': return <Readings {...s} p={p} />
    case 'shares': return <Shares {...s} p={p} />
    case 'dates': return <Dates {...s} p={p} />
    case 'board': return <Board {...s} p={p} />
    case 'records': return <Records counts={s.story.counts} p={p} />
    case 'questions': return <Questions n={s.count} p={p} />
    default: return <Empty p={p} />
  }
}

/** The text beside a picture says the same thing, so screen readers skip the picture */
export function Picture({ scene, p }: { scene: Scene; p: number }) {
  const id = `h${useId().replace(/\W/g, '')}`
  return (
    <svg viewBox="0 0 480 460" aria-hidden="true">
      <HatchDefs id={id} />
      <Hatch value={id}>{draw(scene, p)}</Hatch>
    </svg>
  )
}
