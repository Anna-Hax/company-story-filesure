import { useCallback, useState } from 'react'
import { FilePicker } from '../components/OpenFile'
import { count } from '../lib/format'
import type { Story } from '../lib/types'
import { Mark, NAME } from '../name'
import { Hatch, HatchDefs } from '../road/iso'
import { INDUSTRIES, Industry } from './models'
import { rise, still, useClock } from './time'

const EACH = 3600

/** The industries keep taking turns beside the choices */
function Turn({ which, onEnd }: { which: number; onEnd: () => void }) {
  const ms = useClock(EACH, onEnd)
  return <Industry which={which} o={{ x: 340, y: 350, k: 25 }} grow={rise(ms, EACH, 60)} t={ms / 1000} />
}

export function Choose({ sample, onStory, onReplay }: { sample: Story; onStory: (s: Story) => void; onReplay: () => void }) {
  const [which, setWhich] = useState(0)
  const next = useCallback(() => setWhich((n) => (n + 1) % INDUSTRIES.length), [])
  return (
    <main className="choose light">
      <div className="choose-words">
        <h1 className="brand"><Mark />{NAME}</h1>
        <p className="choose-lead">See a company's filings as one story, year by year.</p>
        <div className="choices">
          <section>
            <h2>Use your own file</h2>
            <FilePicker onStory={onStory} />
          </section>
          <section>
            <h2>See a sample</h2>
            <button className="sample" onClick={() => onStory(sample)}>
              <b>{sample.company}</b>
              <span>{count(sample.filings.length, 'filing')}. The company and its figures are made up.</span>
              <span className="go">See its story</span>
            </button>
          </section>
        </div>
        <button className="plain" onClick={onReplay}>Play the opening again</button>
      </div>
      <svg className="choose-art" viewBox="0 0 680 640" aria-hidden="true">
        <HatchDefs id="choose" />
        <Hatch value="choose">
          {still() ? <Industry which={0} o={{ x: 340, y: 350, k: 25 }} grow={() => 1} t={1} /> : <Turn key={which} which={which} onEnd={next} />}
        </Hatch>
      </svg>
    </main>
  )
}
