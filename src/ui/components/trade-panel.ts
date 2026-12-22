/**
 * Trade panel
 * Modal for trading creatures with a connected friend: pick one of yours to offer, answer the
 * friend's offers, and see what is still waiting. Pure view: it renders what it is given.
 */

import { button, Dialog, el, row } from '../kit'

export interface TradeCreatureRow {
  id: string
  name: string
  description: string
  /** Why it cannot be offered right now (empty when it can). */
  blocked: string
  /** Adult, living in a pen with a breeding den: can be proposed as a joint-breeding parent. */
  canBreed: boolean
}

export interface TradeOfferRow {
  id: string
  name: string
  description: string
  accepted: boolean
}

export interface TradePanelView {
  connected: boolean
  mine: TradeCreatureRow[]
  /** Offers I have made that the friend has not answered. */
  outgoing: Array<{ id: string; name: string }>
  /** The friend's offers to me. */
  incoming: TradeOfferRow[]
  /** Joint breeding: proposals from the friend (with my eligible parents) and my own. */
  joint: {
    incoming: Array<{
      id: string
      name: string
      description: string
      candidates: Array<{ id: string; name: string }>
    }>
    outgoing: Array<{ id: string; name: string }>
  }
  /** Visiting a friend's park. */
  visit: { visiting: boolean; waiting: boolean }
}

export interface TradePanelCallbacks {
  onOffer: (creatureId: string) => void
  onCancel: (offerId: string) => void
  onAccept: (offerId: string) => void
  onDecline: (offerId: string) => void
  onProposeJoint: (creatureId: string) => void
  onCancelJoint: (proposalId: string) => void
  onAcceptJoint: (proposalId: string, creatureId: string) => void
  onDeclineJoint: (proposalId: string) => void
  onVisit: () => void
  onLeaveVisit: () => void
}

export class TradePanel extends Dialog {
  private callbacks: TradePanelCallbacks = {
    onOffer: () => {},
    onCancel: () => {},
    onAccept: () => {},
    onDecline: () => {},
    onProposeJoint: () => {},
    onCancelJoint: () => {},
    onAcceptJoint: () => {},
    onDeclineJoint: () => {},
    onVisit: () => {},
    onLeaveVisit: () => {},
  }
  private lastView: TradePanelView | null = null
  private signature = ''

  constructor() {
    super({ id: 'trade-panel', title: 'Friends', icon: 'trade' })
  }

  public setCallbacks(callbacks: TradePanelCallbacks): void {
    this.callbacks = callbacks
  }

  protected override onOpen(): void {
    if (this.lastView) this.render(this.lastView)
  }

  public render(view: TradePanelView): void {
    this.lastView = view
    if (!this.isOpen()) return
    const signature = JSON.stringify(view)
    if (signature === this.signature) return
    this.signature = signature

    const act = (label: string, onClick: () => void, disabled = false) =>
      button(label, { disabled, onClick: this.act(onClick) })
    const line = (name: string, detail: string, ...actions: HTMLElement[]) =>
      row('tp-row', name, detail, ...actions)

    const nodes: HTMLElement[] = []
    if (!view.connected) {
      nodes.push(
        el(
          'p',
          'note',
          'You are not connected to a friend. Go online first (M); trades use the same direct link.'
        )
      )
    }

    nodes.push(el('h3', undefined, 'Your friend’s park'))
    nodes.push(
      line(
        view.visit.visiting ? 'Visiting' : 'Walk through their pens',
        view.visit.visiting
          ? 'You are looking at a read-only copy of their park.'
          : 'A read-only copy: you can look and photograph, but nothing you do reaches their park.',
        view.visit.visiting
          ? act('Leave', () => this.callbacks.onLeaveVisit())
          : act(
              view.visit.waiting ? 'Asking…' : 'Visit',
              () => this.callbacks.onVisit(),
              !view.connected || view.visit.waiting
            )
      )
    )

    nodes.push(el('h3', undefined, 'Offers from your friend'))
    if (view.incoming.length === 0) nodes.push(el('p', 'note', 'None right now.'))
    for (const o of view.incoming) {
      nodes.push(
        o.accepted
          ? line(o.name, `${o.description}, waiting for your friend to hand it over`)
          : line(
              o.name,
              o.description,
              act('Accept', () => this.callbacks.onAccept(o.id)),
              act('Decline', () => this.callbacks.onDecline(o.id))
            )
      )
    }

    nodes.push(el('h3', undefined, 'Breed together'))
    if (view.joint.incoming.length === 0 && view.joint.outgoing.length === 0) {
      nodes.push(
        el(
          'p',
          'note',
          'Each of you brings one parent; each of you gets a child of both. Propose with “Breed together” below.'
        )
      )
    }
    for (const p of view.joint.incoming) {
      const actions: HTMLElement[] = p.candidates
        .slice(0, 4)
        .map((c) => act(`Use ${c.name}`, () => this.callbacks.onAcceptJoint(p.id, c.id)))
      actions.push(act('Decline', () => this.callbacks.onDeclineJoint(p.id)))
      nodes.push(
        line(
          `${p.name} wants to breed together`,
          p.candidates.length > 0
            ? p.description
            : `${p.description} · none of your adults in a den pen are free`,
          ...actions
        )
      )
    }
    for (const o of view.joint.outgoing) {
      nodes.push(
        line(
          o.name,
          'waiting for your friend to pick a parent',
          act('Cancel', () => this.callbacks.onCancelJoint(o.id))
        )
      )
    }

    nodes.push(el('h3', undefined, 'Your offers'))
    if (view.outgoing.length === 0) nodes.push(el('p', 'note', 'None waiting.'))
    for (const o of view.outgoing) {
      nodes.push(
        line(
          o.name,
          'waiting for an answer',
          act('Cancel', () => this.callbacks.onCancel(o.id))
        )
      )
    }

    nodes.push(el('h3', undefined, 'Offer one of yours'))
    if (view.mine.length === 0) nodes.push(el('p', 'note', 'You have no creatures yet.'))
    for (const c of view.mine) {
      nodes.push(
        line(
          c.name,
          c.blocked || c.description,
          act('Offer', () => this.callbacks.onOffer(c.id), !view.connected || Boolean(c.blocked)),
          act(
            'Breed together',
            () => this.callbacks.onProposeJoint(c.id),
            !view.connected || !c.canBreed
          )
        )
      )
    }
    this.body.replaceChildren(...nodes)
  }
}
