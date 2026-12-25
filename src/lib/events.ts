import { count, list, money, rupees2 } from './format'
import type { Filing } from './types'

/** Blank and not readable are different gaps, so they are named differently */
export const amountText = (f: Filing) =>
  f.amount !== null ? money(f.amount) : f.unread.some((k) => k.endsWith('_inr')) ? 'an amount we cannot read' : 'an amount not given'

/** One plain sentence for a filing that is not yearly accounts */
export function eventText(f: Filing): string {
  const amount = amountText(f)
  const who = f.name || 'A person not named'
  switch (f.kind) {
    case 'incorporation':
      return `Company registered with ${amount} of capital.${f.directors.length ? ` Directors: ${list(f.directors)}.` : ''}`
    case 'shares':
      return f.shares && f.amount !== null
        ? `${count(f.shares, 'new share')} issued for ${amount}, ${rupees2(f.amount / f.shares)} each.`
        : `New shares issued for ${amount}.`
    case 'loanTaken':
      return `Loan of ${amount} from ${f.lender || 'a lender not named'} registered.`
    case 'loanRepaid':
      return `Loan of ${amount} from ${f.lender || 'a lender not named'} marked repaid.`
    case 'directorLeft':
      return `${who} left as a director.`
    case 'directorJoined':
      return `${who} joined as a director.`
    default:
      return `${f.form}. This page does not know this type of filing.`
  }
}
