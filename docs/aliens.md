# Aliens

How aliens are designed. Each kind lives in `core/aliens.ts`, its text there.

## Principles

1. **Show the blow before it lands.** An alien's intent says who it hits, for how much, and from where. A blow that lands later marks its tiles now. Losing to a hidden blow teaches nothing; losing to a shown one teaches the answer. [1] [2]
2. **One kind, one rule.** Each kind adds one rule a player can say in a sentence. Depth comes from kinds meeting each other and the ground, not from one kind's fine print. [2] [3]
3. **Every threat has an answer, and the answer is a card or a tile.** Each kind names the answer it tests: step out, knockback, Stun, burst, Block, cover. A threat no card or move answers is only damage. [2] [4]
4. **Roles, not stats.** A kind is a role first: brute, artillery, skirmisher, controller, lurker, soldier, support. Two kinds in one role must fight differently, or one goes. [5] [6]
5. **Mix roles so each covers another's weakness.** A pack pairs a role that pins the hero with one that punishes pinning: screens before artillery, swarms around a wind-up. One threat is a chore; two that pull apart are a choice. [3] [6] [7]
6. **The big blow is slow.** The more an attack hurts, the more warning it gives: a wind-up waits a turn, a set-up shot aims first. Fast attacks are small. [1] [8]
7. **Interrupting pays.** Killing, Stunning or moving an alien mid wind-up cancels or shifts its blow by a stated rule, so tempo cards have a target worth a turn. [1] [8]
8. **Telegraphs read at a glance.** Danger shows by tile color, line and pip before any word, and never hides another unit's intent. [2] [9]

## Taxonomy

An alien is a move pattern, an attack pattern and a telegraph, each one of a few:

- **Move.** *Holds* (never moves), *closes* (walks to its range at the round's start), *charges* (runs its move and strikes on its own turn, reaching move + 1), *keeps away* (stays out of the hero's reach), *pounces* (once, far, over walls), *burrows* (unseen until beside the hero).
- **Attack.** *Shot* (one target in range and sight), *melee* (adjacent), *area* (every tile around it), *line* (every tile down a line, the first human struck), *power* (a status in place of damage), *none*.
- **Telegraph.** *Now*: its intent shows who it hits this turn, for how much. *Wind-up*: it spends a turn marking tiles; next alien turn the blow lands on whoever stands there. Killing or [Stun]ning it cancels the blow; knocking it back carries the tiles with it.

## Roster

Role, then its one rule in short, the answer it tests, and the principles it serves most.

| Kind | Role | Move · attack · telegraph | Answer it tests | Principles |
|---|---|---|---|---|
| Grunt | artillery | closes · shot · now | cover, Block | 3 |
| Swarmling | minion | charges · melee · now | area hits | 4, 5 |
| Kinhound | skirmisher | charges · melee, more per ally adjacent to its target · now | knockback, keep apart | 5 |
| Sprinter | skirmisher | charges far · melee · now | Chill | 3 |
| Spitter | controller | closes · shot leaving Acid · now | movement | 3 |
| Psion | controller | keeps away · power: Panic · now | burst, reach | 7 |
| Caller | support | keeps away · none: other aliens gain Might each turn · now | burst, reach | 5, 7 |
| Burster | minion | charges · area on contact or death · now | kill at range, knockback | 3 |
| Brute | brute | charges · melee; charges whoever hits it · now | Block, knockback | 4 |
| Crusher | brute (elite) | charges · area, 2×, after a wind-up · wind-up | step out, Stun, knockback | 1, 6, 7 |
| Lancer | artillery | holds · line, 2×, after a set-up · wind-up | step off the line, cover, Stun | 1, 6, 7 |
| Turret | artillery | holds · shot · now | cover, movement | 3 |
| Dreadhorn | brute | charges · melee, harder and Knockback after a run · now | meet it first, keep off edges | 3 |
| Juggernaut | soldier | closes · shot; plates take 1 a hit · now | few big hits | 4 |
| Aegis | soldier | charges · melee; halves hits but adjacent · now | close in | 4 |
| Vise | soldier | charges · melee that Roots · now | kill first, Retreat early | 5 |
| Zealot | brute | charges · melee, harder as it is hurt · now | burst | 4 |
| Leaper | lurker | pounces once · melee · now | Block, keep near the fight | 4 |
| Burrower | lurker | burrows · melee · now | Block | 4 |
| Wraith | artillery | keeps away · shot; only Crits hurt it · now | Crit | 4 |
| Regenerator | soldier | closes · shot; heals unless Burning · now | Burn | 4 |
| Feeder | controller | closes · shot; grows on the hero's tricks · now | plain damage | 4 |
| Mirror | soldier | closes · shot at the hero's damage · now | Block | 4 |
| Incubator, Hive Node | spawner | holds · none · countdown | burst, reach | 1, 7 |
| Harvester, Husk | skirmisher | charges · melee; turns civilians · now | protect, kill first | 5 |

## Encounters

Each challenge pairs a role that pins the hero with one that punishes pinning (principle 5); the list is `FORCES` in `core/challenges.ts`.

- **Firing Line.** Lancers on the ridge behind charging kinhounds: dodging a line walks into the pack.
- **Big One.** A Crusher with escorts: swarmlings crowd the tiles it is about to slam.
- **Kill Box.** A packed cluster with a Caller at the back: every turn spent on the front makes it hit harder.
- **Iron Wall, Slog, Swarm, Scattered.** Armor, Mire, numbers and the clock; unchanged.

Every leg's Guardian is a Crusher: its slam is the fight's peak, shown a turn ahead (principles 1, 6). Bosses ignore [Stun], so its answers are stepping out and knockback.

## Sources

1. [Slay the Spire Wiki: Intent](https://slaythespire.wiki.gg/wiki/Intent)
2. [Into the Breach dev on UI design: sacrifice cool ideas for the sake of clarity](https://gamedeveloper.com/design/-i-into-the-breach-i-dev-on-ui-design-sacrifice-cool-ideas-for-the-sake-of-clarity-every-time-)
3. [Mike Stout, Trinity part 5: Setups](https://www.gamedeveloper.com/design/trinity-part-5-setups)
4. [Into the Breach design postmortem, GDC 2019](https://www.gdcvault.com/play/1025772/)
5. [Monster roles, D&D 4e Dungeon Master's Guide pp. 54–55](https://www.enworld.org/threads/monster-role-questions.223312)
6. [Enemy design in Death of a Wish](https://www.gamedeveloper.com/design/enemy-design-in-death-of-a-wish)
7. [Creature roles: how Flee, Mortals! helps you](https://www.dndbeyond.com/posts/1729-creature-roles-how-flee-mortals-helps-you)
8. [Bart Vossen, Enemy design and enemy AI for melee combat systems](https://gamedeveloper.com/design/enemy-design-and-enemy-ai-for-melee-combat-systems)
9. [Game Design Skills: enemy design](https://gamedesignskills.com/game-design/enemy-design/)
