# Employees

People the player hires to look after the creatures. They take the chores, never the choices: which
creatures to breed, which contracts to fill and how the park is laid out stay with the player. Code:
`src/systems/staff/` (jobs, levels, pay), `src/systems/staff/crew/` (who walks where),
`src/rendering/people/` (their bodies), `src/game/staff/` and `src/ui/components/staff-panel.ts` (the
menu, `2`). Numbers: `GAME_CONFIG.ECONOMY.STAFF`.

## The jobs

| Job | Opens at | First one costs | Wage a cycle | Does | Each level adds |
|---|---|---|---|---|---|
| Keeper | Keeper | 250 | 3 | keeps troughs stocked, empties bins, +2 happiness | food costs less (÷ 1 + 5% a level) |
| Groomer | Curator | 600 | 5 | brushes and plays, +3 happiness | goods sell for 10% more, then +8% a level |
| Vet | Director | 1,500 | 8 | young grow 50% faster; trust rises to breeding level | creatures sell and fill contracts for 10% more, then +8% a level |

- Each further person in the same job costs 1.6 times the last. Wages grow by a quarter of the first
  wage with every level.
- One person looks after one pen, and one more pen every 3 levels. A pen has one person per job.
- A groomer's price bonus counts for the share of the park's penned creatures they look after. A vet's counts for the creatures in the vet's own pens.
- With no wage money they stop work (a keeper still empties the bins), and carry on when there is some.
  Nobody leaves by themselves. Keepers are paid first.
- Someone let go is not refunded.

## Keepers and food

A keeper gives each resident the food that costs least to feed it with, so everyone in a mixed pen has
something it can eat. Food in the bag is free, so it goes first whenever there is enough of it to
matter. In a pen too small for that they buy better food that takes less room. Food that nobody in the
pen eats goes back in the bag. With no coins left, the pen gets whatever the bag has.

Food bought for one creature isn't free for its neighbour: fish for a big swimmer is no reason to stop
buying berries for a small bird.

## While the player is away

The game closed, or a gap of 5 minutes or more in a sleeping tab (`ECONOMY.AWAY`). Nobody is there to sell
the goods, so without help a park has no income: a pen eats through any purse, then starves, and a starving
creature makes nothing to sell. So while the player is away the team lives within the park's means
(`AwayPurse`):

- They sell goods to pay for food and wages, the most plentiful good first, and only as much as the bills
  come to.
- They leave at least three quarters of the coins, and of each good, that the player had. A park that
  costs more than it makes goes hungry before it goes broke; food comes before the groomers' and
  vets' wages.
- On return a message says how long the park ran, what it earned and what went on food and wages. The
  Employees menu states the rule and repeats the last figures.

With the player there nothing changes: selling is their choice. A pen without a keeper is not fed, and the
menu says which.

## Levels, and the late game

Working gives practice, half as much again with their favourite kind of creature. With enough of it
the player trains them for coins. Practice needed grows by 10% a level and the price by 25%, and the
gain is the same every level, so the next one is always worth having and never free.

The park's tier limits levels: 3 up to Keeper, 6 at Curator, 12 at Director, none at Legend. Training is
what coins are for once the land is bought. **Train all** trains everyone who is ready and affordable.
A team's hire and training costs count toward net worth, so investing never delays a tier.

## Seeing them

- They walk from pen to pen by the gates, climb a fence that has none, and do the work where it is: pour
  feed in the trough, lift goods from the bin, brush, listen with a stethoscope. A creature stands
  still for them; they kneel to a low one.
- Clothes show the job from across the park: green shirt and sun hat for a keeper, orange with a
  leather apron for a groomer, blue-green with a white apron for a vet.
- A neckerchief shows the level: red from 4, blue from 7, gold from 13.
- A round sign floats over anyone in trouble (no wage, no trough, no money for food) and they shrug.
  Looking at someone from close by shows their name, level and what they are doing; `2` opens the menu.
- What they do on screen is only for show. The work is done on the economy clock, also in a far part of the
  park, on an expedition and while the game is closed (up to 8 hours).
- Friends who visit see your team. An old save's keepers become level 1 keepers.

## Cost

Their code and bodies load after the first person is hired. One body is grown a frame, nobody is drawn
beyond 110 m, moves beyond 60 m or casts a shadow beyond 30 m. Twenty people take about 0.2 ms a frame to
move.

`employee-preview.html` under `npm run dev` shows every movement side by side.

## Open questions

- The breeders' assistant is still only a name in the menu. Should they stand by the den?
- Should groomers and vets help with the wild creatures the player is winning over?
- Nobody has a mood or a story. A favourite creature is the only thing that makes one person different.
