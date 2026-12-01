// The glossary: every keyword game text may name, each with one fixed meaning, and its markup. See docs/text-style.md.
import { CANCELS, QUANTITIES } from './quantities'
import { ACID_DAMAGE, BURN_STACKS, CHILL_SLIDE, CLOAK_DAMAGE, CLOAK_TURNS, MIGHT_MAX, NUMB_SOAK, SUPPRESS_DAMAGE, WEAK_SHARE } from './battle'
import { WEAKEN_TURNS } from './stacks'
import { TURRET_DAMAGE, TURRET_MAX } from './classes'
import { EDGE_DAMAGE, FALL_DAMAGE } from './knockback'
import { FIRE_TURNS } from './fighters'
import { HIGH_CAP, HIGH_DAMAGE, MIRE_COST } from './grid'
import { AIM_MAX } from './turn'

export interface Keyword {
  icon?: string
  text: string
  /** The other words text names it with. */
  forms?: readonly string[]
}

/** Every keyword that is no quantity or cancellation. */
const TERMS: Record<string, Keyword> = {
  // What befalls a unit.
  Freeze: { text: 'Skips its next action, then loses its [Chill]. Bosses are immune.', forms: ['Frozen', 'Freezes'] },
  Root: { text: 'Cannot move next turn, not even by a card.', forms: ['Rooted', 'Roots'] },
  Stun: { text: 'Skips its next action. Bosses are immune.', forms: ['Stunned'] },
  Numb: { text: `Until its next turn, takes no [Burn], [Chill] or [Mark], and ${NUMB_SOAK} less damage per hit.` },
  Weak: { text: `Deals ${100 * WEAK_SHARE}% less damage, at least ${SUPPRESS_DAMAGE} less, for ${WEAKEN_TURNS} turns.` },
  Panic: { text: 'You gain no [Energy] next turn.' },
  Surprise: { text: 'Skips the first turn.' },
  Cloak: { text: `Cannot be seen or targeted for ${CLOAK_TURNS} turns. Your next hit deals ${CLOAK_DAMAGE} more damage, ignores [Armor] and ends Cloak.`, forms: ['Cloaked'] },
  Might: { icon: '⚔️', text: `Each hit deals 1 more damage per Might this battle. Max ${MIGHT_MAX}.` },
  Block: { icon: '🛡️', text: 'Absorbs damage until your next turn.' },
  'Temp HP': { text: 'Lost before [Armor] and HP. Gone after the battle.' },
  Aim: { text: `Your next attack's first hit deals N more damage. Max ${AIM_MAX}. Lost at end of turn.` },
  Thorns: { text: '[When Hit], deal N damage to the attacker.' },
  // Moving and being moved.
  Move: { text: 'Step up to N tiles: toward the target, else to the tile with the most aliens in reach.', forms: ['Moved'] },
  Retreat: { text: 'Step up to N tiles away from the aliens, to where their [Intents] deal you least.' },
  Knockback: { text: 'Push the target N tiles away. Stopped by something: [Impact]. Off a ledge or edge: [Fall].' },
  Pull: { text: 'Drag the target up to N tiles toward you.' },
  Fall: { text: `Off a ledge higher than its jump: ${FALL_DAMAGE} damage per level. Over an edge: a boss or you take ${EDGE_DAMAGE}, others die. Ignores [Armor].`, forms: ['Falls'] },
  Behind: { text: 'The side an alien faces away from: it faces where it last walked, or away from you once [Displaced].' },
  // Whom a card hits.
  Nearest: { text: 'Hits the nearest alien in range and sight.' },
  Farthest: { text: 'Hits the farthest alien in range and sight.' },
  'Lowest HP': { text: 'Hits the alien with the lowest HP in range and sight.' },
  'Highest HP': { text: 'Hits the alien with the highest HP in range and sight.' },
  'Most Adjacent': { text: "Hits the alien with the most others in the card's [Area]." },
  Any: { text: 'Pick any alien in range and sight.' },
  Area: { text: 'Also hits aliens within N tiles of the target, without [Aim], [Crit] or [On Hit] effects but Pyro\'s.' },
  Line: { text: 'Also hits aliens on the next tiles in line, N tiles in all, without [Aim], [Crit] or [On Hit] effects but Pyro\'s.' },
  // Cards.
  Energy: { icon: '⚡', text: 'Spent to play cards. Refills each turn.' },
  Exhaust: { text: 'Removed from the battle once played.' },
  Retain: { text: 'Not discarded at end of turn.' },
  Consume: { text: 'Remove all of a stack.' },
  'On Hit': { text: "Each time a hit lands on its target." },
  Intent: { text: 'What an alien will do on its turn, shown over it.', forms: ['Intents'] },
  Turret: { text: `End of turn: deal ${TURRET_DAMAGE} damage to the alien on its tile. Max ${TURRET_MAX}.`, forms: ['Turrets'] },
  // The ground.
  'Ice Wall': { text: 'Stands on the free tile past the target. Bars the way, as [Water] does.' },
  Fire: { text: `Lasts ${FIRE_TURNS} turns. A unit on it after its side moves has at least ${BURN_STACKS} [Burn]. Aliens [Displaced] onto it gain ${BURN_STACKS}.` },
  Acid: { text: `Deals ${ACID_DAMAGE} damage to a unit on it after its side moves.` },
  Water: { text: 'Bars the way. [Chill] on aliens adjacent to it stacks 1 more.' },
  Ice: { text: `[Chill] on aliens on it stacks 1 more. [Knockback] on it slides ${CHILL_SLIDE} more tiles.` },
  Mire: { text: `Costs ${MIRE_COST + 1}× move. A [Burning] alien on it sets the Mire around it on [Fire].` },
  'High Ground': { text: `Attacks deal ${HIGH_DAMAGE} more damage per level above the target and ${HIGH_DAMAGE} less per level below, up to ${HIGH_CAP}.` },
}

/** The words text names a quantity or cancellation with, beside its own. */
const FORMS: Record<string, readonly string[]> = {
  Burn: ['Burning', 'Burns'],
  Chill: ['Chilled'],
  Mark: ['Marked'],
  Displace: ['Displaced', 'Displacing'],
  Impact: ['Impacts'],
  Shots: ['Shot'],
  Crit: ['Crits'],
}

/** Every keyword by name: the quantities, the cancellations and the terms above. */
export const KEYWORDS: Record<string, Keyword> = {
  ...Object.fromEntries(Object.values(QUANTITIES).map((q) => [q.name, { icon: q.icon, text: q.text, forms: FORMS[q.name] }])),
  ...Object.fromEntries(Object.values(CANCELS).map((c) => [c.name, { icon: '⚠', text: c.text }])),
  ...TERMS,
}

/** Every word text may name a keyword with, to that keyword's name. */
export const KEYWORD_OF = new Map(Object.entries(KEYWORDS).flatMap(([name, { forms = [] }]) => [name, ...forms].map((word) => [word, name] as const)))

/** Markup: the word in brackets names a keyword. */
const MARKED = /\[([^\]]+)\]/g

/** The keywords `text` names, each once, as it names them. */
export const keywordsIn = (text: string): string[] => [...new Set([...text.matchAll(MARKED)].map(([, word]) => KEYWORD_OF.get(word) ?? word))]

/** `text` with each keyword in it as `shown`. */
export const marked = (text: string, shown: (word: string) => string): string => text.replace(MARKED, (_, word: string) => shown(word))

/** `text` without its markup, where nothing can be highlighted. */
export const plain = (text: string): string => marked(text, (word) => word)
