// Cards: every action the hero takes in battle. What each costs and does, and its text, at each level.
import type { Effect } from './battle'
import type { Rarity } from './base'
import { POWERHOUSE_ARMOR, type ClassId } from './classes'
import { EFFECTS } from './gear'
import { FOES, type Foe } from './foes'
import { RELICS, type RelicId } from './relics'
import type { Cancel, Flow } from './quantities'
import type { WeaponId } from './weapons'

/** A card in the deck: 1, or 2 once upgraded, its "+". */
export interface Card {
  id: CardId
  level: number
}

export type CardType = 'attack' | 'skill' | 'power'

/** A starting card is basic and never offered; the rest are drawn by rarity. */
export type CardRarity = Rarity | 'basic'

/** An amount, or the amount before an upgrade and after it. */
type Up = number | readonly [number, number]

export interface Kind extends Flow {
  name: string
  type: CardType
  rarity: CardRarity
  /** The classes whose pools it is in. */
  classes?: readonly ClassId[]
  /** The weapons for which it is its class's bridge: the axis the class needs that the weapon lacks. Offered as in both pools. */
  bridges?: readonly WeaponId[]
  /** The weapons whose pools it is in; with neither, any hero's. */
  weapons?: readonly WeaponId[]
  cost: Up
  /** Whom it hits, if it is aimed. */
  foe?: Foe
  /** Damage each hit, and its hits. */
  damage?: Up
  hits?: Up
  /** Damage that is the hero's Block or Armor as the hit lands, `times` over, in place of the card's own. */
  from?: 'block' | 'armor'
  times?: number
  /** Damage the hit does more per stack of Mark on the target, per Burn it Consumes, per Chill on it once the card's own Chill lands. */
  perMark?: Up
  perBurn?: Up
  perChill?: Up
  /** Range the hero's next attack has more. */
  reach?: Up
  /** It places a Turret on each tile it hits; or Turrets under this many aliens nearest the hero. */
  turret?: true
  turrets?: Up
  /** It sets each tile it hits on fire. */
  fire?: true
  /** It raises an ice wall on the tile behind the target. */
  iceWall?: true
  /** Tiles of a line from the target, away from the hero, whose aliens take the damage too. */
  line?: number
  /** Damage the first hit does more on a target with Mark. */
  marked?: Up
  /** Damage the hero's next attack does more on its first hit. */
  aim?: Up
  /** Tiles it reaches; the weapon's reach without one. */
  range?: number
  /** Aliens within this many tiles of the target take the damage too. */
  area?: number
  /** Tiles the hero steps first, to a tile the player chooses; an attack hits from there. */
  move?: Up
  /** Tiles the hero leaps first, over anything between, to a free tile the player chooses; an attack hits from there. */
  jump?: Up
  /** Damage each hit does more once a card has moved the hero this turn. */
  onTheMove?: Up
  /** Tiles the hero steps last, to a tile the player chooses no nearer the aliens. */
  retreat?: Up
  knock?: Up
  pull?: Up
  burn?: Up
  chill?: Up
  mark?: Up
  /** The target, and every alien in its area, loses its next action, short of a boss. */
  stun?: true
  block?: Up
  armor?: Up
  heal?: Up
  draw?: Up
  energy?: Up
  /** Might: damage each of the hero's hits does more this battle. */
  might?: Up
  /** The effect a Power lends the hero for the battle, working as on gear or a relic. */
  lends?: Effect
  /** Text of the lent effect, read off its gear or relic when unset. */
  text?: string
  cloak?: true
  exhaust?: boolean | readonly [boolean, boolean]
  retain?: true
}

const gear = (id: keyof typeof EFFECTS) => ({ lends: id, text: EFFECTS[id].text, makes: EFFECTS[id].makes, reads: EFFECTS[id].reads })
/** A Power lending a relic's effect: its text and quantities are read off the relic when asked, below. */
const relic = (id: RelicId) => ({ relic: id })

const strike = (name: string, damage: Up, range?: number, more: Partial<Kind> = {}): Kind => ({ name, type: 'attack', rarity: 'basic', cost: 1, damage, range, ...more })

