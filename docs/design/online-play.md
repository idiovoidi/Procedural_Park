# Online play

Two players can connect peer to peer and do things together. There is no server: the game is a
static site, and the link is a direct WebRTC connection. Code: `src/multiplayer/` (the link and
the other player's avatar), `src/systems/social/` (everything players exchange). The plan it
follows is GDD 12.2 (steps MP-1 to MP-5).

## Connecting (`M`)

1. One player presses **Generate Offer** and sends the code to a friend (any chat app).
2. The friend pastes it and sends back an **answer** code.
3. The first player pastes the answer; the link opens.

The online play code (the dialog, state sync and the friend's avatar) is not in the first
download: it loads in the background a couple of seconds after the game starts, or when online
play is first opened, so the "Multiplayer: Offline" badge appears shortly after start-up. The
connection library (simple-peer) is only downloaded when someone starts or joins, so single
players don't pay for it. Only public STUN servers are used (Google's), with no TURN
relay, so some home and most work or mobile networks can't connect.

## What happens on the link

| Feature | What it does | What travels |
|---|---|---|
| Presence | each player sees the other as an avatar walking the world, 10 updates a second | position and look direction |
| Trade (tool belt, Trade) | offer one creature; if the friend accepts, it moves to their roster | the creature |
| Visit | walk through a read-only copy of the friend's pens, residents and railway | a snapshot of the park |
| Shared codex | species either friend has found are logged for both, marked as shared | the best genome of each species |
| Joint breeding | each brings one parent; both get a child of the same pair | the two parent genomes |
| Duel | teams of three fight a seeded battle that both run | the team genomes |

Messages are typed JSON split into chunks, so a whole park snapshot never goes over the link's
message size.

## Rules that keep it fair

- **Trades can't duplicate or lose a creature.** The sender confirms and removes the creature in
  one step, and only that confirmation adds it to the receiver. If it was sold or is breeding
  meanwhile, the trade is void; if the link is already down when the sender confirms, the sender
  keeps it. A swap is two offers, one each way.
- **Visits are read-only.** Nothing a guest does reaches the host's park.
- **Joint breeding needs no escrow.** Each side pays its own fee, uses its own den and keeps its
  own parent; the shared seed gives each a different child. If one side can't start, the other's
  egg still hatches.
- **Duels win nothing** but bragging rights, so there is nothing to farm.
- Only genomes travel; names are worked out on each side.

## Open questions

- Without a TURN relay, connecting fails on many networks. A relay needs a hosted service and
  keys, so it is an owner's call on the roadmap.
- Copy-pasting two codes is clumsy. A short room code needs a small signalling server, which
  would be the game's first running service.
- Only two players at a time. Is a small group (three or four friends) worth the work?
- Trading is the only way to move value between parks. Is there a market between friends
  (selling resources to each other), or is that deliberately left out?
