# 0001: Gothic dungeon crawl, room by room

Status: proposed (theme is Dan's call)
Date: 2026-12-05

## Problem
Pick the theme and encounter frame before designing maps and encounters. Today's open terrain and scattered aliens give fights poor flow.

## Goals
The largest interested audience, encounters that flow, and art a small team can make.

## Non-goals
Monetization, platform, the card and positioning rules (kept as they are).

## Requirements
| ID | Priority | Weight | Requirement | Test | Source |
|---|---|---|---|---|---|
| R1 | P0 | — | Fits D&D-style grid tactics: cards, positioning, telegraphed intents | The core loop works unchanged | Dan: "core mechanics ... very D&D based" |
| R2 | P1 | 5 | Audience size | Steam sales of the closest comparables | Dan: "the most interested audience" |
| R3 | P1 | 5 | Encounter flow | Maps and enemy placement make a fight from the first turn, without walking | Dan: "the maps ... don't quite help with the flow" |
| R4 | P2 | 3 | Art a small team can make | Reusable tile kit, few unique models | Inferred |
| R5 | P2 | 3 | Distinct | Not read as a clone of one game | Inferred |
| R6 | P3 | 2 | Low rework | Share of current content kept | Inferred |

## Options
- **A. Alien invasion, open terrain (current).** XCOM's audience; long walks between fights, a direct XCOM comparison.
- **B. Aliens indoors (buildings, ships).** Keeps the story; tight rooms; Warhammer look-alike risk.
- **C. Classic fantasy dungeon.** Rooms and doors; cheapest kit; most crowded look.
- **D. Gothic dark-fantasy dungeon.** C with a mood: dread, corruption, a ruined place. The genre's ceiling (Darkest Dungeon, Slay the Spire).
- **E. Medieval SWAT.** Breach puzzles at each door; the one medieval re-theme on record sold poorly.
- **F. Original superheroes.** Varied powers; no unlicensed hit exists.
- **G. Modern occult breach.** A SWAT crew against the uncanny in buildings; Tactical Breach Wizards' niche.
- **H. Weird west.** Towns, mines, occult; steady mid-size sales.

## Matrix
Scores 0–5 × weight. All sourced (sales) or judged.
| Req | A | B | C | D | E | F | G | H |
|---|---|---|---|---|---|---|---|---|
| R1 | pass | pass | pass | pass | pass | pass | pass | pass |
| R2 ×5 | 3 (XCOM 2 1.6–3.2M; sci-fi deck-builders ~100K) | 3 | 4 (Slay the Spire 5–8M; generic fantasy 100–300K) | 5 (Darkest Dungeon 3.4M, Inscryption 2.7M) | 2 (Knights in Tight Spaces ~20K vs Fights 87K) | 1 (Capes ~13–27K; Midnight Suns underperformed) | 3 (Tactical Breach Wizards 281K) | 3 (Desperados III 598K) |
| R3 ×5 | 1 | 5 | 5 | 5 | 5 | 3 | 5 | 3 |
| R4 ×3 | 2 | 4 | 4 | 3 | 4 | 1 | 4 | 3 |
| R5 ×3 | 1 | 2 | 1 | 3 | 3 | 3 | 4 | 4 |
| R6 ×2 | 5 | 4 | 2 | 2 | 2 | 3 | 3 | 2 |
| Total | 39 | 66 | 64 | **72** | 60 | 38 | 70 | 55 |

## Decision
D: a gothic dungeon crawl, mostly small rooms entered through a door, an occasional large hall. It has the strongest sales evidence and the room frame fixes encounter flow. Runner-up G (70): modern occult breach. It flips to G if being distinct outweighs audience, or if keeping the modern city art matters. The frame matters more than the theme: B, C, D, E and G all score 5 on flow; A and F don't.

## Revisit when
Dan rejects dark fantasy on taste; or a playtest shows rooms make fights samey; or new sales data contradicts R2.
