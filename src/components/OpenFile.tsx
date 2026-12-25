import { useEffect, useRef, useState } from 'react'
import { MAX_BYTES, parse } from '../lib/read'
import { buildStory } from '../lib/story'
import type { Story } from '../lib/types'

export function OpenFile({ onClose, onStory, onSample }: { onClose: () => void; onStory: (s: Story) => void; onSample: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [text, setText] = useState('')
  const [over, setOver] = useState(false)
  const [error, setError] = useState<{ title: string; detail: string } | null>(null)
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])

  const read = (input: string) => {
    const parsed = parse(input)
    if (!parsed.ok) return setError(parsed)
    try {
      onStory(buildStory(parsed))
    } catch {
      setError({ title: 'We could not turn this file into a story', detail: 'The filings are in a form this page does not expect. Nothing on the page has changed.' })
    }
  }
  const readFile = async (file: File | undefined) => {
    if (!file) return
    if (file.size > MAX_BYTES) return setError({ title: 'This file is too big', detail: 'The page can read files up to 5 MB.' })
    try {
      read(await file.text())
    } catch {
      setError({ title: 'The file could not be opened', detail: 'Try choosing it again.' })
    }
  }

  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()} aria-labelledby="open-title">
      <div className="sheet">
        <h2 id="open-title">Use another company's filings</h2>
        <p className="muted">The file stays in your browser. It is not uploaded.</p>
        {error && (
          <div className="error" role="alert">
            <b>{error.title}</b>
            <p>{error.detail}</p>
          </div>
        )}
        <label
          className={over ? 'drop over' : 'drop'}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); setOver(false); void readFile(e.dataTransfer.files[0]) }}
        >
          <b>Choose a JSON file</b>
          <span>or drop it here</span>
          <input type="file" accept=".json,application/json" onChange={(e) => { void readFile(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        <label className="paste">
          Or paste the text
          <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder='{ "company": "…", "filings": [ … ] }' />
        </label>
        <div className="actions">
          <button className="solid" onClick={() => read(text)}>Show the story</button>
          <button className="quiet" onClick={onSample}>Back to Tarangini Packaging</button>
          <button className="quiet" onClick={() => ref.current?.close()}>Cancel</button>
        </div>
      </div>
    </dialog>
  )
}
