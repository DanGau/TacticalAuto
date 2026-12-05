# TacticalAuto

An isometric roguelike deck-builder on a tactical board. Premise: [docs/premise.md](docs/premise.md). Card rules: [docs/cards.md](docs/cards.md). The hand on screen: [docs/hand.md](docs/hand.md). Archetypes: [docs/archetypes.md](docs/archetypes.md). Aliens: [docs/aliens.md](docs/aliens.md). Design principles for new mechanics: [docs/game-design.md](docs/game-design.md). Decisions: [docs/decisions/](docs/decisions/).

Architecture rules: [docs/architecture/CLAUDE.md](docs/architecture/CLAUDE.md). Read before designing or writing code.

## Rules

1. **Agent first.** The agent does all the work: code, tests, installs, setup, debugging, bug fixes. The human supplies judgment and taste only.
2. **Brevity.** Code, comments, docs, commits, and replies follow the [brevity skill](.claude/skills/brevity/SKILL.md). Don't document decisions not made, things that don't exist, or detail nobody asked for.
3. **Enforce mechanically.** If a linter, type, test, or hook can enforce a rule, it does. Model judgment is for open-ended problems.
4. **No memorial to the old way.** When behavior changes, the old behavior is absent: no legacy names, shims, commented-out code, or "previously we". History lives in git.
5. **Progressive disclosure.** This file stays under 50 lines. Detail goes in `docs/`, linked from here.
6. **Commit and push after every change**, straight onto `main`.
7. **End every reply with the game link:** https://dangau.github.io/TacticalAuto/
8. **Design review.** A UI change is done when a designer would be proud of it: [docs/design-review.md](docs/design-review.md).

## Commands

Run in `app/`.

- `npm run check` — lint, typecheck, the built game loading with no error (`npm run smoke`), tests, and sim batches: no battle stuck, and the strategic bot can win runs.
- `npm run -s sim -- --runs=500 --bot=random` — bots play runs in Node and print a report.
- `npm run -s sim -- --runs=100 --bot=all --doctrine=blades` — the same, the hero holding a doctrine from the start.
- `npm run -s sim -- --runs=100 --bot=all` — every bot strategy on the same seeds, ranked.
- `npm run -s sim -- --runs=20 --cross` — the strategic bot on every weapon × class cell, same seeds: win rate ± se, winners' picks by pool, damage per hit vs per stack, arena kinds loved and hated, bridges offered and taken; flags [archetype checks](docs/archetypes.md#checklist) 9, 10 and 12.
- `npm run -s sim -- --runs=100 --bot=strategic --diagnose` — battles by challenge and leg: wins, health lost and Energy left unspent, saying of what is off whether the game or the bot is at fault.
- `npm run -s tsx -- src/sim/encounter.ts --runs=30 [--cards=a,b]` — the challenge lab: each challenge by leg and rung, the strategic bot playing the starter deck and each card added.
- `npm run -s sim -- --runs=100 --deck` — the strategic bot keeping a lean deck, skipping every card, and taking every offer, on the same seeds: does skipping pay.
- `npm run -s exam -- --seeds=150 --loadouts=a+b,a+b+c [--escorts=hp]` — the exam lab: a fixed hero per loadout against each Guardian exam and a late elite; rounds to fell it, health lost, and each combo's synergy ± se.
- `npm run -s sim -- --runs=100 --rest` — each safehouse and medkit on offer played on both ways, by health and leg, and fixed rest policies on the same seeds.
- `npm run -s sim -- --runs=60 --loadouts=nanites,overkill+volatile` — the strategic bot holds each relic or gear effect (`+` pairs them) from the start, against none on the same seeds: win difference, synergy of pairs, healing a battle. `--power` plays every single.
- `npm run test -- <files>`, `npm run tsx -- <script>` — run tests or a script under a deadline that kills it if it hangs. A hook blocks running `vitest` or `tsx` directly.
- `npm run -s eye -- <command>` — play and screenshot the game in a headless browser. Commands: `app/eye/eye.ts`. One server and browser serve all worktrees; `eye -- stop` ends them.
- `npm run -s eye -- play eye/hand.json` — fails unless a turn opens with a line from each alien about to strike the hero, the fanned hand fits the screen with each cost and name showing, a card hovered rises clear of the rest and reads whole, each card shows its target and plays on it at a click, an Any card asks for one, End Turn takes a click, an attack with no target is greyed, Advance lights its tiles, previews the hero on one and the aliens' answer, and plays on a second tap to bring the target in reach, and Fall Back plays on a tile, on phone, landscape phone and desktop.
- `npm run -s eye -- play eye/preview.json` — fails unless a card picked up shows its ghosts and health chunks and changes nothing, cancels, and plays once by a second tap, the board or a drag; Fall Back previews and plays on the tile chosen, and Pounce on a tile past a wall of aliens, the hero's ghost and their answer shown; at three sizes.
- `npm run -s eye -- play eye/zoom.json` — fails unless a card picked up (melee, long range, area, a move with its tile) or hovered brings the hero and every tile it reaches on screen, clear of the hand and definitions, a tile 28px wide or more, at three sizes.
- `npm run -s eye -- play eye/charge.json` — fails unless a melee alien out of reach intends ➜ ⚔, its run lined to the hero, and a move card's preview shows its charge, at three sizes.
- `npm run -s eye -- play eye/telegraph.json` — fails unless a Crusher's wind-up shows its tiles and a Lancer's set-up its line, a Fall Back out of the tiles previews and plays with no slam landing, at three sizes.
- `npm run -s eye -- play eye/advance.json` — fails unless a battle with no alien in reach advances by itself with Stop showing, returns control with a fresh hand once an alien is in reach, and Stop gives the next turn, at three sizes.
- `npm run -s eye -- play eye/card-reward.json` — fails unless each reward card and Skip take a click, at the same sizes.
- `npm run -s eye -- play eye/safehouse.json` — fails unless a safehouse upgrades the card picked, or rests for 30% of max HP, at three sizes.
- `npm run -s eye -- play eye/shop.json` — fails unless a shop's Remove a card takes the card picked out of the deck, at three sizes.
- `npm run -s eye -- play eye/hero-pick.json` — fails unless each of the 3 heroes opens their portrait beside the starting deck, and Back and Deploy take a click, at the same sizes.
- `npm run -s eye -- play eye/keywords.json` — fails unless hovering and holding each card in hand, rewards, shop, deck and hero view shows its definitions on screen, clear of it and its target, and plays nothing, at three sizes.
- `npm run -s eye -- play eye/gear-swap.json` — fails unless the gear swap sits centred, its cards equal, at five screen sizes.
- `npm run dev` — serve the game for a human. Each push to `main` also deploys it to https://dangau.github.io/TacticalAuto/.
