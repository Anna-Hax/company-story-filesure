import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { parse } from '../src/lib/read'
import { buildStory } from '../src/lib/story'
import { planRoad } from '../src/road/plan'
import { shapeRoad, xAt } from '../src/road/shape'

const storyOf = (text: string) => {
  const parsed = parse(text)
  if (!parsed.ok) throw new Error(parsed.title)
  return buildStory(parsed)
}
const story = storyOf(readFileSync('filings.json', 'utf8'))
const plan = planRoad(story, 12)
const stop = (id: string) => plan.stops.find((s) => s.id === id)!

describe('the road', () => {
  it('leaves nothing out', () => {
    const told = new Set(plan.stops.flatMap((s) => [...s.sources, ...s.events.map((f) => f.key), ...s.issues.flatMap((i) => i.filings)]))
    expect(story.filings.filter((f) => !told.has(f.key))).toEqual([])
    const issues = [...plan.stops.flatMap((s) => s.issues), ...plan.general].map((i) => i.key)
    expect(issues.sort()).toEqual(story.issues.map((i) => i.key).sort())
  })
  it('picks each picture from the filings', () => {
    expect(Object.fromEntries(plan.stops.map((s) => [s.id, s.scene.kind]))).toEqual({
      'fy-2016-start': 'opening', 'fy-2016': 'loss', 'fy-2017': 'growth', 'fy-2018': 'hundred', 'fy-2018-shares': 'shares',
      'fy-2019': 'loss', 'fy-2019-loans': 'dates', 'fy-2020': 'board', 'fy-2021': 'revised', 'fy-2022': 'hundred', 'fy-2023': 'readings', 'fy-2024': 'hundred',
    })
  })
  it('draws the filed facts', () => {
    expect(stop('fy-2020').scene).toEqual({ kind: 'board', stayed: ['Meera Joshi'], left: ['Arvind Rao'], joined: ['Farah Khan'] })
    expect(stop('fy-2019').scene).toEqual({ kind: 'loss', sales: 19_830_000, costs: 22_090_000 })
    expect(stop('fy-2019-loans').scene).toMatchObject({ days: 204, unclear: true })
    expect(stop('fy-2021').scene).toEqual({ kind: 'revised', before: 40_290_000, after: 41_290_000 })
  })
  it('compares with the last year it can use', () => {
    expect(stop('fy-2024').figures[0]!.note).toBe('Up 76% from 2022-23')
  })
  it('never counts a missing or unclear year as known road', () => {
    const y = (fy: number) => story.years.find((v) => v.fy === fy)!
    const kinds = (...fys: number[]) => shapeRoad(fys.map((fy, i) => ({ x: 0, y: i * 100, year: y(fy) })), plan.most, 100).stretches.map((s) => s.kind)
    expect(kinds(2020, 2020)).toEqual(['missing', 'missing'])
    expect(kinds(2023, 2023)).toEqual(['unclear', 'unclear'])
    expect(kinds(2018, 2019)).toEqual(['known'])
    expect(kinds(2019, 2020, 2021)).toEqual(['known', 'missing', 'missing', 'known'])
  })
  it('makes the road as wide as sales, profit and loss', () => {
    for (const year of story.years.filter((y) => y.figures)) {
      const { stretches } = shapeRoad([{ x: 0, y: 0, year }, { x: 0, y: 100, year }], plan.most, 1000)
      for (const s of stretches[0]!.steps) {
        expect(s.sales).toBeCloseTo((year.figures!.revenue / plan.most) * 1000, 6)
        expect(s.profit).toBeCloseTo((year.figures!.profit / plan.most) * 1000, 6)
      }
    }
  })
  it('finds the middle of the road', () => expect(xAt([{ x: 0, y: 0 }, { x: 10, y: 10 }], 5)).toBe(5))
  it('works for a company with no accounts', () => {
    const s = storyOf(JSON.stringify({ company: 'Quiet', filings: [{ id: 'Q1', form: 'Incorporation', filed: '2024-05-02', directors: ['A Rao'], capital_inr: 100000 }] }))
    expect(planRoad(s, 12).stops.map((x) => x.scene.kind)).toEqual(['opening'])
  })
})