const cards = {
  // The weapons' Strikes and the cards of their starter decks.
  burst: strike('Burst Fire', [2, 3], undefined, { hits: 2, foe: 'nearest' }),
  aimedShot: strike('Aimed Shot', [12, 16], undefined, { cost: 2, marked: [4, 6], foe: 'strongest' }),
  buckshot: strike('Buckshot', [6, 8], undefined, { knock: 1, makes: ['moved', 'impact'], foe: 'nearest' }),
  spray: strike('Spray', 1, undefined, { hits: [4, 6], makes: ['shots'], foe: 'nearest' }),
  suppress: strike('Suppressing Fire', [1, 2], undefined, { hits: 3, makes: ['shots'], foe: 'strongest' }),
  twinShot: strike('Twin Shot', [2, 3], undefined, { hits: 2, makes: ['shots'], foe: 'weakest' }),
  hammerBlow: strike('Hammer Blow', [6, 8], undefined, { area: 1, foe: 'crowded' }),
  slash: strike('Slash', [7, 10], undefined, { foe: 'weakest' }),
  shieldBash: strike('Shield Bash', 0, undefined, { block: [3, 4], from: 'block', foe: 'nearest' }),
  jab: strike('Jab', [4, 5], undefined, { hits: 2, makes: ['shots'], foe: 'nearest' }),
  defend: { name: 'Defend', type: 'skill', rarity: 'basic', cost: 1, block: [7, 10] },
  advance: { name: 'Advance', type: 'skill', rarity: 'basic', cost: 1, move: [3, 4] },
  fallBack: { name: 'Fall Back', type: 'skill', rarity: 'basic', cost: 1, retreat: [3, 4] },
  steadyAim: { name: 'Steady Aim', type: 'skill', rarity: 'basic', cost: 1, aim: [5, 8], retain: true },
  // Each class's signature card, 1 in its starter deck.
  heroicLeap: { name: 'Heroic Leap', type: 'attack', rarity: 'basic', classes: ['assault'], cost: 2, jump: [4, 5], damage: [5, 7], range: 1, area: 1, makes: ['moved'], foe: 'crowded' },
  meteor: { name: 'Meteor Strike', type: 'attack', rarity: 'basic', classes: ['heavy'], cost: 2, damage: [6, 9], range: 6, area: 1, foe: 'crowded' },
  headshot: { name: 'Headshot', type: 'attack', rarity: 'basic', classes: ['sniper'], cost: 2, damage: [10, 14], range: 10, mark: 1, makes: ['mark'], foe: 'strongest' },
  healingLight: { name: 'Healing Light', type: 'skill', rarity: 'basic', classes: ['support'], cost: 1, heal: [3, 5], block: 3, exhaust: true },
  droneStrike: { name: 'Drone Strike', type: 'attack', rarity: 'basic', classes: ['engineer'], cost: 1, damage: [2, 3], hits: 3, range: 8, makes: ['shots'], foe: 'weakest' },
  fireball: { name: 'Fireball', type: 'attack', rarity: 'basic', classes: ['pyro'], cost: 2, damage: [4, 6], range: 6, area: 1, burn: 2, makes: ['burn'], foe: 'crowded' },
  frostRay: { name: 'Frost Ray', type: 'attack', rarity: 'basic', classes: ['cryo'], cost: 1, damage: [4, 6], range: 5, chill: 2, makes: ['chill'], foe: 'nearest' },
  cloak: { name: 'Cloak', type: 'skill', rarity: 'basic', classes: ['phantom'], cost: [1, 0], cloak: true, retain: true },
  // Attacks any hero may find.
  pointBlank: { name: 'Point Blank', weapons: ['shotgun', 'smg', 'pistols', 'fists'], type: 'attack', rarity: 'common', cost: 0, damage: [4, 6], range: 1, foe: 'nearest' },
  rush: { name: 'Rush', weapons: ['shotgun', 'hammer', 'sword', 'fists'], type: 'attack', rarity: 'common', cost: 1, move: 3, damage: [5, 7], range: 1, makes: ['moved'], foe: 'nearest' },
  shoulder: { name: 'Shoulder Charge', weapons: ['hammer', 'shield', 'fists'], type: 'attack', rarity: 'common', cost: 1, move: 2, damage: [3, 5], range: 1, knock: 2, makes: ['moved', 'impact'], foe: 'nearest' },
  grapple: { name: 'Grapple Shot', weapons: ['rifle', 'sniper', 'pistols'], type: 'attack', rarity: 'common', cost: 1, damage: [3, 5], range: 6, pull: 3, makes: ['moved'], foe: 'farthest' },
  concussive: { name: 'Concussive Blast', weapons: ['rifle', 'shotgun', 'lmg'], type: 'attack', rarity: 'common', cost: 1, damage: [4, 6], range: 4, knock: 2, makes: ['moved', 'impact'], foe: 'nearest' },
  frag: { name: 'Frag Charge', weapons: ['rifle', 'lmg'], type: 'attack', rarity: 'common', cost: 1, damage: [3, 5], range: 5, area: 1, foe: 'crowded' },
  doubleTap: { name: 'Double Tap', weapons: ['rifle', 'smg', 'pistols'], type: 'attack', rarity: 'common', cost: 1, damage: [3, 4], hits: 2, makes: ['shots'], foe: 'weakest' },
  calledShot: { name: 'Called Shot', weapons: ['rifle', 'sniper', 'pistols'], type: 'attack', rarity: 'common', cost: 1, damage: [3, 5], mark: 2, makes: ['mark'], foe: 'strongest' },
  napalmGrenade: { name: 'Napalm Burst', type: 'attack', rarity: 'common', cost: 2, damage: [3, 4], range: 5, area: 1, burn: [3, 4], makes: ['burn'], foe: 'crowded' },
  cryoGrenade: { name: 'Cryo Burst', type: 'attack', rarity: 'common', cost: 1, damage: [2, 3], range: 5, area: 1, chill: 2, makes: ['chill'], foe: 'crowded' },
  haymaker: { name: 'Haymaker', weapons: ['hammer', 'sword', 'fists'], type: 'attack', rarity: 'common', cost: 2, damage: [11, 15], range: 1, foe: 'strongest' },
  overcharged: { name: 'Overcharged Shot', weapons: ['rifle', 'sniper', 'lmg'], type: 'attack', rarity: 'rare', cost: 2, damage: [11, 15], exhaust: true, makes: ['overkill'], foe: 'strongest' },
  barrage: { name: 'Barrage', weapons: ['rifle', 'smg', 'lmg'], type: 'attack', rarity: 'rare', cost: 2, damage: [3, 4], hits: 4, range: 6, makes: ['shots'], foe: 'any' },
  uppercut: { name: 'Uppercut', weapons: ['hammer', 'fists'], type: 'attack', rarity: 'rare', cost: 1, damage: [6, 8], range: 1, knock: 3, makes: ['moved', 'impact'], foe: 'nearest' },
  seismic: { name: 'Seismic Slam', weapons: ['hammer', 'shield'], type: 'attack', rarity: 'rare', cost: 2, damage: [6, 8], range: 1, area: 2, stun: true, foe: 'crowded' },
  railgun: { name: 'Railgun', weapons: ['sniper', 'lmg'], type: 'attack', rarity: 'epic', cost: 3, damage: [16, 22], range: 12, exhaust: true, makes: ['overkill'], foe: 'farthest' },
  hitAndRun: { name: 'Hit and Run', weapons: ['rifle', 'smg', 'pistols'], type: 'attack', rarity: 'common', cost: 1, damage: [4, 6], retreat: 2, foe: 'nearest' },
  flank: { name: 'Flank', weapons: ['rifle', 'shotgun', 'smg', 'pistols'], type: 'attack', rarity: 'common', cost: 1, move: 3, damage: [4, 6], makes: ['moved'], foe: 'weakest' },
  pounce: { name: 'Pounce', weapons: ['hammer', 'sword', 'shield', 'fists'], type: 'attack', rarity: 'common', cost: 1, jump: 3, damage: [5, 7], range: 1, makes: ['moved'], foe: 'nearest' },
  vaultShot: { name: 'Vault Shot', weapons: ['rifle', 'sniper', 'smg', 'lmg', 'pistols'], type: 'attack', rarity: 'common', cost: 1, jump: 3, damage: [4, 6], makes: ['moved'], foe: 'strongest' },
  followThrough: { name: 'Follow Through', type: 'attack', rarity: 'common', cost: 1, damage: [4, 5], onTheMove: [4, 6], foe: 'nearest' },
  slug: { name: 'Slug Round', weapons: ['shotgun'], type: 'attack', rarity: 'common', cost: 1, damage: [7, 9], knock: 2, makes: ['moved', 'impact'], foe: 'nearest' },
  fanHammer: { name: 'Fan the Hammer', weapons: ['pistols', 'smg'], type: 'attack', rarity: 'rare', cost: 2, damage: 2, hits: [5, 7], makes: ['shots'], foe: 'any' },
  killShot: { name: 'Kill Shot', weapons: ['sniper'], type: 'attack', rarity: 'rare', cost: 3, damage: [16, 20], marked: [6, 8], makes: ['overkill'], foe: 'strongest' },
  whirlwind: { name: 'Whirlwind', weapons: ['sword'], type: 'attack', rarity: 'common', cost: 1, damage: [4, 6], range: 1, area: 1, foe: 'crowded' },
  riposte: { name: 'Riposte', weapons: ['sword', 'shield'], type: 'attack', rarity: 'rare', cost: 1, damage: [5, 7], range: 1, block: [5, 7], foe: 'nearest' },
  scattershot: { name: 'Scattershot', weapons: ['shotgun'], type: 'attack', rarity: 'common', cost: 1, damage: [2, 3], hits: 3, range: 2, area: 1, makes: ['shots'], foe: 'crowded' },
  sweep: { name: 'Sweep', weapons: ['lmg'], type: 'attack', rarity: 'common', cost: 2, damage: [2, 3], hits: 4, line: 3, makes: ['shots'], foe: 'nearest' },
  flurry: { name: 'Flurry', weapons: ['sword'], type: 'attack', rarity: 'common', cost: 2, damage: [3, 4], hits: 4, range: 1, makes: ['shots'], foe: 'weakest' },
  combo: { name: 'Combo', weapons: ['fists'], type: 'attack', rarity: 'common', cost: 1, damage: [2, 3], hits: 3, range: 1, knock: 1, makes: ['shots', 'moved', 'impact'], foe: 'nearest' },
  // Weapon skills.
  reposition: { name: 'Reposition', weapons: ['sniper', 'lmg'], type: 'skill', rarity: 'common', cost: 1, retreat: 2, aim: [3, 5] },
  bipod: { name: 'Bipod', weapons: ['lmg', 'sniper'], type: 'skill', rarity: 'common', cost: 1, aim: [7, 10] },
  smoke: { name: 'Smoke Screen', weapons: ['rifle', 'sniper', 'shotgun', 'smg', 'lmg', 'pistols'], type: 'skill', rarity: 'rare', cost: 1, retreat: 2, cloak: true, exhaust: true },
  // Skills any hero may find.
  takeCover: { name: 'Take Cover', weapons: ['shield', 'sword'], type: 'skill', rarity: 'common', cost: 1, retreat: 3, block: [4, 6] },
  shieldWall: { name: 'Shield Wall', weapons: ['hammer', 'sword', 'shield'], type: 'skill', rarity: 'common', cost: 2, block: [12, 16] },
  reload: { name: 'Tactical Reload', type: 'skill', rarity: 'common', cost: [1, 0], draw: 2 },
  lure: { name: 'Lure', type: 'skill', rarity: 'common', cost: 0, range: 6, pull: [2, 3], makes: ['moved'], foe: 'farthest' },
  plating: { name: 'Plating', classes: ['heavy'], type: 'skill', rarity: 'common', cost: 1, armor: [3, 5], makes: ['armor'] },
  jumpJets: { name: 'Jump Jets', classes: ['assault'], type: 'skill', rarity: 'common', cost: 1, jump: [4, 5], block: [3, 5] },
  adrenaline: { name: 'Adrenaline', type: 'skill', rarity: 'rare', cost: 0, energy: [1, 2], draw: 2, exhaust: true },
  flashbang: { name: 'Flashbang', type: 'skill', rarity: 'rare', cost: 1, range: 5, area: 1, stun: true, exhaust: [true, false], foe: 'any' },
  medkit: { name: 'Field Medic', classes: ['support'], type: 'skill', rarity: 'rare', cost: 1, heal: [4, 6], exhaust: true },
  // Powers any hero may find: each lends a gear or relic effect, so most make or read a combo quantity.
  hotLoads: { name: 'Hot Loads', type: 'power', rarity: 'common', cost: 1, might: [1, 2] },
  incendiary: { name: 'Incendiary Rounds', type: 'power', rarity: 'common', cost: [1, 0], ...gear('incendiary') },
  cryoRounds: { name: 'Cryo Payload', type: 'power', rarity: 'common', cost: [1, 0], ...gear('frostbite') },
  tracer: { name: 'Tracer Feed', type: 'power', rarity: 'common', cost: [1, 0], ...gear('tracer') },
  piercing: { name: 'Plasma Lance', type: 'power', rarity: 'common', cost: [1, 0], ...gear('piercing') },
  hollowPoint: { name: 'Hollow Points', type: 'power', rarity: 'common', cost: [1, 0], ...gear('executioner') },
  sapping: { name: 'Sapping Rounds', type: 'power', rarity: 'common', cost: [1, 0], ...gear('sapping') },
  shove: { name: 'Shove Rounds', type: 'power', rarity: 'common', cost: [1, 0], ...gear('shove') },
  stagger: { name: 'Stagger Rounds', type: 'power', rarity: 'common', cost: [1, 0], ...relic('stagger') },
  leech: { name: 'Leech Rounds', type: 'power', rarity: 'rare', cost: [2, 1], ...gear('vampiric') },
  bracing: { name: 'Reactive Bracing', type: 'power', rarity: 'rare', cost: [1, 0], ...gear('braced') },
  thunder: { name: 'Concussion Shells', type: 'power', rarity: 'rare', cost: [2, 1], ...gear('thunder') },
  grappleLine: { name: 'Grapple Line', type: 'power', rarity: 'rare', cost: [1, 0], ...gear('tether') },
  topple: { name: 'Topple Charges', type: 'power', rarity: 'rare', cost: [1, 0], ...gear('topple') },
  overkill: { name: 'Overkill Relay', type: 'power', rarity: 'rare', cost: [1, 0], ...relic('overkill') },
  impetus: { name: 'Impact Driver', type: 'power', rarity: 'rare', cost: [1, 0], ...relic('impetus') },
  brittle: { name: 'Brittle Rounds', type: 'power', rarity: 'rare', cost: [1, 0], ...relic('brittle') },
  glacial: { name: 'Frost Snare', classes: ['cryo'], type: 'power', rarity: 'rare', cost: [1, 0], ...relic('glacial') },
  spores: { name: 'Spore Rounds', classes: ['pyro'], type: 'power', rarity: 'rare', cost: [1, 0], ...relic('wildfire') },
  ricochet: { name: 'Ricochet Rounds', type: 'power', rarity: 'epic', cost: [2, 1], ...gear('ricochet') },
  volatile: { name: 'Volatile Rounds', type: 'power', rarity: 'epic', cost: [2, 1], ...gear('volatile') },
  thermal: { name: 'Thermal Shock Rounds', type: 'power', rarity: 'rare', cost: [2, 1], ...relic('thermal') },
  shatter: { name: 'Shatter Charge', classes: ['cryo'], bridges: ['hammer'], type: 'power', rarity: 'rare', cost: [2, 1], ...relic('shatter') },
  lockOn: { name: 'Lock-On Beacon', classes: ['phantom', 'sniper'], bridges: ['hammer', 'shield'], type: 'power', rarity: 'rare', cost: [2, 1], ...relic('lockOn') },
  // Each class's own cards.
  charge: { name: 'Charge', type: 'attack', rarity: 'common', classes: ['assault'], cost: 1, move: 4, damage: [6, 8], range: 1, knock: 1, makes: ['moved', 'impact'], foe: 'nearest' },
  rally: { name: 'Rally', type: 'skill', rarity: 'rare', classes: ['assault'], cost: 1, block: [9, 12] },
  groundSlam: { name: 'Ground Slam', type: 'attack', rarity: 'common', classes: ['heavy'], cost: 2, damage: [5, 7], range: 1, area: 2, knock: 1, makes: ['moved', 'impact'], foe: 'crowded' },
  ironHide: { name: 'Iron Hide', type: 'power', rarity: 'rare', classes: ['heavy'], cost: [2, 1], ...relic('shell') },
  huntersMark: { name: "Hunter's Mark", type: 'attack', rarity: 'common', classes: ['sniper'], cost: 0, damage: [1, 2], range: 10, mark: [2, 3], makes: ['mark'], foe: 'strongest' },
  spotter: { name: 'Spotter Drone', type: 'power', rarity: 'rare', classes: ['sniper'], cost: [1, 0], ...relic('spotter') },
  holyShield: { name: 'Holy Shield', type: 'skill', rarity: 'common', classes: ['support'], cost: 1, block: [7, 10], armor: 1, makes: ['armor'] },
  blindingLight: { name: 'Blinding Light', type: 'skill', rarity: 'rare', classes: ['support'], cost: 1, range: 4, area: 1, stun: true, exhaust: true, foe: 'crowded' },
  shockCoil: { name: 'Shock Coil', type: 'attack', rarity: 'common', classes: ['engineer'], cost: 1, damage: [3, 4], range: 4, area: 1, foe: 'crowded' },
  overclock: { name: 'Overclock', type: 'skill', rarity: 'rare', classes: ['engineer'], cost: 0, energy: 2, exhaust: [true, false] },
  flameJet: { name: 'Flame Jet', type: 'attack', rarity: 'common', classes: ['pyro'], cost: 1, damage: 2, hits: [2, 3], range: 3, burn: 1, makes: ['burn', 'shots'], foe: 'nearest' },
  napalm: { name: 'Napalm Sprayer', type: 'power', rarity: 'rare', classes: ['pyro'], cost: [1, 0], ...gear('bellows') },
  flashFreeze: { name: 'Flash Freeze', type: 'attack', rarity: 'common', classes: ['cryo'], cost: 1, damage: [2, 3], range: 4, area: 1, chill: 2, makes: ['chill'], foe: 'crowded' },
  conductor: { name: 'Cryo Coil', type: 'power', rarity: 'rare', classes: ['cryo'], cost: [1, 0], ...relic('conductor') },
  backstab: { name: 'Backstab', type: 'attack', rarity: 'common', classes: ['phantom'], cost: 1, damage: [8, 11], range: 1, foe: 'marked' },
  momentum: { name: 'Momentum', type: 'skill', rarity: 'common', classes: ['assault'], bridges: ['sniper'], cost: 1, move: [2, 3], block: [4, 6] },
  bulwarkSlam: { name: 'Bulwark Slam', type: 'attack', rarity: 'common', classes: ['heavy'], cost: 1, from: 'armor', reads: ['armor'], foe: 'nearest' },
  brace: { name: 'Brace', type: 'skill', rarity: 'common', classes: ['heavy'], bridges: ['sniper', 'smg', 'pistols'], cost: 1, block: [8, 11], aim: 4 },
  executionersCut: { name: "Executioner's Cut", type: 'attack', rarity: 'common', classes: ['sniper'], bridges: ['hammer', 'sword', 'fists'], cost: 1, damage: [5, 7], range: 1, perMark: [3, 4], reads: ['mark'], foe: 'weakest' },
  rangeFinder: { name: 'Range Finder', type: 'skill', rarity: 'common', classes: ['sniper'], bridges: ['smg', 'shield'], cost: 0, reach: [3, 5] },
  rebuke: { name: 'Rebuke', type: 'attack', rarity: 'common', classes: ['support'], cost: 1, range: 1, from: 'block', foe: 'nearest' },
  designator: { name: 'Designator', type: 'skill', rarity: 'common', classes: ['engineer'], bridges: ['sniper', 'smg', 'pistols'], cost: 1, range: 8, area: 1, turret: true, foe: 'crowded' },
  turretDrop: { name: 'Turret Drop', type: 'skill', rarity: 'common', classes: ['engineer'], bridges: ['fists'], cost: 1, turrets: [2, 3] },
  ignite: { name: 'Ignite', type: 'attack', rarity: 'common', classes: ['pyro'], bridges: ['sniper', 'shield'], cost: 1, damage: 2, range: 6, perBurn: [3, 4], reads: ['burn'], foe: 'burning' },
  firebreak: { name: 'Firebreak', type: 'skill', rarity: 'common', classes: ['pyro'], cost: 1, range: 5, area: 1, fire: true, makes: ['burn'], foe: 'crowded' },
  coldSnap: { name: 'Cold Snap', type: 'attack', rarity: 'rare', classes: ['cryo'], bridges: ['smg', 'sword'], cost: 1, range: 5, chill: 3, perChill: [2, 3], makes: ['chill'], foe: 'strongest' },
  iceWall: { name: 'Ice Wall', type: 'skill', rarity: 'common', classes: ['cryo'], cost: 1, range: 5, chill: 2, iceWall: true, makes: ['chill'], foe: 'nearest' },
  markPrey: { name: 'Mark the Prey', type: 'skill', rarity: 'common', classes: ['phantom'], cost: 0, range: 6, mark: [2, 3], makes: ['mark'], foe: 'strongest' },
  shadowStep: { name: 'Shadow Step', type: 'skill', rarity: 'rare', classes: ['phantom'], bridges: ['lmg'], cost: 1, jump: [4, 5], retain: true },
} satisfies Record<string, Kind | (Omit<Kind, 'lends' | 'text' | 'makes' | 'reads'> & { relic: RelicId })>

