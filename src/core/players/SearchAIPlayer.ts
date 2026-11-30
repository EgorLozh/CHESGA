import type { Evaluator, GameRules, Player } from '../types'
import type { ChessMove, ChessState } from '../rules/chess'
import { searchBestMove } from '../search/alphaBeta'

export type AIDifficulty = 'easy' | 'medium' | 'hard'

const DIFFICULTY_CONFIG: Record<
  AIDifficulty,
  { maxDepth: number; timeLimitMs: number }
> = {
  easy: { maxDepth: 2, timeLimitMs: 400 },
  medium: { maxDepth: 3, timeLimitMs: 900 },
  hard: { maxDepth: 4, timeLimitMs: 1800 },
}

export class SearchAIPlayer implements Player<ChessState, ChessMove> {
  readonly id: string
  private rules: GameRules<ChessState, ChessMove>
  private evaluator: Evaluator<ChessState>
  private difficulty: AIDifficulty
  private cancelled = false

  constructor(
    rules: GameRules<ChessState, ChessMove>,
    evaluator: Evaluator<ChessState>,
    difficulty: AIDifficulty = 'medium',
    id = 'ai',
  ) {
    this.rules = rules
    this.evaluator = evaluator
    this.difficulty = difficulty
    this.id = id
  }

  setDifficulty(difficulty: AIDifficulty): void {
    this.difficulty = difficulty
  }

  getDifficulty(): AIDifficulty {
    return this.difficulty
  }

  cancel(): void {
    this.cancelled = true
  }

  async requestMove(
    state: ChessState,
    legal: ChessMove[],
  ): Promise<ChessMove> {
    this.cancelled = false
    if (legal.length === 0) {
      throw new Error('No legal moves')
    }

    // Small delay so UI can show "thinking"
    await new Promise((r) => setTimeout(r, 80))
    if (this.cancelled) throw new Error('cancelled')

    const cfg = DIFFICULTY_CONFIG[this.difficulty]
    const result = await searchBestMove(this.rules, this.evaluator, state, cfg)

    if (this.cancelled) throw new Error('cancelled')

    if (!result.move) {
      return legal[Math.floor(Math.random() * legal.length)]
    }

    // Map back to a move from the legal array (same from/to/promo)
    const match = legal.find(
      (m) =>
        m.from === result.move!.from &&
        m.to === result.move!.to &&
        (m.promotion ?? undefined) === (result.move!.promotion ?? undefined),
    )
    return match ?? result.move
  }
}
