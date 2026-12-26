import { useEffect, useRef, useState } from 'react'
import { move } from '../road/iso'

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Milliseconds since the start. It stops at the end, and waits while the tab is hidden. */
export function useClock(length: number, onEnd?: () => void) {
  const [ms, setMs] = useState(0)
  const end = useRef(onEnd)
  end.current = onEnd
  useEffect(() => {
    let [frame, last, sum] = [0, 0, 0]
    const step = (now: number) => {
      sum += last ? Math.min(100, now - last) : 0
      last = now
      setMs(Math.min(sum, length))
      if (sum < length) frame = requestAnimationFrame(step)
      else end.current?.()
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [length])
  return ms
}

/** Parts come up one after the other, hold, then all sink at the end */
export const rise = (ms: number, length: number, gap = 48, sink = 260) => {
  const left = Math.min(1, Math.max(0, (length - ms) / sink))
  return (i: number) => move(ms, 60 + i * gap, 640 + i * gap) * (left < 1 ? left * left : 1)
}

/** The drawing area, in units that keep line weights the same on phone and laptop */
export function useFrame() {
  const read = () => {
    const [w, h] = [innerWidth, innerHeight]
    return w > h ? { W: (900 * w) / h, H: 900, tall: false } : { W: 520, H: (520 * h) / w, tall: true }
  }
  const [size, setSize] = useState(read)
  useEffect(() => {
    const change = () => setSize(read())
    addEventListener('resize', change)
    return () => removeEventListener('resize', change)
  }, [])
  return size
}
