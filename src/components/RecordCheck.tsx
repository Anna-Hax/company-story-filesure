import { useState } from 'react'
import { count, dateLabel, fyLabel } from '../lib/format'
import type { Filing, Issue, Status, Story } from '../lib/types'
import { STATUS, Source } from './Filing'

const ORDER: Status[] = ['used', 'duplicate', 'replaced', 'unclear']
const BLOCKS = 80
const PAGE = 50

function Issues({ title, items, story, onOpen }: { title: string; items: Issue[]; story: Story; onOpen: (f: Filing) => void }) {
  if (!items.length) return null
  return (
    <>
      <h3>{title}</h3>
      <ul className={`issues ${items[0]!.level}`}>
        {items.map((i) => (
          <li key={i.key}>
            <h4>{i.title}</h4>
            <dl>
              <dt>In the file</dt>
              <dd>{i.says} <Source keys={i.filings} story={story} onOpen={onOpen} /></dd>
              <dt>On this page</dt>
              <dd>{i.did}</dd>
            </dl>
          </li>
        ))}
      </ul>
    </>
  )
}

export function RecordCheck({ story, onOpen }: { story: Story; onOpen: (f: Filing) => void }) {
  const [shown, setShown] = useState(PAGE)
  const { filings, counts, years } = story
  const covered = years.filter((y) => y.accounts.length || y.annualReturn)
  const [from, to] = [covered[0]?.fy, covered.at(-1)?.fy]
  const grid = years.filter((y) => from !== undefined && y.fy >= Math.min(from, years[0]!.fy) && y.fy <= to!)
  const dated = [...filings].sort((a, b) => (a.filed ?? '9').localeCompare(b.filed ?? '9') || a.key - b.key)

  return (
    <section id="check">
      <h2>How we checked the filings</h2>
      <p className="muted lead">
        {counts.used} of {count(filings.length, 'filing')} {counts.used === 1 ? 'is' : 'are'} used exactly as filed. This is a check of the records, not of the company.
      </p>

      {filings.length <= BLOCKS ? (
        <div className="strip">
          {filings.map((f) => (
            <button key={f.key} className={f.status} onClick={() => onOpen(f)} aria-label={`Record ${f.key}, ${f.id}, ${f.form}. ${STATUS[f.status]}`} title={`${f.id} ${f.form}`} />
          ))}
        </div>
      ) : (
        <div className="strip share" aria-hidden="true">
          {ORDER.filter((s) => counts[s]).map((s) => <span key={s} className={s} style={{ flexGrow: counts[s] }} />)}
        </div>
      )}
      <ul className="legend">
        {ORDER.filter((s) => counts[s]).map((s) => (
          <li key={s}><i className={s} /> <b>{counts[s].toLocaleString('en-IN')}</b> {STATUS[s]}</li>
        ))}
      </ul>

      <Issues title="Unclear, and left for you to judge" items={story.issues.filter((i) => i.level === 'unclear')} story={story} onOpen={onOpen} />
      <Issues title="Tidied up" items={story.issues.filter((i) => i.level === 'handled')} story={story} onOpen={onOpen} />

      {grid.length > 0 && (
        <>
          <h3>Yearly filings in this file</h3>
          <p>
            {story.yearlyExpected - story.yearlyMissing} of {story.yearlyExpected} are here. A gap means the filing is not in this file. It does not mean the company failed to file it.
          </p>
          <table className="coverage">
            <thead>
              <tr><th>Year</th><th>Accounts</th><th>Annual return</th></tr>
            </thead>
            <tbody>
              {grid.slice(-30).map((y) => (
                <tr key={y.fy}>
                  <th scope="row">{fyLabel(y.fy)}</th>
                  <td className={y.accounts.length ? '' : 'gap'}>{y.accounts.length ? 'In file' : 'Not in file'}</td>
                  <td className={y.annualReturn ? '' : 'gap'}>{y.annualReturn ? 'In file' : 'Not in file'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {grid.length > 30 && <p className="muted">Showing the latest 30 years.</p>}
        </>
      )}

      <details className="all">
        <summary>See all {count(filings.length, 'filing')}</summary>
        <ul>
          {dated.slice(0, shown).map((f) => (
            <li key={f.key}>
              <button onClick={() => onOpen(f)}>
                <span>{f.id}</span>
                <span>{f.form}{f.fy !== null && `, ${fyLabel(f.fy)}`}</span>
                <span className="muted">{dateLabel(f.filed)}</span>
              </button>
            </li>
          ))}
        </ul>
        {shown < dated.length && <button className="quiet" onClick={() => setShown(shown + PAGE)}>Show {Math.min(PAGE, dated.length - shown)} more</button>}
      </details>
    </section>
  )
}
