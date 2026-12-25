import { fyLabel, money, per100, rupees2, times } from '../lib/format'
import type { Filing, Finding, Issue, Story, Year } from '../lib/types'

/** What the picture at a stop shows. It is always chosen from the filings, never by company. */
export type Scene =
  | { kind: 'opening'; company: string; people: string[] }
  | { kind: 'loss'; sales: number; costs: number }
  | { kind: 'growth'; times: number; from: string; to: string }
  | { kind: 'hundred'; kept: number }
  | { kind: 'revised'; before: number | null; after: number }
  | { kind: 'readings'; bars: { label: string; value: number; sure: boolean }[] }
  | { kind: 'shares'; shares: number }
  | { kind: 'dates'; pages: { date: string | null; label: string }[]; unclear: boolean; days: number | null }
  | { kind: 'board'; stayed: string[]; left: string[]; joined: string[] }
  | { kind: 'empty' }
  | { kind: 'records'; story: Story }
  | { kind: 'questions'; count: number }

export interface Figure { label: string; value: string; note: string; bad: boolean; good: boolean }

export interface Stop {
  id: string
  year: Year | null
  title: string
  figures: Figure[]
  readings: Year['readings']
  lines: string[]
  /** Accounts and returns this stop is based on */
  sources: number[]
  events: Filing[]
  findings: Finding[]
  issues: Issue[]
  scene: Scene
  mood: 'plain' | 'loss' | 'unclear' | 'missing'
}

export interface RoadPlan {
  stops: Stop[]
  /** Years left out at the start because there are too many to show at once */
  earlier: number
  /** Problems that belong to the whole file and not to one stop */
  general: Issue[]
  /** Findings that compare several years */
  overall: Finding[]
  /** Highest sales in the file, which sets the scale of the road */
  most: number
}

const GROUPS = {
  shares: { kinds: ['shares'], title: 'New shares issued' },
  loans: { kinds: ['loanTaken', 'loanRepaid'], title: 'Loans' },
  board: { kinds: ['directorLeft', 'directorJoined'], title: 'Change of directors' },
  other: { kinds: ['unknown'], title: 'Other filings' },
} as const
type Group = keyof typeof GROUPS

/** Directors on the board just before a year begins, or none when the file never lists them */
function boardBefore(story: Story, fy: number) {
  const board = new Set<string>()
  for (const y of story.years) {
    if (y.fy >= fy) break
    for (const f of y.events) {
      if (f.kind === 'incorporation') f.directors.forEach((d) => board.add(d))
      if (f.kind === 'directorJoined') board.add(f.name)
      if (f.kind === 'directorLeft') board.delete(f.name)
    }
  }
  return board
}

function eventScene(group: Group, events: Filing[], story: Story, year: Year): Scene {
  if (group === 'shares') {
    const shares = events.reduce((n, f) => n + (f.shares ?? 0), 0)
    if (shares > 0) return { kind: 'shares', shares }
  }
  if (group === 'board') {
    const before = boardBefore(story, year.fy)
    year.events.forEach((f) => f.kind === 'incorporation' && f.directors.forEach((d) => before.add(d)))
    const name = (f: Filing) => f.name || 'Not named'
    const left = events.filter((f) => f.kind === 'directorLeft').map(name)
    const joined = events.filter((f) => f.kind === 'directorJoined').map(name)
    return { kind: 'board', stayed: [...before].filter((d) => !left.includes(d) && !joined.includes(d)), left, joined }
  }
  const label = (f: Filing) => (f.kind === 'loanRepaid' ? 'Marked repaid' : f.kind === 'loanTaken' ? 'Registered' : f.form)
  const pages = events.slice(0, 3).map((f) => ({ date: f.filed, label: label(f) }))
  const [a, b] = events
  const days = events.length === 2 && a!.filed && b!.filed ? Math.round((Date.parse(b!.filed) - Date.parse(a!.filed)) / 864e5) : null
  return { kind: 'dates', pages, unclear: events.some((f) => f.status === 'unclear'), days }
}

function accountsScene(year: Year, prev: Year | undefined): Scene {
  const f = year.figures
  if (!f) {
    if (!year.readings.length) return { kind: 'empty' }
    const bars = year.readings.slice(0, prev ? 2 : 3).map((r) => ({ label: r.label.replace(/, as filed$/, '').replace(/^If the unit were/, 'In').replace(/^As filed in /, ''), value: r.figures.revenue, sure: false }))
    return { kind: 'readings', bars: prev?.figures ? [{ label: fyLabel(prev.fy), value: prev.figures.revenue, sure: true }, ...bars] : bars }
  }
  if (f.profit < 0) return { kind: 'loss', sales: f.revenue, costs: f.revenue - f.profit }
  if (year.accounts.length > 1) return { kind: 'revised', before: year.accounts.at(-2)!.revenue, after: f.revenue }
  const by = prev?.figures && prev.figures.revenue > 0 ? f.revenue / prev.figures.revenue : 0
  if (by >= 3 && by <= 40) return { kind: 'growth', times: by, from: fyLabel(prev!.fy), to: fyLabel(year.fy) }
  const kept = per100(f)
  return kept === null ? { kind: 'empty' } : { kind: 'hundred', kept }
}

