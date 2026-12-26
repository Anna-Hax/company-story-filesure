import type { Story } from '../lib/types'
import { Mark } from '../name'
import { clamp, Hatch, HatchDefs, move } from '../road/iso'
import { Picture } from '../road/Scenes'
import { useClock, useFrame } from './time'

const LENGTH = 5000
const SINK = 650

/** Between the choice and the story: the company's own building goes up, takes in its filings and goes back down. */
export function BuildUp({ story, onEnd }: { story: Story; onEnd: () => void }) {
  const ms = useClock(LENGTH, onEnd)
  const { W, H } = useFrame()
  // The drawing plays forwards, holds, then plays back down
  const p = ms < LENGTH - SINK ? clamp(ms / 1700) : clamp((LENGTH - ms) / SINK)
  const papers = Math.min(story.filings.length, 22)
  const side = Math.min(W * 0.96, H * 0.74)
  return (
    <section className="film dark" aria-label={`Opening the story of ${story.company}`}>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        <HatchDefs id="up" />
        <Hatch value="up">
          {Array.from({ length: papers }, (_, i) => {
            // One paper for each filing, up to 22, going into the building
            const u = clamp((ms - 1000 - i * (2300 / papers)) / 900)
            if (u <= 0 || u >= 1) return null
            const e = u * u * (3 - 2 * u)
            const x = -40 + (W / 2 + 40) * e
            const y = H * 0.44 + (((i * 7) % 11) / 10 - 0.5) * H * 0.6 * (1 - e)
            return (
              <g key={i} transform={`translate(${x} ${y}) rotate(${(1 - e) * (((i * 5) % 9) - 4) * 5}) scale(${1.3 - 0.8 * e})`} stroke="var(--fg)" strokeWidth={1.25}>
                <path d="M-20 -26H10L20 -16V26H-20Z" fill="var(--bg)" />
                <path d="M10 -26V-16H20M-12 -8H12M-12 1H12M-12 10H4" fill="none" />
              </g>
            )
          })}
        </Hatch>
        <svg x={(W - side) / 2} y={H * 0.44 - side * 0.5} width={side} height={side} overflow="visible">
          <Picture scene={{ kind: 'opening', company: story.company, people: [] }} p={move(p, 0, 0.9) * 0.35 + p * 0.65} />
        </svg>
      </svg>
      <p className="caption company" aria-hidden="true"><Mark /><span>{story.company}</span></p>
      <button className="quiet skip" onClick={onEnd}>Skip</button>
    </section>
  )
}
