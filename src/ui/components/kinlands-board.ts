/**
 * Kinlands board
 * What a story stone tells: a map of who lives where that can be wound back to the beginning, and
 * one kind at a time with a picture of its first ancestor beside how it looks now, what changed
 * on the way, and why. Pure view: the game hands it everything in plain words and pictures.
 */

import '../styles/kinlands.css'
import { Dialog, el, icon, keyCap } from '../kit'

export interface BoardCamp {
  x: number
  z: number
  size: number
  kind: number
  /** CSS colour. */
  color: string
}

export interface BoardJourney {
  id: number
  set: number
  /** The season it ended, or -1 while they are still walking. */
  ended: number
  /** It came to nothing. */
  lost: boolean
  color: string
  /** The way they went, in metres. */
  way: Array<{ x: number; z: number }>
  what: string
  how: string
}

export interface BoardPicture {
  season: number
  camps: BoardCamp[]
}

export interface BoardKind {
  id: number
  name: string
  color: string
  /** "Frostback Heights, 3 camps, 24 creatures" */
  where: string
  /** What they build and how that is going, if they build. */
  builds: string | null
  before: HTMLElement
  now: HTMLElement
  beforeName: string
  changes: Array<{ what: string; why: string | null }>
  /** The kinds between the first and this one, first to last, this one included. */
  line: Array<{ id: number; name: string; color: string; living: boolean }>
}

export interface BoardView {
  season: number
  /** The spell of weather, and what it does. */
  age: { name: string; blurb: string }
  news: string[]
  pictures: BoardPicture[]
  /** Moves from one region to another, the oldest first. */
  journeys: BoardJourney[]
  kinds: Array<{ id: number; name: string; color: string; count: number }>
  chosen: BoardKind | null
}

export interface BoardMap {
  /** Half the width of the land shown, in metres. */
  reach: number
  /** Colour of the land at a spot (0..255). */
  colorAt: (x: number, z: number) => [number, number, number]
  labels: Array<{ text: string; x: number; z: number }>
}

const MAP_PX = 440
const PLAY_MS = 90
/** Journeys listed at once, and pictures over which one fades from the map. */
const LISTED = 3
const FADE_OVER = 4

export class KinlandsBoard extends Dialog {
  private readonly news = el('ul', 'kin-news-list')
  private readonly canvas = el('canvas', 'kin-map')
  private readonly slider = el('input', 'kin-slider')
  private readonly play = el('button', 'btn quiet kin-play')
  private readonly when = el('div', 'kin-when')
  private readonly age = el('div', 'kin-age')
  private readonly journeys = el('div', 'kin-journeys')
  private readonly kinds = el('div', 'kin-kinds')
  /** A journey picked from the list, drawn whatever season is shown. */
  private picked = -1
  private readonly card = el('div', 'kin-card')
  private land: HTMLCanvasElement | null = null
  private map: BoardMap | null = null
  private view: BoardView | null = null
  private at = 0
  private timer: ReturnType<typeof setInterval> | null = null
  public onChoose: (id: number) => void = () => {}
  public onClosed: () => void = () => {}

  constructor() {
    super({ id: 'kinlands-board', title: 'The Kinlands', icon: 'paw', size: 'wide' })
    this.canvas.width = this.canvas.height = MAP_PX
    this.canvas.setAttribute('role', 'img')
    this.canvas.addEventListener('click', (e) => this.pick(e))
    this.slider.type = 'range'
    this.slider.min = '0'
    this.slider.setAttribute('aria-label', 'Wind the map back in time')
    this.slider.addEventListener('input', () => {
      this.stop()
      this.picked = -1
      this.show(Number(this.slider.value))
    })
    this.play.type = 'button'
    this.play.addEventListener(
      'click',
      this.act(() => (this.timer ? this.stop() : this.start()))
    )
    const time = el('div', 'kin-time')
    time.append(this.play, this.slider)
    const left = el('div', 'kin-left')
    left.append(this.canvas, time, this.when, this.age, this.journeys)
    const right = el('div', 'kin-right')
    right.append(this.card, this.kinds)
    const columns = el('div', 'kin-columns')
    columns.append(left, right)
    this.body.append(this.news, columns)
    this.label()
  }

  /** Open on one journey (or on none, -1). */
  public focus(journey: number): void {
    this.picked = journey
  }

  public setMap(map: BoardMap): void {
    this.map = map
    this.land = null
  }

