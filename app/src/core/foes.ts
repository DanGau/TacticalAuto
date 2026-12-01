// Whom a card hits: the target condition its text opens with, and the alien it picks among those in range.
import type { Tile, Unit } from './battle'
import { distance } from './grid'

interface Rule {
  /** The tag its card opens with. */
  tag: string
  /** Which aliens qualify; all without one. */
  only?: (foe: Unit) => boolean
  /** The least is hit. `caught` is how many other aliens the card would reach. */
  rank?: (foe: Unit, hero: Tile, caught: number) => number
}

const rules = {
  nearest: { tag: 'Nearest' },
  farthest: { tag: 'Farthest', rank: (foe, hero) => -distance(hero, foe) },
  weakest: { tag: 'Lowest HP', rank: (foe) => foe.hp },
  strongest: { tag: 'Highest HP', rank: (foe) => -foe.hp },
  crowded: { tag: 'Most Adjacent', rank: (_foe, _hero, caught) => -caught },
  marked: { tag: 'Marked', only: (foe) => foe.mark > 0 },
  burning: { tag: 'Burning', only: (foe) => foe.burn > 0 },
  any: { tag: 'Any' },
} satisfies Record<string, Rule>

export type Foe = keyof typeof rules
export const FOES: Record<Foe, Rule> = rules

/** The alien `foe` picks of those `valid`, the nearest of equals, then the lowest id; every one for "any", where the player picks. */
export function pickFoes(foe: Foe, valid: Unit[], hero: Tile, caught: (foe: Unit) => number): Unit[] {
  const { only = () => true, rank = () => 0 } = FOES[foe]
  if (foe === 'any') return valid
  const score = (u: Unit) => [rank(u, hero, caught(u)), distance(hero, u), u.id]
  return valid
    .filter(only)
    .sort((a, b) => score(a).map((n, i) => n - score(b)[i]).find((d) => d !== 0) ?? 0)
    .slice(0, 1)
}
