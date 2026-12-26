import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { cleanName, isRevised, readDate, readNumber, readUnit, readYear } from '../src/lib/clean'
import { eventText } from '../src/lib/events'
import { money } from '../src/lib/format'
import { MAX_RECORDS, parse } from '../src/lib/read'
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
    expect(s.intro).toBe('These are its filings.')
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

describe('cleaning rules', () => {
  it.each([
    ['29 Oct 2019', '2019-10-29'], ['29-Oct-2019', '2019-10-29'], ['October 29, 2019', '2019-10-29'], ['29th October 2019', '2019-10-29'],
    ['2019/10/29', '2019-10-29'], ['2019-10-29T00:00:00', '2019-10-29'], ['2019-10-28T18:30:00.000Z', null], ['29/10/19', null], ['29 Foo 2019', null],
  ])('date %s', (v, iso) => expect(readDate(v).iso).toBe(iso))
  it.each([['FY 2016-17', 2016], ['2016-2017', 2016], ['2016/17', 2016], ['2016 – 17', 2016], ['2016-2117', null], ['FY17', null]])('year %s', (v, y) => expect(readYear(v)).toBe(y))
  it.each([['Lacs', 'lakhs'], ['Rs. in Lakhs', 'lakhs'], ['(₹ in crore)', 'crores'], ['Cr.', 'crores'], ['INR', 'rupees'], ['Rs.', 'rupees'], ['millions', null], ['', null]])('unit %s', (v, u) => expect(readUnit(v)).toBe(u))
  it.each([
    ['18,40,000', 1_840_000], ['1,840,000', 1_840_000], ['₹ 18.4', 18.4], ['Rs. 500/-', 500], ['(3.1)', -3.1], ['-3.1', -3.1], ['−3.1', -3.1], ['Nil', 0],
    ['1,5', null], ['12,34', null], ['(-3)', null], ['1.2.3', null], ['ten', null], ['N/A', null], [true, null], ['5 million', null],
  ])('number %s', (v, n) => expect(readNumber(v)?.n ?? null).toBe(n))
  it.each([
    ['MEERA JOSHI', 'Meera Joshi'], ['  meera   joshi ', 'Meera Joshi'], ['A K RAO', 'A K Rao'], ['Meera McDonald', 'Meera McDonald'], ['मीरा जोशी', 'मीरा जोशी'],
  ])('person %s', (v, n) => expect(cleanName(v)).toBe(n))
  it.each([
    ['TARANGINI PACKAGING PVT. LTD.', 'Tarangini Packaging Private Limited'], ['Tarangini Packaging (P) Ltd', 'Tarangini Packaging Private Limited'],
    ['STATE BANK OF INDIA', 'State Bank of India'], ['HDFC BANK LTD', 'HDFC Bank Limited'], ['ABC TRADERS LLP', 'ABC Traders LLP'], ['Sample Bank', 'Sample Bank'],
  ])('business %s', (v, n) => expect(cleanName(v, true)).toBe(n))
  it.each([['Revised', true], ['revised accounts', true], ['Not revised', false], ['To be revised', false]])('note %s', (v, r) => expect(isRevised(v)).toBe(r))

  // The same company, typed by someone else
  const typedMonth = (iso: string) => `${+iso.slice(8)} ${['', 'Jan', 'Feb', '', '', '', 'June', 'Jul', '', '', 'October', 'Nov', 'Dec'][+iso.slice(5, 7)]} ${iso.slice(0, 4)}`
  const messy = JSON.parse(text) as { company: string; filings: Record<string, unknown>[] }
  const retyped = JSON.stringify({
    Company: 'TARANGINI PACKAGING PVT LTD',
    Filings: messy.filings.map((f) => ({
      ID: ` ${String(f.id)} `,
      Form: String(f.form).toUpperCase(),
      'Filed ': /^\d{4}/.test(String(f.filed)) ? typedMonth(String(f.filed)) : f.filed,
      'Financial Year': f.financial_year ? `FY ${String(f.financial_year)}` : 'N/A',
      ...(f.unit ? { Unit: `Rs. in ${String(f.unit).replace('lakhs', 'Lacs')}` } : {}),
      ...(f.revenue ? { Revenue: Number(f.revenue).toLocaleString('en-IN'), Profit: Number(f.profit) < 0 ? `(${Math.abs(Number(f.profit)).toLocaleString('en-IN')})` : String(f.profit) } : {}),
      ...(f.directors ? { directors: (f.directors as string[]).map((d) => d.toUpperCase()) } : {}),
      ...(f.name ? { name: `Mr. ${String(f.name)}` } : {}),
      ...(f.lender ? { lender: String(f.lender).toUpperCase() } : {}),
      ...(f.amount_inr ? { amountInr: `₹${Number(f.amount_inr).toLocaleString('en-IN')}` } : {}),
      ...(f.raised_inr ? { raised_inr: '45 lakh' } : {}),
      ...(f.capital_inr ? { capital_inr: '1,00,000' } : {}),
      ...(f.shares ? { shares: '15,000' } : {}),
      ...(f.shareholders ? { shareholders: String(f.shareholders) } : {}),
      ...(f.note ? { note: 'REVISED' } : {}),
    })),
  })
  it('tells the same story when the same file is typed differently', () => {
    const other = load(retyped)
    expect(other.company).toBe(story.company)
    expect(other.intro).toBe('This is its journey over the years, from 2016-17 to 2024-25.')
    expect(other.intro).toBe(story.intro)
    expect(other.years.map((y) => [y.fy, y.state, y.figures, y.heading, y.body])).toEqual(story.years.map((y) => [y.fy, y.state, y.figures, y.heading, y.body]))
    expect(other.findings.map((f) => f.text)).toEqual(story.findings.map((f) => f.text))
    expect(other.questions).toEqual(story.questions)
    expect(other.counts).toEqual(story.counts)
    expect(other.issues.map((i) => i.key).filter((k) => k !== 'written')).toEqual(story.issues.map((i) => i.key).filter((k) => k !== 'written'))
    expect(other.issues.some((i) => i.key === 'written')).toBe(true)
  })
  it('changes nothing in the given file', () => {
    expect(story.issues.some((i) => i.key === 'written')).toBe(false)
  })
  it('marks a number it cannot read and does not call it missing', () => {
    const s = company({ id: 'L1', form: 'Loan registered', filed: '2020-01-01', lender: 'Bank', amount_inr: '1,5' })
    expect(s.issues[0]!.key).toBe('bad-number')
    expect(s.questions[0]!.text).toContain('an amount we cannot read')
  })
  it('does not say a loan is absent when its amount cannot be read', () => {
    const s = company(
      { id: 'L1', form: 'Loan registered', filed: '2020-01-01', lender: 'Bank', amount_inr: '1,5' },
      { id: 'L2', form: 'Loan repaid', filed: '2021-01-01', lender: 'Bank', amount_inr: 500000 },
    )
    expect(s.issues.find((i) => i.key.startsWith('loan-'))?.title).toBe('A loan repayment cannot be matched to a loan')
  })
  it.each(['Not revised', 'To be revised', 'Unrevised'])('does not use the later accounts when the note says %s', (note) => {
    const s = company(accounts('2020-21', 10, 1), accounts('2020-21', 12, 2, 'lakhs', { id: 'B', filed: '2021-12-01', note }))
    expect(s.years[0]!.state).toBe('unclear')
    expect(s.years[0]!.figures).toBeNull()
    expect(s.years[0]!.readings.map((r) => r.figures.revenue)).toEqual([1_000_000, 1_200_000])
    expect(s.issues[0]!.did).toContain('Neither is marked as the final one')
  })
  it.each([
    [{}, 'an amount not given'], [{ amount_inr: null }, 'an amount not given'], [{ amount_inr: '' }, 'an amount not given'],
    [{ amount_inr: '1,5' }, 'an amount we cannot read'], [{ amount_inr: 'ten lakh' }, 'an amount we cannot read'], [{ amount_inr: -500 }, 'an amount we cannot read'],
  ])('names the right gap for a loan with %j', (extra, words) => {
    const s = company({ id: 'L1', form: 'Loan registered', filed: '2020-01-01', lender: 'Bank', ...extra })
    expect(eventText(s.filings[0]!)).toBe(`Loan of ${words} from Bank registered.`)
    expect(s.issues.some((i) => i.key === 'bad-number')).toBe(words.includes('cannot'))
  })
  it('does not pick a unit when the number and the filing disagree', () => {
    expect(company(accounts('2020-21', '10 crore' as never, 1)).years[0]!.state).toBe('unclear')
  })
  it('does not pick between two fields with the same name', () => {
    expect(company(accounts('2020-21', 10, 1, 'lakhs', { Revenue: 12 })).years[0]!.state).toBe('unclear')
  })
})

describe('the files in samples', () => {
  const read = (name: string) => parse(readFileSync(`samples/${name}.json`, 'utf8'))
  it.each([
    ['1-clean-growth', 7, 0], ['2-falling-sales', 7, 2], ['3-messy-typing', 6, 2], ['4-many-problems', 5, 10], ['5-no-accounts', 0, 0], ['6-very-long', 45, 0], ['9-other-words', 0, 1],
  ])('%s has %d usable years and %d unclear things', (name, usable, unclear) => {
    const p = read(name)
    if (!p.ok) throw new Error(p.title)
    const s = buildStory(p)
    expect(s.years.filter((y) => y.figures)).toHaveLength(usable)
    expect(s.issues.filter((i) => i.level === 'unclear')).toHaveLength(unclear)
  })
  it.each(['7-cut-off', '8-no-filings'])('%s is explained and not opened', (name) => expect(read(name).ok).toBe(false))
})
