# How good are the picks and builds?

`node eval/measure.js` scores the engine on 556 real MPL games (Indonesia, Philippines and Malaysia, 14 August to 8 November 2026) in `data/mpl_games.json`. Results on 23 December 2026:

| | 3.5.0 | 3.7.0 | What it means |
|---|---|---|---|
| Counter picks | 0.552 | 0.586 | Chance that a draft that won gets a higher score than one that lost. 0.5 is a coin flip. |
| Draft win chance | 0.727 | 0.679 | Log loss, lower is better. A coin flip scores 0.693, so 3.5.0 was worse than guessing. |
| Builds | 2.98 | 3.81 | Items out of 6 that match what the pro finished with, on games after the ones it counted. |
| Unmeasured matchups | 65% | 71% | Share of measured pairs whose winner is predicted right when that pair is hidden. |
| Hero pairs covered | 54% | 76% | Measured, in a guide or estimated. |

The gain in counter picks is 0.034, with a 95% range of 0.009 to 0.058.

## What the numbers do not show

- Drafts decide little. 0.586 is a real edge over a coin flip, but a small one: how a team plays matters far more.
- These are pro games. There is no public data on which ranked drafts won, so the effect on ranked games is not measured.
- A build that matches the pros is not proven to win more. Winning teams have more gold and finish more items, so "winners bought it" cannot be used as a score.
- Taken alone, measured matchups showed no effect in pro games that can be told apart from chance; hero win rate did. The matchups come from ranked games, so the engine still counts them.

## Why the weights are what they are

