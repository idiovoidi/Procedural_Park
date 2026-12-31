import { el, type IconName, icon, meter, setMeter, setText } from '@ui/kit'

export type Slot = 'crate' | 'net' | 'dart' | 'partner' | 'swap' | 'away'

/** Drawn to match the icons in ui/kit, which load before this. */
const NET =
  '<circle cx="14.5" cy="9.5" r="7"/><path d="M9.5 14.5 2.5 21.5"/><path d="M10 4.5v10"/><path d="M14.5 2.5v14"/><path d="M19 4.5v10"/><path d="M8.5 6h12"/><path d="M7.7 11h13.6"/>'
const DART =
  '<path d="M3 21 13 11"/><path d="m11 9 4 4 6-2-3-1 4-4-3 0 0-3-4 4-1-3z"/><path d="M3 21l1-4"/><path d="M3 21l4-1"/>'
const SWAP =
  '<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>'

const SLOTS: ReadonlyArray<{
  id: Slot
  look: { icon: IconName } | { drawing: string }
  label: string
  key: string
  about: string
}> = [
  { id: 'crate', look: { icon: 'crate' }, label: 'Crate', key: '1', about: 'Throw a crate' },
  { id: 'net', look: { drawing: NET }, label: 'Net', key: '2', about: 'Hold it still for a bit' },
  { id: 'dart', look: { drawing: DART }, label: 'Dart', key: '3', about: 'Make it drowsy' },
  {
    id: 'partner',
    look: { icon: 'paw' },
    label: 'Send',
    key: 'F',
    about: 'Send your creature in, or call it back',
  },
  { id: 'swap', look: { drawing: SWAP }, label: 'Swap', key: '5', about: 'Bring someone else' },
  {
    id: 'away',
    look: { icon: 'check' },
    label: 'Done',
    key: '',
    about: 'Put it all away (right-click)',
  },
]

export interface KitView {
  tool: Slot
  /** 0 ready .. 1 just used. */
  wait: Record<'crate' | 'net' | 'dart', number>
  cost: Record<'crate' | 'dart', string>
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
      if (id === 'partner' || id === 'away') this.bar.append(el('span', 'tb-gap'))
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
      if (id === 'crate' || id === 'dart') node.append(el('span', 'kb-cost'))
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
    for (const id of ['crate', 'net', 'dart'] as const) {
      const slot = this.slots.get(id)
      slot?.style.setProperty('--wait', `${Math.round(view.wait[id] * 100)}%`)
    }
    const signature = JSON.stringify([view.tool, view.cost, view.partner])
    if (signature === this.last) return
    this.last = signature
    for (const [id, slot] of this.slots) {
      const on = id === view.tool || (id === 'partner' && view.partner?.fighting === true)
      slot.classList.toggle('active', on)
      slot.setAttribute('aria-pressed', String(on))
    }
    for (const id of ['crate', 'dart'] as const) {
      const cost = this.slots.get(id)?.querySelector('.kb-cost')
      if (cost) setText(cost, view.cost[id])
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
