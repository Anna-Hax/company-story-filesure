// Made once, because building a formatter for every number is slow in long files
const formats = [0, 1, 2].map((places) => new Intl.NumberFormat('en-IN', { maximumFractionDigits: places }))
const trim = (n: number, places: 0 | 1 | 2) => formats[places]!.format(n)

/** 15,000 and 1,84,000 */
export const whole = (n: number) => trim(n, 0)

/**
 * ₹18.4 lakh, ₹11.25 crore. Full rupees below one lakh, and never more than two decimals. The sign is dropped, so callers must say "loss".
 * The space does not break, so a number never sits on a different line from its unit.
 */
export function money(rupees: number): string {
  const n = Math.abs(rupees)
  if (Math.round(n / 1e3) / 100 >= 100) return `₹${trim(n / 1e7, 2)}\u00a0crore`
  if (Math.round(n) >= 1e5) return `₹${trim(n / 1e5, 2)}\u00a0lakh`
  return `₹${trim(n, 0)}`
}

/** Short form for chart labels, with a minus sign for losses */
export const moneyShort = (rupees: number) =>
  (rupees < 0 ? '−' : '') + money(rupees).replace('crore', 'cr').replace('lakh', 'L')

export const result = (profit: number) =>
  profit === 0 ? 'no profit or loss' : profit < 0 ? `a loss of ${money(profit)}` : `a profit of ${money(profit)}`

export const fyLabel = (fy: number) => `${fy}-${String((fy + 1) % 100).padStart(2, '0')}`

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function dateLabel(iso: string | null): string {
  if (!iso) return 'Date not readable'
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[(m ?? 1) - 1]} ${y}`
}

export const count = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`

export const list = (items: string[]) =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`

/** Rupees kept from every 100 of sales, or null when there are no sales */
export const per100 = (f: { revenue: number; profit: number }) =>
  f.revenue > 0 ? (f.profit / f.revenue) * 100 : null

/** 5.2 times, 12 times */
export const times = (n: number) => `${trim(n, n < 10 ? 1 : 0)} times`

export const rupees2 = (n: number) => `₹${Math.abs(n).toFixed(2).replace(/\.00$/, '')}`
