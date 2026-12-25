import { cleanText, readDate } from './clean'
import { amountText } from './events'
import { count, dateLabel, fyLabel, list, money, per100, result, rupees2, times } from './format'
import { RUPEES, quote, readFilings, yearOf } from './read'
import type { Figures, Filing, Finding, Issue, Question, Status, Story, Unit, Year } from './types'

/** Sales this many times away from the year beside it are marked as unclear. */
const JUMP = 20
/** Another unit is offered as a reading only if it lands this close to both sides. */
const NEAR = 5

const UNIT_NAMES: Unit[] = ['rupees', 'lakhs', 'crores']
const apart = (a: number, b: number) => Math.max(a, b) / Math.min(a, b)

const asFiled = (f: Filing) => `sales ${quote(f.fields.revenue)}, profit ${quote(f.fields.profit)}, unit ${quote(f.fields.unit)}`
/** 8.91 lakhs, with the number exactly as the file has it */
const filedSales = (f: Filing) => {
  const text = quote(f.fields.revenue)
  return /[a-z]$/i.test(text) ? text : `${text} ${f.unit}`
}
const figuresOf = (f: Filing): Figures | null =>
  f.revenue === null || f.profit === null ? null : { revenue: f.revenue, profit: f.profit }

function sameContent(a: Filing, b: Filing) {
  const plain = (f: Filing) => {
    // Compared after cleaning, so "214.7" and 214.7 are the same. The unit is already inside the money.
    const facts = { revenue: f.revenue, profit: f.profit, filed: f.filed, financial_year: f.fy }
    const entries = Object.entries(f.fields)
      .filter(([k]) => k !== 'unit' || f.revenue === null || f.profit === null)
      .map(([k, v]) => [k, facts[k as keyof typeof facts] ?? f.written[k] ?? (typeof v === 'string' ? cleanText(v) : v)] as const)
    return JSON.stringify(entries.sort(([x], [y]) => x.localeCompare(y)))
  }
  return plain(a) === plain(b)
}

