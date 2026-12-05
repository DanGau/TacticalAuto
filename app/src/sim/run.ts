// Plays one run with a bot, and replays a recorded one.
import type { Bot } from '../bots/bots'
import { apply, type Action } from '../core/apply'
import { createRun, KEYS, nextStop } from '../core/run'
import { type Run } from '../core/run-state'
import { type Mission } from '../core/run-state'
import { health } from '../core/hero'
import { timedFlow } from '../core/step'
import type { DoctrineId } from '../core/doctrines'
import type { RelicId } from '../core/relics'
import type { GearEffect } from '../core/battle'
import type { ChallengeId } from '../core/challenges'
import type { Goal } from '../core/goals'
import type { ArenaKind } from '../core/arena-kinds'
import { awaiting } from '../core/combat'
import { plays } from '../bots/play'
import { restForks, type RestFork } from './rest'
import type { ClassId } from '../core/classes'
import type { WeaponId } from '../core/weapons'
import { CARDS, type CardId } from '../core/cards'
import { bridging, poolOf, type Pool } from '../core/deck'
import { WEAPONS } from '../core/weapons'

/** A battle's toll: which of the run it was, the leg it was on, the hero's most health, its health at the start and end, whether it fell, whether it was won, and what it tested. */
export interface Toll {
  /** Which battle of the run it was, from 1. */
  nth: number
  leg: number
  /** The kind of mission: a battle, key, final or ambush. */
  kind: Mission['kind']
  /** Whether it had a boss or commander: a key, final, ambush, Big one or takedown. */
  elite: boolean
  won: boolean
  goal: Goal
  challenge: ChallengeId | null
  ground: ArenaKind
  /** The deck's size going in. */
  deck: number
  /** Turns the hero played, and Energy it left unspent with a card it could still play. */
  turns: number
  rounds: number
  wasted: number
  most: number
  before: number
  after: number
  downed: number
  /** The hardest single hit a hero landed on an alien. */
  maxHit: number
  /** Rounds from the boss's first wound to its fall, counting both; null with no boss felled. */
  bossRounds: number | null
  /** Health the hero healed in it. */
  healed: number
}

/** What the hero holds from the start of a run: doctrines and relics, and a gear effect on its weapon if it has none, so gear found with its own effect still counts. */
export interface Loadout {
  doctrines?: DoctrineId[]
  relics?: RelicId[]
  effect?: GearEffect
  /** The cell played: every candidate of this class, wielding this weapon. */
  hero?: { cls: ClassId; weapon: WeaponId }
}

/** Effects whose damage is paid per stack: Burn ticking, payoffs that spend stacks, and the bridges. */
const STACKED = new Set(['incendiary', 'thermal', 'shatter', 'lockOn', 'fracture', 'accelerant', 'glassEdge', 'spotter'])

/** Whether card `id` pays per stack: by Mark, Burn or Chill on the target. */
const perStack = (id: CardId) => !!(CARDS[id].perMark || CARDS[id].perBurn || CARDS[id].perChill || CARDS[id].marked)

export interface KindTally {
  met: number
  dealt: number
  killed: number
  rounds: number
}

export interface RunResult {
  seed: number
  won: boolean
  /** Access keys won. */
  keys: number
  /** The kind of mission the run ended on. */
  endedOn: Mission['kind']
  battles: number
  /** Battles that hit the beat limit undecided. */
  draws: number
  /** How long each battle takes to play in the view, in ms. */
  durations: number[]
  /** Units fallen off a ledge or over the edge, and those the fall killed, over all its battles. */
  moments: { falls: number; fallKills: number }
  /** By arena kind: battles fought there, and the jumps units made in them. */
  jumps: Partial<Record<ArenaKind, { battles: number; jumps: number }>>
  /** Each battle's toll on the hero's health. */
  tolls: Toll[]
  /** With `rests` asked for: each safehouse on offer and fresh shop's medkit, the run played on both ways. */
  restForks: RestFork[]
  /** With the seed, enough to replay the run. */
  actions: Action[]
  /** Cards added to the deck, by leg; and the deck's size at the run's end. */
  taken: number[]
  deck: number
  /** Safehouses rested at and medkits bought. */
  rests: { safehouses: number; medkits: number }
  /** Each card added to the deck and the pool it came from. */
  added: { id: CardId; pool: Pool }[]
  /** Whether the cell's bridge was offered, and taken. */
  bridge: { offered: boolean; taken: boolean }
  /** Damage the hero dealt by card hits, by stacks, and by anything else: Turrets, Impacts, falls. */
  damage: { hit: number; stack: number; other: number }
  /** By alien kind: those met in the fight, damage they dealt the hero, those killed and the rounds from engaging to falling, summed. */
  kinds: Record<string, KindTally>
  /** The hardest hit the hero landed, and the card that landed it. */
  hardest: { damage: number; card: CardId | null; with: string[]; hero: string }
}

