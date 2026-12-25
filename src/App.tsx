import { useEffect, useState } from 'react'
import sample from '../filings.json?raw'
import { Chart } from './components/Chart'
import { FilingDialog, Source } from './components/Filing'
import { OpenFile } from './components/OpenFile'
import { Questions } from './components/Questions'
import { AllFilings, Checks } from './components/Records'
import { Text } from './components/Text'
import { count, fyLabel, money, per100, rupees2 } from './lib/format'
import { parse } from './lib/read'
import { buildStory } from './lib/story'
import type { Filing, Story } from './lib/types'
import { Road } from './road/Road'

function loadSample(): Story {
  const parsed = parse(sample)
  if (!parsed.ok) throw new Error(parsed.title)
  return buildStory(parsed)
}

export function App() {
  const [story, setStory] = useState(loadSample)
  // Counts files opened, so each new file starts with fresh sections
  const [opened, setOpened] = useState(0)
  const [shown, setShown] = useState<Filing | null>(null)
  const [opening, setOpening] = useState(false)

  useEffect(() => {
    document.title = `${story.company}, year by year`
  }, [story])

  const open = (next: Story) => {
    setStory(next)
    setOpened((n) => n + 1)
    setOpening(false)
    window.scrollTo(0, 0)
  }

  const latest = story.latest
  const kept = latest && per100(latest.figures!)
  const unclear = story.issues.filter((i) => i.level === 'unclear').length

  return (
    <>
      <header className="bar dark">
        <span>Company story</span>
        <button className="quiet" onClick={() => setOpening(true)}>Use another file</button>
      </header>

      <main key={opened}>
        <section className="hero dark">
          <div>
          <h1>{story.company}</h1>
          <p className="headline"><Text>{story.headline}</Text></p>
          <p className="summary"><Text>{story.summary}</Text></p>
          </div>
          <div>
          {latest && (
            <>
              <dl className="figures">
                <div>
                  <dt>Sales</dt>
                  <dd>{money(latest.figures!.revenue)}</dd>
                </div>
                <div>
                  <dt>{latest.figures!.profit < 0 ? 'Loss' : 'Profit'}</dt>
                  <dd className={latest.figures!.profit < 0 ? 'loss' : ''}>{money(latest.figures!.profit)}</dd>
                </div>
                {kept !== null && (
                  <div>
                    <dt>{kept < 0 ? 'Lost on every ₹100 of sales' : 'Kept from every ₹100 of sales'}</dt>
                    <dd className={kept < 0 ? 'loss' : ''}>{rupees2(kept)}</dd>
                  </div>
                )}
              </dl>
              <p className="asof">
                For {fyLabel(latest.fy)}, the year that ended in March {latest.fy + 1}. It is the latest we can use.
              </p>
            </>
          )}
          <p className={unclear ? 'check has-unclear' : 'check'}>
            {count(story.filings.length, 'filing')} checked. {unclear ? `${count(unclear, 'thing')} ${unclear === 1 ? 'is' : 'are'} unclear.` : 'Nothing is unclear.'}{' '}
            <a href="#check">See what we found</a>
          </p>
          </div>
          {latest && (
            <p className="how mono">
              <span>The road is as wide as sales</span>
              <span className="up">Profit</span>
              <span className="down">Loss</span>
              <span className="warn">Unclear</span>
            </p>
          )}
        </section>

        <Road
          story={story}
          onOpen={setShown}
          check={(general, placed) => <Checks general={general} placed={placed} story={story} onOpen={setShown} />}
          questions={<Questions story={story} />}
        >
          {(overall) => (
            <div className="inner">
              {story.years.some((y) => y.figures || y.readings.length) && <Chart years={story.years} />}
              {overall.length > 0 && (
                <ul className="findings">
                  {overall.map((f) => (
                    <li key={f.key}>
                      <p><Text>{f.text}</Text></p>
                      <details>
                        <summary>Show the working</summary>
                        <p>{f.working}</p>
                        <Source keys={f.filings} story={story} onOpen={setShown} />
                      </details>
                    </li>
                  ))}
                </ul>
              )}
              {story.undated.length > 0 && (
                <p className="undated">{count(story.undated.length, 'filing')} could not be placed in a year. <Source keys={story.undated.map((f) => f.key)} story={story} onOpen={setShown} /></p>
              )}
              <AllFilings story={story} onOpen={setShown} />
            </div>
          )}
        </Road>
      </main>

      <footer className="dark">
        {story.note && <p>{story.note}</p>}
        <p>Files are read in your browser and are not uploaded. Dates are the days forms were filed, not the days things happened.</p>
        <p>Made for the FileSure take-home project. This is not an official FileSure page.</p>
      </footer>

      <FilingDialog filing={shown} onClose={() => setShown(null)} />
      {opening && (
        <OpenFile
          onClose={() => setOpening(false)}
          onStory={open}
          onSample={() => open(loadSample())}
        />
      )}
    </>
  )
}
