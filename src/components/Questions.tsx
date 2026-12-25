import { useState } from 'react'
import type { Story } from '../lib/types'
import { Text } from './Text'

export function Questions({ story }: { story: Story }) {
  const [state, setState] = useState('')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`Questions for ${story.company}\n\n${story.questions.map((q, i) => `${i + 1}. ${q.text}`).join('\n')}`)
      setState('Copied')
    } catch {
      setState('Could not copy. Select the text instead.')
    }
  }
  return (
    <section>
      <h2>What the filings leave open</h2>
      <p className="muted lead">The file does not answer these. You can put them to the company.</p>
      <ol className="questions">
        {story.questions.map((q) => (
          <li key={q.text}>
            <p><Text>{q.text}</Text></p>
            <p className="muted">{q.because}</p>
          </li>
        ))}
      </ol>
      <button className="quiet" onClick={copy}>Copy these questions</button> <span role="status" className="muted">{state}</span>
    </section>
  )
}