export function buildStory(input: { company: string; note: string; records: unknown[] }): Story {
  const filings = readFilings(input.records)
  const issues: Issue[] = []
  const mark = (list: Filing[], status: Status) => list.forEach((f) => (f.status = status))

  // Same filing listed twice
  const byId = new Map<string, Filing[]>()
  for (const f of filings) byId.set(f.id.toUpperCase(), [...(byId.get(f.id.toUpperCase()) ?? []), f])
  for (const [id, group] of byId) {
    if (group.length < 2) continue
    if (group.every((f) => sameContent(f, group[0]!))) {
      // Keep the copy whose date is written the standard way
      const keep = group.find((f) => !readDate(f.fields.filed).reordered && !f.changes.length) ?? group[0]!
      const extra = group.filter((f) => f !== keep)
      mark(extra, 'duplicate')
      const dates = [...new Set(group.map((f) => quote(f.fields.filed)))]
      issues.push({
        key: `duplicate-${id}`,
        level: 'handled',
        title: `${id} is in the file ${group.length === 2 ? 'twice' : `${group.length} times`}`,
        says:
          dates.length > 1
            ? `The copies match, but the date is written in different ways: ${list(dates)}. These are the same day.`
            : group.some((f) => JSON.stringify(f.raw) !== JSON.stringify(group[0]!.raw))
              ? 'The copies say the same thing, written in different ways.'
              : 'The copies are exactly the same.',
        did: 'We counted it once.',
        filings: group.map((f) => f.key),
      })
    } else {
      mark(group, 'unclear')
      issues.push({
        key: `conflict-${id}`,
        level: 'unclear',
        title: `${id} is used for different filings`,
        says: `The number ${id} appears ${group.length} times with different details.`,
        did: 'We show all of them and do not pick one.',
        filings: group.map((f) => f.key),
      })
    }
  }
  const kept = filings.filter((f) => f.status !== 'duplicate')

  // Things we could not read
  const unknown = kept.filter((f) => f.kind === 'unknown')
  if (unknown.length) {
    mark(unknown, 'unclear')
    issues.push({
      key: 'unknown-form',
      level: 'unclear',
      title: `${count(unknown.length, 'filing')} of a type this page does not know`,
      says: `The form is named ${list([...new Set(unknown.map((f) => `"${f.form}"`))].slice(0, 5))}.`,
      did: 'We show each one as it is and leave it out of the calculations.',
      filings: unknown.map((f) => f.key),
    })
  }
  const badDates = kept.filter((f) => !f.filed)
  if (badDates.length) {
    mark(badDates, 'unclear')
    issues.push({
      key: 'bad-date',
      level: 'unclear',
      title: `${count(badDates.length, 'filing')} with a date we cannot be sure of`,
      says: `The date is written as ${list([...new Set(badDates.map((f) => (cleanText(f.fields.filed) || typeof f.fields.filed === 'object' && f.fields.filed ? `"${quote(f.fields.filed)}"` : 'blank')))].slice(0, 5))}.`,
      did: 'We show it as written and do not guess the day.',
      filings: badDates.map((f) => f.key),
    })
  }
  // Yearly accounts are checked with their year below, so only the other numbers are listed here
  const badNumbers = kept.flatMap((f) => f.unread.filter((k) => /_inr$|^share/.test(k)).map((k) => ({ f, k })))
  if (badNumbers.length) {
    const bad = [...new Set(badNumbers.map(({ f }) => f))]
    mark(bad, 'unclear')
    issues.push({
      key: 'bad-number',
      level: 'unclear',
      title: `${count(bad.length, 'filing')} with a number we cannot read`,
      says: badNumbers.slice(0, 5).map(({ f, k }) => `${f.id} gives "${quote(f.fields[k])}".`).join(' '),
      did: 'We show it as written and leave it out of the calculations.',
      filings: bad.map((f) => f.key),
    })
  }
  const yearly = (f: Filing) => f.kind === 'accounts' || f.kind === 'annualReturn'
  const noYear = kept.filter((f) => yearly(f) && f.fy === null)
  if (noYear.length) {
    mark(noYear, 'unclear')
    issues.push({
      key: 'no-year',
      level: 'unclear',
      title: `${count(noYear.length, 'yearly filing')} without a clear financial year`,
      says: 'The financial year is blank or not readable.',
      did: 'We list the filing but do not place it in a year.',
      filings: noYear.map((f) => f.key),
    })
  }
  const early = kept.filter((f) => yearly(f) && f.fy !== null && f.filed && f.filed < `${f.fy + 1}-04-01`)
  if (early.length) {
    mark(early, 'unclear')
    issues.push({
      key: 'early',
      level: 'unclear',
      title: `${count(early.length, 'yearly filing')} dated before the year had ended`,
      says: early.slice(0, 5).map((f) => `${f.id} covers ${fyLabel(f.fy!)} but is dated ${dateLabel(f.filed)}.`).join(' '),
      did: 'We show the date as filed.',
      filings: early.map((f) => f.key),
    })
  }

  // The range of years this file covers
  const start = kept.find((f) => f.kind === 'incorporation' && f.filed)
  const covered = kept.filter((f) => yearly(f) && f.fy !== null).map((f) => f.fy!)
  const eventYears = kept.filter((f) => !yearly(f) && f.filed).map((f) => yearOf(f.filed!))
  const from = start && covered.length ? Math.min(yearOf(start.filed!), ...covered) : Math.min(...covered)
  const to = Math.max(...covered)
  const span = new Set([...eventYears, ...(covered.length ? Array.from({ length: to - from + 1 }, (_, i) => from + i) : [])])
  const inRange = (fy: number) => covered.length > 0 && fy >= from && fy <= to

  const byDate = (a: Filing, b: Filing) => (a.filed ?? '').localeCompare(b.filed ?? '') || a.key - b.key
  const years: Year[] = [...span].sort((a, b) => a - b).map((fy) => ({
    fy,
    state: 'missing',
    figures: null,
    readings: [],
    accounts: kept.filter((f) => f.kind === 'accounts' && f.fy === fy).sort(byDate),
    annualReturn: kept.filter((f) => f.kind === 'annualReturn' && f.fy === fy).sort(byDate).at(-1) ?? null,
    events: kept.filter((f) => !yearly(f) && f.filed && yearOf(f.filed) === fy).sort(byDate),
    heading: '',
    body: [],
  }))

  // Pick the accounts for each year, but only when the company itself says which one counts
  for (const year of years) {
    if (!year.accounts.length) continue
    const last = year.accounts.at(-1)!
    const older = year.accounts.slice(0, -1)
    const settled = older.length === 0 || (last.revised && older.every((f) => !f.revised && f.filed && last.filed && f.filed < last.filed))
    const label = fyLabel(year.fy)
    if (!settled) {
      mark(year.accounts, 'unclear')
      year.state = 'unclear'
      year.readings = year.accounts.flatMap((f) => (figuresOf(f) ? [{ label: `As filed in ${f.id}`, figures: figuresOf(f)! }] : []))
      issues.push({
        key: `accounts-${year.fy}`,
        level: 'unclear',
        title: `${label} has more than one set of accounts`,
        says: year.accounts.map((f) => `${f.id}: ${asFiled(f)}.`).join(' '),
        did: 'Neither is marked as the final one, so we show each and use none in calculations.',
        filings: year.accounts.map((f) => f.key),
      })
      continue
    }
    const figures = figuresOf(last)
    if (!figures) {
      mark([last], 'unclear')
      year.state = 'unclear'
      issues.push({
        key: `unread-${year.fy}`,
        level: 'unclear',
        title: `${label} accounts cannot be read in full`,
        says: `The filing gives ${asFiled(last)}.`,
        did: 'We show it as filed and leave the year out of calculations.',
        filings: [last.key],
      })
      continue
    }
    year.state = 'ok'
    year.figures = figures
    if (older.length) {
      mark(older, 'replaced')
      const before = figuresOf(older.at(-1)!)
      issues.push({
        key: `revised-${year.fy}`,
        level: 'handled',
        title: `${label} accounts were filed again, marked "Revised"`,
        says: before
          ? `Sales changed from ${money(before.revenue)} to ${money(figures.revenue)}. ${before.profit < 0 ? 'Loss' : 'Profit'} of ${money(before.profit)} became ${result(figures.profit)}.`
          : `The first filing gives ${asFiled(older.at(-1)!)}.`,
        did: 'We used the revised accounts, because the company marked them as revised.',
        filings: year.accounts.map((f) => f.key),
      })
    }
  }

  // Sales that jump away from the years beside them
  const ok = years.filter((y) => y.figures && y.figures.revenue > 0)
  const jumps = ok.slice(1).map((y, i) => {
    const [a, b] = [ok[i]!.figures!.revenue, y.figures!.revenue]
    return apart(a, b) >= JUMP ? Math.sign(b - a) : 0
  })
  for (let i = 0; i < jumps.length; i++) {
    const jump = jumps[i]!
    if (!jump) continue
    const odd = ok[i + 1]!
    const next = ok[i + 2]
    if (next && jumps[i + 1] === -jump) {
      // One year stands apart from both sides
      const filed = odd.figures!
      const f = odd.accounts.at(-1)!
      const prevSales = ok[i]!.figures!.revenue
      const nextSales = next.figures!.revenue
      const other = UNIT_NAMES.filter((u) => u !== f.unit)
        .map((u) => ({ unit: u, by: RUPEES[u] / RUPEES[f.unit!] }))
        .find(({ by }) => apart(filed.revenue * by, prevSales) <= NEAR && apart(filed.revenue * by, nextSales) <= NEAR)
      odd.state = 'unclear'
      odd.figures = null
      odd.readings = [{ label: `In ${f.unit}, as filed`, figures: filed }]
      if (other) {
        odd.readings.push({
          label: `If the unit were ${other.unit}`,
          figures: { revenue: Math.round(filed.revenue * other.by), profit: Math.round(filed.profit * other.by) },
        })
      }
      mark([f], 'unclear')
      issues.push({
        key: `unit-${odd.fy}`,
        level: 'unclear',
        title: other ? `${fyLabel(odd.fy)} accounts: ${f.unit} or ${other.unit}?` : `${fyLabel(odd.fy)} sales are far from the years beside it`,
        says: `Sales are filed as ${filedSales(f)}. The accounts before it show ${money(prevSales)} and the accounts after it show ${money(nextSales)}.`,
        did: other
          ? 'The file does not settle which unit is right. We show both readings and use neither in calculations.'
          : 'We show it as filed and leave the year out of calculations.',
        filings: [f.key],
      })
      i++
    } else {
      const pair = [ok[i]!, odd]
      issues.push({
        key: `jump-${odd.fy}`,
        level: 'unclear',
        title: `Sales change by ${times(apart(pair[0]!.figures!.revenue, odd.figures!.revenue))} between ${fyLabel(pair[0]!.fy)} and ${fyLabel(odd.fy)}`,
        says: `Sales go from ${money(pair[0]!.figures!.revenue)} to ${money(odd.figures!.revenue)}. A change this large can be real, or one of the units can be wrong.`,
        did: 'We show both years as filed.',
        filings: pair.map((y) => y.accounts.at(-1)!.key),
      })
    }
  }

  // Loans
  const loanText = (f: Filing) => `${amountText(f)} from ${f.lender || 'a lender not named'}`
  const taken = kept.filter((f) => f.kind === 'loanTaken')
  const open = new Set(taken)
  const questions: Question[] = []
  for (const repaid of kept.filter((f) => f.kind === 'loanRepaid').sort(byDate)) {
    const same = [...open].filter((t) => t.lender === repaid.lender && t.amount === repaid.amount && t.amount !== null)
    const before = same.find((t) => t.filed && repaid.filed && t.filed <= repaid.filed)
    if (before) {
      open.delete(before)
      continue
    }
    const after = same.find((t) => t.filed && repaid.filed)
    if (after) open.delete(after)
    // Same lender, but one of the amounts is missing, so nobody can say if they belong together
    const vague = after ? undefined : [...open].find((t) => t.lender === repaid.lender && (t.amount === null || repaid.amount === null))
    mark([repaid], 'unclear')
    const days = after ? Math.round((Date.parse(after.filed!) - Date.parse(repaid.filed!)) / 864e5) : 0
    issues.push({
      key: `loan-${repaid.key}`,
      level: 'unclear',
      title: after ? 'A loan is marked repaid before it was registered' : vague ? 'A loan repayment cannot be matched to a loan' : 'A loan is marked repaid but never registered',
      says: after
        ? `Repayment of ${loanText(repaid)} is dated ${dateLabel(repaid.filed)}. A loan with the same lender and amount is dated ${dateLabel(after.filed)}, ${count(days, 'day')} later.`
        : vague
          ? `Repayment of ${loanText(repaid)} is dated ${dateLabel(repaid.filed)}. The file also has a loan of ${loanText(vague)}. We cannot tell if they are the same loan.`
          : `Repayment of ${loanText(repaid)} is in the file. No matching loan is.`,
      did: 'We show the dates as filed. The file does not explain them, so we do not say if the loan is open or closed.',
      filings: [repaid, after ?? vague].flatMap((f) => (f ? [f.key] : [])),
    })
    questions.push({
      text: `What is the current status of the ${repaid.lender || 'unnamed'} loan${repaid.amount === null ? '' : ` of ${money(repaid.amount)}`}?`,
      because: after ? 'The repayment is dated before the loan.' : vague ? 'The repayment and the loan cannot be matched.' : 'The file has a repayment but no loan.',
    })
  }
  for (const loan of [...open].slice(0, 5)) {
    questions.push({ text: `What is still owed on the loan of ${loanText(loan)}?`, because: 'The file has no repayment for it.' })
  }

  // Filings that should be there every year
  const expected = years.filter((y) => inRange(y.fy))
  const noAccounts = expected.filter((y) => !y.accounts.length)
  const noReturn = expected.filter((y) => !y.annualReturn)
  const names = (ys: Year[]) => (ys.length > 8 ? `${ys.length} years between ${fyLabel(ys[0]!.fy)} and ${fyLabel(ys.at(-1)!.fy)}` : list(ys.map((y) => fyLabel(y.fy))))
  if (noAccounts.length) {
    issues.push({
      key: 'no-accounts',
      level: 'unclear',
      title: `No accounts for ${names(noAccounts)}`,
      says: 'The file has no sales or profit for this period.',
      did: 'We left an empty space on the chart. We do not know if the accounts were never filed or are only missing from this file.',
      filings: [],
    })
    questions.push({ text: `What were sales and profit in ${names(noAccounts)}?`, because: 'The file has no accounts for this period.' })
  }
  if (noReturn.length) {
    issues.push({
      key: 'no-return',
      level: 'unclear',
      title: `No annual return for ${names(noReturn)}`,
      says: 'The annual return is the filing that gives the number of shareholders.',
      did: 'We show shareholder numbers only for the years that have a return.',
      filings: [],
    })
  }
  for (const y of years) {
    if (y.readings.length === 2 && y.accounts.length === 1) {
      questions.unshift({
        text: `Are the ${fyLabel(y.fy)} accounts in ${y.accounts[0]!.unit} or ${y.readings[1]!.label.split(' ').at(-1)}?`,
        because: `Sales are filed as ${filedSales(y.accounts[0]!)}, far from the years beside it.`,
      })
    }
  }

  // Directors, followed in date order
  const board = new Set<string>(start?.directors ?? [])
  for (const f of kept.filter((f) => f.filed && (f.kind === 'directorLeft' || f.kind === 'directorJoined')).sort(byDate)) {
    const joined = f.kind === 'directorJoined'
    if (start?.directors.length && board.has(f.name) === joined) {
      mark([f], 'unclear')
      issues.push({
        key: `director-${f.key}`,
        level: 'unclear',
        title: joined ? `${f.name || 'A director'} joins but is already on the board` : `${f.name || 'A director'} leaves but was never listed as a director`,
        says: `${f.id} is dated ${dateLabel(f.filed)}.`,
        did: 'We show the filing as it is.',
        filings: [f.key],
      })
    }
    if (joined) board.add(f.name)
    else board.delete(f.name)
  }

  // Housekeeping
  const units = new Set(kept.filter((f) => f.kind === 'accounts' && f.unit).map((f) => f.unit!))
  if (units.size > 1) {
    issues.push({
      key: 'units',
      level: 'handled',
      title: `Accounts are written in ${list(UNIT_NAMES.filter((u) => units.has(u)))}`,
      says: 'The unit changes from one filing to the next.',
      did: 'We converted all of them before comparing years. The value of each figure is the same as filed.',
      filings: [],
    })
  }
  const rewritten = kept.filter((f) => f.changes.length)
  if (rewritten.length) {
    const all = rewritten.flatMap((f) => f.changes)
    issues.push({
      key: 'written',
      level: 'handled',
      title: `${count(all.length, 'value')} ${all.length === 1 ? 'is' : 'are'} written in another way in the file`,
      says: `${all.slice(0, 3).map((c) => `"${c.from}" is shown as ${c.to}.`).join(' ')}${all.length > 3 ? ` And ${all.length - 3} more.` : ''}`,
      did: 'The meaning is the same. Open a filing to see both.',
      filings: rewritten.map((f) => f.key),
    })
  }
  const dated = filings.filter((f) => f.filed)
  if (dated.some((f, i) => i > 0 && f.filed! < dated[i - 1]!.filed!)) {
    issues.push({
      key: 'order',
      level: 'handled',
      title: 'Filings are not listed in date order',
      says: 'Some filings appear after others with a later date.',
      did: 'We sorted them by the date filed.',
      filings: [],
    })
  }

  const usable = years.filter((y) => y.figures)
  writeYears(years, usable, start ?? null)
  const latest = usable.at(-1) ?? null
  const { findings, asks } = findFacts(years, usable, kept)

  const counts: Record<Status, number> = { used: 0, duplicate: 0, replaced: 0, unclear: 0 }
  for (const f of filings) counts[f.status]++

  return {
    company: input.company,
    note: input.note,
    filings,
    years,
    undated: kept.filter((f) => !f.filed || (yearly(f) && f.fy === null)),
    issues: issues.sort((a, b) => Number(b.level === 'unclear') - Number(a.level === 'unclear')),
    ...writeHeadline(years, usable, kept),
    latest,
    findings,
    questions: [...questions, ...asks],
    counts,
    yearlyExpected: expected.length * 2,
    yearlyMissing: noAccounts.length + noReturn.length,
  }
}

