import type { Evaluator, GameRules } from '../types'
import type { ChessMove } from '../rules/chess'

export interface SearchOptions {
  maxDepth: number
  /** Soft time limit in ms. */
  timeLimitMs?: number
  /** Yield to event loop between root moves / iterations. */
  yieldEveryMs?: number
}

export interface SearchResult {
  move: ChessMove | null
  score: number
  depth: number
}

const MATE_SCORE = 100_000

function orderMoves(moves: ChessMove[]): ChessMove[] {
  return moves.slice().sort((a, b) => {
    const capA = a.capture || a.isEnPassant || a.promotion ? 1 : 0
    const capB = b.capture || b.isEnPassant || b.promotion ? 1 : 0
    return capB - capA
  })
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function isCaptureLike(move: ChessMove): boolean {
  return Boolean(move.capture || move.isEnPassant || move.promotion)
}

export async function searchBestMove<TState>(
  rules: GameRules<TState, ChessMove>,
  evaluator: Evaluator<TState>,
  state: TState,
  options: SearchOptions,
): Promise<SearchResult> {
  const start = performance.now()
  const timeLimit = options.timeLimitMs ?? 3_000
  const yieldEvery = options.yieldEveryMs ?? 12
  let lastYield = start

  const maybeYield = async () => {
    const now = performance.now()
    if (now - lastYield >= yieldEvery) {
      lastYield = now
      await sleep(0)
    }
  }

  const timedOut = () => performance.now() - start >= timeLimit

  const quiesce = (s: TState, alpha: number, beta: number): number => {
    const standPat = evaluator.evaluate(s)
    if (standPat >= beta) return beta
    if (alpha < standPat) alpha = standPat

    const captures = orderMoves(rules.legalMoves(s).filter(isCaptureLike))
    for (const move of captures) {
      if (timedOut()) break
      const next = rules.apply(s, move)
      const score = -quiesce(next, -beta, -alpha)
      if (score >= beta) return beta
      if (score > alpha) alpha = score
    }
    return alpha
  }

  const alphabeta = (
    s: TState,
    depth: number,
    alpha: number,
    beta: number,
  ): number => {
    if (timedOut()) return evaluator.evaluate(s)

    const status = rules.status(s)
    if (status.kind === 'won') {
      // Side to move lost (was checkmated) — previous mover won.
      // From side-to-move view this is a loss.
      return -MATE_SCORE + (options.maxDepth - depth)
    }
    if (status.kind === 'draw') return 0

    if (depth === 0) return quiesce(s, alpha, beta)

    const moves = orderMoves(rules.legalMoves(s))
    if (moves.length === 0) return evaluator.evaluate(s)

    let best = -Infinity
    for (const move of moves) {
      const next = rules.apply(s, move)
      const score = -alphabeta(next, depth - 1, -beta, -alpha)
      if (score > best) best = score
      if (score > alpha) alpha = score
      if (alpha >= beta) break
    }
    return best
  }

  let bestMove: ChessMove | null = null
  let bestScore = -Infinity
  let reachedDepth = 0

  const rootMoves = orderMoves(rules.legalMoves(state))
  if (rootMoves.length === 0) {
    return { move: null, score: 0, depth: 0 }
  }

  // Iterative deepening
  for (let depth = 1; depth <= options.maxDepth; depth++) {
    if (timedOut()) break

    let iterBest: ChessMove | null = null
    let iterScore = -Infinity
    let alpha = -Infinity
    const beta = Infinity

    // Search best from previous iteration first
    const prevBest = bestMove
    const ordered: ChessMove[] = prevBest
      ? [
          prevBest,
          ...rootMoves.filter(
            (m) =>
              !(
                m.from === prevBest.from &&
                m.to === prevBest.to &&
                m.promotion === prevBest.promotion
              ),
          ),
        ]
      : rootMoves

    for (const move of ordered) {
      if (timedOut()) break
      await maybeYield()

      const next = rules.apply(state, move)
      const score = -alphabeta(next, depth - 1, -beta, -alpha)
      if (score > iterScore) {
        iterScore = score
        iterBest = move
      }
      if (score > alpha) alpha = score
    }

    if (iterBest && !timedOut()) {
      bestMove = iterBest
      bestScore = iterScore
      reachedDepth = depth
    } else if (iterBest && !bestMove) {
      bestMove = iterBest
      bestScore = iterScore
      reachedDepth = depth
    }
  }

  return {
    move: bestMove ?? rootMoves[0],
    score: bestScore,
    depth: reachedDepth,
  }
}
