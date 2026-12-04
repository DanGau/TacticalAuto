// Game text follows docs/text-style.md, as far as a test can tell.
import { expect, test } from 'vitest'
import { CHALLENGES } from './challenges'
import { DOCTRINES } from './doctrines'
import { EVENTS } from './events'
import { EXAMS } from './exams'
import { EFFECTS } from './gear'
import { GOALS } from './goals'
import { KEYWORD_OF, KEYWORDS, keywordsIn, marked, plain } from './keywords'
import { THREATS } from './objectives'
import { RISKS } from './missions'
import { RELICS } from './relics'
import { TWISTS } from './twists'
import { amount, cardText, CARD_IDS, CARDS, type CardId, type Kind } from './cards'
import { CANCELS } from './quantities'
import { FOES } from './foes'
import { WEAPONS } from './weapons'
import { CLASSES } from './classes'
import { ALIENS } from './aliens'
import { ARENA_KINDS } from './arena-kinds'
import { QUANTITIES, RESISTS, type Resist } from './quantities'
import { describe } from '../ui/html'

/** What each effect text says, by where it comes from. */
const effects: [string, string][] = [
  ...Object.values(RELICS).map((r): [string, string] => [r.name, r.text]),
  ...Object.values(CLASSES).map((c): [string, string] => [c.name, c.rule]),
  ...Object.values(EFFECTS).map((e): [string, string] => [e.prefix, e.text]),
  ...Object.values(DOCTRINES).map((d): [string, string] => [d.name, d.text]),
  ...CARD_IDS.map((id): [string, string] => [CARDS[id].name, cardText(id)]),
  ...CARD_IDS.map((id): [string, string] => [`${CARDS[id].name}+`, cardText(id, 2)]),
  ...Object.values(EVENTS).flatMap((e) => e.options.map((o): [string, string] => [e.name, o.text])),
  ...Object.values(GOALS).map((g): [string, string] => [g.name, g.text]),
  ...Object.values(RISKS).map((r): [string, string] => [r.name, r.text]),
  ...Object.values(CHALLENGES).map((c): [string, string] => [c.name, c.test]),
  ...Object.values(TWISTS).map((t): [string, string] => [t.name, t.text]),
  ...Object.values(EXAMS).map((e): [string, string] => [e.name, e.text]),
  ...Object.entries(KEYWORDS).flatMap(([name, k]): [string, string][] => (k.text ? [[name, k.text]] : [])),
  ...Object.values(ALIENS).map((a): [string, string] => [a.name, a.text]),
  ...Object.values(ARENA_KINDS).map((k): [string, string] => [k.name, k.text]),
  ...Object.values(THREATS).map((text): [string, string] => ['Threat', text]),
  ...Object.values(EXAMS).map((e): [string, string] => [e.name, `${e.answer}.`]),
  ...Object.entries(RESISTS).map(([q, text]): [string, string] => [QUANTITIES[q as Resist].name, text]),
]

const names = [
  ...effects.map(([name]) => name),
  ...Object.values(WEAPONS).map((w) => w.name),
  ...Object.values(EVENTS).map((e) => e.name),
]

/** Plain words spelled as a keyword: what of them names the mechanic, and so needs markup. Any use of another keyword does. */
const NAMES_IT: Record<string, RegExp> = {
  Move: /\bMoves? \d|\b[Mm]oved by a card/,
  Nearest: /\bNearest:/,
  Farthest: /\bFarthest:/,
  Any: /\bAny:/,
  Kill: /\b[Oo]n kill\b|\bKills\b/,
  Line: /\bLine\b/,
}

/** What names `keyword`, or a word it is written with. */
const namesIt = (keyword: string) => NAMES_IT[keyword] ?? new RegExp(`\\b(${[keyword, ...(KEYWORDS[keyword].forms ?? [])].flatMap((w) => [w, `${w}s`, `${w}ed`, `${w}ing`]).join('|')})\\b`, 'i')

/** Hedges, lore, spelled numbers, and the wordy forms the terse style replaced. */
const BANNED = /\b(may|maybe|perhaps|some|somewhat|a little|a lot|harder|stronger|faster|tries to|heroes|one|two|three|four|five|six|seven|eight|nine|ten|twice|thrice|beside|whenever you hit|whenever you kill|whenever you crit|whenever you are hit|whenever an alien hits you|at the start of your turn|at the start of each battle|times your|times the)\b/i

/** The longest an effect may run. */
const MAX_LENGTH = 130

