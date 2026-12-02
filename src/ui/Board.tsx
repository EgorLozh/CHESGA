import type { OverlayKind } from '@/core/rules/ability'
import type { ChessMove, ChessState, PieceType, Square } from '@/core/rules/chess'
import { squareFile, squareRank } from '@/core/rules/chess'
import { pieceSrc } from './pieces'
import './Board.css'

export interface SquareOverlay {
  square: Square
  kind: OverlayKind
}

export interface SquareFx {
  id: number
  square: Square
  /** Other piece. Swap stretches from this square to `square`. */
  to?: Square
  kind: 'leap' | 'swap'
}

export interface BoardProps {
  state: ChessState
  legalMoves: ChessMove[]
  selected: Square | null
  orientation?: 'w' | 'b'
  interactive?: boolean
  onSquareClick: (sq: Square) => void
  pendingPromotion?: { from: Square; to: Square } | null
  onPromote?: (piece: PieceType) => void
  piecePicker?: {
    types: PieceType[]
    title: string
    color: 'w' | 'b'
  } | null
  onPickPieceType?: (piece: PieceType) => void
  overlays?: SquareOverlay[]
  abilityTargets?: Square[]
  fx?: SquareFx[]
  onFxDone?: (id: number) => void
}

function squareFromDisplay(index: number, orientation: 'w' | 'b'): Square {
  const row = Math.floor(index / 8)
  const col = index % 8
  if (orientation === 'w') {
    return (7 - row) * 8 + col
  }
  return row * 8 + (7 - col)
}

/** Center of a square, in percent of the board. */
function squareCenter(sq: Square, orientation: 'w' | 'b') {
  const col = orientation === 'w' ? squareFile(sq) : 7 - squareFile(sq)
  const row = orientation === 'w' ? 7 - squareRank(sq) : squareRank(sq)
  return { x: (col + 0.5) * 12.5, y: (row + 0.5) * 12.5 }
}

/** Square frame whose left-edge and right-edge midpoints sit on the two pieces. */
function swapSpan(from: Square, to: Square, orientation: 'w' | 'b') {
  const a = squareCenter(from, orientation)
  const b = squareCenter(to, orientation)
  const dx = b.x - a.x
  const dy = b.y - a.y
  return {
    cx: (a.x + b.x) / 2,
    cy: (a.y + b.y) / 2,
    span: Math.hypot(dx, dy),
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
  }
}

const PROMO_PIECES: PieceType[] = ['q', 'r', 'b', 'n']

