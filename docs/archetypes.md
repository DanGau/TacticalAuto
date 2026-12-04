# Archetypes

How weapon and class pools build together, after Slay the Spire's archetypes [1]. Numbers live in `core/classes.ts` and `core/cards.ts`; `npm run -s sim -- --cross` reports each cell.

## Principles

1. **Weapon owns delivery.** How damage arrives, on five axes: **Hits** (per card), **Reach** (range, line of sight), **Area** (tiles), **Push** (Knockback, Pull), **Tempo** (cost, moves).
2. **Class owns riders and payoffs.** A class rule changes what each hit carries or what it rewards. Class cards rarely deal damage alone.
3. **Uniqueness is multiplication.** One class rule reads differently through each weapon's axes. The board is the third multiplier.
4. **Neither pool wins alone.** Weapon cards without a rider are plain damage; riders without delivery have nothing to ride. A viable deck takes from both.
5. **Simple rules.** Each rule is one line on one axis; depth comes from crossing them, not from long text.

Draw stays rare: Tactical Reload and Adrenaline. A card that moves, Aims or Blocks does only that.

## Weapons

Axes: L low, M mid, H high.

| Weapon | Hits | Reach | Area | Push | Tempo |
| --- | --- | --- | --- | --- | --- |
| Rifle | M | M | L | M | M |
| Sniper Rifle | L | H | L | L | L |
| Shotgun | M | L | M | H | M |
| SMG | H | L | L | L | H |
| Machine Gun | H | H | M | L | L |
| Twin Pistols | H | M | L | L | H |
| Hammer | L | L | H | H | M |
| Sword | M | L | M | L | H |
| Shield | L | L | L | M | L |
| Fists | M | L | L | H | H |

Delivery archetypes and key cards:

| Weapon | Archetypes | Key cards |
| --- | --- | --- |
| Rifle | Multi-hit, Displace, Kite | Double Tap, Barrage, Concussive Blast, Grapple Shot, Hit and Run, Frag Charge, Vault Shot |
| Sniper Rifle | Aim, Kite | Steady Aim, Bipod, Reposition, Railgun, Kill Shot, Called Shot, Vault Shot (Jump 3 to high ground, shoot) |
| Shotgun | Displace, Cleave | Slug Round, Concussive Blast, Point Blank, Scattershot (3 hits, range 2, area 1) |
| SMG | Multi-hit, Kite | Fan the Hammer, Barrage, Double Tap, Flank, Hit and Run |
| Machine Gun | Multi-hit, Aim, Cleave | Barrage, Bipod, Frag Charge, Railgun, Sweep (4 hits, 3-tile line) |
| Twin Pistols | Multi-hit, Kite | Fan the Hammer, Double Tap, Hit and Run, Grapple Shot |
| Hammer | Displace, Cleave | Uppercut, Shoulder Charge, Seismic Slam, Haymaker, Pounce |
| Sword | Cleave, Multi-hit, Armor | Whirlwind, Flurry (4 hits, range 1), Riposte, Take Cover, Pounce (Jump 3, hit adjacent) |
| Shield | Armor, Displace | Shield Wall, Riposte, Shoulder Charge, Shield Bash (its Strike: damage = Block) |
| Fists | Multi-hit, Displace | Point Blank, Uppercut, Combo (3 hits, Knockback 1) |

Shared enablers: Hot Loads (per hit), Bipod (Aim), Lure (Area, Displace), Follow Through (Moved this turn: more damage). Pounce is in every melee pool, Vault Shot in every gun's but the Shotgun's.

## Classes

