import type { Unit } from './types'

/**
 * Every cleaning rule for a single value. The sample file and any other file go through the same ones.
 * A rule may change how a value is written, never what it says.
 * When a value can be read in two ways it is left unread, and the page marks it.
 */

/** Joins stray spaces and drops invisible characters. Blank words such as "N/A" and "-" become empty. */
export function cleanText(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return ''
  const text = String(value)
    .normalize('NFKC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u200B\u200E\u200F\uFEFF]|[\u0000-\u0008\u000E-\u001F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  return /^([-–—]+|n\/?a|null|none|not applicable)$/i.test(text) ? '' : text
}

/** "Financial Year", "financialYear" and "financial-year" are all financial_year */
export const cleanKey = (key: string) =>
  cleanText(key).replace(/([a-z\d])([A-Z])/g, '$1_$2').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '_').replace(/^_|_$/g, '')

const UNITS: Record<string, Unit> = {
  rupee: 'rupees', rupees: 'rupees', rs: 'rupees', inr: 'rupees', '₹': 'rupees',
  lakh: 'lakhs', lakhs: 'lakhs', lac: 'lakhs', lacs: 'lakhs',
  crore: 'crores', crores: 'crores', cr: 'crores', crs: 'crores',
}

/** "Rs. in Lacs" is lakhs. Anything not listed above stays unread. */
export function readUnit(value: unknown): Unit | null {
  const text = cleanText(value).toLowerCase().replace(/[.()]/g, ' ').trim()
  const scale = text.replace(/^(rs|inr|rupees|₹)\s*(in\s+)?(?=\S)/, '').replace(/^in\s+/, '')
  return UNITS[text.replace(/^in\s+/, '')] ?? UNITS[scale] ?? null
}

/**
 * 1840000, "18,40,000", "₹18.4 lakh", "(3.1)" and "Nil" are numbers. "1,5" is not, because the comma could mean two things.
 * A unit written beside the number is returned with it.
 */
export function readNumber(value: unknown): { n: number; unit: Unit | null } | null {
  if (typeof value === 'number') return Number.isFinite(value) ? { n: value, unit: null } : null
  if (typeof value !== 'string') return null
  let text = cleanText(value).toLowerCase().replace(/[−–]/g, '-')
  if (text === 'nil') return { n: 0, unit: null }
  const bracket = /^\((.*)\)(.*)$/.exec(text)
  if (bracket) text = `${bracket[1]}${bracket[2]}`
  const m = /^(-?)\s*(?:₹|rs\.?|inr)?\s*(-?)\s*(\d[\d,]*(?:\.\d+)?|\.\d+)\s*(?:\/-)?\s*([a-z.]*)$/.exec(text)
  if (!m) return null
  const [, before, after, digits, word] = m
  const signs = Number(Boolean(bracket)) + before!.length + after!.length
  if (signs > 1) return null
  const whole = digits!.split('.')[0]!
  if (whole.includes(',') && !/^\d{1,3}(,\d{2})*,\d{3}$|^\d{1,3}(,\d{3})+$/.test(whole)) return null
  const unit = word ? readUnit(word) : null
  if (word && !unit) return null
  const n = Number(digits!.replaceAll(',', ''))
  return Number.isFinite(n) ? { n: signs && n ? -n : n, unit } : null
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const FULL = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']
const monthOf = (word: string) => {
  const w = word.toLowerCase()
  return (w === 'sept' ? 8 : MONTHS.includes(w) ? MONTHS.indexOf(w) : FULL.indexOf(w)) + 1
}

function realDate(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d))
  const real = date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  return real ? date.toISOString().slice(0, 10) : null
}

/**
 * 2019-10-29, 29/10/2019 and 29 Oct 2019 can each be read one way only.
 * 05/10/2019 could be May or October, so it is left unread and marked.
 * A date with a time other than midnight can fall on another day in India, so it is left unread too.
 */
