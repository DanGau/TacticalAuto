// Introductions to kinds a player meets for the first time.
import { ALIENS, alienStats, type AlienKind } from '../core/aliens'
import type { Battle } from '../core/battle'
import type { GameEvent } from '../core/combat-event'
import { alienBlock } from './sheet'

const KEY = 'metAliens'

/** Kinds this player has been introduced to, kept in the browser across runs. */
const met: Set<AlienKind> = (() => {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]') as AlienKind[])
  } catch {
    return new Set()
  }
})()

/** Whether the player knows this kind: it needs no introduction, or has had one. */
const known = (kind: AlienKind) => !ALIENS[kind].intro || met.has(kind)

/** The kinds the player has not met among the aliens `events` brought into view. */
export function newcomers(battle: Battle, events: GameEvent[]): AlienKind[] {
  const ids = events.flatMap((e) => (e.type === 'reveal' || e.type === 'wave' ? e.units.map((u) => u.id) : e.type === 'spawn' ? [e.unit.id] : []))
  const kinds = ids.flatMap((id) => battle.units.find((u) => u.id === id)?.kind ?? [])
  return [...new Set(kinds)].filter((kind) => !known(kind))
}

/** Each introduced kind's portrait, drawn on a 200 by 200 canvas. */
const PORTRAITS: Partial<Record<AlienKind, string>> = {
  juggernaut: `<ellipse cx="100" cy="120" rx="62" ry="58" fill="#5d626b"/>
    ${[0, 1, 2, 3].map((i) => `<rect x="${44 + i * 28}" y="${66 + (i % 2) * 10}" width="34" height="78" rx="6" fill="#8a8f99" stroke="#3b3f46" stroke-width="3"/>`).join('')}
    <rect x="76" y="44" width="48" height="26" rx="8" fill="#6c717b"/><rect x="86" y="54" width="28" height="5" fill="#ff5555"/>`,
  incubator: `<ellipse cx="100" cy="112" rx="52" ry="68" fill="#d8c27a" opacity="0.9"/>
    <path d="M70 70 Q90 100 76 140 M126 64 Q112 104 130 150 M100 46 Q104 90 96 176" stroke="#8a6d2a" stroke-width="3" fill="none"/>
    <ellipse cx="100" cy="116" rx="26" ry="34" fill="#5a3a1a" opacity="0.6"/><circle cx="92" cy="104" r="4" fill="#ffd166"/><circle cx="108" cy="104" r="4" fill="#ffd166"/>`,
  wraith: `<path d="M100 30 C150 40 150 110 140 170 Q120 150 110 175 Q100 150 90 175 Q80 150 60 170 C50 110 50 40 100 30Z" fill="#b8c8ff" opacity="0.45"/>
    <path d="M100 48 C134 56 132 104 126 140 Q100 126 74 140 C68 104 66 56 100 48Z" fill="#dfe6ff" opacity="0.35"/>
    <ellipse cx="88" cy="86" rx="6" ry="9" fill="#fff"/><ellipse cx="112" cy="86" rx="6" ry="9" fill="#fff"/>`,
  burrower: `<rect x="0" y="140" width="200" height="60" fill="#3a2a1c"/><path d="M30 142 Q100 70 170 142Z" fill="#5c412a"/>
    <ellipse cx="100" cy="112" rx="36" ry="30" fill="#9c6b3f"/><circle cx="88" cy="104" r="5" fill="#ffd166"/><circle cx="112" cy="104" r="5" fill="#ffd166"/>
    ${[56, 74, 126, 144].map((x) => `<path d="M${x} 142 L${x + (x < 100 ? -10 : 10)} 96 L${x + (x < 100 ? 6 : -6)} 142Z" fill="#e8dcc0"/>`).join('')}`,
  feeder: `<ellipse cx="100" cy="110" rx="64" ry="62" fill="#c23b6e"/><circle cx="100" cy="118" r="38" fill="#2a0f1a"/>
    ${Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2
      const [x, y] = [100 + 38 * Math.cos(a), 118 + 38 * Math.sin(a)]
      const [tx, ty] = [100 + 24 * Math.cos(a), 118 + 24 * Math.sin(a)]
      return `<path d="M${x - 5 * Math.sin(a)} ${y + 5 * Math.cos(a)} L${tx} ${ty} L${x + 5 * Math.sin(a)} ${y - 5 * Math.cos(a)}Z" fill="#f4e6d0"/>`
    }).join('')}
    <circle cx="74" cy="66" r="6" fill="#ffd166"/><circle cx="126" cy="66" r="6" fill="#ffd166"/>`,
  regenerator: `<circle cx="100" cy="112" r="74" fill="none" stroke="#2fc7a0" stroke-width="3" opacity="0.4"/>
    <ellipse cx="100" cy="112" rx="50" ry="58" fill="#2fc7a0"/>
    <path d="M70 90 L130 130 M76 140 L124 84" stroke="#1a6b56" stroke-width="5" stroke-dasharray="6 4"/>
    <circle cx="86" cy="86" r="5" fill="#10141c"/><circle cx="114" cy="86" r="5" fill="#10141c"/>`,
  sprinter: `${[60, 90, 120].map((y) => `<line x1="10" y1="${y}" x2="70" y2="${y}" stroke="#f2e04b" stroke-width="3" opacity="0.5"/>`).join('')}
    <path d="M60 150 L110 60 L160 70 L130 100 L150 160 L120 120Z" fill="#f2e04b"/><circle cx="140" cy="76" r="5" fill="#10141c"/>`,
  hiveNode: `<path d="M40 170 Q30 90 80 60 Q120 30 150 70 Q180 110 160 170Z" fill="#6b3fa0"/>
    ${[[80, 100], [118, 86], [104, 130], [140, 126], [70, 146]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="10" fill="#2a1540"/>`).join('')}
    ${[[30, 186], [176, 182], [100, 190]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="6" fill="#3f8f4a"/>`).join('')}`,
  mirror: `<path d="M100 26 L156 100 L100 178 L44 100Z" fill="#e6f0ff" opacity="0.85"/><path d="M100 26 L156 100 L100 100Z" fill="#fff" opacity="0.6"/>
    <path d="M100 70 Q112 70 112 84 Q112 96 100 96 Q88 96 88 84 Q88 70 100 70Z M84 140 Q84 104 100 104 Q116 104 116 140Z" fill="#4a5a78" opacity="0.7"/>`,
  turret: `<path d="M50 180 L70 130 L130 130 L150 180Z" fill="#3b4a42"/><ellipse cx="100" cy="116" rx="44" ry="30" fill="#5f7a6a"/>
    <rect x="120" y="100" width="66" height="12" rx="4" fill="#2a332e"/><rect x="120" y="116" width="66" height="12" rx="4" fill="#2a332e"/><circle cx="92" cy="108" r="7" fill="#ff5555"/>`,
  harvester: `<ellipse cx="100" cy="104" rx="34" ry="44" fill="#7a2fd1"/>
    ${[[-1, 60], [1, 60], [-1, 100], [1, 100]].map(([s, y]) => `<path d="M${100 + s * 28} ${y} Q${100 + s * 80} ${y - 30} ${100 + s * 70} ${y + 50}" stroke="#4a1a80" stroke-width="7" fill="none"/>`).join('')}
    <path d="M86 140 L92 176 L100 146 L108 176 L114 140Z" fill="#4a1a80"/><circle cx="90" cy="88" r="5" fill="#ffd166"/><circle cx="110" cy="88" r="5" fill="#ffd166"/>`,
  leaper: `<path d="M30 170 Q70 150 90 120 L60 80 Q90 90 104 110 L120 60 Q150 70 150 100 L176 92 L150 124 Q140 150 170 176" fill="#38d6c9"/>
    <circle cx="136" cy="80" r="6" fill="#10141c"/><path d="M20 190 Q100 20 190 60" stroke="#38d6c9" stroke-width="3" fill="none" stroke-dasharray="8 8" opacity="0.5"/>`,
  vise: `<ellipse cx="100" cy="124" rx="46" ry="52" fill="#4a7bd8"/>
    ${[-1, 1].map((s) => `<path d="M${100 + s * 40} 100 Q${100 + s * 90} 70 ${100 + s * 74} 30 L${100 + s * 56} 52 Q${100 + s * 70} 74 ${100 + s * 44} 88Z" fill="#2c4f96"/>`).join('')}
    <circle cx="88" cy="104" r="5" fill="#ffd166"/><circle cx="112" cy="104" r="5" fill="#ffd166"/>`,
  dreadhorn: `<ellipse cx="100" cy="128" rx="72" ry="50" fill="#7a2e1e"/><ellipse cx="60" cy="110" rx="34" ry="30" fill="#5a1e12"/>
    <path d="M40 96 Q10 70 30 40 Q40 76 60 88Z M56 84 Q60 50 86 40 Q72 66 72 88Z" fill="#e8dcc0"/><circle cx="52" cy="106" r="5" fill="#ff5555"/>`,
  aegis: `<ellipse cx="100" cy="120" rx="40" ry="56" fill="#8a7430"/>
    <path d="M60 50 L140 50 L140 120 Q140 160 100 180 Q60 160 60 120Z" fill="#d4b44a" stroke="#6a5a20" stroke-width="5"/>
    <path d="M100 66 L100 160 M72 104 L128 104" stroke="#6a5a20" stroke-width="5"/>`,
  zealot: `<path d="M100 20 Q120 60 150 50 Q140 90 170 100 Q130 110 140 150 Q110 130 100 180 Q90 130 60 150 Q70 110 30 100 Q60 90 50 50 Q80 60 100 20Z" fill="#ff8a3d" opacity="0.6"/>
    <ellipse cx="100" cy="112" rx="40" ry="46" fill="#e8332a"/><path d="M80 96 L96 104 M120 96 L104 104" stroke="#10141c" stroke-width="5"/>`,
  crusher: `<rect x="20" y="160" width="160" height="30" fill="#ff5a5a" opacity="0.25"/><ellipse cx="100" cy="128" rx="58" ry="42" fill="#8c3a5a"/>
    ${[-1, 1].map((s) => `<path d="M${100 + s * 46} 110 Q${100 + s * 76} 60 ${100 + s * 52} 28 L${100 + s * 30} 40 Q${100 + s * 48} 70 ${100 + s * 30} 100Z" fill="#5c2238"/>`).join('')}
    <circle cx="86" cy="116" r="5" fill="#ffd166"/><circle cx="114" cy="116" r="5" fill="#ffd166"/>`,
  lancer: `<line x1="20" y1="70" x2="196" y2="70" stroke="#ff5a5a" stroke-width="3" stroke-dasharray="10 6" opacity="0.7"/>
    <path d="M60 180 L80 120 L120 120 L140 180Z" fill="#4a6a78"/><ellipse cx="100" cy="104" rx="30" ry="26" fill="#9ad0e6"/>
    <rect x="96" y="64" width="90" height="10" rx="4" fill="#2a3a42"/><circle cx="92" cy="98" r="6" fill="#ff5555"/>`,
  caller: `${[34, 50, 66].map((r) => `<path d="M${100 - r} ${70 - r / 3} Q100 ${40 - r} ${100 + r} ${70 - r / 3}" stroke="#f0a8ff" stroke-width="3" fill="none" opacity="0.6"/>`).join('')}
    <ellipse cx="100" cy="130" rx="34" ry="46" fill="#f0a8ff"/><ellipse cx="100" cy="104" rx="14" ry="10" fill="#3a1a40"/>
    <circle cx="88" cy="132" r="4" fill="#10141c"/><circle cx="112" cy="132" r="4" fill="#10141c"/>`,
}

/**
 * The first time the player meets a kind: a full screen of its portrait, its name and one calm line on what it will do,
 * until the player acknowledges it.
 */
export function introduce(kind: AlienKind): Promise<void> {
  met.add(kind)
  try {
    localStorage.setItem(KEY, JSON.stringify([...met]))
  } catch {
    // The introduction plays again next time.
  }
  const screen = document.createElement('div')
  screen.className = 'intro'
  screen.innerHTML = `<svg viewBox="0 0 200 200" aria-hidden="true">${PORTRAITS[kind] ?? ''}</svg><small>New foe</small><p>${ALIENS[kind].intro}</p>${alienBlock(kind, alienStats(kind, 0, 0))}<button>Understood</button>`
  document.body.append(screen)
  return new Promise((resolve) =>
    screen.querySelector('button')!.addEventListener('click', () => {
      screen.remove()
      resolve()
    }),
  )
}