- **Win rate and matchup edges count the same, point for point.** Both are published in win-rate points. In the MPL games a point of hero win rate was worth 1.07 (± 0.28) points, and an edge 0.57 (± 0.52). The old engine counted an edge about twice as much as win rate.
- **Win rates by rank cover 30 days.** Season 43 began on 16 December 2026. A week later MLBBHub's 7-day window held only the new season, and picks fell from 0.586 to 0.532, which cannot be told apart from a coin flip. The likely reason is who is in the top ranks: only the strongest players climb back in the first week, so easy heroes looked far worse there and hard ones far better (Miya 50.0% to 44.9%, Fanny 41.6% to 58.1%). On the same day 15 and 30 days both scored 0.585. The longer one is used because it holds more of the season before; the cost is that a balance patch shows up more slowly.
- **No extra weight for the enemy in your own lane.** Measured edges are no larger between heroes of the same lane, and the MPL games gave no reason for it.
- **Tier is ignored once an enemy is known.** It repeats the win rate.
- **Items start from what pros buy on that hero and lane, blended with the guide.** The old swaps against threats replaced items that pros kept 42% of the time with items they had 21% of the time.
- **Each item reacts to the enemies that matter for it.** Until 3.16.0 every answer to a threat got the same small bonus once the threat passed a line. Since 3.17.0 each item has its own weight for each such enemy, in both directions (`THREAT_WEIGHTS`), fitted by `node eval/fit_threat_weights.js` on the games before 3 October 2026. The clearest ones, all confirmed in the later games: Tough Boots and Athena's Shield against magic burst, Chastise Pauldron against basic attacks, Warrior Boots and Antique Cuirass less the more magic heroes there are. Items whose weight did not hold in the later games have none, such as Glowing Wand, Immortality and Rapid Boots. A threat marked by hand in the app always gets an answer.
- **This makes builds move more, not match better.** Random drafts now give a marksman 2.9 different builds where they gave 2.5, and a roamer 4.7 where they gave 2.5, while the match with real builds stayed at 3.81 of 6 (3.17.0). Pros themselves change little: a marksman's penetration item was Malefic Gun in 96 to 98% of builds against two tanks or more.
- **Since 3.18.0 a swap needs an enemy behind it.** The usual build of the hero and lane comes first: the guide, with what pros buy clearly more in place of what they skip, whoever the enemy is. Then `web/engine/swaps.js` answers each threat with at most two items, defensive boots past a set line, and `web/engine/loadout.js` does the same for the spell and talents. In random drafts 84% of the gold lane swaps used to happen without any enemy; now none do.
- **That costs some of the match with pros, on purpose.** Pros change little for the enemy: the usual build matches 3.79 of 6 items, and 3.62 after the swaps (3.81 in 3.17.0). Ali prefers an app that reacts and says why, as the Wild Rift app does. Items that more than 35% of the hero's pro builds have are never swapped out for a threat, unless they are defensive items that answer nobody in the draft. Boots a hero hardly ever buys are only worn against a one-sided team.
- **Since 3.19.0 some items never change, and the enemy team orders the rest.** The guide's first two items after the boots stay, and so do up to three items of a crit kit (always Berserker's Fury) or an on-hit kit, in the same slots, whatever the enemy team, a spare or the pro picks say (`web/engine/build-order.js`). Of the others, the answer to a strong threat comes first and defense against an enemy who is not here comes last. Ali asked for this; it is how the Wild Rift app works. It costs a little more of the match with pros: 3.73 for the usual build and 3.59 after the swaps. The order itself is our own judgement: the MPL lists are not known to be in the order the items were bought, so it could not be measured.
- **Since 3.21.0 the items a hero is built with say what kind of enemy it is.** Melissa's skill texts name more Magic Damage, so she counted as a magic hero although all her items are physical; a marksman's kind of damage now comes from the items in their builds. Who counts as a tank comes from the builds too, and from Moonton's durability score only for a hero without builds. It follows the meta: Badang and Dyrroth now count, Hanzo and Aldous no longer do. With both changes the later games explain more of Malefic Roar (3.1 against 2.0), Radiant Armor (8.6 against 5.3) and Dominance Ice (4.5 against 3.7), and less of Antique Cuirass (1.6 against 4.3) and Brute Force Breastplate (0.3 against 3.2). The builds counted for the tanks include those later games, so part of the Malefic Roar gain may be flattering. The match with real builds stayed the same (3.60 of 6, 3.59 before), and so did the picks.
- **Defense against damage nobody deals makes room since 3.21.0.** With at least four enemies known and none of them physical, physical defense outside the fixed items goes, and the same for magic. It is rare: 5 of 1,112 MPL teams had no physical hero.
- **Since 3.22.0 the clearest needs of the draft go into the build itself.** The engine ranks what the five enemies ask for (anti-heal, Magic Defense, Physical Defense, anti-tank) by how many of them are behind it, and answers the strongest first with at most two items besides the boots; a third need becomes a spare. Anti-heal now counts lifesteal, from skills and from the items a hero is built with, next to healing and shields. A clear need, about three enemies, may take the place of an item up to 80% of the hero's pro builds have; before, anything above 35% was safe and the answer stayed a spare. The fixed items are never touched. In 6,000 random builds anti-heal was in 98% of those that clearly ask for it (83% before) and Magic Defense in 88% (56%). Anti-heal overall went from 56% to 65% of random builds, because the answer goes in where it used to be a spare, and a build that normally has the item keeps it as long as somebody heals. Against three tanks, heroes who hurt with basic attacks also get Demon Hunter Sword; until then Malefic Gun alone counted as the whole answer and the sword never came in because of tanks. Pros react less than this: they had anti-heal in 40 to 45% of builds against the same teams and hardly buy more Demon Hunter Sword into tanks. The match with real builds went from 3.60 to 3.54 of 6. Ali asked for this rule and set the limit of two.
- **Since 3.23.0 boots change only where the hero's pros or its role buy the other pair too.** The lines of 3.18.0 swapped boots far too often: in the later games the engine named the right pair in 56.3% of builds with the enemy team known and 63.8% without it (roam 56 against 76, jungle 71 against 85). Now the other pair must be bought at least 40% as often as the usual one, a one-sided draft counts only for a pair the role buys at all, and five of a kind or a threat marked by hand always counts. That gives 63.5% (roam 74, jungle 83, gold 52 against 47 without the enemy). The 40% was chosen on the same later games, so expect a little less. Against three crowd control heroes most mages now keep their boots and get Tough Boots as a spare: pros in mid wear them in 23% of builds then, and in 12% against one.
- **Since 3.24.0 the threat with more enemies behind it decides between Tough and Warrior Boots.** Before, a hero whose usual pair is Warrior Boots kept it whenever both were called for, even against four crowd control heroes. Now the larger group wins, a fed enemy counts as two for its kind of damage, and Tough Boots win a tie. If the hero buys that pair too rarely, the other one is tried. The match with the later games stayed the same (63.6% against 63.5%), so this is Ali's rule and our judgement, not something the games ask for.
- **Who counts as what was checked against the pro purchases (3.23.0).** Teams buy Chastise Pauldron in 70 to 92% of games against Miya, Claude, Melissa, Karrie, Obsidia, Moskov or Freya, but in 37% against Brody and 22% against Clint, so marksmen who hurt with skills now count as physical burst. Granger and Yi Sun-shin are in that group by their skills, without enough games to check. Kimmy and Natan are magic damage, not basic attacks that armor stops. A hero in both magic lists counts as sustained damage. With this the later games explain more of Chastise Pauldron (46.9 against 32.0). The groups were set after seeing all games, so part of that is flattering.
- **Every hero has an answer to sustained magic since 3.23.0.** Only Radiant Armor counted, so mages got nothing in a third of the drafts with three such enemies. Rose Gold Meteor now counts for physical heroes and Blood Wings for mages, because that is what they buy. Wishing Lantern counts against tanks for mages (pros: 22% against one tank, 30% against two, 50% of 20 builds against three).
- **A counter pick who loses to the team goes behind (3.23.0).** Heroes whose edges against the enemies add up to less than zero lose 1.5 points. Among the first three picks against five enemies they went from 6.7% to 2.8%. On MPL games the picks scored 0.585 instead of 0.589, a difference chance explains.
- **Anti-heal keeps its line.** Pros had an anti-heal item in 42% of the later builds, whether the enemy healed a lot or not, and the engine names one in about 80%. A lower line would only add to that.
- **The lines for spells and talents are our own judgement.** No public data on pro talents or spells by enemy team was found.
- **What pros cannot tell us goes to the spare items.** The draft does not show who gets fed or what the enemy buys. `web/engine/spares.js` offers what the build lacks (anti-heal, magic defense, penetration, physical defense, boots), always for an item that is in it. When to use a spare comes from the guide where it says so, and is our own advice where it does not; neither is measured.
- The bonuses for favourites, duo partners, the safe 1v2 mode, fed enemies and off-role picks are still judgement calls. The games are too few to test them.

