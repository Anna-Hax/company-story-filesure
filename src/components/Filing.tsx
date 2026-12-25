import { useEffect, useRef } from 'react'
import { cleanKey } from '../lib/clean'
import { dateLabel } from '../lib/format'
import type { Filing, Status, Story } from '../lib/types'

export const STATUS: Record<Status, string> = {
  used: 'Used as filed',
  duplicate: 'Repeat, counted once',
  replaced: 'Replaced by revised accounts',
  unclear: 'Unclear, shown as filed',
}

/** Small buttons that open the filing a fact came from */
export function Source({ keys, story, onOpen }: { keys: number[]; story: Story; onOpen: (f: Filing) => void }) {
  if (!keys.length) return null
  const shown = keys.slice(0, 8)
  return (
    <span className="sources">
      {shown.map((key) => {
        const f = story.filings[key - 1]!
        return (
          <button key={key} className="source" onClick={() => onOpen(f)} aria-label={`Open filing ${f.id}, ${f.form}`}>
            {f.id}
          </button>
        )
      })}
      {keys.length > shown.length && <span className="more">and {keys.length - shown.length} more</span>}
    </span>
  )
}

const show = (v: unknown): string =>
  v === null || v === undefined ? 'Blank' : Array.isArray(v) ? v.map(show).join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v)

export function FilingDialog({ filing, onClose }: { filing: Filing | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (filing) ref.current?.showModal()
  }, [filing])
  if (!filing) return null
  /** How the page writes this value, only when that is not already how the file has it */
  const wrote = (k: string, v: unknown) => {
    const text = filing.written[cleanKey(k)]
    return text && text !== show(v) ? (filing.unread.includes(cleanKey(k)) ? text : `Shown as ${text}`) : ''
  }
  return (
    <dialog ref={ref} onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()} aria-labelledby="filing-title">
      <div className="sheet">
        <h2 id="filing-title">{filing.form}</h2>
        <p className="muted">Filed {dateLabel(filing.filed)}. Record {filing.key} in the file.</p>
        <p className={`status ${filing.status}`}>{STATUS[filing.status]}</p>
        <h3>Exactly as it is in the file</h3>
        <dl className="raw">
          {Object.entries(filing.raw).map(([k, v]) => (
            <div key={k}>
              <dt>{k.replaceAll('_', ' ')}</dt>
              <dd>
                {show(v)}
                {wrote(k, v) && <span className="wrote">{wrote(k, v)}</span>}
              </dd>
            </div>
          ))}
        </dl>
        <button className="solid" onClick={() => ref.current?.close()}>Close</button>
      </div>
    </dialog>
  )
}
