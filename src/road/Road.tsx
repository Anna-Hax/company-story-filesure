import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Source } from '../components/Filing'
import { Text } from '../components/Text'
import { eventText } from '../lib/events'
import { count, dateLabel, fyLabel, money } from '../lib/format'
import type { Filing, Issue, Story, Year } from '../lib/types'
import { planRoad, type Scene, type Stop } from './plan'
import { Picture } from './Scenes'
import { DARK, LIGHT, paintRoad } from './paint'
import { shapeRoad, xAt, type Knot } from './shape'

const YEARS = 12
const EVENTS = 4
/** Where the road runs beside the text on a phone */
const EDGE = 26
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const BUILD = 1500

/** Runs from 0 to 1 once, when the picture is well inside the screen */
function useBuild(ref: React.RefObject<HTMLElement | null>) {
  const [p, setP] = useState(() => (still() ? 1 : 0))
  useEffect(() => {
    if (still()) return
    let frame = 0
    const watch = new IntersectionObserver(([seen]) => {
      if (!seen!.isIntersecting) return
      watch.disconnect()
      let start = 0
      const step = (now: number) => {
        start ||= now
        const t = Math.min(1, (now - start) / BUILD)
        setP(t)
        if (t < 1) frame = requestAnimationFrame(step)
      }
      frame = requestAnimationFrame(step)
    }, { threshold: 0.45 })
    watch.observe(ref.current!)
    return () => { watch.disconnect(); cancelAnimationFrame(frame) }
  }, [ref])
  return p
}

function Stage({ scene }: { scene: Scene }) {
  const ref = useRef<HTMLDivElement>(null)
  return <div ref={ref} className="stage"><Picture scene={scene} p={useBuild(ref)} /></div>
}

function Note({ issue, story, onOpen }: { issue: Issue; story: Story; onOpen: (f: Filing) => void }) {
  return (
    <div className={`note ${issue.level}`}>
      <h3><Text>{issue.title}</Text></h3>
      <p><Text>{issue.says}</Text> <Source keys={issue.filings} story={story} onOpen={onOpen} /></p>
      <p><b>What we did:</b> <Text>{issue.did}</Text></p>
    </div>
  )
}

