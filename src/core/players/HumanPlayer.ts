import type { Player } from '../types'

/**
 * Resolves a move when the UI calls `submitMove`.
 * Only one pending request at a time.
 */
export class HumanPlayer<TState, TMove> implements Player<TState, TMove> {
  readonly id: string
  private resolveMove: ((move: TMove) => void) | null = null
  private rejectMove: ((reason?: unknown) => void) | null = null

  constructor(id = 'human') {
    this.id = id
  }

  requestMove(_state: TState, _legal: TMove[]): Promise<TMove> {
    this.cancel()
    return new Promise<TMove>((resolve, reject) => {
      this.resolveMove = resolve
      this.rejectMove = reject
    })
  }

  /** Called by the UI when the player picks a legal move. */
  submitMove(move: TMove): boolean {
    if (!this.resolveMove) return false
    const resolve = this.resolveMove
    this.resolveMove = null
    this.rejectMove = null
    resolve(move)
    return true
  }

  get isWaiting(): boolean {
    return this.resolveMove !== null
  }

  cancel(): void {
    if (this.rejectMove) {
      this.rejectMove(new Error('cancelled'))
    }
    this.resolveMove = null
    this.rejectMove = null
  }
}