// Relics import combat, which imports this module, so a relic is read only once everything has loaded.
for (const kind of Object.values(cards)) {
  if (!('relic' in kind)) continue
  const of = () => RELICS[kind.relic]
  Object.defineProperties(kind, {
    lends: { get: () => of().effect },
    text: { get: () => of().text },
    makes: { get: () => of().makes },
    reads: { get: () => of().reads },
    bridge: { get: () => of().bridge },
  })
}

export type CardId = keyof typeof cards
export const CARDS = cards as unknown as Record<CardId, Kind & { bridge?: Cancel }>
export const CARD_IDS = Object.keys(CARDS) as CardId[]

/** Each weapon's Strike. */
export const STRIKES: Record<WeaponId, CardId> = { rifle: 'burst', sniper: 'aimedShot', shotgun: 'buckshot', smg: 'spray', lmg: 'suppress', pistols: 'twinShot', hammer: 'hammerBlow', sword: 'slash', shield: 'shieldBash', fists: 'jab' }

/** Each weapon's starter deck, but the class's signature card: its Strikes, then guns move and melee weapons Block. */
export const STARTERS: Record<WeaponId, Partial<Record<CardId, number>>> = {
  rifle: { burst: 5, fallBack: 2, advance: 2 },
  sniper: { aimedShot: 4, steadyAim: 2, fallBack: 2, advance: 1 },
  shotgun: { buckshot: 5, advance: 2, fallBack: 2 },
  smg: { spray: 5, advance: 2, fallBack: 2 },
  lmg: { suppress: 5, fallBack: 2, steadyAim: 1, advance: 1 },
  pistols: { twinShot: 4, fallBack: 3, advance: 2 },
  hammer: { hammerBlow: 4, defend: 3, advance: 2 },
  sword: { slash: 4, defend: 2, advance: 3 },
  shield: { shieldBash: 4, defend: 3, advance: 2 },
  fists: { jab: 4, defend: 3, advance: 2 },
}

