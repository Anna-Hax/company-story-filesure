/** Keeps a financial year such as 2016-17 on one line */
export function Text({ children }: { children: string }) {
  return children.split(/(\d{4}-\d{2}(?!\d))/).map((part, i) => (i % 2 ? <span key={i} className="nowrap">{part}</span> : part))
}
