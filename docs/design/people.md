# People

The shopkeeper, and the figure every person in the park is made from. Code:
`src/rendering/models/person/` (the figure), `src/rendering/scene/shopkeeper/` and `src/game/shop/`
(the shopkeeper), `src/game/managers/ShopkeeperManager.ts` (walking up to them). Numbers:
`GAME_CONFIG.SHOPKEEPER`.

## The shopkeeper

- Marlow stands at a counter in front of the food store's doors, day and night.
- With nobody about they wipe the counter, polish apples, write in the order book and watch the park.
- They wave once when a player comes within 11 m of the front, and again only after the player has
  been 22 m away. Nearer than about 5 m they lean in to serve.
- At the counter the prompt above the tool belt shows who they are and one line. The most useful line
  comes first: a creature whose trough and hopper are empty and the food that suits it best, then a
  welcome for a new player, then an empty bag. Otherwise it is the time of day and small talk.
- `E`, a click, a tap on the prompt or B on a controller opens the food shop. `O` and the menu still
  open it from anywhere. Nothing they say stops play, and nothing about them is saved.
- They nod when something is bought. When visiting a friend they are there too, for each player.

## The figure

A person is one skinned mesh and one draw. Head, hands, clothes and hair are each grown as a skin over
flesh, the way creatures are ([creatures.md](creatures.md)), and the weave, strands, pores and lips
are drawn in the shader. A look (`PersonLook`) sets height, build, shoulders, age, skin, face, hair,
beard, glasses, hat and outfit. `rollLook(random, outfit)` makes a new one; pass an outfit for a
uniform.

```ts
const person = buildPerson(rollLook(random, { apron: 0x35573d }))
scene.add(person.mesh) // stands on y = 0, facing +z
const pose = new PersonPose(person)
pose.setMove('walk')
pose.update(dt, metresWalked) // the feet keep step with the ground
```

| Movements | For |
|---|---|
| `stand` `lean` `wave` `note` | waiting, talking at a counter, greeting, writing on a board |
| `walk` `carryWalk` `carryStill` | getting about, with or without a crate |
| `wipe` `polish` `sweep` `tend` | jobs; `tend` kneels to feed or check a creature |

- Any movement blends into any other. Looking, blinking, talking and nodding go on top.
- To add a movement, write a stance (where hips, hands and feet are) in `moves.ts`.
- `hold(person, 'handR', thing)` puts something in a hand.
- `setDetail('far')` is a mesh a quarter the size, for anyone more than a few metres away. Growing
  the close one takes about 70 ms, so do it ahead of time (`Shopkeeper.prepare`).
- The code is loaded after the park stands. Import only types from it in the first download.
- `person-preview.html` under `npm run dev` shows a row of people; `M` changes what they do.

## Open questions

- Employees use the figure, with movements of their own ([employees.md](employees.md)). The breeders'
  assistant is still a name in a menu.
- Friends still appear as simple shapes; they could be people too.
