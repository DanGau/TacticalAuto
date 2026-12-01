// Hero classes: how each moves and where it stands, and its rule. Its cards are in cards.ts; combat applies the rules.
import type { Stance, Stats } from './battle'
import type { Flow } from './quantities'

/** Damage Vanguard's hits do more once a card has moved the hero this turn. */
export const VANGUARD_DAMAGE = 2
/** The most Armor Powerhouse's Block becomes. */
export const POWERHOUSE_ARMOR = 10
/** Mark Deadeye's first hit each turn applies. */
export const DEADEYE_MARK = 1
/** Block Beacon gains per tile of Retreat, and health it heals on a kill. */
export const BEACON_BLOCK = 1
export const BEACON_HEAL = 2
/** Damage a Turret deals at the end of the hero's turn, and the most Turrets on the board. */
export const TURRET_DAMAGE = 2
export const TURRET_MAX = 8
/** Burn Pyro applies on hit, and the most an on-hit rider applies with one card. */
export const PYRO_BURN = 1
export const RIDER_CAP = 3
/** Knockback more Cryo drives a Chilled alien. */
export const CRYO_KNOCK = 1
/** What Phantom's hits from behind on a Marked alien multiply the card's damage by. */
export const PHANTOM_FACTOR = 2
/** The most damage more Phantom's rule adds to a hit. */
export const PHANTOM_CAP = 10

/** A hero's calling: its movement, a way of positioning, and a rule always on. */
export interface SoldierClass extends Flow {
  name: string
  /** Added to the hero's stats. */
  stats: Partial<Stats>
  stance: Stance
  rule: string
}

const classes = {
  assault: {
    name: 'Vanguard',
    stats: { move: 1, strength: 1, jump: 2 },
    stance: 'rush',
    rule: `[Moved] by a card this turn: hits deal ${VANGUARD_DAMAGE} more damage.`,
  },
  heavy: {
    name: 'Powerhouse',
    stats: { move: -1, strength: 3 },
    stance: 'anchor',
    rule: `End of turn, not [Moved] by a card: [Block] becomes [Armor], to at most ${POWERHOUSE_ARMOR}.`,
    makes: ['armor'],
  },
  sniper: {
    name: 'Deadeye',
    stats: { move: -1, strength: -1 },
    stance: 'standoff',
    rule: `First hit each turn: [Mark] ${DEADEYE_MARK}. Unspent [Aim] is kept.`,
    makes: ['mark'],
  },
  support: {
    name: 'Beacon',
    stats: { move: 1, jump: 1 },
    stance: 'balanced',
    rule: `Per tile of [Retreat], gain ${BEACON_BLOCK} [Block]. On [Kill], heal ${BEACON_HEAL}.`,
    reads: ['kill'],
  },
  engineer: {
    name: 'Gadgeteer',
    stats: {},
    stance: 'anchor',
    rule: 'Each tile an [Area] attack hits gets a [Turret].',
  },
  pyro: {
    name: 'Pyro',
    stats: { strength: 1, jump: 1 },
    stance: 'rush',
    rule: `[On Hit], apply ${PYRO_BURN} [Burn]. At most ${RIDER_CAP} a card.`,
    makes: ['burn'],
  },
  cryo: {
    name: 'Cryo',
    stats: {},
    stance: 'standoff',
    rule: `[Chilled] aliens take [Knockback] ${CRYO_KNOCK} more. [Impact] on [Water] with [Chill]: [Freeze].`,
    reads: ['chill', 'moved'],
  },
  phantom: {
    name: 'Phantom',
    stats: { move: 1, jump: 3 },
    stance: 'rush',
    rule: `Hits from [Behind] on a [Marked] alien deal the card's damage ×${PHANTOM_FACTOR}, at most ${PHANTOM_CAP} more.`,
    reads: ['mark'],
  },
} satisfies Record<string, SoldierClass>

export type ClassId = keyof typeof classes

export const CLASSES: Record<ClassId, SoldierClass> = classes
