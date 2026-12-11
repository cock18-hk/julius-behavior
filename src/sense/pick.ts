import { AREAS, type AgeBand, type Area, type Item, type Mark } from './copy.ts'

export function areasFor(age: AgeBand): Area[] {
  if (age === 'under2') return ['social', 'speech']
  if (age === 'young') return ['social', 'attention', 'speech']
  return ['social', 'attention', 'speech', 'reading', 'learning']
}

export function itemsFor(area: Area, age: AgeBand): Item[] {
  const row = AREAS[area]
  if (age === 'under2' && row.baby) return row.baby
  return row.items
}

export function points(mark: Mark): number {
  if (mark === 'yes') return 2
  if (mark === 'sometimes') return 1
  return 0
}

export function chooseArea(age: AgeBand, scores: Partial<Record<Area, number>>): { area: Area; tie: boolean; empty: boolean } {
  const offered = areasFor(age)
  let best = 0
  const winners: Area[] = []
  for (const area of offered) {
    const score = scores[area] ?? 0
    if (score > best) {
      best = score
      winners.length = 0
      winners.push(area)
    } else if (score === best && score > 0) {
      winners.push(area)
    }
  }
  if (winners.length === 0) return { area: offered[0], tie: false, empty: true }
  return { area: winners[0], tie: winners.length > 1, empty: false }
}
