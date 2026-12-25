import { useState } from 'react'
import { count, dateLabel, fyLabel } from '../lib/format'
import type { Filing, Issue, Story } from '../lib/types'
import { Source } from './Filing'
import { Text } from './Text'

const PAGE = 50

/** Problems with the file as a whole, then links to the ones told at their own stop */
export function Checks({ general, placed, story, onOpen }: { general: Issue[]; placed: Issue[]; story: Story; onOpen: (f: Filing) => void }) {
  // The stop itself is the best place to read about a problem, so find it by its text
  const go = (i: Issue) => [...document.querySelectorAll('.note h3')].find((h) => h.textContent === i.title)?.closest('.stop')?.scrollIntoView()
  return (
    <>
      {placed.length > 0 && (
        <>
          <h3>Already explained above</h3>
          <ul className="links">
            {placed.slice(0, 12).map((i) => <li key={i.key} className={i.level}><button onClick={() => go(i)}><span><Text>{i.title}</Text></span></button></li>)}
          </ul>
        </>
      )}
      {general.length > 0 && (
        <>
          <h3>About the whole file</h3>
          <ul className="wide">
            {general.map((i) => (
              <li key={i.key} className={i.level}><b><Text>{i.title}</Text>.</b> <Text>{i.says}</Text> <Text>{i.did}</Text> <Source keys={i.filings} story={story} onOpen={onOpen} /></li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

/** Every filing, for anyone who wants to look at the file itself */
export function AllFilings({ story, onOpen }: { story: Story; onOpen: (f: Filing) => void }) {
  const [shown, setShown] = useState(PAGE)
  const dated = [...story.filings].sort((a, b) => (a.filed ?? '9').localeCompare(b.filed ?? '9') || a.key - b.key)
  return (
    <details className="all">
      <summary>See all {count(story.filings.length, 'filing')} as they are in the file</summary>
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
  )
}
