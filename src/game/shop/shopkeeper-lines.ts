/**
 * What the shopkeeper says. The most useful thing comes first: a creature going hungry, a bag with
 * nothing in it. With nothing to warn about it is the time of day and small talk, different from
 * one visit to the next. Everything here is shown as plain text.
 */

export interface ShopTalk {
  /** Hour of the park day, 0 to 23. */
  hour: number
  night: boolean
  /** Creatures the player owns. */
  owned: number
  /** The hungriest creature whose trough is empty, and the food that suits it best. */
  hungry: { name: string; food: string } | null
  /** Servings of food in the player's bag. */
  bag: number
  coins: number
  /** Price of the cheapest food. */
  cheapest: number
  /** How many times the player has come up to the counter since the game started. */
  visits: number
}

const CHAT = [
  'Everything on the counter was picked this morning.',
  'Feed a wild one three or four times and it will follow you home.',
  'Crystals and energy cost more, but the strange ones love them.',
  'A hopper keeps a trough full while you are out exploring.',
  'Berries go fastest. Most things on four legs like a berry.',
  'If one turns its nose up, try it on something else.',
] as const

const NIGHT_CHAT = [
  'Quiet night. The rare ones are out, if you have a light step.',
  'I keep the lantern lit. Someone always wants a late snack.',
  'Night is the time for founders that hide all day. Take some food along.',
] as const

function hello({ hour, night }: ShopTalk): string {
  if (night) return 'Still up?'
  if (hour < 12) return 'Morning!'
  if (hour < 17) return 'Afternoon!'
  return 'Evening!'
}

/** The line for this visit. */
export function shopkeeperLine(talk: ShopTalk): string {
  if (talk.hungry) {
    return `${hello(talk)} ${talk.hungry.name}’s trough is empty. ${talk.hungry.food} suits them best.`
  }
  if (talk.owned === 0 && talk.visits <= 1) {
    return `${hello(talk)} New here? Food is how you win a wild one over. Start with berries.`
  }
  if (talk.bag === 0) {
    return talk.coins < talk.cheapest
      ? `${hello(talk)} Bag empty and short of coins? Photos pay well.`
      : `${hello(talk)} Your bag is empty. Let’s fix that.`
  }
  const chat = talk.night ? NIGHT_CHAT : CHAT
  return `${hello(talk)} ${chat[talk.visits % chat.length]}`
}