  public render(view: BoardView): void {
    const fresh = this.view?.pictures.length !== view.pictures.length
    this.view = view
    this.news.replaceChildren(...view.news.map((line) => el('li', undefined, line)))
    this.news.classList.toggle('hidden', view.news.length === 0)
    this.age.replaceChildren(el('b', undefined, view.age.name), ` ${view.age.blurb}`)
    this.slider.max = String(view.pictures.length - 1)
    if (fresh) this.at = view.pictures.length - 1
    this.drawKinds(view)
    this.drawCard(view.chosen)
    this.show(Math.min(this.at, view.pictures.length - 1))
  }

  private drawKinds(view: BoardView): void {
    this.kinds.replaceChildren(
      ...view.kinds.map((kind) => {
        const chip = el('button', 'kin-chip')
        chip.type = 'button'
        chip.style.setProperty('--kin', kind.color)
        chip.setAttribute('aria-pressed', String(kind.id === view.chosen?.id))
        chip.append(
          el('i'),
          el('span', undefined, kind.name),
          el('small', undefined, `${kind.count}`)
        )
        chip.addEventListener(
          'click',
          this.act(() => this.onChoose(kind.id))
        )
        return chip
      })
    )
  }

  private drawCard(kind: BoardKind | null): void {
    if (!kind) {
      this.card.replaceChildren(el('p', undefined, 'Nobody lives here any more.'))
      return
    }
    this.card.style.setProperty('--kin', kind.color)
    const same = kind.line.length < 2
    const figure = (picture: HTMLElement, title: string, sub: string) => {
      const node = el('figure')
      const words = el('figcaption')
      words.append(el('b', undefined, title), el('small', undefined, sub))
      node.append(picture, words)
      return node
    }
    const faces = el('div', 'kin-faces')
    faces.append(figure(kind.before, 'Then', kind.beforeName))
    const arrow = el('div', 'kin-arrow')
    arrow.append('→')
    arrow.setAttribute('aria-hidden', 'true')
    faces.append(arrow, figure(kind.now, 'Now', kind.name))

    const changes = el('ul', 'kin-changes')
    for (const { what, why } of kind.changes) {
      const item = el('li')
      item.append(el('b', undefined, upperFirst(what)))
      if (why) item.append(el('span', undefined, upperFirst(why)))
      changes.append(item)
    }
    const nodes: HTMLElement[] = [faces, el('p', 'kin-where', kind.where)]
    if (kind.builds) nodes.push(el('p', 'kin-where', kind.builds))
    if (kind.changes.length > 0) nodes.push(changes)
    else nodes.push(el('p', 'kin-same', 'Much as its first ancestors were. Come back in a while.'))
    if (!same) {
      const line = el('div', 'kin-line')
      line.append(icon('breed'))
      kind.line.forEach((step, i) => {
        if (i > 0) line.append(el('span', 'kin-then', '›'))
        const node = el(step.living ? 'button' : 'span', 'kin-step', step.name)
        node.style.setProperty('--kin', step.color)
        if (!step.living) node.title = 'Died out'
        else if (step.id !== kind.id) {
          node.addEventListener(
            'click',
            this.act(() => this.onChoose(step.id))
          )
        }
        node.classList.toggle('gone', !step.living)
        line.append(node)
      })
      nodes.push(line)
    }
    this.card.replaceChildren(...nodes)
  }

  // ---- The map and its history ----------------------------------------------------------------

  private show(at: number): void {
    const { view } = this
    if (!view) return
    this.at = at
    this.slider.value = String(at)
    const picture = view.pictures[at]
    const last = at === view.pictures.length - 1
    this.when.textContent = last
      ? `Season ${picture.season}, now`
      : picture.season === 0
        ? 'The beginning'
        : `Season ${picture.season}`
    this.draw(picture)
    this.listJourneys(picture.season)
  }

  /** The last few moves up to the season shown. Pick one to see it on the map. */
  private listJourneys(season: number): void {
    const { view } = this
    if (!view) return
    const past = view.journeys.filter((j) => j.set <= season)
    const listed = past.slice(-LISTED).reverse()
    const chosen = view.journeys.find((j) => j.id === this.picked)
    if (chosen && !listed.includes(chosen)) listed.splice(LISTED - 1, 1, chosen)
    this.journeys.classList.toggle('hidden', listed.length === 0)
    this.journeys.replaceChildren(
      el('b', 'kin-journeys-title', 'Journeys'),
      ...listed.map((journey) => {
        const row = el('button', 'kin-journey')
        row.type = 'button'
        row.style.setProperty('--kin', journey.color)
        row.setAttribute('aria-pressed', String(journey.id === this.picked))
        row.append(
          el('span', undefined, journey.what),
          el('small', undefined, `Season ${journey.set}. ${journey.how}`)
        )
        row.addEventListener(
          'click',
          this.act(() => this.follow(journey))
        )
        return row
      })
    )
  }