Who won is never written to the database. The weights were set from the units and the ranked data first, then checked here, but some choices were made after seeing these games. The next MPL season will be the cleaner test.

## What the confidence mark means

Every pick and build shows High, Medium or Low, and every reason its source. `web/engine/evidence.js` holds the rule; it looks only at what the score rests on:

- **High**: at least two thirds of the points come from real games, and one of them is a measured matchup against an enemy in the draft. For a build: pros buy at least two thirds of its items on this hero and lane.
- **Medium**: at least half comes from real games and the guide together.
- **Low**: mostly estimates.

The order follows how often each source names the right winner in pairs that were also measured: guides 86%, estimates 71%. Whether a High pick wins more games than a Low one has not been measured: 556 games are too few to split that way. The mark changes no pick; 6,000 random drafts gave the same picks and items as 3.8.0.

## Trying every kind of enemy team

`node eval/scenarios.js` builds every hero in every lane against ordinary and extreme teams (all magic, all tanks, all healers and so on), about 6,700 builds. It fails on builds that cannot be right and counts the ones worth a look. It says nothing about winning.

## Measuring a change

    python3 scripts/matchup_model.py /tmp/db.json      # a copy of the database with fresh matchup estimates
    node eval/measure.js /tmp/db.json
    git worktree add /tmp/old origin/main              # compare with the version on main
    node eval/measure.js /tmp/db.json --compare /tmp/old/tests/load_engine.js