/** Each class's signature card. */
export const SIGNATURES: Record<ClassId, CardId> = { assault: 'heroicLeap', heavy: 'meteor', sniper: 'headshot', support: 'healingLight', engineer: 'droneStrike', pyro: 'fireball', cryo: 'frostRay', phantom: 'cloak' }

/** Amount `of` card `id` at `level`: its upgraded amount from level 2. */
export function amount(id: CardId, level: number, of: keyof Kind): number {
  const value = CARDS[id][of] as Up | boolean | undefined
  if (value === undefined || value === false) return 0
  if (value === true) return 1
  return typeof value === 'number' ? value : value[level > 1 ? 1 : 0]
}

export const costOf = (card: Card) => amount(card.id, card.level, 'cost')
export const exhausts = (card: Card) => amount(card.id, card.level, 'exhaust') > 0

/** Whether the card is aimed at an alien: it hurts, knocks, marks or stuns one. A move alone is not. */
export const aimed = (id: CardId) => {
  const k = CARDS[id]
  return deals(id) || !!(k.knock || k.pull || k.mark || k.stun || k.burn || k.chill || k.turret || k.fire || k.iceWall)
}

/** Whether the card moves the hero, to a tile the player chooses. */
export const movesHero = (id: CardId) => !!(CARDS[id].move || CARDS[id].jump || CARDS[id].retreat)

