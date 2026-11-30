import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  chessEvaluator,
  chessRules,
  GameSession,
  HumanPlayer,
  SearchAIPlayer,
  type AIDifficulty,
  type SessionSnapshot,
} from '@/core'
import type { ChessMove, ChessState, PieceType, Square } from '@/core/rules/chess'
import { pieceColor } from '@/core/rules/chess'
import { Board } from './Board'
import './GameScreen.css'

function statusLabel(snap: SessionSnapshot<ChessState, ChessMove>): string {
  const { status, sideToMove } = snap
  if (status.kind === 'won') {
    const winner = status.winner === 'w' ? 'White' : 'Black'
    return status.reason === 'checkmate'
      ? `Checkmate — ${winner} wins`
      : `${winner} wins`
  }
  if (status.kind === 'draw') {
    if (status.reason === 'stalemate') return 'Draw — stalemate'
    return 'Draw'
  }
  const side = sideToMove === 'w' ? 'White' : 'Black'
  if (status.reason === 'check') return `${side} to move — check!`
  return `${side} to move`
}

export function GameScreen() {
  const humanRef = useRef(new HumanPlayer<ChessState, ChessMove>('human'))
  const aiRef = useRef(
    new SearchAIPlayer(chessRules, chessEvaluator, 'medium', 'ai'),
  )
  const sessionRef = useRef<GameSession<ChessState, ChessMove> | null>(null)

  const [snapshot, setSnapshot] = useState<SessionSnapshot<
    ChessState,
    ChessMove
  > | null>(null)
  const [selected, setSelected] = useState<Square | null>(null)
  const [difficulty, setDifficulty] = useState<AIDifficulty>('medium')
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square
    to: Square
  } | null>(null)
  const [thinking, setThinking] = useState(false)

  useEffect(() => {
    const human = humanRef.current
    const ai = aiRef.current
    ai.setDifficulty(difficulty)
    const session = new GameSession<ChessState, ChessMove>({
      rules: chessRules,
      players: { w: human, b: ai },
    })
    sessionRef.current = session
    const unsub = session.subscribe((snap) => {
      setSnapshot(snap)
      setThinking(snap.activePlayerId === 'ai' && snap.status.kind === 'playing')
      if (snap.sideToMove === 'w') {
        setSelected(null)
        setPendingPromotion(null)
      }
    })
    void session.start()
    return () => {
      unsub()
      session.stop()
    }
    // Mount once — difficulty updates apply via aiRef / New game
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const humanTurn = snapshot?.activePlayerId === 'human'

  const trySubmit = useCallback((move: ChessMove) => {
    const human = humanRef.current
    if (!human.isWaiting) return
    const ok = human.submitMove(move)
    if (ok) {
      setSelected(null)
      setPendingPromotion(null)
    }
  }, [])

  const onSquareClick = useCallback(
    (sq: Square) => {
      if (!snapshot || !humanTurn || pendingPromotion) return
      const { state, legalMoves } = snapshot
      const piece = state.board[sq]

      if (selected !== null) {
        const candidates = legalMoves.filter(
          (m) => m.from === selected && m.to === sq,
        )
        if (candidates.length > 0) {
          const needsPromo = candidates.some((m) => m.promotion)
          if (needsPromo) {
            setPendingPromotion({ from: selected, to: sq })
            return
          }
          trySubmit(candidates[0])
          return
        }
      }

      if (piece && pieceColor(piece) === 'w') {
        setSelected(sq)
      } else {
        setSelected(null)
      }
    },
    [snapshot, humanTurn, selected, pendingPromotion, trySubmit],
  )

  const onPromote = useCallback(
    (promo: PieceType) => {
      if (!pendingPromotion || !snapshot) return
      const move = snapshot.legalMoves.find(
        (m) =>
          m.from === pendingPromotion.from &&
          m.to === pendingPromotion.to &&
          m.promotion === promo,
      )
      if (move) trySubmit(move)
    },
    [pendingPromotion, snapshot, trySubmit],
  )

  const onNewGame = () => {
    const session = sessionRef.current
    if (!session) return
    aiRef.current.setDifficulty(difficulty)
    setSelected(null)
    setPendingPromotion(null)
    session.reset({
      w: humanRef.current,
      b: aiRef.current,
    })
  }

  const onDifficultyChange = (value: AIDifficulty) => {
    setDifficulty(value)
    aiRef.current.setDifficulty(value)
  }

  const label = useMemo(
    () => (snapshot ? statusLabel(snapshot) : 'Loading…'),
    [snapshot],
  )

  if (!snapshot) return null

  return (
    <div className="game-screen">
      <header className="game-hero">
        <img
          className="game-logo"
          src="/assets/logo.png"
          alt="CHESGA — chess game"
        />
      </header>

      <main className="game-main">
        <Board
          state={snapshot.state}
          legalMoves={humanTurn ? snapshot.legalMoves : []}
          selected={selected}
          interactive={humanTurn && !pendingPromotion}
          onSquareClick={onSquareClick}
          pendingPromotion={pendingPromotion}
          onPromote={onPromote}
        />

        <aside className="game-panel">
          <p className={`game-status ${thinking ? 'is-thinking' : ''}`}>
            {thinking ? 'Computer is thinking…' : label}
          </p>

          <label className="field">
            <span>Difficulty</span>
            <select
              value={difficulty}
              onChange={(e) =>
                onDifficultyChange(e.target.value as AIDifficulty)
              }
            >
              <option value="easy">Easy</option>
              <option value="medium">Medium</option>
              <option value="hard">Hard</option>
            </select>
          </label>

          <p className="hint">You play White. Click a piece, then a square.</p>

          <button type="button" className="btn-primary" onClick={onNewGame}>
            New game
          </button>
        </aside>
      </main>
    </div>
  )
}
