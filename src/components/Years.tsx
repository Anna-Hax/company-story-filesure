import { useEffect, useState } from 'react'
import { count, dateLabel, fyLabel, list, money, rupees2 } from '../lib/format'
import type { Filing, Story, Year } from '../lib/types'
import { Source } from './Filing'
import { Text } from './Text'

const YEARS_SHOWN = 12
const EVENTS_SHOWN = 6

function eventText(f: Filing): string {
  const amount = f.amount === null ? 'an amount not given' : money(f.amount)
  const who = f.name || 'A person not named'
  switch (f.kind) {
    case 'incorporation':
      return `Company registered with ${amount} of capital.${f.directors.length ? ` Directors: ${list(f.directors)}.` : ''}`
    case 'shares':
      return f.shares && f.amount !== null
        ? `${count(f.shares, 'new share')} issued for ${amount}, ${rupees2(f.amount / f.shares)} each.`
        : `New shares issued for ${amount}.`
    case 'loanTaken':
      return `Loan of ${amount} from ${f.lender || 'a lender not named'} registered.`
    case 'loanRepaid':
      return `Loan of ${amount} from ${f.lender || 'a lender not named'} marked repaid.`
    case 'directorLeft':
      return `${who} left as a director.`
    case 'directorJoined':
      return `${who} joined as a director.`
    default:
      return `${f.form}. This page does not know this type of filing.`
  }
}

function Event({ f, story, onOpen }: { f: Filing; story: Story; onOpen: (f: Filing) => void }) {
  const issue = f.status === 'unclear' && story.issues.find((i) => i.filings.includes(f.key))
  return (
    <li>
      <span className="when">{dateLabel(f.filed)}</span>
      <span className="what">
        {eventText(f)} <Source keys={[f.key]} story={story} onOpen={onOpen} />
        {issue && <span className="flag">{issue.title}</span>}
      </span>
    </li>
  )
}

function YearBlock({ year, story, onOpen }: { year: Year; story: Story; onOpen: (f: Filing) => void }) {
  const [all, setAll] = useState(false)
  const events = all ? year.events : year.events.slice(0, EVENTS_SHOWN)
  const holders = year.annualReturn?.shareholders
  return (
    <li id={`fy-${year.fy}`} className={`yearblock ${year.state}`}>
      <span className="yearname">{fyLabel(year.fy)}</span>
      <div>
        <h3><Text>{year.heading}</Text></h3>
        {year.readings.length > 0 && (
          <table className="readings">
            <thead>
              <tr><th>Reading</th><th>Sales</th><th>Profit or loss</th></tr>
            </thead>
            <tbody>
              {year.readings.map((r) => (
                <tr key={r.label}>
                  <td>{r.label}</td>
                  <td>{money(r.figures.revenue)}</td>
                  <td className={r.figures.profit < 0 ? 'loss' : ''}>{r.figures.profit < 0 ? 'Loss ' : ''}{money(r.figures.profit)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {(year.body.length > 0 || year.accounts.length > 0) && (
          <p>{year.body.join(' ')} <Source keys={year.accounts.map((f) => f.key)} story={story} onOpen={onOpen} /></p>
        )}
        {events.length > 0 && (
          <ul className="events">
            {events.map((f) => <Event key={f.key} f={f} story={story} onOpen={onOpen} />)}
          </ul>
        )}
        {year.events.length > EVENTS_SHOWN && !all && (
          <button className="quiet" onClick={() => setAll(true)}>Show all {year.events.length} events</button>
        )}
        {year.annualReturn && holders != null && (
          <p className="holders">{count(holders, 'shareholder')} in the annual return. <Source keys={[year.annualReturn.key]} story={story} onOpen={onOpen} /></p>
        )}
      </div>
    </li>
  )
}

export function Years({ story, onOpen }: { story: Story; onOpen: (f: Filing) => void }) {
  const [all, setAll] = useState(false)
  // A chart link can point at a year that is folded away
  useEffect(() => {
    const open = () => {
      if (!/^#fy-/.test(location.hash) || document.querySelector(location.hash)) return
      setAll(true)
      requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector(location.hash)?.scrollIntoView()))
    }
    window.addEventListener('hashchange', open)
    return () => window.removeEventListener('hashchange', open)
  }, [])
  const hidden = all ? 0 : Math.max(0, story.years.length - YEARS_SHOWN)
  if (!story.years.length && !story.undated.length) return null
  return (
    <section>
      <h2>What happened, year by year</h2>
      <p className="muted lead">Each year runs from April to March. "Costs" means sales less profit.</p>
      {hidden > 0 && <button className="quiet" onClick={() => setAll(true)}>Show {count(hidden, 'earlier year')}</button>}
      <ol className="years">
        {story.years.slice(hidden).map((y) => <YearBlock key={y.fy} year={y} story={story} onOpen={onOpen} />)}
      </ol>
      {story.undated.length > 0 && (
        <p>{count(story.undated.length, 'filing')} could not be placed in a year. <Source keys={story.undated.map((f) => f.key)} story={story} onOpen={onOpen} /></p>
      )}
    </section>
  )
}
