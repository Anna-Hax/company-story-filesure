export type Unit = 'rupees' | 'lakhs' | 'crores'

export type Kind =
  | 'incorporation'
  | 'accounts'
  | 'annualReturn'
  | 'shares'
  | 'loanTaken'
  | 'loanRepaid'
  | 'directorLeft'
  | 'directorJoined'
  | 'unknown'

/** used: taken as filed. unclear: shown, but the file does not settle it. */
export type Status = 'used' | 'duplicate' | 'replaced' | 'unclear'

export interface Filing {
  /** Position in the file, starting at 1. Filing ids can repeat, this cannot. */
  key: number
  raw: Record<string, unknown>
  /** The filed values under tidy field names, so "Financial Year" is financial_year */
  fields: Record<string, unknown>
  /** How each field is written on the page */
  written: Record<string, string>
  /** Values the file wrote in another way. The meaning is the same. */
  changes: { field: string; from: string; to: string }[]
  /** Fields that hold something, but not something we can read in one way only */
  unread: string[]
  id: string
  form: string
  kind: Kind
  /** ISO date, or null when missing or not readable */
  filed: string | null
  /** First calendar year of the financial year, so 2016-17 is 2016 */
  fy: number | null
  unit: Unit | null
  /** Money is always held in rupees */
  revenue: number | null
  profit: number | null
  amount: number | null
  shares: number | null
  shareholders: number | null
  directors: string[]
  name: string
  lender: string
  revised: boolean
  status: Status
}

export interface Issue {
  key: string
  level: 'unclear' | 'handled'
  title: string
  says: string
  did: string
  filings: number[]
}

export interface Figures {
  revenue: number
  profit: number
}

export interface Year {
  fy: number
  state: 'ok' | 'missing' | 'unclear'
  /** Only set when state is ok. These are the only figures used in calculations. */
  figures: Figures | null
  /** Set when state is unclear. Every reading is shown and none is chosen. */
  readings: { label: string; figures: Figures }[]
  accounts: Filing[]
  annualReturn: Filing | null
  events: Filing[]
  heading: string
  body: string[]
}

export interface Finding {
  key: string
  text: string
  working: string
  filings: number[]
}

export interface Question {
  text: string
  because: string
}

export interface Story {
  company: string
  note: string
  filings: Filing[]
  years: Year[]
  undated: Filing[]
  issues: Issue[]
  headline: string
  summary: string
  latest: Year | null
  findings: Finding[]
  questions: Question[]
  counts: Record<Status, number>
  yearlyExpected: number
  yearlyMissing: number
}

export type ParseResult =
  | { ok: true; company: string; note: string; records: unknown[] }
  | { ok: false; title: string; detail: string }