export function readDate(value: unknown): { iso: string | null; reordered: boolean } {
  const text = cleanText(value)
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text)
  if (m) return { iso: realDate(+m[1]!, +m[2]!, +m[3]!), reordered: false }
  const other = (y: string, mo: number, d: string) => ({ iso: realDate(+y, mo, +d), reordered: true })
  m = /^(\d{4})[/.](\d{1,2})[/.](\d{1,2})$/.exec(text) ?? /^(\d{4})-(\d{2})-(\d{2})[T ]00:00(?::00(?:\.0+)?)?$/.exec(text)
  if (m) return other(m[1]!, +m[2]!, m[3]!)
  m = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]+)\.?,?[\s-]+(\d{4})$/i.exec(text)
  if (m) return other(m[3]!, monthOf(m[2]!), m[1]!)
  m = /^([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})$/i.exec(text)
  if (m) return other(m[3]!, monthOf(m[1]!), m[2]!)
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text)
  if (!m) return { iso: null, reordered: false }
  const [a, b] = [+m[1]!, +m[2]!]
  if (a > 12 || a === b) return other(m[3]!, b, m[1]!)
  if (b > 12) return other(m[3]!, a, m[2]!)
  return { iso: null, reordered: false }
}

/** 2016-17, 2016-2017, 2016/17 and "FY 2016-17". A single year such as "2017" is left unread. */
export function readYear(value: unknown): number | null {
  const m = /^(?:f\.?y\.?|financial year)?\s*(\d{4})\s*[-–/]\s*(\d{2}|\d{4})$/i.exec(cleanText(value))
  if (!m) return null
  const start = +m[1]!
  if (start < 1850 || start > 2100) return null
  const end = m[2]!
  return end.length === 4 ? (+end === start + 1 ? start : null) : (start + 1) % 100 === +end ? start : null
}

const SMALL = new Set(['of', 'and', 'the', 'for', 'in'])
const SHORT = new Set(['llp', 'sbi', 'icici', 'idbi', 'uco', 'idfc', 'nabard', 'sidbi', 'iifl', 'lic', 'usa', 'uae'])

/**
 * Names typed fully in capitals or fully in small letters are written like a normal name.
 * Names with mixed letters are left alone. "Pvt Ltd" at the end of a business name is written in full.
 */
export function cleanName(value: unknown, business = false): string {
  let name = cleanText(value)
  const capitals = name === name.toUpperCase()
  if (name && (capitals || name === name.toLowerCase())) {
    name = name.toLowerCase().replace(/[\p{L}\p{M}']+/gu, (word, at: number) => {
      if (at > 0 && business && SMALL.has(word)) return word
      const initials = word.length < 6 && !/[aeiouy]/.test(word) && /^[a-z]+$/.test(word) && !/^(ltd|pvt|mr|mrs|ms|dr|smt)$/.test(word)
      // Short words in capitals can be initials, so they stay as filed
      const short = capitals && /^[a-z]+$/.test(word) && word.length <= (business ? 3 : 2) && !/^(ltd|pvt|mr|ms|dr|co|the)$/.test(word)
      if (initials || short || SHORT.has(word)) return word.toUpperCase()
      return word.replace(/^(?:[od]')?./u, (s) => s.toUpperCase()).replace(/^([OD]')(.)/, (_, a: string, b: string) => a + b.toUpperCase())
    })
  }
  if (!business) return name
  return name
    .replace(/(?:\bprivate|\bpvt\b\.?|\(p\))\s*(?:limited|ltd\b\.?)$/i, 'Private Limited')
    .replace(/\bltd\b\.?$/i, 'Limited')
    .replace(/\bllp$/i, 'LLP')
}

/** Two names are the same when only capitals, dots, spaces or a title such as "Mr" differ. */
export const nameKey = (name: string) =>
  name.toLowerCase().replace(/^(mr|mrs|ms|miss|shri|smt|dr)\b\.?\s+/, '').replace(/[.,'’]/g, ' ').replace(/\s+/g, ' ').trim()

/** Only a plain "Revised" counts. "Not revised" or "To be revised" does not. */
export const isRevised = (note: unknown) => /^revised( accounts| filing| copy)?\.?$/i.test(cleanText(note))
