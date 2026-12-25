import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { money } from '../src/lib/format'
import { MAX_RECORDS, parse, readDate, readYear } from '../src/lib/read'
import { buildStory } from '../src/lib/story'

const text = readFileSync('filings.json', 'utf8')
const load = (t: string) => {
  const p = parse(t)
  if (!p.ok) throw new Error(p.title)
  return buildStory(p)
}
const story = load(text)
const year = (fy: number) => story.years.find((y) => y.fy === fy)!
const issue = (key: string) => story.issues.find((i) => i.key.startsWith(key))
const accounts = (fy: string, revenue: number, profit: number, unit = 'lakhs', extra = {}) => ({
  id: `A${fy}`, form: 'Accounts', filed: `${+fy.slice(0, 4) + 1}-10-29`, financial_year: fy, unit, revenue, profit, ...extra,
})
const company = (...filings: unknown[]) => load(JSON.stringify({ company: 'Test', filings }))

describe('the Tarangini file', () => {
  it('counts every record once', () => {
    expect(story.filings).toHaveLength(19)
    expect(story.counts).toEqual({ used: 15, duplicate: 1, replaced: 1, unclear: 2 })
  })
  it('converts rupees, lakhs and crores to the same scale', () => {
    expect(year(2016).figures).toEqual({ revenue: 1_840_000, profit: -310_000 })
    expect(year(2018).figures).toEqual({ revenue: 21_470_000, profit: 1_820_000 })
    expect(year(2022).figures).toEqual({ revenue: 63_800_000, profit: 5_400_000 })
  })
  it('uses the revised accounts', () => {
    expect(year(2021).figures).toEqual({ revenue: 41_290_000, profit: 2_980_000 })
    expect(issue('revised-2021')?.level).toBe('handled')
  })
  it('shows both readings of 2023-24 and picks neither', () => {
    expect(year(2023).state).toBe('unclear')
    expect(year(2023).figures).toBeNull()
    expect(year(2023).readings.map((r) => r.figures.revenue)).toEqual([891_000, 89_100_000])
  })
  it('leaves 2020-21 empty', () => {
    expect(year(2020).state).toBe('missing')
    expect(year(2020).events.map((e) => e.name)).toEqual(['Arvind Rao', 'Farah Khan'])
  })
  it('marks the loan dates without settling them', () => {
    expect(issue('loan-')?.level).toBe('unclear')
    expect(issue('loan-')?.says).toContain('204 days later')
  })
  it('counts 7 of 18 yearly filings as missing', () => {
    expect([story.yearlyMissing, story.yearlyExpected]).toEqual([7, 18])
  })
  it('keeps the unclear year out of every finding', () => {
    const key = story.filings.find((f) => f.id === 'S1239')!.key
    expect(story.findings.flatMap((f) => f.filings)).not.toContain(key)
    expect(story.findings.find((f) => f.key === 'pace')?.text).toContain('₹2.43\u00a0crore a year')
  })
  it('never uses guessing words', () => {
    const { filings: _, ...page } = story
    expect(JSON.stringify(page)).not.toMatch(/\b(probably|likely|may have|might|seems?|looks like|appears to|suggests?)\b/i)
  })
})

describe('other files', () => {
  it.each([
    ['', 'nothing to read'],
    ['   ', 'nothing to read'],
    ['{"company": "A", "filings": [', 'not a JSON file'],
    ['[1,2]', 'could not find any filings'],
    ['{"filings": "x"}', 'could not find any filings'],
    ['null', 'could not find any filings'],
    ['{"company":"A","filings":[]}', 'no filings yet'],
    [JSON.stringify({ filings: Array(MAX_RECORDS + 1).fill({}) }), 'too many'],
  ])('explains bad input %#', (input, words) => {
    const p = parse(input)
    expect(p.ok).toBe(false)
    if (!p.ok) expect(p.title).toContain(words)
  })
  it('survives records that make no sense', () => {
    const s = company(null, 5, 'x', [], {}, { form: 'Accounts' }, { form: 'Loan repaid' }, { form: 'Director left', filed: '2020-13-45' })
    expect(s.filings).toHaveLength(8)
    expect(s.latest).toBeNull()
    expect(s.headline).toContain('no accounts')
  })
  it('finds a wrong unit in another company', () => {
    const s = company(accounts('2020-21', 3, 0.2, 'crores'), accounts('2021-22', 410, 30, 'crores'), accounts('2022-23', 520, 40))
    expect(s.years[1]!.readings.map((r) => r.figures.revenue)).toEqual([4_100_000_000, 41_000_000])
  })
  it('does not flag fast but normal growth', () => {
    const s = company(accounts('2020-21', 10, 1), accounts('2021-22', 90, 8), accounts('2022-23', 700, 60))
    expect(s.issues.map((i) => i.key)).toEqual(['no-return'])
  })
  it('marks one large jump without choosing a side', () => {
    const s = company(accounts('2020-21', 10, 1), accounts('2021-22', 1000, 80))
    expect(s.issues.map((i) => i.key)).toEqual(['jump-2021', 'no-return'])
    expect(s.years.every((y) => y.state === 'ok')).toBe(true)
  })
  it('does not pick between two accounts when neither is marked revised', () => {
    const s = company(accounts('2020-21', 10, 1), accounts('2020-21', 12, 1, 'lakhs', { id: 'B', filed: '2021-12-01' }))
    expect(s.years[0]!.state).toBe('unclear')
    expect(s.years[0]!.readings).toHaveLength(2)
  })
  it('accepts a loan repaid after it was registered', () => {
    const loan = { lender: 'Bank', amount_inr: 5e6 }
    const s = company({ id: '1', form: 'Loan registered', filed: '2020-01-01', ...loan }, { id: '2', form: 'Loan repaid', filed: '2022-01-01', ...loan })
    expect(s.issues).toEqual([])
    expect(s.questions).toEqual([])
  })
  it('does not calculate from an unknown unit', () => {
    expect(company(accounts('2020-21', 10, 1, 'millions')).years[0]!.figures).toBeNull()
  })
  it('handles thousands of filings quickly', () => {
    const many = Array.from({ length: MAX_RECORDS }, (_, i) => ({ id: `L${i}`, form: 'Loan registered', filed: `${1950 + (i % 70)}-06-01`, lender: 'Bank '.repeat(20), amount_inr: i }))
    const t = performance.now()
    company(...many)
    expect(performance.now() - t).toBeLessThan(2000)
  })
})

describe('reading values', () => {
  it.each([
    ['2019-10-29', '2019-10-29'], ['29/10/2019', '2019-10-29'], ['10/29/2019', '2019-10-29'],
    ['05/10/2019', null], ['2019-02-30', null], ['soon', null], [null, null],
  ])('date %s', (input, iso) => expect(readDate(input).iso).toBe(iso))
  it.each([['2016-17', 2016], ['1999-00', 1999], ['2016-18', null], ['2016', null], [null, null]])('year %s', (v, y) => expect(readYear(v)).toBe(y))
  it.each([[1_840_000, '₹18.4 lakh'], [112_460_000, '₹11.25 crore'], [9_999_999, '₹1 crore'], [-2_260_000, '₹22.6 lakh'], [300, '₹300']])('money %d', (n, s) => expect(money(n).replace('\u00a0', ' ')).toBe(s))
})
