/**
 * BuildHistory
 * Undo and redo for build mode. Each step remembers what the touched edges and cells looked like
 * before and after, and what it cost, so undoing puts back both the ground and the full price.
 *
 * It lasts for one visit to build mode (the manager clears it on leaving), so it is a way to fix
 * a slip, not a way to sell old pieces for more than the usual half price.
 */

import type { Cell, CellState, Edge, Fence, PenGrid } from '@systems/park'
import type { MaterialStock, Materials, Wallet } from './BuildController'

type EdgeChange = { edge: Edge; before: Fence | null; after: Fence | null }
type CellChange = { cell: Cell; before: CellState; after: CellState }

export interface BuildStep {
  /** What was done, for messages: "14 fences". */
  label: string
  edges: EdgeChange[]
  cells: CellChange[]
  /** Net coins the step took (negative when it paid out). */
  coins: number
  /** Materials the step took, and gave back. */
  spent?: Materials
  returned?: Materials
}

export interface HistoryResult {
  ok: boolean
  message: string
}

/** Steps kept; older ones are forgotten. */
const MAX_STEPS = 50

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)
const fenceAt = (grid: PenGrid, edge: Edge): Fence | null => {
  const f = grid.getFence(edge)
  return f ? { gate: f.gate, tall: f.tall } : null
}

export class BuildHistory {
  private readonly grid: PenGrid
  private readonly wallet: Wallet
  private readonly stock: MaterialStock | null
  private done: BuildStep[] = []
  private undone: BuildStep[] = []

  constructor(grid: PenGrid, wallet: Wallet, stock: MaterialStock | null) {
    this.grid = grid
    this.wallet = wallet
    this.stock = stock
  }

  public canUndo(): boolean {
    return this.done.length > 0
  }

  public canRedo(): boolean {
    return this.undone.length > 0
  }

  public clear(): void {
    this.done = []
    this.undone = []
  }

  /**
   * Run an edit that touches these edges and cells, and remember it. The caller has already
   * settled the price; `cost` says what it was.
   */
  public record(
    touched: { edges: readonly Edge[]; cells: readonly Cell[] },
    cost: Pick<BuildStep, 'label' | 'coins' | 'spent' | 'returned'>,
    edit: () => void
  ): void {
    const edges = touched.edges.map((edge) => ({ edge, before: fenceAt(this.grid, edge) }))
    const cells = touched.cells.map((cell) => ({ cell, before: this.grid.getCellState(cell) }))
    this.grid.batch(edit)
    this.done.push({
      ...cost,
      edges: edges.map((e) => ({ ...e, after: fenceAt(this.grid, e.edge) })),
      cells: cells.map((c) => ({ ...c, after: this.grid.getCellState(c.cell) })),
    })
    if (this.done.length > MAX_STEPS) this.done.shift()
    this.undone = []
  }

  public undo(): HistoryResult {
    return this.step(this.done, this.undone, 'before', 'after', 'Undid', 'Nothing to undo')
  }

  public redo(): HistoryResult {
    return this.step(this.undone, this.done, 'after', 'before', 'Redid', 'Nothing to redo')
  }

  private step(
    from: BuildStep[],
    to: BuildStep[],
    target: 'before' | 'after',
    expected: 'before' | 'after',
    verb: string,
    empty: string
  ): HistoryResult {
    const step = from.at(-1)
    if (!step) return { ok: false, message: empty }

    // Something else changed these cells since (a loaded save, for example): don't touch them.
    const intact =
      step.edges.every((e) => same(fenceAt(this.grid, e.edge), e[expected])) &&
      step.cells.every((c) => same(this.grid.getCellState(c.cell), c[expected]))
    if (!intact) {
      from.pop()
      return { ok: false, message: 'That has changed since, so it stays as it is' }
    }

    // Undoing hands back what the step took; redoing takes it again.
    const back = target === 'before'
    const coins = back ? -step.coins : step.coins
    const take = back ? step.returned : step.spent
    const give = back ? step.spent : step.returned
    if (coins > 0 && !this.wallet.canAfford(coins)) {
      return { ok: false, message: `Needs ${coins} coins` }
    }
    for (const [type, units] of entries(take)) {
      if (this.stock && this.stock.get(type) < units) {
        return { ok: false, message: `Needs ${units} ${type}` }
      }
    }
    if (coins > 0) this.wallet.removeMoney(coins, `${verb} building`)
    if (coins < 0) this.wallet.addMoney(-coins, `${verb} building`)
    for (const [type, units] of entries(take)) this.stock?.remove(type, units)
    for (const [type, units] of entries(give)) this.stock?.add(type, units)

    this.grid.batch(() => {
      for (const e of step.edges) this.grid.setFence(e.edge, e[target])
      for (const c of step.cells) this.grid.setCellState(c.cell, c[target])
    })
    from.pop()
    to.push(step)
    return { ok: true, message: `${verb}: ${step.label}` }
  }
}

type MaterialType = keyof Materials
const entries = (m: Materials | undefined): Array<[MaterialType, number]> =>
  Object.entries(m ?? {}) as Array<[MaterialType, number]>