export function Board({
  state,
  legalMoves,
  selected,
  orientation = 'w',
  interactive = true,
  onSquareClick,
  pendingPromotion,
  onPromote,
  piecePicker,
  onPickPieceType,
  overlays = [],
  abilityTargets = [],
  fx = [],
  onFxDone,
}: BoardProps) {
  const targets = new Set<Square>()
  const captureTargets = new Set<Square>()
  const overlayBySquare = new Map<Square, OverlayKind>()
  for (const o of overlays) overlayBySquare.set(o.square, o.kind)
  const abilitySet = new Set(abilityTargets)

  if (selected !== null) {
    for (const m of legalMoves) {
      if (m.from === selected) {
        if (m.capture || m.isEnPassant) captureTargets.add(m.to)
        else targets.add(m.to)
      }
    }
  }

  const cells = Array.from({ length: 64 }, (_, displayIdx) => {
    const sq = squareFromDisplay(displayIdx, orientation)
    const piece = state.board[sq]
    const isSelected = selected === sq
    const isTarget = targets.has(sq)
    const isCapture = captureTargets.has(sq)
    const isLight = (squareFile(sq) + squareRank(sq)) % 2 === 1
    const overlay = overlayBySquare.get(sq)
    const isAbilityTarget = abilitySet.has(sq)

    return (
      <button
        key={sq}
        type="button"
        className={[
          'board-square',
          isLight ? 'is-light' : 'is-dark',
          isSelected ? 'is-selected' : '',
          isTarget ? 'is-target' : '',
          isCapture ? 'is-capture' : '',
          overlay ? `has-overlay overlay-${overlay}` : '',
          isAbilityTarget ? 'is-ability-target' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={() => interactive && onSquareClick(sq)}
        disabled={!interactive}
        aria-label={`Square ${sq}`}
      >
        {overlay === 'wall' && <span className="overlay-mark overlay-barrier" />}
        {overlay === 'freeze' && <span className="overlay-mark overlay-ice" />}
        {overlay === 'shield' && <span className="overlay-mark overlay-shield" />}
        {overlay === 'armor' && <span className="overlay-mark overlay-armor" />}
        {overlay === 'trap' && <span className="overlay-mark overlay-trap" />}
        {overlay === 'clone' && <span className="overlay-mark overlay-clone" />}
        {overlay === 'link' && <span className="overlay-mark overlay-link" />}
        {overlay === 'werewolf' && <span className="overlay-mark overlay-werewolf" />}
        {overlay === 'curse' && <span className="overlay-mark overlay-curse" />}
        {overlay === 'doomed' && <span className="overlay-mark overlay-doomed" />}
        {overlay === 'fireball' && <span className="overlay-mark overlay-fireball" />}
        {overlay === 'ghost' && <span className="overlay-mark overlay-ghost" />}
        {overlay === 'sage' && <span className="overlay-mark overlay-sage" />}
        {piece && (
          <img
            className="board-piece"
            src={pieceSrc(piece)}
            alt={piece}
            draggable={false}
          />
        )}
        {fx
          .filter((burst) => burst.kind === 'leap' && burst.square === sq)
          .map((burst) => (
            <span
              key={burst.id}
              className="square-fx square-fx-leap"
              onAnimationEnd={() => onFxDone?.(burst.id)}
            />
          ))}
        {isTarget && !piece && <span className="move-dot" />}
      </button>
    )
  })

  return (
    <div className="board-frame">
      <div className="board-inner">
        <div
          className="board-grid"
          style={{ backgroundImage: "url('/assets/Board/spr_board_01.png')" }}
        >
          {cells}
        </div>
        <div className="board-fx-layer">
          {fx
            .filter((burst) => burst.kind === 'swap' && burst.to !== undefined)
            .map((burst) => {
              const span = swapSpan(burst.square, burst.to!, orientation)
              return (
                <span
                  key={burst.id}
                  className="board-fx-swap"
                  style={{
                    ['--cx' as string]: `${span.cx}%`,
                    ['--cy' as string]: `${span.cy}%`,
                    ['--span' as string]: `${span.span}%`,
                    ['--angle' as string]: `${span.angle}deg`,
                  }}
                  onAnimationEnd={() => onFxDone?.(burst.id)}
                />
              )
            })}
        </div>
        {pendingPromotion && onPromote && (
          <div className="promo-overlay" role="dialog" aria-label="Превращение пешки">
            <p className="promo-title">Превращение</p>
            <div className="promo-choices">
              {PROMO_PIECES.map((t) => {
                const color = state.turn
                const piece = `${color}${t}` as const
                return (
                  <button
                    key={t}
                    type="button"
                    className="promo-btn"
                    onClick={() => onPromote(t)}
                  >
                    <img src={pieceSrc(piece)} alt={t} />
                  </button>
                )
              })}
            </div>
          </div>
        )}
        {piecePicker && onPickPieceType && (
          <div className="promo-overlay" role="dialog" aria-label={piecePicker.title}>
            <p className="promo-title">{piecePicker.title}</p>
            <div className="promo-choices">
              {piecePicker.types.map((t) => {
                const piece = `${piecePicker.color}${t}` as const
                return (
                  <button
                    key={t}
                    type="button"
                    className="promo-btn"
                    onClick={() => onPickPieceType(t)}
                  >
                    <img src={pieceSrc(piece)} alt={t} />
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
