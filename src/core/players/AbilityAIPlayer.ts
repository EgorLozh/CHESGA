import { findKing, isSquareAttacked } from '../rules/chess/attack'
import type { AbilityChessRules } from '../rules/ability/AbilityChessRules'
import { ABILITY_COSTS, REVEAL_MS } from '../rules/ability/config'
import type { AbilityChessState, PlayerAction } from '../rules/ability/types'
import type { ChessMove, PieceType } from '../rules/chess'
import { pieceType } from '../rules/chess'
import type { Evaluator, GameRules, Player } from '../types'
import { abilityEvaluator } from '../search/AbilityEvaluator'
import { searchBestMove } from '../search/alphaBeta'
import type { AIDifficulty } from './SearchAIPlayer'

const DIFFICULTY_CONFIG: Record<
  AIDifficulty,
  { maxDepth: number; timeLimitMs: number }
> = {
  easy: { maxDepth: 2, timeLimitMs: 400 },
  medium: { maxDepth: 3, timeLimitMs: 900 },
  hard: { maxDepth: 4, timeLimitMs: 1800 },
}

const PIECE_VALUE: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
}

function chessOnlyRules(
  rules: AbilityChessRules,
): GameRules<AbilityChessState, ChessMove> {
  return {
    initialState: () => rules.initialState(),
    legalMoves: (s) => rules.legalChessMoves(s),
    apply: (s, move) => rules.apply(s, { kind: 'chess', move }),
    status: (s) => rules.status(s),
    sideToMove: (s) => rules.sideToMove(s),
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Chess search, plus a short list of cards: shield, freeze, and Cancel. */
export class AbilityAIPlayer implements Player<AbilityChessState, PlayerAction> {
  readonly id: string
  private difficulty: AIDifficulty
  private cancelled = false
  private rules: AbilityChessRules
  private adapter: GameRules<AbilityChessState, ChessMove>
  private evaluator: Evaluator<AbilityChessState>

  constructor(
    rules: AbilityChessRules,
    difficulty: AIDifficulty = 'medium',
    id = 'ai',
    evaluator: Evaluator<AbilityChessState> = abilityEvaluator,
  ) {
    this.rules = rules
    this.adapter = chessOnlyRules(rules)
    this.evaluator = evaluator
    this.difficulty = difficulty
    this.id = id
  }

  setDifficulty(difficulty: AIDifficulty): void {
    this.difficulty = difficulty
  }

  cancel(): void {
    this.cancelled = true
  }

  async requestMove(
    state: AbilityChessState,
    legal: PlayerAction[],
  ): Promise<PlayerAction> {
    this.cancelled = false
    if (state.pending) return this.answerReveal(state, legal)

    const card = this.pickCard(state, legal)
    if (card) {
      await delay(80)
      if (this.cancelled) throw new Error('cancelled')
      return card
    }

    const chessLegal = legal.filter(
      (a): a is Extract<PlayerAction, { kind: 'chess' }> => a.kind === 'chess',
    )
    if (chessLegal.length === 0) {
      throw new Error('No legal chess moves')
    }

    await delay(80)
    if (this.cancelled) throw new Error('cancelled')

    const cfg = DIFFICULTY_CONFIG[this.difficulty]
    const result = await searchBestMove(this.adapter, this.evaluator, state, cfg)
    if (this.cancelled) throw new Error('cancelled')

    const picked = result.move
    if (!picked) {
      return chessLegal[Math.floor(Math.random() * chessLegal.length)]
    }
    const match = chessLegal.find(
      (a) =>
        a.move.from === picked.from &&
        a.move.to === picked.to &&
        (a.move.promotion ?? undefined) === (picked.promotion ?? undefined),
    )
    return match ?? { kind: 'chess', move: picked }
  }

  private async answerReveal(
    state: AbilityChessState,
    legal: PlayerAction[],
  ): Promise<PlayerAction> {
    const cancel = legal.find(
      (a) => a.kind === 'ability' && a.abilityId === 'cancel',
    )
    const pass = legal.find((a) => a.kind === 'pass')
    if (!pass) throw new Error('No way to close the reveal')
    const announced = state.pending
    const cost = announced ? (ABILITY_COSTS[announced.abilityId] ?? 0) : 0
    await delay(cancel ? 700 : REVEAL_MS)
    if (this.cancelled) throw new Error('cancelled')
    if (cancel && cost >= 4) return cancel
    return pass
  }

  private pickCard(
    state: AbilityChessState,
    legal: PlayerAction[],
  ): Extract<PlayerAction, { kind: 'ability' }> | null {
    const cards = legal.filter(
      (a): a is Extract<PlayerAction, { kind: 'ability' }> => a.kind === 'ability',
    )
    const king = findKing(state.chess, 'b')
    if (
      king !== null &&
      isSquareAttacked(state.chess, king, 'w', this.rules.occupancy(state))
    ) {
      const shield = cards.find(
        (a) => a.abilityId === 'shield' && a.target.squares[0] === king,
      )
      if (shield) return shield
    }

    const asWhite: AbilityChessState = {
      ...state,
      chess: { ...state.chess, turn: 'w' },
      doubleMove: null,
    }
    const attackers = new Set(
      this.rules
        .legalChessMoves(asWhite)
        .filter((m) => m.capture)
        .map((m) => m.from),
    )
    let best: Extract<PlayerAction, { kind: 'ability' }> | null = null
    let bestValue = 0
    for (const card of cards) {
      if (card.abilityId !== 'freeze') continue
      const sq = card.target.squares[0]
      if (!attackers.has(sq)) continue
      const piece = state.chess.board[sq]
      if (!piece) continue
      const value = PIECE_VALUE[pieceType(piece)]
      if (value > bestValue) {
        best = card
        bestValue = value
      }
    }
    return best
  }
}