test('every effect is whole sentences or fragments, each capitalized and ending in a full stop', () => {
  const bad = effects.filter(([, text]) => !/^[A-Z0-9"']/.test(plain(text)) || !/[.!]$/.test(text))
  expect(bad).toEqual([])
})

test('no effect hedges, tells lore, spells a number, or uses a replaced form', () => {
  expect(effects.filter(([, text]) => BANNED.test(plain(text)))).toEqual([])
})

test(`no effect runs past ${MAX_LENGTH} characters`, () => {
  expect(effects.filter(([, text]) => plain(text).length > MAX_LENGTH)).toEqual([])
})

test('amounts are stated, never "+N"', () => {
  expect(effects.filter(([, text]) => /(^|\s)\+\d/.test(plain(text)))).toEqual([])
  // "more" and "less" of a stat carry a number.
  expect(effects.filter(([, text]) => /(?<!(\d%?|\bN)\s)\b(more|less) (damage|move|range|HP|armor)\b/i.test(plain(text)))).toEqual([])
})

test('text names every mechanic by its keyword, marked up', () => {
  const bad = effects.flatMap(([name, text]) => {
    // A doctrine's name is a name.
    const bare = marked(text, () => '·').replace(/^Adopt [\w ]+\./, '')
    // A definition need not mark its own keyword.
    return Object.keys(KEYWORDS).filter((k) => k !== name && namesIt(k).test(bare)).map((k) => `${name}: ${k} in "${text}"`)
  })
  expect(bad).toEqual([])
})

test('every markup is a word of the glossary', () => {
  expect(effects.flatMap(([name, text]) => keywordsIn(text).filter((k) => !KEYWORDS[k]).map((k) => `${name}: ${k}`))).toEqual([])
  for (const name of Object.keys(KEYWORDS)) for (const word of [name, ...(KEYWORDS[name].forms ?? [])]) expect(KEYWORD_OF.get(word), word).toBe(name)
})

test('every keyword is named by a text, or is a cancellation, shown with its halves', () => {
  const used = new Set([...effects.flatMap(([name, text]) => keywordsIn(text).filter((k) => k !== name)), ...Object.values(CANCELS).map((c) => c.name)])
  expect(Object.keys(KEYWORDS).filter((k) => !used.has(k))).toEqual([])
})

/** The keywords a card's text names for each mechanic of its effect; null for what is plain words, or no effect. */
const MECHANICS: Record<keyof Required<Kind>, string[] | null | ((id: CardId) => string[])> = {
  name: null, type: null, rarity: null, classes: null, weapons: null, bridges: null, cost: null, damage: null, hits: null, times: null, range: null, reach: null, heal: null, draw: null, text: null, lends: null,
  foe: (id) => [KEYWORD_OF.get(FOES[CARDS[id].foe!].tag)!],
  from: (id) => [CARDS[id].from === 'block' ? 'Block' : 'Armor'],
  move: ['Move'], jump: ['Jump'], onTheMove: ['Move'], retreat: ['Retreat'], knock: ['Knockback'], pull: ['Pull'], aim: ['Aim'],
  perMark: ['Mark'], marked: ['Mark'], mark: ['Mark'], perBurn: ['Consume', 'Burn'], burn: ['Burn'], perChill: ['Chill'], chill: ['Chill'],
  // A Turret or Fire says its tiles in words.
  area: (id) => (CARDS[id].turret || CARDS[id].fire ? [] : ['Area']),
  line: ['Line'], turret: ['Turret'], turrets: ['Turret'], fire: ['Fire'], iceWall: ['Ice Wall'], stun: ['Stun'],
  block: ['Block'], armor: ['Armor'], energy: ['Energy'], might: ['Might'], cloak: ['Cloak'], exhaust: ['Exhaust'], retain: ['Retain'],
  // What a lent effect makes and reads; a card's own is told by the fields above.
  makes: (id) => (CARDS[id].lends ? stacks(CARDS[id].makes) : []),
  reads: (id) => stacks(CARDS[id].reads),
}

const stacks = (qs: Kind['makes'] = []) => qs.filter((q) => ['burn', 'chill', 'mark', 'armor', 'crit'].includes(q)).map((q) => QUANTITIES[q].name)

test("a card's text names every mechanic its effect carries, at each level", () => {
  const bad = CARD_IDS.flatMap((id) =>
    [1, 2].flatMap((level) => {
      const said = keywordsIn(cardText(id, level))
      const carried = (Object.keys(MECHANICS) as (keyof Kind)[]).flatMap((field) => {
        const value = CARDS[id][field]
        const keywords = MECHANICS[field]
        const on = Array.isArray(value) && field !== 'makes' && field !== 'reads' ? amount(id, level, field) > 0 : !!value
        return !keywords || !on ? [] : typeof keywords === 'function' ? keywords(id) : keywords
      })
      return carried.filter((k) => !said.includes(k)).map((k) => `${CARDS[id].name} ${level}: ${k}`)
    }),
  )
  expect(bad).toEqual([])
})

test('a description shows no markup, highlights each keyword, and defines each it names that has a definition', () => {
  for (const [name, text] of effects) {
    const [rich, defs = ''] = describe(text).split('<span class="defs"')
    expect(rich + defs, name).not.toMatch(/[[\]]/)
    for (const k of keywordsIn(text)) expect(new RegExp(`class="def"><b class="kwi">([^<]* )?${k}</b>`).test(defs), `${name}: ${k}`).toBe(!!KEYWORDS[k].text)
    expect([...rich.matchAll(/<b class="kwi">/g)], name).toHaveLength([...text.matchAll(/\[/g)].length)
  }
})

test('names are 1 to 3 words in Title Case', () => {
  const small = /^(of|the|a|an|and|in|on|to)$/
  expect(names.filter((name) => name.split(' ').length > 3 || name.split(' ').some((w, i) => !/^[A-Z0-9]/.test(w) && !(i > 0 && small.test(w))))).toEqual([])
})