/** The sign of a profit is the same in every unit, so unclear units still count here. */
function signOf(year: Year): number | null {
  if (year.figures) return Math.sign(year.figures.profit)
  const signs = new Set(year.readings.map((r) => Math.sign(r.figures.profit)))
  return signs.size === 1 ? [...signs][0]! : null
}

function writeHeadline(years: Year[], usable: Year[], kept: Filing[]) {
  const [first, last] = [usable[0], usable.at(-1)]
  if (!first || !last) {
    const dates = kept.filter((f) => f.filed).map((f) => f.filed!).sort()
    return {
      headline: 'This file has no accounts we can use, so there are no sales or profit to show.',
      summary: dates.length === kept.length ? `It has ${count(kept.length, 'filing')}, dated ${dates[0] === dates.at(-1) ? dateLabel(dates[0]!) : `${dateLabel(dates[0]!)} to ${dateLabel(dates.at(-1)!)}`}.` : `It has ${count(kept.length, 'filing')}.`,
    }
  }
  if (first === last) {
    return {
      headline: `Sales were ${money(first.figures!.revenue)} in ${fyLabel(first.fy)}, with ${result(first.figures!.profit)}.`,
      summary: 'Only one year of accounts can be used, so there is nothing to compare it with.',
    }
  }
  const signed = years.filter((y) => signOf(y) !== null)
  const losses = signed.filter((y) => signOf(y)! < 0)
  const gains = signed.filter((y) => signOf(y)! > 0).length
  const lossNames = losses.length > 4 ? `${losses.length} years` : list(losses.map((y) => fyLabel(y.fy)))
  const summary = !losses.length
    ? `Its accounts show no loss in any of the ${signed.length} years on file.`
    : `Its accounts show a loss in ${lossNames}${gains ? `, and a profit in ${losses.length > 4 ? '' : 'the other '}${count(gains, 'year')}` : ''}.`
  return {
    headline: `Sales went from ${money(first.figures!.revenue)} in ${fyLabel(first.fy)} to ${money(last.figures!.revenue)} in ${fyLabel(last.fy)}.`,
    summary,
  }
}

