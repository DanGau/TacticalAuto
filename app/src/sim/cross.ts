// The cross report: the strategic bot playing every weapon and class cell on the same seeds, and the archetype checks each fails.
import { CLASSES, type ClassId } from '../core/classes'
import { CARD_IDS, CARDS } from '../core/cards'
import { WEAPONS, type WeaponId } from '../core/weapons'
import type { Loadout, RunResult } from './run'

const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[]
const CLASS_IDS = Object.keys(CLASSES) as ClassId[]

/** Every cell's loadout, by name: weapon+class. */
export const CELLS: Record<string, Loadout> = Object.fromEntries(WEAPON_IDS.flatMap((weapon) => CLASS_IDS.map((cls) => [`${weapon}+${cls}`, { hero: { weapon, cls } }])))

/** Points of win rate under the mean, past twice its standard error, at which a cell fails check 9. */
export const DEAD_GAP = 0.15
/** The share of winners' weapon and class picks from one of the two past which a cell fails check 10. */
export const ONE_POOL = 0.8
/** The share of runs offering the cell's bridge under which it fails check 12. */
export const BRIDGE_SEEN = 0.5

const pct = (x: number) => `${Math.round(100 * x)}`.padStart(3)
const share = (parts: number[]) => {
  const sum = parts.reduce((a, b) => a + b, 0) || 1
  return parts.map((p) => pct(p / sum)).join('/')
}

/** One line per cell, then the cells failing checks 9, 10 and 12. */
export function formatCross(played: Record<string, RunResult[]>): string {
  const rate = (rs: RunResult[]) => rs.filter((r) => r.won).length / Math.max(1, rs.length)
  const all = Object.values(played).flat()
  const mean = rate(all)
  const bridged = (cell: string) => {
    const { weapon, cls } = CELLS[cell].hero!
    return CARD_IDS.filter((id) => CARDS[id].classes?.includes(cls) && CARDS[id].bridges?.includes(weapon))
  }
  const fails: string[] = []
  const lines = Object.entries(played).map(([cell, rs]) => {
    const win = rate(rs)
    const se = Math.sqrt((win * (1 - win)) / Math.max(1, rs.length))
    const winners = rs.filter((r) => r.won).flatMap((r) => r.added)
    const pools = (['weapon', 'class', 'neutral'] as const).map((p) => winners.filter((a) => a.pool === p).length)
    const damage = rs.reduce((d, r) => [d[0] + r.damage.hit, d[1] + r.damage.stack, d[2] + r.damage.other], [0, 0, 0])
    // Health lost a battle on each arena kind against the cell's mean: what it loves and hates.
    const tolls = rs.flatMap((r) => r.tolls)
    const lost = (ts: typeof tolls) => ts.reduce((s, t) => s + (t.before - t.after) / t.most, 0) / Math.max(1, ts.length)
    const grounds = [...new Set(tolls.map((t) => t.ground))].filter((g) => tolls.filter((t) => t.ground === g).length >= 5).map((g) => ({ g, d: lost(tolls.filter((t) => t.ground === g)) - lost(tolls) }))
    grounds.sort((a, b) => a.d - b.d)
    const bridges = bridged(cell)
    const offered = rs.filter((r) => r.bridge.offered).length / Math.max(1, rs.length)
    const taken = rs.filter((r) => r.bridge.taken).length / Math.max(1, rs.length)
    const flags = [
      win < mean - Math.max(DEAD_GAP, 2 * se) && '9',
      pools[0] + pools[1] > 0 && Math.max(pools[0], pools[1]) / (pools[0] + pools[1]) > ONE_POOL && '10',
      bridges.length > 0 && offered < BRIDGE_SEEN && '12',
    ].filter(Boolean)
    if (flags.length) fails.push(`${cell} fails ${flags.join(', ')}`)
    const bridge = bridges.length ? `${bridges.map((id) => CARDS[id].name).join('/')} offered ${pct(offered)}% taken ${pct(taken)}%` : '-'
    const terrain = grounds.length > 1 ? `loves ${grounds[0].g}, hates ${grounds.at(-1)!.g}` : '-'
    return `${cell.padEnd(16)} ${pct(win)}% ±${pct(se)}  w/c/n ${share(pools)}  hit/stack/other ${share(damage)}  ${terrain.padEnd(32)} ${bridge}`
  })
  return [`mean ${pct(mean)}%; pools are winners' picks, weapon/class/neutral`, ...lines, '', fails.length ? fails.join('\n') : 'no cell fails checks 9, 10 or 12'].join('\n')
}