/** More player actions than any run takes: a run past it is stuck, and fails instead of hanging. */
const MAX_ACTIONS = 10000

/**
 * Plays a run to its end, taking each action from `next` when the run waits for the player.
 */
function play(seed: number, next: (run: Run) => Action, loadout: Loadout = {}, rests = false): { run: Run; result: RunResult } {
  const run = createRun(seed)
  if (loadout.hero) for (const c of run.candidates) Object.assign(c, { cls: loadout.hero.cls, gear: { ...c.gear!, weapon: loadout.hero.weapon, name: WEAPONS[loadout.hero.weapon].name } })
  run.doctrines.push(...(loadout.doctrines ?? []))
  run.relics = [...run.relics, ...(loadout.relics ?? [])]
  const arm = () => {
    if (loadout.effect && run.hero?.gear && !run.hero.gear.effect) run.hero.gear.effect = loadout.effect
  }
  arm()
  const result: RunResult = { seed, won: false, keys: 0, endedOn: 'battle', battles: 0, draws: 0, durations: [], moments: { falls: 0, fallKills: 0 }, jumps: {}, tolls: [], restForks: [], actions: [], taken: Array<number>(KEYS + 1).fill(0), deck: 0, rests: { safehouses: 0, medkits: 0 }, added: [], bridge: { offered: false, taken: false }, damage: { hit: 0, stack: 0, other: 0 }, kinds: {}, hardest: { damage: 0, card: null, with: [], hero: '' } }
  /** The card the hero last played, whose hits the events that follow are. */
  let playing: CardId | null = null
  let clock = { next: 0, done: 0 }
  let leaps = 0
  /** This battle's hardest hero hit, its boss, and the round the boss was first wounded. */
  let hits = { max: 0, boss: -1, from: -1, rounds: null as number | null }
  /** The battle under way, its leg, the hero's health as it began, and whether a boss or commander leads it. */
  let begun: [Run['battle'], number, number, boolean] = [null, 0, 0, false]
  /** The battle under way: the deck's size going in, turns played, and Energy left unspent with a card still playable. */
  let dealt = { deck: 0, turns: 0, wasted: 0 }
  /** Each alien in the fight this battle: its kind and the round it engaged. */
  let engaged = new Map<number, { kind: string; from: number }>()
  const tally = (kind: string) => (result.kinds[kind] ??= { met: 0, dealt: 0, killed: 0, rounds: 0 })
  while (run.phase !== 'won' && run.phase !== 'lost') {
    const battle = run.battle
    if (run.phase === 'battle' && begun[0] !== battle) {
      begun = [battle, run.keys, health(run, run.hero), battle!.units.some((u) => u.boss || u.target)]
      hits = { max: 0, boss: battle!.units.find((u) => u.boss)?.id ?? -1, from: -1, rounds: null }
      dealt = { deck: run.deck.length, turns: 0, wasted: 0 }
      engaged = new Map()
    }
    if (run.phase === 'battle' && battle!.phase === 'battle' && !awaiting(battle!)) {
      for (const u of battle!.units)
        if (u.side === 'alien' && u.kind && u.engaged && u.revealed && !engaged.has(u.id)) {
          engaged.set(u.id, { kind: u.kind, from: battle!.round })
          tally(u.kind).met++
        }
      const played = timedFlow(run, clock)
      clock = played.clock
      const hero = battle!.units.find((u) => u.soldier !== null)?.id
      for (const event of played.events) {
        const by = 'id' in event ? engaged.get(event.id) : undefined
        if (by && hero !== undefined) {
          if ((event.type === 'shot' || event.type === 'spit') && event.target === hero) tally(by.kind).dealt += event.damage
          if (event.type === 'rocket') tally(by.kind).dealt += event.hits.filter((h) => h.target === hero).reduce((sum, h) => sum + h.damage, 0)
          if (event.type === 'death') {
            tally(by.kind).killed++
            tally(by.kind).rounds += battle!.round - by.from + 1
          }
        }
        if (event.type === 'fall') result.moments.falls++
        if (event.type === 'fall' && !!event.fatal) result.moments.fallKills++
        if (event.type === 'move') leaps += event.leaps ?? 0
        const alien = (id: number) => battle!.units.find((u) => u.id === id)?.side === 'alien'
        if (event.type === 'shot' && event.damage > 0 && !alien(event.id)) {
          result.damage[(playing && perStack(playing)) || event.with.some((e) => STACKED.has(e)) ? 'stack' : 'hit'] += event.damage
          if (event.damage > result.hardest.damage) result.hardest = { damage: event.damage, card: playing, with: event.with, hero: `${run.hero.gear?.weapon} ${run.hero.cls}` }
        }
        if (event.type === 'hurt' && event.cause === 'impact' && alien(event.id)) result.damage.hit += event.amount
        if (event.type === 'effect' && event.amount < 0 && alien(event.id)) result.damage[STACKED.has(event.effect) ? 'stack' : 'other'] -= event.amount
        if (event.type === 'shot' && event.damage > 0 && battle!.units.find((u) => u.id === event.id)?.side === 'human') {
          hits.max = Math.max(hits.max, event.damage)
          if (event.target === hits.boss && hits.from < 0) hits.from = battle!.round
        }
        if (event.type === 'death' && event.id === hits.boss && hits.from >= 0) hits.rounds = battle!.round - hits.from + 1
        if (event.type !== 'end') continue
        result.battles++
        const arena = (result.jumps[battle!.arenaKind] ??= { battles: 0, jumps: 0 })
        arena.battles++
        arena.jumps += leaps
        leaps = 0
        if (event.winner === null) result.draws++
        result.durations.push(clock.done)
        const fought = run.report!.hero!
        result.tolls.push({ nth: result.battles, leg: begun[1], kind: run.mission!.kind, elite: begun[3], won: event.winner === 'human', goal: battle!.goal, challenge: battle!.challenge, ground: battle!.arenaKind, deck: dealt.deck, turns: dealt.turns, rounds: battle!.round, wasted: dealt.wasted, most: fought.maxHp, before: begun[2], after: fought.hp, downed: battle!.downed.length, maxHit: hits.max, bossRounds: hits.rounds, healed: fought.tally.healed })
        clock = { next: 0, done: 0 }
      }
      continue
    }
    if (result.actions.length >= MAX_ACTIONS) throw new Error(`seed ${seed}: no end after ${MAX_ACTIONS} actions, in phase ${run.phase}`)
    const action = next(run)
    if (action.type === 'play') playing = battle!.pile.hand[action.index].id
    const offered = run.phase === 'reward' ? run.cardOffers : run.phase === 'shop' ? run.shop!.cards.map((c) => c.id) : []
    if (offered.some((id) => bridging(run, id))) result.bridge.offered = true
    const adding = action.type === 'card' && action.index !== null ? run.cardOffers[action.index] : action.type === 'buyCard' ? run.shop!.cards[action.index].id : null
    if (adding) {
      result.added.push({ id: adding, pool: poolOf(run, adding) })
      if (bridging(run, adding)) result.bridge.taken = true
    }
    if (action.type === 'endTurn') {
      dealt.turns++
      if (plays(battle!).length > 0) dealt.wasted += battle!.energy
    }
    if (action.type === 'card' && action.index !== null) result.taken[run.keys]++
    if (action.type === 'buyCard') result.taken[run.keys]++
    const rest = rests ? restForks(run, action) : null
    if (rest) result.restForks.push(rest)
    if (action.type === 'advance' && nextStop(run) === 'safehouse') result.rests.safehouses++
    if (action.type === 'medkit') result.rests.medkits++
    const applied = apply(run, action)
    if (!applied.ok) throw new Error(`action rejected: ${applied.reason}`)
    arm()
    result.actions.push(action)
  }
  return { run, result: { ...result, won: run.phase === 'won', keys: run.keys, endedOn: run.mission!.kind, deck: run.deck.length } }
}

/** The final state of the run these inputs produce. */
export function replay(seed: number, actions: Action[]): Run {
  const queue = [...actions]
  return play(seed, () => queue.shift()!).run
}

/** Plays a run with `bot`, the hero holding `loadout` from the start. */
export function runWith(seed: number, bot: Bot, loadout: Loadout = {}, rests = false): RunResult {
  const rng = { rng: seed }
  return play(seed, (run) => bot(run, rng), loadout, rests).result
}
