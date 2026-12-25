import { cleanKey, cleanName, cleanText, isRevised, nameKey, readDate, readNumber, readUnit, readYear } from './clean'
import { dateLabel, fyLabel, money, whole as wholeText } from './format'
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
  const top = isObject(data) ? tidyFields(data) : null
  const records = top?.get('filings')
  if (!top || !Array.isArray(records)) {
    return fail(
      'We could not find any filings in this file',
      'The file is valid, but it has no list called "filings". It needs a company name and a list of filings.',
    )
  }
  if (records.length === 0) {
    return fail('This company has no filings yet', 'The list of filings is empty, so there is no story to tell.')
  }
  if (records.length > MAX_RECORDS) {
    return fail('This file has too many filings', `The page can read up to ${MAX_RECORDS.toLocaleString('en-IN')} filings at once.`)
  }
  return {
    ok: true,
    company: cleanName(top.get('company'), true) || 'Company name not given',
    note: cleanText(top.get('note')),
    records,
  }
}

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

export const RUPEES: Record<Unit, number> = { rupees: 1, lakhs: 1e5, crores: 1e7 }

/** Financial years run from April to March. */
export const yearOf = (iso: string) => +iso.slice(0, 4) - (+iso.slice(5, 7) < 4 ? 1 : 0)

/** The one way each type of form is written on the page */
const FORMS: Record<Exclude<Kind, 'unknown'>, string> = {
  incorporation: 'Incorporation',
  accounts: 'Accounts',
  annualReturn: 'Annual return',
  shares: 'Share allotment',
  loanTaken: 'Loan registered',
  loanRepaid: 'Loan repaid',
  directorLeft: 'Director left',
  directorJoined: 'Director joined',
}

/** Shows any filed value as short text, for quoting it on the page */
export const quote = (v: unknown): string => {
  const text = v === null || v === undefined || v === '' ? 'blank' : Array.isArray(v) && v.every((x) => typeof x !== 'object') ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v)
  return text.length > 60 ? `${text.slice(0, 60)}…` : text
}

/** Same fields under tidy names. Two fields with one name and different values cannot both be right, so neither is read. */
function tidyFields(raw: Record<string, unknown>) {
  const fields = new Map<string, unknown>()
  for (const [k, v] of Object.entries(raw)) {
    const key = cleanKey(k)
    fields.set(key, fields.has(key) && JSON.stringify(fields.get(key)) !== JSON.stringify(v) ? [fields.get(key), v] : v)
  }
  return fields
}

const isBlank = (v: unknown) => v === null || v === undefined || (typeof v === 'string' && cleanText(v) === '')

export function readFiling(value: unknown, index: number): Filing {
  const raw = isObject(value) ? value : { value }
  const fields = tidyFields(raw)
  const get = (key: string) => fields.get(key)
  const written: Record<string, string> = {}
  const unread: string[] = []
  const changes: Filing['changes'] = []
  /** Remembers how a field is written on the page, and if the file wrote it in another way */
  const note = (key: string, text: string, changed: boolean) => {
    written[key] = text
    if (changed) changes.push({ field: key, from: quote(get(key)), to: text })
  }
  const cannot = (key: string) => {
    if (isBlank(get(key))) return
    unread.push(key)
    written[key] = 'We cannot be sure how to read this'
  }

  const unit = readUnit(get('unit'))
  if (unit) note('unit', unit, !/^(rupee|lakh|crore)s?$|^inr$/.test(String(get('unit')).trim().toLowerCase()))
  else cannot('unit')

  /** Money in rupees. A unit beside the number counts only when it does not go against the filing's own unit. */
  const rupees = (key: string, usual: Unit | null, below: boolean) => {
    const v = readNumber(get(key))
    // "₹18.4" in a filing marked lakhs only names the currency, so the filing's unit stays
    const clash = v?.unit && unit && v.unit !== unit && !key.endsWith('_inr')
    const scale = clash ? null : (v?.unit ?? usual)
    if (!v || (v.n < 0 && !below)) {
      cannot(key)
      return null
    }
    if (!scale) {
      if (clash) cannot(key)
      return null
    }
    const n = Math.round(v.n * RUPEES[scale])
    note(key, n < 0 ? `Loss of ${money(n)}` : money(n), typeof get(key) === 'string')
    return n
  }
  const whole = (key: string) => {
    const v = readNumber(get(key))
    if (!v || v.unit || v.n < 0 || !Number.isInteger(v.n)) {
      cannot(key)
      return null
    }
    note(key, wholeText(v.n), typeof get(key) === 'string')
    return v.n
  }
  const name = (key: string, business: boolean) => {
    const text = cleanName(get(key), business)
    if (text) note(key, text, text !== get(key))
    return text
  }

  const kind = KINDS[cleanKey(cleanText(get('form'))).replaceAll('_', ' ')] ?? 'unknown'
  const form = kind === 'unknown' ? cleanText(get('form')) || 'Form not named' : FORMS[kind]
  if (kind !== 'unknown') note('form', form, form !== get('form'))

  const { iso, reordered } = readDate(get('filed'))
  if (iso) note('filed', dateLabel(iso), reordered)
  else cannot('filed')
  const fy = readYear(get('financial_year'))
  if (fy !== null) note('financial_year', fyLabel(fy), fyLabel(fy) !== get('financial_year'))
  else cannot('financial_year')

  const listed = get('directors')
  const directors = Array.isArray(listed) ? listed.map((d) => cleanName(d)).filter(Boolean) : []
  if (directors.length) note('directors', directors.join(', '), JSON.stringify(directors) !== JSON.stringify(listed))
  else cannot('directors')

  const amountKey = ['amount_inr', 'raised_inr', 'capital_inr'].find((k) => !isBlank(get(k)))
  return {
    key: index + 1,
    raw,
    fields: Object.fromEntries(fields),
    written,
    changes,
    unread,
    id: cleanText(get('id')) || `Record ${index + 1}`,
    form,
    kind,
    filed: iso,
    fy,
    unit,
    revenue: rupees('revenue', unit, false),
    profit: rupees('profit', unit, true),
    amount: amountKey ? rupees(amountKey, 'rupees', false) : null,
    shares: whole('shares'),
    shareholders: whole('shareholders'),
    directors,
    name: name('name', false),
    lender: name('lender', true),
    revised: isRevised(get('note')),
    status: 'used',
  }
}

/** Reads every filing, then gives a person or lender one spelling throughout: the first one in the file. */
export function readFilings(records: unknown[]): Filing[] {
  const filings = records.map(readFiling)
  const first = new Map<string, string>()
  const same = (name: string, type: string) => {
    const key = type + nameKey(name)
    if (!first.has(key)) first.set(key, name)
    return first.get(key)!
  }
  const rename = (f: Filing, field: string, text: string) => {
    if (f.written[field] === text) return
    f.written[field] = text
    f.changes = [...f.changes.filter((c) => c.field !== field), { field, from: quote(f.fields[field]), to: text }]
  }
  for (const f of filings) {
    if (f.directors.length) {
      f.directors = [...new Set(f.directors.map((d) => same(d, 'p:')))]
      rename(f, 'directors', f.directors.join(', '))
    }
    if (f.name) rename(f, 'name', (f.name = same(f.name, 'p:')))
    if (f.lender) rename(f, 'lender', (f.lender = same(f.lender, 'l:')))
  }
  return filings
}