function StopText({ stop, story, explain, onOpen }: { stop: Stop; story: Story; explain: boolean; onOpen: (f: Filing) => void }) {
  const [all, setAll] = useState(false)
  const events = all ? stop.events : stop.events.slice(0, EVENTS)
  return (
    <div className="tell">
      <h2>{fyLabel(stop.year!.fy)}</h2>
      {stop.title && <p className="big"><Text>{stop.title}</Text></p>}
      {stop.figures.length > 0 && (
        <dl className="sums">
          {stop.figures.map((f) => (
            <div key={f.label} className={f.bad ? 'bad' : f.good ? 'good' : ''}>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
              {f.note && <dd className="then"><Text>{f.note}</Text></dd>}
            </div>
          ))}
        </dl>
      )}
      {stop.readings.length > 0 && (
        <table className="readings">
          <thead><tr><th>Reading</th><th>Sales</th><th>Profit or loss</th></tr></thead>
          <tbody>
            {stop.readings.map((r) => (
              <tr key={r.label}>
                <td>{r.label}</td>
                <td>{money(r.figures.revenue)}</td>
                <td className={r.figures.profit < 0 ? 'loss' : ''}>{r.figures.profit < 0 ? 'Loss ' : ''}{money(r.figures.profit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {stop.sources.length > 0 && (
        <p><Text>{stop.lines.join(' ')}</Text> <Source keys={stop.sources} story={story} onOpen={onOpen} /></p>
      )}
      {stop.findings.map((f) => <p key={f.key}><Text>{f.text}</Text> <Source keys={f.filings} story={story} onOpen={onOpen} /></p>)}
      {events.length > 0 && (
        <ul className="happened">
          {events.map((f) => (
            <li key={f.key}><b>{dateLabel(f.filed)}</b> {eventText(f)} <Source keys={[f.key]} story={story} onOpen={onOpen} /></li>
          ))}
        </ul>
      )}
      {!stop.sources.length && stop.lines.map((t) => <p key={t}>{t}</p>)}
      {stop.events.length > events.length && <button className="quiet" onClick={() => setAll(true)}>Show all {stop.events.length}</button>}
      {stop.issues.slice(0, 3).map((i) => <Note key={i.key} issue={i} story={story} onOpen={onOpen} />)}
      {stop.issues.length > 3 && (
        <details><summary>Show {stop.issues.length - 3} more to check</summary>{stop.issues.slice(3).map((i) => <Note key={i.key} issue={i} story={story} onOpen={onOpen} />)}</details>
      )}
      {/* Costs and the path are explained once, at the first stop that has them */}
      {explain && (
        <div className="how">
          <p>Costs here means sales less profit. The file does not give costs.</p>
          <p className="mono">
            <span>The path is as wide as sales</span>
            <span className="up">Profit</span>
            <span className="down">Loss</span>
            <span className="warn">Unclear</span>
          </p>
        </div>
      )}
    </div>
  )
}

/** The years stay on screen and work as the menu */
function YearMenu({ years, at }: { years: Year[]; at: string }) {
  return (
    <nav className="menu" aria-label="Years" style={{ '--n': years.length } as CSSProperties}>
      {years.map((y) => (
        <a key={y.fy} href={`#fy-${y.fy}`} aria-current={at === String(y.fy) ? 'true' : undefined} aria-label={fyLabel(y.fy)} className={y.state}>
          <span><b>{Math.floor(y.fy / 100)}</b>{String(y.fy).slice(2)}-{String((y.fy + 1) % 100).padStart(2, '0')}</span>
        </a>
      ))}
    </nav>
  )
}

export function Road({ story, onOpen, check, questions, children }: {
  story: Story
  onOpen: (f: Filing) => void
  check: (general: Issue[], placed: Issue[]) => React.ReactNode
  questions: React.ReactNode
  /** The last stop, which is full width */
  children: (overall: Story['findings']) => React.ReactNode
}) {
  const [show, setShow] = useState(YEARS)
  const plan = useMemo(() => planRoad(story, show), [story, show])
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [road, setRoad] = useState<{ shape: ReturnType<typeof shapeRoad>; narrow: boolean } | null>(null)
  const [at, setAt] = useState('')

  // Lay the road through the middle of every picture
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const lay = () => {
      const w = el.clientWidth
      const home = el.getBoundingClientRect()
      const narrow = w <= 860
      const rows = [...el.querySelectorAll<HTMLElement>('.stop')]
      const knots: Knot[] = [{ x: narrow ? EDGE : w / 2, y: 0, year: plan.stops[0]?.year ?? null }]
      rows.forEach((row, i) => {
        const year = plan.stops[i]?.year ?? null
        const pic = row.querySelector('.stage')!.getBoundingClientRect()
        knots.push({ x: pic.left - home.left + pic.width / 2, y: pic.top - home.top + pic.height * 0.62, year })
        // On a phone the road runs down the left edge while the text is being read
        if (narrow) {
          const text = row.querySelector('.tell')!.getBoundingClientRect()
          knots.push({ x: EDGE, y: text.top - home.top + 24, year }, { x: EDGE, y: Math.max(text.bottom - home.top, text.top - home.top + 60), year })
        }
      })
      const end = el.querySelector<HTMLElement>('.finale')!.getBoundingClientRect()
      knots.push({ x: narrow ? EDGE : w / 2, y: end.top - home.top + (narrow ? 20 : 0), year: null })
      setRoad({ shape: shapeRoad(knots, plan.most, narrow ? 30 : 150), narrow })
    }
    lay()
    const watch = new ResizeObserver(lay)
    watch.observe(el)
    return () => watch.disconnect()
  }, [plan])

  // Paint the part of the road on screen. The mark stays at the middle while the road moves under it.
  useEffect(() => {
    if (!road) return
    let frame = 0
    const { shape, narrow } = road
    const letter = story.company.trim().charAt(0).toUpperCase()
    const read = () => {
      frame = 0
      const [el, view] = [box.current, canvas.current]
      const c = view?.getContext('2d')
      if (!el || !view || !c) return
      const [w, h] = [el.clientWidth, innerHeight]
      const scale = Math.min(2, devicePixelRatio)
      if (view.width !== Math.round(w * scale) || view.height !== Math.round(h * scale)) {
        view.width = Math.round(w * scale)
        view.height = Math.round(h * scale)
      }
      const top = el.getBoundingClientRect().top
      // The canvas sticks to the screen, except at the two ends of the road
      const shift = view.getBoundingClientRect().top - top
      c.setTransform(scale, 0, 0, scale, 0, -shift * scale)
      c.clearRect(0, shift, w, h)
      const end = shape.points.at(-1)?.y ?? 0
      const mark = Math.min(end, Math.max(0, h * 0.5 - top))
      const passed = still() ? end : mark
      const x = xAt(shape.points, mark)
      let now = ''
      for (const band of el.querySelectorAll<HTMLElement>('[data-at]')) {
        const [y, tall] = [band.offsetTop, band.offsetHeight]
        if (y <= mark + 1) now = band.dataset.at!
        if (y > shift + h || y + tall < shift) continue
        const look = band.classList.contains('dark') ? DARK : LIGHT
        for (const [from, to, alpha] of [[y, Math.min(y + tall, passed), 0.85], [Math.max(y, passed), y + tall, 0.2]] as const) {
          if (to <= from) continue
          c.save()
          c.beginPath()
          c.rect(0, from, w, to - from)
          c.clip()
          c.globalAlpha = alpha
          paintRoad(c, shape.stretches, Math.max(from, shift) - 40, Math.min(to, shift + h) + 40, look, narrow ? 9 : 34)
          c.restore()
        }
        if (mark >= y && mark < y + tall && mark < end) {
          const r = narrow ? 11 : 19
          c.beginPath()
          for (const [a, b] of [[-r, -r], [r * 0.45, -r], [r, -r * 0.45], [r, r], [-r, r]] as const) c.lineTo(x + a, mark + b)
          c.closePath()
          c.fillStyle = look.fg
          c.fill()
          c.lineWidth = narrow ? 3 : 5
          c.strokeStyle = look.bg
          c.stroke()
          c.fillStyle = look.bg
          c.font = `650 ${r * 1.15}px "Figtree Variable", sans-serif`
          c.textAlign = 'center'
          c.textBaseline = 'middle'
          c.fillText(letter, x, mark + r * 0.08)
        }
      }
      setAt(now)
    }
    const ask = () => { frame ||= requestAnimationFrame(read) }
    read()
    void document.fonts.ready.then(ask)
    addEventListener('scroll', ask, { passive: true })
    addEventListener('resize', ask)
    return () => { cancelAnimationFrame(frame); removeEventListener('scroll', ask); removeEventListener('resize', ask) }
  }, [road, story])

  // A link can point at a year that is folded away
  useEffect(() => {
    const open = () => {
      if (!/^#fy-\d+$/.test(location.hash) || document.querySelector(location.hash)) return
      setShow(story.years.length)
      requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector(location.hash)?.scrollIntoView()))
    }
    addEventListener('hashchange', open)
    return () => removeEventListener('hashchange', open)
  }, [story])

  const placed = story.issues.filter((i) => !plan.general.includes(i))
  const menu = story.years.slice(plan.earlier).slice(-YEARS)
  const band = (i: number) => (i % 2 ? 'dark' : 'light')
  const n = plan.stops.length
  const firstFigures = plan.stops.find((s) => s.figures.length > 0)
  const asks = story.questions.length > 0

  return (
    <>
      {menu.length > 0 && <YearMenu years={menu} at={at} />}
      <div className="road" ref={box}>
        <canvas ref={canvas} aria-hidden="true" />
        {plan.earlier > 0 && (
          <p className="earlier light"><button className="quiet" onClick={() => setShow(show + YEARS)}>Show {Math.min(YEARS, plan.earlier)} earlier years</button></p>
        )}
        {plan.stops.map((s, i) => (
          <section key={s.id} id={s.id} className={`stop ${band(i)}`} data-at={s.year!.fy}>
            <Stage scene={s.scene} />
            <StopText stop={s} story={story} explain={s === firstFigures} onOpen={onOpen} />
          </section>
        ))}
        <section id="check" className={`stop ${band(n)}`} data-at="check">
          <Stage scene={{ kind: 'records', story }} />
          <div className="tell">
            <h2>What we checked</h2>
            <p>{story.counts.used} of {count(story.filings.length, 'filing')} {story.counts.used === 1 ? 'is' : 'are'} used as filed. This is a check of the records, not of the company.</p>
            {check(plan.general, placed)}
          </div>
        </section>
        {asks && (
          <section id="ask" className={`stop ${band(n + 1)}`} data-at="check">
            <Stage scene={{ kind: 'questions', count: story.questions.length }} />
            <div className="tell">{questions}</div>
          </section>
        )}
        <section id="together" className={`finale ${band(asks ? n + 2 : n + 1)}`} data-at="together">{children(plan.overall)}</section>
      </div>
    </>
  )
}
