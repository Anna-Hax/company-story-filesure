import { useState, useSyncExternalStore, type CSSProperties } from 'react'
import { fyLabel, money, moneyShort, result } from '../lib/format'
import type { Figures, Year } from '../lib/types'

const YEARS_SHOWN = 12
const wide = window.matchMedia('(min-width: 800px)')
const useWide = () =>
  useSyncExternalStore(
    (cb) => (wide.addEventListener('change', cb), () => wide.removeEventListener('change', cb)),
    () => wide.matches,
  )

const readings = (y: Year): Figures[] => (y.figures ? [y.figures] : y.readings.slice(0, 3).map((r) => r.figures))
const size = (share: number) => ({ '--share': share, '--size': `${Math.max(share * 100, 0.8)}%` }) as CSSProperties

function describe(y: Year) {
  if (y.figures) return `${fyLabel(y.fy)}: sales ${money(y.figures.revenue)}, ${result(y.figures.profit)}`
  if (!y.readings.length) return `${fyLabel(y.fy)}: ${y.state === 'missing' ? 'no accounts in this file' : 'accounts unclear'}`
  return `${fyLabel(y.fy)}: unclear, sales ${y.readings.map((r) => money(r.figures.revenue)).join(' or ')}`
}

export function Chart({ years: all }: { years: Year[] }) {
  const first = all.findIndex((y) => y.accounts.length)
  const covered = all.slice(first, all.findLastIndex((y) => y.accounts.length) + 1)
  const [showAll, setShowAll] = useState(false)
  const years = showAll ? covered : covered.slice(-YEARS_SHOWN)
  const isWide = useWide()
  const every = years.flatMap(readings)
  const topSales = Math.max(1, ...every.map((f) => f.revenue))
  const up = Math.max(0, ...every.map((f) => f.profit))
  const down = Math.max(0, ...every.map((f) => -f.profit))
  const range = up + down || 1
  const columns = isWide && years.length <= YEARS_SHOWN

  return (
    <section>
      <h2>Sales and profit by year</h2>
      <p className="muted lead">
        Sales and profit are drawn on separate scales. Pick a year to read about it.
      </p>
      {columns ? (
        <div className="columns" style={{ '--zero': `${(up / range) * 100}%` } as CSSProperties}>
          <div className="gutter" aria-hidden="true">
            <span className="g-sales">Sales</span>
            <span className="g-profit">Profit or loss</span>
          </div>
          {years.map((y) => (
            <a key={y.fy} href={`#fy-${y.fy}`} className={`col ${y.state}`} aria-label={describe(y)}>
              <span className="sales">
                {readings(y).length ? (
                  <>
                    <span className="value">{readings(y).map((f) => moneyShort(f.revenue)).join(' or ')}</span>
                    <span className="bars">
                      {readings(y).map((f, i) => <i key={i} style={size(f.revenue / topSales)} />)}
                    </span>
                  </>
                ) : (
                  <span className="blank">{y.state === 'missing' ? 'No accounts in this file' : 'Not readable'}</span>
                )}
              </span>
              <span className="year">{fyLabel(y.fy)}</span>
              <span className="profit">
                <span className="plot">
                  {readings(y).map((f, i) => (
                    <i key={i} className={f.profit < 0 ? 'neg' : 'pos'} style={size(Math.abs(f.profit) / range)} />
                  ))}
                </span>
                <span className={`value ${readings(y).some((f) => f.profit < 0) ? 'loss' : ''}`}>
                  {readings(y).map((f) => moneyShort(f.profit)).join(' or ')}
                </span>
              </span>
            </a>
          ))}
        </div>
      ) : (
        <div className="rows">
          {years.map((y) => (
            <a key={y.fy} href={`#fy-${y.fy}`} className={`row ${y.state}`} aria-label={describe(y)}>
              <span className="year">{fyLabel(y.fy)}</span>
              {readings(y).length ? (
                <span className="lines">
                  <span className="value">Sales {readings(y).map((f) => moneyShort(f.revenue)).join(' or ')}</span>
                  {readings(y).map((f, i) => <i key={i} className="s" style={size(f.revenue / topSales)} />)}
                  <span className={`value ${readings(y).some((f) => f.profit < 0) ? 'loss' : 'muted'}`}>
                    {readings(y).every((f) => f.profit < 0) ? 'Loss' : 'Profit'} {readings(y).map((f) => moneyShort(f.profit).replace('−', '')).join(' or ')}
                  </span>
                  {readings(y).map((f, i) => (
                    <i key={i} className={f.profit < 0 ? 'p neg' : 'p'} style={size(Math.abs(f.profit) / Math.max(up, down, 1))} />
                  ))}
                </span>
              ) : (
                <span className="blank">{y.state === 'missing' ? 'No accounts in this file' : 'Not readable'}</span>
              )}
            </a>
          ))}
        </div>
      )}
      {years.length < covered.length && (
        <button className="quiet chart-more" onClick={() => setShowAll(true)}>
          Showing the latest {years.length} years. Show all {covered.length}
        </button>
      )}
      {years.some((y) => y.state === 'unclear') && (
        <p className="key"><i className="swatch" /> Dashed bars: the filing can be read in more than one way, so each reading is shown.</p>
      )}
    </section>
  )
}