  /** Wind the map to a journey and mark it, or let go of it again. */
  private follow(journey: BoardJourney): void {
    this.stop()
    this.picked = this.picked === journey.id ? -1 : journey.id
    const { pictures } = this.view ?? { pictures: [] }
    const at = pictures.findIndex((p) => p.season >= journey.set)
    this.show(this.picked < 0 || at < 0 ? this.at : at)
  }

  private draw(picture: BoardPicture): void {
    const ctx = this.canvas.getContext('2d')
    if (!ctx || !this.map) return
    this.land ??= paintLand(this.map)
    ctx.clearRect(0, 0, MAP_PX, MAP_PX)
    ctx.drawImage(this.land, 0, 0, MAP_PX, MAP_PX)
    const chosen = this.view?.chosen?.id
    const to = (v: number) => (v / this.reach + 1) * (MAP_PX / 2)
    for (const camp of picture.camps) {
      const x = to(camp.x)
      const y = to(camp.z)
      const r = 5 + Math.sqrt(camp.size) * 2.6
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = camp.color
      ctx.fill()
      ctx.lineWidth = camp.kind === chosen ? 4 : 2
      ctx.strokeStyle = camp.kind === chosen ? '#fff' : 'rgba(16, 29, 22, 0.75)'
      ctx.stroke()
    }
    this.drawJourneys(ctx, picture)
    writeNames(ctx, this.map)
    this.canvas.setAttribute(
      'aria-label',
      `Map of the Kinlands at season ${picture.season}: ${picture.camps.length} camps`
    )
  }

  /** Lines with an arrow for groups on the way at this moment, fading for those just before it. */
  private drawJourneys(ctx: CanvasRenderingContext2D, picture: BoardPicture): void {
    const { view } = this
    if (!view) return
    const { pictures } = view
    const index = pictures.indexOf(picture)
    for (const journey of view.journeys) {
      const picked = journey.id === this.picked
      if (this.picked >= 0 && !picked) continue
      if (!picked && journey.set > picture.season) continue
      const end = journey.ended < 0 ? picture.season : journey.ended
      const since = index - pictures.findIndex((p) => p.season >= end)
      const strength = picked ? 1 : 1 - Math.max(0, since) / FADE_OVER
      if (strength <= 0) continue
      this.drawJourney(ctx, journey, strength, picked)
    }
    ctx.globalAlpha = 1
    ctx.setLineDash([])
  }

  private drawJourney(
    ctx: CanvasRenderingContext2D,
    { way, lost, color }: BoardJourney,
    strength: number,
    picked: boolean
  ): void {
    const to = (v: number) => (v / this.reach + 1) * (MAP_PX / 2)
    const points = way.map((p) => [to(p.x), to(p.z)] as const)
    if (points.length < 2) return
    ctx.globalAlpha = strength
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.setLineDash(lost ? [2, 9] : [])
    for (const [width, style] of [
      [picked ? 9 : 7, 'rgba(16, 29, 22, 0.8)'],
      [picked ? 5 : 3.5, picked ? '#fff' : color],
    ] as const) {
      ctx.beginPath()
      points.forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(x, y)
        else ctx.lineTo(x, y)
      })
      ctx.lineWidth = width
      ctx.strokeStyle = style
      ctx.stroke()
    }
    // An arrow where they were going, or a cross where the last of them was lost
    const [x, y] = points[points.length - 1]
    const [bx, by] = points[Math.max(0, points.length - 4)]
    ctx.setLineDash([])
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(Math.atan2(y - by, x - bx))
    ctx.beginPath()
    if (lost) {
      ctx.moveTo(-6, -6)
      ctx.lineTo(6, 6)
      ctx.moveTo(6, -6)
      ctx.lineTo(-6, 6)
      ctx.lineWidth = 4
      ctx.strokeStyle = picked ? '#fff' : color
      ctx.stroke()
    } else {
      ctx.moveTo(9, 0)
      ctx.lineTo(-8, 8)
      ctx.lineTo(-4, 0)
      ctx.lineTo(-8, -8)
      ctx.closePath()
      ctx.fillStyle = picked ? '#fff' : color
      ctx.strokeStyle = 'rgba(16, 29, 22, 0.85)'
      ctx.lineWidth = 2
      ctx.stroke()
      ctx.fill()
    }
    ctx.restore()
  }

  private get reach(): number {
    return this.map?.reach ?? 1
  }

  private pick(e: MouseEvent): void {
    const { view } = this
    if (!view) return
    const box = this.canvas.getBoundingClientRect()
    const at = (v: number, from: number, size: number) => (((v - from) / size) * 2 - 1) * this.reach
    const x = at(e.clientX, box.left, box.width)
    const z = at(e.clientY, box.top, box.height)
    const near = view.pictures[this.at].camps
      .map((camp) => ({ camp, d: Math.hypot(camp.x - x, camp.z - z) }))
      .sort((a, b) => a.d - b.d)[0]
    if (near && near.d < 14 && view.kinds.some((k) => k.id === near.camp.kind)) {
      this.audio.onClick?.()
      this.onChoose(near.camp.kind)
    }
  }

  private start(): void {
    if (!this.view) return
    this.picked = -1
    if (this.at >= this.view.pictures.length - 1) this.show(0)
    this.timer = setInterval(() => {
      if (!this.view || this.at >= this.view.pictures.length - 1) this.stop()
      else this.show(this.at + 1)
    }, PLAY_MS)
    this.label()
  }

  private stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.label()
  }

  private label(): void {
    this.play.textContent = this.timer ? 'Stop' : 'Play'
    this.play.setAttribute('aria-label', this.timer ? 'Stop' : 'Play the history')
  }

  protected onClose(): void {
    this.stop()
    this.picked = -1
    this.at = Number.POSITIVE_INFINITY
    this.onClosed()
  }
}