/** Whether the card deals damage: its own, or as much as a stat or a stack says. */
export const deals = (id: CardId) => {
  const k = CARDS[id]
  return !!(k.damage || k.from || k.perBurn || k.perChill)
}

/** A card's name, a + once upgraded. */
export const cardName = (id: CardId, level = 1) => `${CARDS[id].name}${level > 1 ? '+' : ''}`

/** What card `id` does at `level`, as its face says, action first. */
export function cardText(id: CardId, level = 1): string {
  const k = CARDS[id]
  const n = (of: keyof Kind) => amount(id, level, of)
  const hits = n('hits')
  const parts = [
    k.retain && '[Retain].',
    n('move') && `[Move] ${n('move')}.`,
    n('jump') && `[Jump] ${n('jump')}.`,
    n('chill') && k.perChill && `Apply ${n('chill')} [Chill].`,
    k.from === 'block' && n('block') && `Gain ${n('block')} [Block].`,
    k.from && `Deal damage equal to ${k.from === 'block' ? '[Block]' : `[Armor], at most ${POWERHOUSE_ARMOR}`}${k.times ? ` ×${k.times}` : ''}.`,
    n('damage') && `Deal ${n('damage')} damage${hits > 1 ? ` ${hits} times` : ''}${k.area ? `. [Area] ${k.area}` : k.line ? `. [Line] ${k.line}` : ''}.`,
    n('onTheMove') && `[Moved] this turn: deal ${n('onTheMove')} more.`,
    n('perMark') && `Deal ${n('perMark')} more per [Mark].`,
    n('perBurn') && `[Consume] [Burn]: deal ${n('perBurn')} per stack.`,
    n('perChill') && `Deal ${n('perChill')} per [Chill].`,
    n('marked') && `${n('marked')} more on a [Marked] target.`,
    n('knock') && `[Knockback] ${n('knock')}.`,
    n('pull') && `[Pull] ${n('pull')}.`,
    n('burn') && `Apply ${n('burn')} [Burn].`,
    n('chill') && !k.perChill && `Apply ${n('chill')} [Chill].`,
    k.iceWall && 'Raise an [Ice Wall].',
    n('mark') && `Apply ${n('mark')} [Mark].`,
    k.stun && (k.area && !n('damage') ? `[Stun]. [Area] ${k.area}.` : '[Stun].'),
    k.turret && `Place a [Turret] on the target's tile and adjacent tiles.`,
    n('turrets') && `Place ${n('turrets')} [Turrets] under the nearest aliens.`,
    k.fire && "Set the target's tile and adjacent tiles on [Fire].",
    n('aim') && `[Aim] ${n('aim')}.`,
    n('reach') && `Next attack: ${n('reach')} more range.`,
    n('retreat') && `[Retreat] ${n('retreat')}.`,
    n('block') && k.from !== 'block' && `Gain ${n('block')} [Block].`,
    n('armor') && `Gain ${n('armor')} [Armor].`,
    n('heal') && `Heal ${n('heal')}.`,
    k.cloak && '[Cloak].',
    n('energy') && `Gain ${n('energy')} [Energy].`,
    n('draw') && `Draw ${n('draw')}.`,
    n('might') && `Gain ${n('might')} [Might].`,
    k.text,
    n('exhaust') && '[Exhaust].',
  ]
  return `${k.foe ? `[${FOES[k.foe].tag}]: ` : ''}${parts.filter(Boolean).join(' ')}`
}
