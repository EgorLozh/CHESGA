import { chessRules } from '../src/core/rules/chess/ChessRules'
import { parseFen } from '../src/core/rules/chess/fen'
import { squareToAlgebraic } from '../src/core/rules/chess/types'
import { searchBestMove } from '../src/core/search/alphaBeta'
import { chessEvaluator } from '../src/core/search/ChessEvaluator'

const start = chessRules.initialState()
const moves = chessRules.legalMoves(start)
console.log('start moves', moves.length)
if (moves.length !== 20) {
  throw new Error(`expected 20 opening moves, got ${moves.length}`)
}

const mateFen =
  'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2'
const s = parseFen(mateFen)
const legal = chessRules.legalMoves(s)
const qMove = legal.find(
  (m) =>
    squareToAlgebraic(m.from) === 'd8' && squareToAlgebraic(m.to) === 'h4',
)
console.log('has Qh4', Boolean(qMove), 'legal', legal.length)
if (!qMove) {
  console.log(
    legal
      .filter((m) => squareToAlgebraic(m.from) === 'd8')
      .map((m) => squareToAlgebraic(m.to)),
  )
  throw new Error('missing Qh4')
}
const after = chessRules.apply(s, qMove)
const st = chessRules.status(after)
console.log('status', st)
if (st.kind !== 'won' || st.winner !== 'b') {
  throw new Error('expected black checkmate')
}

const ai = await searchBestMove(chessRules, chessEvaluator, start, {
  maxDepth: 2,
  timeLimitMs: 2000,
})
console.log(
  'AI opening move',
  ai.move &&
    `${squareToAlgebraic(ai.move.from)}${squareToAlgebraic(ai.move.to)}`,
  'depth',
  ai.depth,
)
console.log('OK')