const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

/** The land from above, once: a round picture. */
function paintLand(map: BoardMap): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = MAP_PX
  const ctx = canvas.getContext('2d')
  if (!ctx) return canvas
  const cells = 150
  const small = document.createElement('canvas')
  small.width = small.height = cells
  const pixels = small.getContext('2d')
  const image = pixels?.createImageData(cells, cells)
  if (!pixels || !image) return canvas
  for (let j = 0; j < cells; j++) {
    for (let i = 0; i < cells; i++) {
      const at = (k: number) => (((k + 0.5) / cells) * 2 - 1) * map.reach
      image.data.set([...map.colorAt(at(i), at(j)), 255], (j * cells + i) * 4)
    }
  }
  pixels.putImageData(image, 0, 0)
  ctx.save()
  ctx.beginPath()
  ctx.arc(MAP_PX / 2, MAP_PX / 2, MAP_PX / 2 - 1, 0, Math.PI * 2)
  ctx.clip()
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(small, 0, 0, MAP_PX, MAP_PX)
  ctx.restore()
  return canvas
}

/** The regions' names, over everything else so a camp never hides one. */
function writeNames(ctx: CanvasRenderingContext2D, map: BoardMap): void {
  ctx.font = '600 15px "National Park", sans-serif'
  ctx.textAlign = 'center'
  ctx.lineWidth = 4
  ctx.lineJoin = 'round'
  for (const { text, x, z } of map.labels) {
    const px = (x / map.reach + 1) * (MAP_PX / 2)
    const py = (z / map.reach + 1) * (MAP_PX / 2)
    ctx.strokeStyle = 'rgba(16, 29, 22, 0.55)'
    ctx.strokeText(text, px, py)
    ctx.fillStyle = 'rgba(243, 238, 219, 0.92)'
    ctx.fillText(text, px, py)
  }
}

/** A card that slides in on arrival with what changed since the last visit. */
export class KinlandsNews {
  private node: HTMLElement | null = null
  private read: HTMLButtonElement | null = null
  private timer: ReturnType<typeof setTimeout> | null = null

  public show(
    title: string,
    lines: string[],
    picture: HTMLElement | null,
    read: { key: string; onRead: () => void }
  ): void {
    this.hide()
    const node = el('aside')
    node.id = 'kin-news'
    node.setAttribute('role', 'status')
    if (picture) node.append(picture)
    const words = el('div', 'kin-news-words')
    words.append(el('b', undefined, title))
    const items = el('ul')
    items.append(...lines.map((line) => el('li', undefined, line)))
    const more = el('button', 'btn quiet')
    more.append('See how', keyCap(read.key))
    more.type = 'button'
    more.addEventListener('click', () => {
      this.hide()
      read.onRead()
    })
    words.append(items, more)
    node.append(words)
    document.body.append(node)
    this.node = node
    this.timer = setTimeout(() => this.hide(), 14000)
    this.read = more
  }

  /** Follow the card to the board, if it is still up. */
  public follow(): boolean {
    if (!this.node) return false
    this.read?.click()
    return true
  }

  public hide(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.node?.remove()
    this.node = null
  }
}