function figuresFor(year: Year, prev: Year | undefined): Figure[] {
  const f = year.figures
  if (!f) return []
  const p = prev?.figures
  const then = prev ? fyLabel(prev.fy) : ''
  const ratio = p && p.revenue > 0 ? f.revenue / p.revenue : null
  const change =
    ratio === null ? '' : ratio === 1 ? `Same as ${then}` : ratio >= 3 ? `${times(ratio)} ${then}` : `${ratio > 1 ? 'Up' : 'Down'} ${Math.abs((ratio - 1) * 100).toFixed(0)}% from ${then}`
  const [now, was] = [per100(f), p ? per100(p) : null]
  const out: Figure[] = [
    { label: 'Sales', value: money(f.revenue), note: change, bad: false, good: false },
    { label: f.profit < 0 ? 'Loss' : 'Profit', value: money(f.profit), note: p ? `${p.profit < 0 ? 'Loss of ' : ''}${money(p.profit)} in ${then}` : '', bad: f.profit < 0, good: f.profit > 0 },
  ]
  if (now !== null) {
    out.push({ label: now < 0 ? 'Lost on every ₹100 of sales' : 'Kept from every ₹100 of sales', value: rupees2(now), note: was === null ? '' : `${was < 0 ? 'Lost ' : ''}${rupees2(was)} in ${then}`, bad: now < 0, good: now > 0 })
  }
  return out
}

export function planRoad(story: Story, show: number): RoadPlan {
  const years = story.years.slice(-show)
  const usable = story.years.filter((y) => y.figures)
  const placed = new Set<string>()
  const issuesFor = (keys: number[]) =>
    story.issues.filter((i) => {
      if (placed.has(i.key) || i.key.startsWith('jump-') || i.key === 'written' || !i.filings.some((k) => keys.includes(k))) return false
      // A problem shared by filings from all over the file is told once, at the end
      if (i.filings.length > 4) return false
      placed.add(i.key)
      return true
    })
  const finding = (key: string) => story.findings.filter((f) => f.key === key)
  const lastHeld = story.years.filter((y) => y.annualReturn?.shareholders != null).at(-1)
  const stops: Stop[] = []

  for (const year of years) {
    const id = `fy-${year.fy}`
    const start = year.events.filter((f) => f.kind === 'incorporation')
    if (start.length) {
      stops.push({
        id: `${id}-start`, year, title: 'The company is registered', figures: [], readings: [], lines: [], sources: [],
        events: start, findings: [], issues: issuesFor(start.map((f) => f.key)),
        scene: { kind: 'opening', company: story.company, people: start.flatMap((f) => f.directors) }, mood: 'plain',
      })
    }

    const groups = (Object.keys(GROUPS) as Group[])
      .map((g) => ({ g, events: year.events.filter((f) => (GROUPS[g].kinds as readonly string[]).includes(f.kind)) }))
      .filter(({ events }) => events.length)
    const prev = usable.filter((y) => y.fy < year.fy).at(-1)
    const base = [...year.accounts.map((f) => f.key), ...(year.annualReturn ? [year.annualReturn.key] : [])]
    // A year with no accounts has no picture of its own, so its first event shares the stop
    const merged = year.state === 'missing' ? groups.shift() : undefined
    const events = merged?.events ?? []
    const holders = year.annualReturn?.shareholders
    const change = year === lastHeld ? finding('holders') : []
    if (year.state !== 'missing' || merged || !start.length) {
      stops.push({
        id, year,
        title: year.figures ? '' : year.heading,
        figures: figuresFor(year, prev),
        readings: year.readings,
        lines: [
          ...year.body.filter((s) => !/^It (kept|lost) /.test(s)),
          ...(holders != null && !change.length ? [`${holders.toLocaleString('en-IN')} ${holders === 1 ? 'shareholder' : 'shareholders'} in the annual return.`] : []),
        ],
        sources: base,
        events,
        findings: change,
        issues: issuesFor([...base, ...events.map((f) => f.key)]),
        scene: merged ? eventScene(merged.g, merged.events, story, year) : accountsScene(year, prev),
        mood: year.state === 'ok' ? (year.figures!.profit < 0 ? 'loss' : 'plain') : year.state,
      })
    }
    for (const { g, events } of groups) {
      const issues = issuesFor(events.map((f) => f.key))
      stops.push({
        id: `${id}-${g}`, year, title: GROUPS[g].title, figures: [], readings: [], lines: g === 'shares' ? ['The file does not say who bought them.'] : [], sources: [],
        events, findings: [], issues, scene: eventScene(g, events, story, year),
        mood: issues.some((i) => i.level === 'unclear') ? 'unclear' : 'plain',
      })
    }
  }

  return {
    stops,
    earlier: story.years.length - years.length,
    general: story.issues.filter((i) => !placed.has(i.key)),
    overall: story.findings.filter((f) => !f.key.startsWith('loss-') && f.key !== 'shares' && f.key !== 'holders'),
    most: Math.max(1, ...story.years.flatMap((y) => (y.figures ? [y.figures.revenue] : y.readings.map((r) => r.figures.revenue)))),
  }
}