const costs = (f: Figures) => f.revenue - f.profit
const moved = (n: number, up = 'rose', down = 'fell') => (n === 0 ? 'did not change' : `${n > 0 ? up : down} ${money(n)}`)

function writeYears(years: Year[], usable: Year[], start: Filing | null) {
  for (const year of years) {
    const f = year.figures
    if (!f) {
      if (year.state === 'missing') {
        year.heading = 'No accounts in this file'
        continue
      }
      const filed = year.accounts.at(-1)!
      year.heading = year.accounts.length > 1 ? 'Two or more sets of accounts, none marked final' : year.readings.length ? `Sales filed as ${filedSales(filed)}` : 'Accounts cannot be read in full'
      year.body.push(
        year.readings.length > 1 && year.accounts.length === 1
          ? 'The file does not settle which unit is right, so both readings are shown and this year is left out of our calculations.'
          : 'This year is left out of our calculations.',
      )
      continue
    }
    const prev = usable[usable.indexOf(year) - 1]
    const kept = per100(f)
    const keptText = kept === null ? '' : kept < 0 ? `It lost ${rupees2(kept)} on every ₹100 of sales.` : `It kept ${rupees2(kept)} of every ₹100 of sales.`
    if (!prev) {
      year.heading = `First accounts show sales of ${money(f.revenue)} and ${result(f.profit)}`
      if (start?.filed && yearOf(start.filed) === year.fy) year.body.push('The company was registered part way through this year.')
      if (keptText) year.body.push(keptText)
      continue
    }
    const p = prev.figures!
    const gap = year.fy - prev.fy
    const since = gap === 1 ? '' : ` from ${fyLabel(prev.fy)}`
    const ratio = p.revenue > 0 ? f.revenue / p.revenue : null
    const change =
      ratio === null || f.revenue === p.revenue
        ? `Sales of ${money(f.revenue)}`
        : ratio >= 3
          ? `Sales were ${times(ratio)} ${gap === 1 ? 'the year before' : `those of ${fyLabel(prev.fy)}`}, at ${money(f.revenue)}`
          : `Sales ${ratio > 1 ? 'up' : 'down'} ${Math.abs((ratio - 1) * 100).toFixed(0)}% to ${money(f.revenue)}${since}`
    year.heading = `${change}, with ${result(f.profit)}`
    year.body.push(`Compared with ${gap === 1 ? 'the year before' : `${fyLabel(prev.fy)}, the last year we can use`}, sales ${moved(f.revenue - p.revenue)} and costs ${moved(costs(f) - costs(p))}.`)
    if (keptText) year.body.push(keptText)
    if (f.profit < 0) year.body.push('The file does not give a reason for the loss.')
  }
}

