import type { Filing, Kind, ParseResult, Unit } from './types'

export const MAX_BYTES = 5_000_000
export const MAX_RECORDS = 5_000

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

/** Turns text into a list of records, or explains in plain words why it cannot. */
export function parse(text: string): ParseResult {
  const fail = (title: string, detail: string): ParseResult => ({ ok: false, title, detail })
  const clean = text.replace(/^\uFEFF/, '').trim()
  if (!clean) return fail('There is nothing to read', 'The file or text box is empty. Add a filings file and try again.')
  if (clean.length > MAX_BYTES) return fail('This file is too big', 'The page can read files up to 5 MB.')

  let data: unknown
  try {
    data = JSON.parse(clean)
  } catch {
    return fail(
      'This is not a JSON file we can read',
      'The text is cut off or has a typing mistake in it. Download the file again, or check for a missing bracket, quote or comma.',
    )
  }
  if (!isObject(data) || !Array.isArray(data.filings)) {
    return fail(
      'We could not find any filings in this file',
      'The file is valid, but it has no list called "filings". It needs a company name and a list of filings.',
    )
  }
  if (data.filings.length === 0) {
    return fail('This company has no filings yet', 'The list of filings is empty, so there is no story to tell.')
  }
  if (data.filings.length > MAX_RECORDS) {
    return fail('This file has too many filings', `The page can read up to ${MAX_RECORDS.toLocaleString('en-IN')} filings at once.`)
  }
  return {
    ok: true,
    company: text_(data.company) || 'Company name not given',
    note: text_(data.note),
    records: data.filings,
  }
}

const text_ = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '')
const number_ = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

const KINDS: Record<string, Kind> = {
  incorporation: 'incorporation',
  accounts: 'accounts',
  'annual return': 'annualReturn',
  'share allotment': 'shares',
  'loan registered': 'loanTaken',
  'loan repaid': 'loanRepaid',
  'director left': 'directorLeft',
  'director joined': 'directorJoined',
}

const UNITS: Record<string, Unit> = {
  rupee: 'rupees', rupees: 'rupees', inr: 'rupees',
  lakh: 'lakhs', lakhs: 'lakhs',
  crore: 'crores', crores: 'crores',
}

export const RUPEES: Record<Unit, number> = { rupees: 1, lakhs: 1e5, crores: 1e7 }

function realDate(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d))
  const real = date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  return real ? date.toISOString().slice(0, 10) : null
}

/**
 * 2019-10-29 and 29/10/2019 can each be read one way only.
 * 05/10/2019 could be May or October, so it is left unread and marked.
 */
export function readDate(value: unknown): { iso: string | null; reordered: boolean } {
  const text = text_(value)
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text)
  if (m) return { iso: realDate(+m[1]!, +m[2]!, +m[3]!), reordered: false }
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text)
  if (!m) return { iso: null, reordered: false }
  const [a, b, y] = [+m[1]!, +m[2]!, +m[3]!]
  if (a > 12 || a === b) return { iso: realDate(y, b, a), reordered: true }
  if (b > 12) return { iso: realDate(y, a, b), reordered: true }
  return { iso: null, reordered: false }
}

export function readYear(value: unknown): number | null {
  const m = /^(\d{4})-(\d{2}|\d{4})$/.exec(text_(value))
  if (!m) return null
  const start = +m[1]!
  if (start < 1850 || start > 2100) return null
  return (start + 1) % 100 === +m[2]!.slice(-2) ? start : null
}

/** Financial years run from April to March. */
export const yearOf = (iso: string) => +iso.slice(0, 4) - (+iso.slice(5, 7) < 4 ? 1 : 0)

export function readFiling(value: unknown, index: number): Filing {
  const raw = isObject(value) ? value : { value }
  const unit = UNITS[text_(raw.unit).toLowerCase()] ?? null
  const inRupees = (v: unknown) => {
    const n = number_(v)
    return n === null || unit === null ? null : Math.round(n * RUPEES[unit])
  }
  const kind = KINDS[text_(raw.form).toLowerCase()] ?? 'unknown'
  return {
    key: index + 1,
    raw,
    id: text_(raw.id) || `Record ${index + 1}`,
    form: text_(raw.form) || 'Form not named',
    kind,
    filed: readDate(raw.filed).iso,
    fy: readYear(raw.financial_year),
    unit,
    revenue: inRupees(raw.revenue),
    profit: inRupees(raw.profit),
    amount: number_(raw.amount_inr ?? raw.raised_inr ?? raw.capital_inr),
    shares: number_(raw.shares),
    shareholders: number_(raw.shareholders),
    directors: Array.isArray(raw.directors) ? raw.directors.map(text_).filter(Boolean) : [],
    name: text_(raw.name),
    lender: text_(raw.lender),
    revised: /revis/i.test(text_(raw.note)),
    status: 'used',
  }
}
