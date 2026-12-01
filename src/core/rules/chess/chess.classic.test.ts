import { describe, expect, it } from 'vitest'
import { chessRules } from './ChessRules'
import { parseFen } from './fen'
import { squareToAlgebraic } from './types'

describe('classic chess', () => {
  it('has 20 opening moves', () => {
    const start = chessRules.initialState()
    expect(chessRules.legalMoves(start)).toHaveLength(20)
  })

  it('detects fools mate', () => {
    const mateFen =
      'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2'
    const s = parseFen(mateFen)
    const legal = chessRules.legalMoves(s)
    const qMove = legal.find(
      (m) =>
        squareToAlgebraic(m.from) === 'd8' && squareToAlgebraic(m.to) === 'h4',
    )
    expect(qMove).toBeTruthy()
    const after = chessRules.apply(s, qMove!)
    const st = chessRules.status(after)
    expect(st.kind).toBe('won')
    expect(st.winner).toBe('b')
    expect(st.reason).toBe('checkmate')
  })
})