function findFacts(years: Year[], usable: Year[], kept: Filing[]) {
  const findings: Finding[] = []
  const asks: Question[] = []
  const keys = (...ys: Year[]) => ys.map((y) => y.accounts.at(-1)!.key)
  const last = usable.at(-1)

  if (last) {
    const base = usable.filter((y) => last.fy - y.fy >= 2).at(-1)
    if (base) {
      const n = last.fy - base.fy
      const [a, b] = [base.figures!, last.figures!]
      const [sales, profit] = [(b.revenue - a.revenue) / n, (b.profit - a.profit) / n]
      findings.push({
        key: 'pace',
        text: `From ${fyLabel(base.fy)} to ${fyLabel(last.fy)}, sales ${moved(sales, 'rose', 'fell')} a year on average, and profit ${moved(profit, 'rose', 'fell')} a year.`,
        working: `Sales: (${money(b.revenue)} less ${money(a.revenue)}) over ${n} years. Profit: ${result(a.profit)} to ${result(b.profit)}, over ${n} years.`,
        filings: keys(base, last),
      })
    }
    const now = per100(last.figures!)
    const best = usable.slice(0, -1).filter((y) => per100(y.figures!) !== null).sort((x, y) => per100(y.figures!)! - per100(x.figures!)!)[0]
    if (now !== null && best && per100(best.figures!)! > 0) {
      findings.push({
        key: 'margin',
        text: `In ${fyLabel(best.fy)} it kept ${rupees2(per100(best.figures!)!)} of every ₹100 of sales. In ${fyLabel(last.fy)} it ${now < 0 ? 'lost' : 'kept'} ${rupees2(now)}, on sales ${times(last.figures!.revenue / best.figures!.revenue)} as large.`,
        working: `Profit divided by sales, times 100. ${fyLabel(best.fy)} is the highest of the earlier years we can use.`,
        filings: keys(best, last),
      })
    }
    const c = costs(last.figures!)
    if (last.figures!.profit > 0 && c > 0) {
      findings.push({
        key: 'cushion',
        text: `In ${fyLabel(last.fy)}, profit was equal to ${((last.figures!.profit / c) * 100).toFixed(0)}% of costs.`,
        working: `Costs are sales less profit: ${money(last.figures!.revenue)} less ${money(last.figures!.profit)} is ${money(c)}. If costs rose by that share and sales stayed the same, profit would be zero.`,
        filings: keys(last),
      })
    }
  }

  for (const year of usable.filter((y) => y.figures!.profit < 0).slice(-2)) {
    const prev = usable[usable.indexOf(year) - 1]
    if (!prev || year.fy - prev.fy !== 1 || prev.figures!.profit < 0) continue
    const [a, b] = [prev.figures!, year.figures!]
    findings.push({
      key: `loss-${year.fy}`,
      text: `In ${fyLabel(year.fy)}, sales ${moved(b.revenue - a.revenue)} and costs ${moved(costs(b) - costs(a))}. ${result(a.profit).replace(/^a (.)|^n/, (s, c?: string) => (c ?? s).toUpperCase())} became ${result(b.profit)}.`,
      working: `Costs are sales less profit. ${fyLabel(prev.fy)}: ${money(costs(a))}. ${fyLabel(year.fy)}: ${money(costs(b))}.`,
      filings: keys(prev, year),
    })
    asks.push({ text: `Why did costs change in ${fyLabel(year.fy)}?`, because: `Costs ${moved(costs(b) - costs(a))}. The file gives no reason.` })
  }

  const issued = kept.filter((f) => f.kind === 'shares' && f.shares && f.amount)
  if (issued.length) {
    const [shares, amount] = [issued.reduce((n, f) => n + f.shares!, 0), issued.reduce((n, f) => n + f.amount!, 0)]
    findings.push({
      key: 'shares',
      text: `It raised ${money(amount)} by issuing ${count(shares, 'new share')}${issued.length === 1 ? `, ${rupees2(amount / shares)} each` : ` in ${issued.length} rounds`}. The file does not say who bought them.`,
      working: `${money(amount)} divided by ${count(shares, 'share')}.`,
      filings: issued.map((f) => f.key),
    })
  }

  const held = years.filter((y) => y.annualReturn?.shareholders != null)
  const [h1, h2] = [held[0], held.at(-1)]
  if (h1 && h2 && h1.annualReturn!.shareholders !== h2.annualReturn!.shareholders) {
    const before = held.filter((y) => y.annualReturn!.shareholders !== h2.annualReturn!.shareholders).at(-1)!
    findings.push({
      key: 'holders',
      text: `It had ${count(before.annualReturn!.shareholders!, 'shareholder')} in ${fyLabel(before.fy)} and ${h2.annualReturn!.shareholders!.toLocaleString('en-IN')} in ${fyLabel(h2.fy)}.${h2.fy - before.fy > 1 ? ' The years between have no annual return in this file.' : ''}`,
      working: 'Taken from the annual returns.',
      filings: [before.annualReturn!.key, h2.annualReturn!.key],
    })
    asks.push({ text: 'Who are the shareholders today, and how much does each one own?', because: 'The file gives the number of shareholders but not their names or shares.' })
  }
  return { findings, asks }
}
