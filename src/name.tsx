/** The name of the site. It is written only here. */
export const NAME = 'Paper Trail'

/** Many papers that meet in one line */
export function Mark() {
  return (
    <svg className="mark" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M0 0H22L32 10V32H0Z" fill="var(--fg)" />
      <path d="M16 5c0 9-1 13-9.500 22M16 5v22M16 5c0 9 1 13 9.500 22M16 5c0 9-.5 14-4.800 22M16 5c0 9 .5 14 4.800 22" fill="none" stroke="var(--bg)" strokeWidth="1.500" />
    </svg>
  )
}
