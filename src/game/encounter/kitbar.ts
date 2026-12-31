import { WEAPON_IDS, WEAPONS, type WeaponId } from '@core/constants/weapon-config'
import { el, type IconName, icon, meter, setMeter, setText } from '@ui/kit'
import { WORDS } from '../weapons/catalogue'
import { TOOLS, TOOLSET, type Tool } from './toolset'

export type Slot = Tool | WeaponId | 'rack' | 'partner' | 'swap' | 'away'

/** Drawn to match the icons in ui/kit. */
const SWAP =
  '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>'

interface SlotDef {
  id: Slot
  look: { icon: IconName } | { drawing: string }
  label: string
  key: string
  about: string
}

/** A rack with two things standing in it. */
const RACK =
  '<path d="M3 9h18"/><path d="M3 18h18"/><path d="M4 6v15"/><path d="M20 6v15"/><path d="M9 21V4l-1.5 3"/><path d="M9 4l1.5 3"/><path d="M15 21V8"/><path d="M13.5 3.5h3V8h-3z"/>'

const SLOTS: readonly SlotDef[] = [
  ...TOOLS.map((id, i) => ({ id, key: String(i + 1), ...TOOLSET[id] })),
  ...WEAPON_IDS.map((id, i) => ({
    id,
    key: String(TOOLS.length + i + 1),
    look: { drawing: WORDS[id].drawing },
    label: WORDS[id].label,
    about: WORDS[id].about,
  })),
  { id: 'rack', look: { drawing: RACK }, label: 'Rack', key: '8', about: 'Buy and choose weapons' },
  {
    id: 'partner',
    look: { icon: 'paw' },
    label: 'Send',
    key: 'F',
    about: 'Send your creature in, or call it back',
  },
  { id: 'swap', look: { drawing: SWAP }, label: 'Swap', key: '9', about: 'Bring someone else' },
  {
    id: 'away',
    look: { icon: 'check' },
    label: 'Done',
    key: '',
    about: 'Put it all away (right-click)',
  },
]

export interface KitView {
  tool: Tool | WeaponId
  /** 0 ready .. 1 just used. */
  wait: (tool: Tool | WeaponId) => number
  /** The weapon that stands for all of them where there is room for one. */
  weapon: WeaponId
  owns: (id: WeaponId) => boolean
  /** How many shots are left, where they run out. */
  left: (id: WeaponId) => number | null
  partner: { name: string; strength: number; out: boolean; fighting: boolean } | null
}

function draw(drawing: string): SVGSVGElement {
  const svg = icon('paw')
  svg.innerHTML = drawing
  return svg
}

/**
 * What is in the player's hands and who is with them, in place of the tool belt while the catching
 * kit is out. Every slot can be tapped.
 */
export class KitBar {
  private readonly bar = el('div')
  private readonly slots = new Map<Slot, HTMLButtonElement>()
  private readonly strength = meter(100)
  private last = ''
  private onButton: Slot = 'crate'

  constructor(onUse: (slot: Slot) => void) {
    this.bar.id = 'kit-bar'
    this.bar.setAttribute('role', 'toolbar')
    this.bar.setAttribute('aria-label', 'Catching kit')
    for (const { id, look, label, key, about } of SLOTS) {
      if (id === WEAPON_IDS[0] || id === 'partner' || id === 'away')
        this.bar.append(el('span', 'tb-gap'))
      const node = el('button', 'tb-slot')
      node.type = 'button'
      node.dataset.kit = id
      node.title = key ? `${about} (${key})` : about
      node.setAttribute('aria-label', label)
      node.append(
        'icon' in look ? icon(look.icon) : draw(look.drawing),
        el('span', 'tb-label', label)
      )
      if (key) node.append(el('span', 'tb-key', key))
      if (id === 'partner') node.append(this.strength)
      const price = id in TOOLSET ? TOOLSET[id as Tool].price : 0
      if (price > 0) node.append(el('span', 'kb-cost', `🪙 ${price}`))
      if (isWeapon(id)) {
        node.classList.add('kb-weapon')
        node.append(el('span', 'kb-left'))
      }
      node.addEventListener('click', () => onUse(id))
      this.slots.set(id, node)
      this.bar.append(node)
    }
    this.show(null)
    document.body.append(this.bar)
  }

  /** On a touch screen the button that throws wears the tool in hand. */
  private showOnButton(tool: Slot): void {
    if (tool === this.onButton) return
    this.onButton = tool
    const button = document.querySelector('[data-touch="crate"] svg')
    const drawing = this.slots.get(tool)?.querySelector('svg')
    if (button && drawing) button.innerHTML = drawing.innerHTML
  }

  public show(view: KitView | null): void {
    this.bar.classList.toggle('hidden', view === null)
    this.showOnButton(view?.tool ?? 'crate')
    if (!view) return
    for (const tool of [...TOOLS, ...WEAPON_IDS]) {
      const slot = this.slots.get(tool)
      slot?.style.setProperty('--wait', `${Math.round(view.wait(tool) * 100)}%`)
    }
    const weapons = WEAPON_IDS.map((id) => ({ id, owned: view.owns(id), left: view.left(id) }))
    const signature = JSON.stringify([view.tool, view.partner, view.weapon, weapons])
    if (signature === this.last) return
    this.last = signature
    for (const [id, slot] of this.slots) {
      const on = id === view.tool || (id === 'partner' && view.partner?.fighting === true)
      slot.classList.toggle('active', on)
      slot.setAttribute('aria-pressed', String(on))
    }
    for (const { id, owned, left } of weapons) {
      const slot = this.slots.get(id)
      slot?.classList.toggle('locked', !owned)
      slot?.classList.toggle('current', id === view.weapon)
      const note = slot?.querySelector('.kb-left')
      if (note) setText(note, owned ? `${left ?? ''}` : `🪙 ${WEAPONS[id].PRICE}`)
    }
    const { partner } = view
    const label = this.slots.get('partner')?.querySelector('.tb-label')
    if (label) label.textContent = partner?.name ?? 'Nobody yet'
    this.slots.get('partner')?.classList.toggle('out', partner?.out === true)
    this.slots.get('swap')?.toggleAttribute('disabled', partner === null)
    this.strength.hidden = partner === null
    if (partner) setMeter(this.strength, partner.strength * 100)
  }
}

function isWeapon(id: Slot): id is WeaponId {
  return (WEAPON_IDS as readonly string[]).includes(id)
}
