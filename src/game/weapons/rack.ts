import { WEAPON_IDS, WEAPONS, type WeaponId } from '@core/constants/weapon-config'
import type { Arsenal } from '@systems/weapons'
import { balanceTag, button, Dialog, el, icon } from '@ui/kit'
import { WORDS } from './catalogue'

export function drawn(drawing: string): SVGSVGElement {
  const svg = icon('paw')
  svg.innerHTML = drawing
  return svg
}

interface RackDeps {
  arsenal: Arsenal
  coins: () => number
  pay: (coins: number, why: string) => void
  toast: (message: string) => void
  /** Bought, or picked from the rack: it goes to hand. */
  take: (id: WeaponId) => void
}

/** Where weapons are bought and looked over. */
export class WeaponRack extends Dialog {
  private readonly deps: RackDeps
  private readonly balance = balanceTag()

  constructor(deps: RackDeps) {
    super({ id: 'weapon-rack', title: 'Weapon rack', icon: 'lock', size: 'wide' })
    this.deps = deps
    this.headerSide.append(this.balance.node)
    const picture = this.overlay.querySelector('.board-icon')
    if (picture) picture.innerHTML = WORDS.spear.drawing
  }

  protected override onOpen(): void {
    this.draw()
  }

  private buy(id: WeaponId): void {
    const { arsenal, coins, pay, toast } = this.deps
    const { NAME, PRICE } = WEAPONS[id]
    if (arsenal.has(id) || coins() < PRICE) return
    pay(PRICE, NAME)
    arsenal.add(id)
    toast(`✅ The ${NAME.toLowerCase()} is yours`)
    this.draw()
  }

  private draw(): void {
    const { arsenal, coins, take } = this.deps
    const balance = coins()
    this.balance.set(balance)
    const cards = WEAPON_IDS.map((id) => {
      const { NAME, PRICE } = WEAPONS[id]
      const words = WORDS[id]
      const owned = arsenal.has(id)
      const card = el('div', `wr-card${owned ? ' owned' : ''}`)
      card.dataset.weapon = id
      const head = el('div', 'wr-head')
      head.append(drawn(words.drawing), el('span', undefined, NAME))
      const act = owned
        ? button('Take it', {
            onClick: this.act(() => {
              this.close()
              take(id)
            }),
          })
        : button(`Buy 🪙 ${PRICE}`, {
            kind: 'main',
            disabled: balance < PRICE,
            title: balance < PRICE ? `You need 🪙 ${PRICE - balance} more` : undefined,
            onClick: this.act(() => this.buy(id)),
          })
      card.append(head, el('p', undefined, words.good), el('p', 'note', words.catch), act)
      return card
    })
    const list = el('div', 'wr-list')
    list.append(...cards)
    const note =
      'A weapon wears a wild creature down much faster than darts, but it trusts you less. Once it lies down you can still crate it. Hit it again and it dies.'
    this.body.replaceChildren(el('p', 'note', note), list)
  }
}
