# Cards

Every action the hero takes in a battle is a card, after Slay the Spire [1]. The hero's own move is automatic; cards attack, defend, move and build. Numbers live in `core/cards.ts` and `core/turn.ts`.

## A round

1. **Move.** The ranged aliens move, then the hero's automatic move.
2. **Play.** The hero's Block falls to 0, it gains its Energy and draws to its hand. The player plays cards, then ends the turn. The hand is discarded, but a card with **Retain** stays.
3. **Enemy.** Each alien acts on its intent, as the board then stands; a melee alien runs, then strikes.

A turn with no alien in the fight passes by itself: no alien means to strike or panic a human and none revealed stands within the hero's range and 3. The hero walks on, Block falls to 0, and it gains no Energy and draws nothing, so the deck cycles only on turns played. Control returns, with a fresh hand, once an alien is in the fight; Stop gives the player the next turn.

The draw pile is the deck, shuffled at the start of a battle. When it runs out, the discard pile is shuffled into it. A card with **Exhaust** leaves the battle once played.

## The hero's automatic move

With an alien in the fight, the hero walks toward the nearest tile from which its weapon has a shot, by its class's or weapon's way: a melee hero closes in, a sniper keeps its distance. With none, it marches on its goal. It never attacks on its own. A card that moves the hero adds to this move, to a tile the player chooses.

## Intents

Over each engaged alien its intent shows, as in Slay the Spire: **Attack** with the damage it would deal and its target, **Panic** or **Hatch** for a power, or **Move** when it has no shot. Intents read the board as it stands and change as cards move the hero or the aliens. An alien whose target is out of its reach when its turn comes does not attack. So a card that moves the hero out of reach, or knocks an alien away, answers an intent as Block does. A dashed line runs from each alien about to strike the hero to it, and the hero's board shows the total, ⚠.

A melee alien charges: on its turn it runs its move and strikes, so it reaches its move plus 1, and its intent says ➜ ⚔ with a grey line of its run. A ranged alien moves at the round's start and shoots after the hero's turn from where it stands, so cover and sight lines answer it. A Turret, Incubator or Hive Node never moves.

## Playing a card

A click or tap picks a card up; the same again, a click on the board, or dragging the card there plays it. Escape, a right-click, the hand's empty space or another card puts it down. An **Any** card previews the alien pointed at, or tapped once, and plays on the next.

Picked up, or under the mouse, a card previews on the board what playing it does: ghosts where units end, the HP, Block, Armor, stacks and Energy after, kills, intents answered, tiles changed. `core/preview.ts` plays it on copies of the battle, so every rule is in it. It tells what happens without a lucky roll, and marks with 💥 what one may add. It knows nothing of an unseen alien but its glow, nor of the draw pile's order.

## Moving by card

A card with **Move**, **Jump** or **Retreat** asks for a tile. A Jump leaps to any free tile within N, over units, walls and heights; it counts as a Move, so Vanguard's rule and every "Moved this turn" payoff read it. There is no Dash: a step then a hit is Move. Picked up, it lights each tile it reaches: within its Move or Jump, those from which an attack has a target; within its Retreat, those no nearer the aliens. A tile tapped, or under the mouse, previews the hero there and the aliens' answer: a line from each alien that strikes it this turn, a charge's run grey, and from each ranged alien that will move into reach, its way there, its board saying ➜ ⚔ and what it then deals. A second tap plays the card. A Phantom chooses for itself whether to end behind a Marked alien. Bots take the tile best for a shot, or for a Retreat the one the intents deal least.

## Card types

- **Target.** A card that hits an alien opens with whom it hits ("**Highest HP**: Deal 12 damage."), and hits that alien, the nearest of equals. Only those in range and line of sight count. Conditions are assigned in `core/cards.ts`: shotguns hit the nearest, snipers the highest HP or farthest, executes the lowest HP, areas where most aliens are caught. **Marked** and **Burning** need one. **Any**, on rare cards only, lets the player pick. Before it is played, each card names its target, and each alien shows the hand slots that would hit it (⌖ 1 3).
- **Attack.** Deals damage to an alien. It needs a target in range and line of sight from where the hero stands. With none, the card is greyed and says why ("No target in range 1."). A card with **Move** reaches a target within its move plus its range, stepping first to the tile chosen and hitting from there.
- **Chains.** A card that moves then hits is one card (Rush, Flank, Pounce, Vault Shot). Across cards, a move first lifts what follows: Vanguard's hits and Follow Through deal more once a card has moved the hero this turn, so a move card before an attack is a sequencing choice.
- **Skill.** Block, moves, draw, Energy, healing and the like.
- **Power.** Lasts the battle. Most lend a gear or relic effect to every attack, so the quantities below come from Powers.

## Keywords

Each mechanic a card can have is a keyword, defined once in `core/keywords.ts`; [text style](text-style.md) says how text names it. Hovering a card, or holding a finger on it, shows its keywords' definitions beside it, in hand, rewards, shop, deck and hero view. A hold never plays the card, and the panel hides neither the card nor its target.

## The deck

- **Starter deck.** 10 cards: the weapon's starter cards and the class's signature card. A weapon's starter is its Strikes and its second line: a gun moves, with **Advance** and **Fall Back**, which answer intents by stepping in or out of reach; a melee weapon blocks with **Defend**. A Sniper Rifle fires one heavy Aimed Shot a turn, **Steady Aim** loading it. Each weapon's mix is in `STARTERS`.
- **Class rule.** Each class has one rule, always on, that changes what hits carry or reward: [archetypes](archetypes.md).
- **Pools.** Every card but the starter cards is in a weapon's pool, a class's pool, or neither. A bridge, a class card a weapon needs to suit the class, is offered twice as often to that weapon. Each battle won offers 3 cards, 1 from each: the hero's weapon pool, class pool and the cards of neither. Take 1 or Skip. So each weapon and class pairing plays differently. Each card is of a rarity: common, rare or epic. Rarer cards come more often as the run goes on, and an elite's reward is never common.
- **Upgrades.** A card upgraded plays as its "+": more damage, more Block, less cost. A safehouse offers one of two: rest, healing 30% of max HP, or upgrade a card.
- **Doctrines.** Adopted at events and kept for the run, each leans reward offers to its style: within a rarity, a card a held doctrine favours is 3 times as likely. Blademasters favour close-range attacks, Brawlers Knockback and Pull, Power Armor Block and Armor, and so on.
- **Max HP** comes only from relics and events; the hero has no levels.
- **Shops** sell cards, and remove one card once a shop.
- **Relics** stay passives, as Slay the Spire's.

## Terrain

The ground keeps its meaning through cards: **Knockback** into a chasm or off a ledge is a fall, **Chill** beside water stacks one more, a hero on high ground deals more and sees farther, and fuel tanks burn what stands beside them when hit.

## Sources

1. [Slay the Spire Wiki: Cards](https://slaythespire.wiki.gg/wiki/Cards)