| Class | Rule | Rider and payoff cards | Non-damage cards |
| --- | --- | --- | --- |
| Vanguard | Moved by a card this turn, Jump included: hits deal 2 more damage. | Charge, Heroic Leap (Jump 4) | Rally, Jump Jets (Jump 4, Block 3), Momentum (Move 2, Block 4) |
| Powerhouse | End of turn, not moved by a card: Block becomes **Armor**, to at most 10. | Ground Slam, Iron Hide, Meteor Strike, Bulwark Slam (deal Armor) | Plating, Brace (Block 8, Aim 4) |
| Deadeye | First hit each turn: **Mark** 1. Unspent **Aim** is kept. | Headshot, Spotter Drone, Lock-On Beacon, Executioner's Cut (range 1, 3 more damage per Mark) | Hunter's Mark, Range Finder (next attack 3 more range) |
| Beacon | Per tile of **Retreat**, gain **Block** 1. On kill, heal 2. | Holy Shield, Blinding Light, Rebuke (deal Block to an adjacent alien) | Healing Light, Field Medic |
| Gadgeteer | Each tile an area attack hits gets a **Turret**: end of turn, deal 2 to the alien on it; at most 8. | Drone Strike, Shock Coil | Designator (Turrets on the target's tile and adjacent), Turret Drop (Turrets under the 2 nearest aliens), Overclock |
| Pyro | On hit, apply **Burn** 1. At most 3 per card. | Fireball, Flame Jet, Napalm Sprayer, Ignite (**Consume** Burn, deal 3 per stack) | Spore Rounds, Firebreak (fire on the target's tile and adjacent) |
| Cryo | **Chilled** aliens take **Knockback** 1 more. **Impact** on water with Chill: **Freeze**. | Frost Ray, Flash Freeze, Cryo Coil, Shatter Charge, Cold Snap (Chill 3, then deal 2 per Chill) | Frost Snare, Ice Wall (Chill 2; ice wall behind the target) |
| Phantom | Hits from behind on a **Marked** alien deal the card's damage 2×, at most 10 more. | Backstab, Cloak, Lock-On Beacon, Mark the Prey (Mark 2, range 6) | Shadow Step (Jump 4 over its guards), Cloak |

An alien faces the way it last walked; driven, it turns away from the hero. A hit out of **Cloak** counts as from behind. A Phantom's move toward a Marked alien ends behind it. Deadeye's Mark lands after its card's Knockback.

## Matrix

Each cell: the build and its play pattern. **Bridge** names the card a cell needs.

| | Vanguard | Powerhouse | Deadeye | Beacon | Gadgeteer | Pyro | Cryo | Phantom |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Rifle | Skirmisher: Flank or Vault Shot, then Double Tap moved | Gun nest: hold a lane, Frag behind Armor | Marksman: Mark, then Barrage on it | Fall-back fire: Hit and Run banks Block | Grenadier: Frag lays Turrets | Tracer fire: 3 Burn per Barrage | Push line: Concussive slides Chilled far | Picket: Grapple to turn it, shoot its back |
| Sniper Rifle | Drop shot: Jump Jets to high ground, Railgun. **Bridge**: Momentum | Bunker: Bipod, Armor, kept still. **Bridge**: Brace | Deadshot: kept Aim stacks to one Railgun | Overwatch: Retreat, Block, Aim again | Painter: mark a cluster for Turrets. **Bridge**: Designator | Detonator: few big Burns, Ignite to cash. **Bridge**: Ignite | Pin shot: Chill, then Freeze at range | Assassin: Mark at range, Shadow Step behind |
| Shotgun | Breacher: Rush, Slug into a wall | Doorkeeper: hold the choke, Slug what enters | Close Mark: Point Blank Marks, Slug cashes | Recoil: Slug, Retreat, Block | Spread mines: Scattershot carpets Turrets | Dragon's breath: Scattershot Burns a cluster | Ice ram: Chilled aliens slide into water | Back blast: Slug turns it, step behind |
| SMG | Run and gun: Flank, Fan the Hammer moved | Spray wall: Fan behind Block. **Bridge**: Brace | Hose Mark: one Mark, many hits on it. **Bridge**: Range Finder | Strafe: Hit and Run loops Block | Zone spray: Barrage onto Turret tiles. **Bridge**: Designator | Wildfire: stacks per hit, cap per card | Frost spray: Chill fast, Concussive to Freeze. **Bridge**: Cold Snap | Shiv gun: behind, Fan on Marked |
| Machine Gun | Walking fire: short move, Sweep | Emplacement: Armor and Barrage, never moves | Suppress: Bipod and Mark, Railgun | Covering fire: Sweep, Retreat behind it | Killing field: Sweep lines of Turrets | Firewall: Sweep Burns a line | Ice line: Sweep Chills, Lure into water | Crossfire: Mark, flank with Shadow Step. **Bridge**: Shadow Step |
| Twin Pistols | Gunslinger: Flank, Fan moved | Duelist stance: Double Tap behind Armor. **Bridge**: Brace | Quickdraw: Called Shot, Fan on Mark | Dancer: Hit and Run, heal on kills | Trick shots: Grapple into Turret tiles. **Bridge**: Designator | Tracer pistols: Burn on every hit | Pistol chill: Frost Ray, Grapple into water | Shadow duelist: Grapple turns it, Fan its back |
| Hammer | Wrecker: Shoulder Charge, Impact Block | Anvil: Seismic Slam from a held tile | Execute: Haymaker on Marked. **Bridge**: Executioner's Cut | Pulse: Seismic, Retreat, Rebuke | Quake: Seismic lays a ring of Turrets | Cluster fire: knockback spreads Burn into packs | Shatter: Chilled knocked far, Freeze or fall. **Bridge**: Shatter Charge (Thaw) | Crusher: knock it, then behind. **Bridge**: Lock-On Beacon (Lock Lost) |
| Sword | Blitz: Pounce over the line, Flurry moved | Riposte wall: Block to Armor, Riposte | Duel: Flurry on Marked. **Bridge**: Executioner's Cut | Guardian: Take Cover, Riposte | Blade ring: Whirlwind lays Turrets | Flame blade: Flurry Burns, Whirlwind spreads | Frostbite: Flurry Chills to Freeze. **Bridge**: Cold Snap | Ronin: behind, Flurry on Marked |
| Shield | Battering ram: Shoulder Charge in, Impact Block | Fortress: Shield Wall to Armor, Bulwark Slam | Shield throw: Mark, then Shield Bash. **Bridge**: Range Finder | Aegis: Block, heal, outlast | Bastion: Turret Drop, hold the line | Brand: Shield Bash Burns, Ignite. **Bridge**: Ignite | Glacier: Ice Wall, Chilled into walls | Bodyguard: Shove to turn it, Bash its back. **Bridge**: Lock-On Beacon |
| Fists | Brawler: Rush, Combo moved | Iron fist: plant, Combo for Armor | Pressure points: Combo on Marked. **Bridge**: Executioner's Cut | Clinch: Combo, Retreat, Block | Sapper: Uppercut into Turret tiles. **Bridge**: Turret Drop | Burning fists: Combo stacks 3 Burn | Ice fist: Uppercut Chilled into water | Prowler: behind, Combo on Marked |

Bridges by count: Designator 3, Executioner's Cut 3, Brace 3, Lock-On Beacon 2, Range Finder 2, Cold Snap 2, Ignite 2, others 1.

## Board

| Terrain | Favours | Why |
| --- | --- | --- |
| Water | Cryo × Push (Hammer, Shotgun, Fists) | Knocked in with Chill: Freeze |
| Ledges, chasms | Vanguard, Cryo × Push | Falls; Chill slides further; Jump crosses them |
| Walls | Shotgun, Hammer, Shield | Impact |
| High ground | Deadeye, Sniper Rifle, Machine Gun | Reach and Crit |
| Swamp gas, fuel | Pyro × Area | Burn spreads |
| Choke points | Powerhouse, Gadgeteer | Holding still; Turrets on one lane |
| Open ground | Phantom, Beacon × Kite | Room to circle and Retreat |

## Guardrails

1. **Per-hit riders cap per card.** Pyro's 3 Burn per card stops Multi-hit × Pyro from dwarfing the rest; Hot Loads stays the one uncapped per-hit scaler.
2. **Single-hit weapons get per-stack payoffs.** Ignite, Cold Snap, Executioner's Cut and Kill Shot pay per stack, so few big hits match many small ones.
3. **Each class rule needs a weapon axis.** Vanguard needs Tempo, Gadgeteer Area, Cryo Push, Phantom Reach or Tempo. A missing axis takes a bridge, never a dead cell.
4. **Cancels steer hybrids.** Quench (Burn and Chill), Thaw (Displace a Frozen alien) and Lock Lost (Displace a Marked one) punish mixing until the bridge: Thermal Shock, Shatter Charge, Lock-On Beacon.
5. **Classes rarely deal damage alone.** A class card's damage is at most a weapon common's; its value is the rider.
6. **Bridges are commons or rares,** class cards offered twice as often to the weapons they bridge, being in both pools, so a cell's bridge turns up in a run.

## Checklist

Starting deck (weapon):
1. Plays the weapon's shape.
2. Works with no class: plain, but wins easy fights.
3. Has a reason to move: guns Advance and Fall Back, melee Defend.
4. Leaves axis gaps for rewards.

Class rule:
5. One line, always on, touching most hits or turns.
6. Reads differently through each weapon.
7. Deals no damage alone.

Each cross:
8. Has a name and a play pattern.
9. Viable: near the mean win rate, no dead cells.
10. Its best version takes from both pools.
11. The class's needed weapon axis is present or bridged.
12. Its bridge turns up in runs.

Guards:
13. Per-hit riders cap per card.
14. Single-hit weapons get per-stack payoffs.
15. Cancels make mixing a choice; bridges unlock it.
16. Each cross has terrain it loves and hates.

## Sources

1. [Slay the Spire Wiki: Ironclad cards](https://slaythespire.wiki.gg/wiki/Ironclad_Cards)
