import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import sample from '../filings.json?raw'
import { Chart } from './components/Chart'
import { FilingDialog, Source } from './components/Filing'
import { OpenFile } from './components/OpenFile'
import { Questions } from './components/Questions'
import { AllFilings, Checks } from './components/Records'
import { Text } from './components/Text'
import { BuildUp } from './intro/BuildUp'
import { Choose } from './intro/Choose'
import { Film } from './intro/Film'
import { still } from './intro/time'
import { count, fyLabel, money, per100, rupees2 } from './lib/format'
import { parse } from './lib/read'
import { buildStory } from './lib/story'
import type { Filing, Story } from './lib/types'
import { Mark, NAME } from './name'
import { Road } from './road/Road'

function loadSample(): Story {
  const parsed = parse(sample)
  if (!parsed.ok) throw new Error(parsed.title)
  return buildStory(parsed)
}

type Step = 'film' | 'choose' | 'building' | 'story'

/** The film plays once in a visit. A link to a year, or a wish for less motion, goes past it. */
function firstStep(): Step {
  if (location.hash) return 'story'
  try {
    if (sessionStorage.getItem('film')) return 'choose'
  } catch { /* storage can be turned off */ }
  return still() ? 'choose' : 'film'
}

export function App() {
  const [step, setStep] = useState(firstStep)
  const [story, setStory] = useState(loadSample)
  // Counts files opened, so each new file starts with fresh sections
  const [opened, setOpened] = useState(0)
  const [sample] = useState(loadSample)

  useEffect(() => {
    document.title = step === 'story' ? `${story.company}, year by year` : NAME
  }, [story, step])
  // Before the new step is painted, so it never shows halfway down
  useLayoutEffect(() => {
    // New browsers return a promise from scrolling, and React must not get it back, so nothing is returned here
    if (!location.hash) window.scrollTo({ top: 0, behavior: 'instant' })
    // The year in a link does not exist until now, so the browser could not go to it by itself
    else if (step === 'story') document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
  }, [step, opened])

  const choose = useCallback(() => {
    try { sessionStorage.setItem('film', 'seen') } catch { /* storage can be turned off */ }
    setStep('choose')
  }, [])
  const show = useCallback(() => setStep('story'), [])
  const open = (next: Story) => {
    history.replaceState(null, '', location.pathname)
    setStory(next)
    setOpened((n) => n + 1)
    setStep(still() ? 'story' : 'building')
  }

  if (step === 'film') return <Film onEnd={choose} />
  if (step === 'choose') return <Choose sample={sample} onStory={open} onReplay={() => setStep('film')} />
  if (step === 'building') return <BuildUp key={opened} story={story} onEnd={show} />
  return <StoryPage key={opened} story={story} onStory={open} onSample={() => open(sample)} onHome={() => { history.replaceState(null, '', location.pathname); setStep('choose') }} />
}

function StoryPage({ story, onStory, onSample, onHome }: { story: Story; onStory: (s: Story) => void; onSample: () => void; onHome: () => void }) {
  const [shown, setShown] = useState<Filing | null>(null)
  const [opening, setOpening] = useState(false)
  const latest = story.latest
  const kept = latest && per100(latest.figures!)
  const unclear = story.issues.filter((i) => i.level === 'unclear').length

  return (
    <>
      <header className="bar dark">
        <button className="home" onClick={onHome}><Mark />{NAME}</button>
        <button className="quiet" onClick={() => setOpening(true)}>Use another file</button>
      </header>

      <main>
        <section className="hero dark">
          <div>
          <h1 className={story.company.length > 48 ? 'long' : undefined}>{story.company}</h1>
          <p className="summary"><Text>{story.intro}</Text></p>
          </div>
          <div>
          {!latest && <p className="asof">This file has no accounts we can use, so there are no sales or profit to show.</p>}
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
      </footer>

      <FilingDialog filing={shown} onClose={() => setShown(null)} />
      {opening && (
        <OpenFile
          onClose={() => setOpening(false)}
          onStory={onStory}
          onSample={onSample}
        />
      )}
    </>
  )
}
