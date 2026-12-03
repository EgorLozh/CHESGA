import type { OverlayKind } from '@/core/rules/ability'
import type { ChessMove, ChessState, Piece, PieceType, Square } from '@/core/rules/chess'
import { squareFile, squareRank } from '@/core/rules/chess'
import { useState } from 'react'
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
  kind: 'leap' | 'leap-land' | 'swap'
}

export interface PieceTravel {
  id: number
  from: Square
  to: Square
}

interface Flight {
  id: number
  piece: Piece
  from: Square
  to: Square
}

let flightSeq = 0

function isTallPiece(piece: Piece): boolean {
  return piece[1] === 'k' || piece[1] === 'q'
}

function boardsEqual(a: readonly (Piece | null)[], b: readonly (Piece | null)[]) {
  if (a === b) return true
  for (let i = 0; i < 64; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

/** Pieces that changed square. More than four means a new position, not a move. */
function diffFlights(before: readonly (Piece | null)[], after: readonly (Piece | null)[]): Flight[] {
  const left: { sq: Square; piece: Piece }[] = []
  const entered: { sq: Square; piece: Piece }[] = []
  for (let sq = 0; sq < 64; sq++) {
    const prev = before[sq]
    const next = after[sq]
    if (prev === next) continue
    if (prev) left.push({ sq, piece: prev })
    if (next) entered.push({ sq, piece: next })
  }
  if (left.length === 0 || left.length > 4) return []

  const usedLeft = new Set<number>()
  const usedEntered = new Set<number>()
  const pairs: { piece: Piece; from: Square; to: Square }[] = []

  for (let i = 0; i < entered.length; i++) {
    const match = left.findIndex(
      (d, j) => !usedLeft.has(j) && d.piece === entered[i].piece,
    )
    if (match < 0) continue
    usedLeft.add(match)
    usedEntered.add(i)
    pairs.push({
      piece: entered[i].piece,
      from: left[match].sq,
      to: entered[i].sq,
    })
  }

  const unmatchedEntered = entered.filter((_, i) => !usedEntered.has(i))
  if (unmatchedEntered.length === 1) {
    const arrival = unmatchedEntered[0]
    const pawn = left.findIndex(
      (d, j) =>
        !usedLeft.has(j) &&
        d.piece[1] === 'p' &&
        d.piece[0] === arrival.piece[0] &&
        arrival.piece[1] !== 'p',
    )
    if (pawn >= 0) {
      pairs.push({
        piece: arrival.piece,
        from: left[pawn].sq,
        to: arrival.sq,
      })
    }
  }

  return pairs.map((pair) => ({ ...pair, id: ++flightSeq }))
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
  /** Swap of two identical pieces. The board diff cannot see it. */
  travels?: PieceTravel[]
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
  travels = [],
}: BoardProps) {
  const [trackedBoard, setTrackedBoard] = useState(state.board)
  const [flights, setFlights] = useState<Flight[]>([])
  const [seenTravel, setSeenTravel] = useState(0)
  if (!boardsEqual(trackedBoard, state.board)) {
    const next = diffFlights(trackedBoard, state.board)
    setTrackedBoard(state.board)
    if (next.length > 0) setFlights(next)
  }
  const travelKey = travels[0]?.id ?? 0
  if (travelKey !== seenTravel) {
    setSeenTravel(travelKey)
    if (travels.length > 0) {
      const hinted: Flight[] = []
      for (const travel of travels) {
        const piece = state.board[travel.to] ?? state.board[travel.from]
        if (!piece) continue
        hinted.push({ id: travel.id, piece, from: travel.from, to: travel.to })
      }
      if (hinted.length > 0) setFlights(hinted)
    }
  }
  const flyingTo = new Set(flights.map((flight) => flight.to))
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
        {fx
          .filter((burst) => burst.kind === 'leap-land' && burst.square === sq)
          .map((burst) => (
            <span
              key={burst.id}
              className="square-fx square-fx-leap-land"
              onAnimationEnd={() => onFxDone?.(burst.id)}
            />
          ))}
        {piece && !flyingTo.has(sq) && (
          <img
            className={isTallPiece(piece) ? 'board-piece is-tall' : 'board-piece'}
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
        <div className="piece-flight-layer">
          {flights.map((flight) => {
            const from = squareCenter(flight.from, orientation)
            const to = squareCenter(flight.to, orientation)
            return (
              <span
                key={flight.id}
                className="piece-flight"
                style={{
                  ['--x0' as string]: `${from.x}%`,
                  ['--y0' as string]: `${from.y}%`,
                  ['--x1' as string]: `${to.x}%`,
                  ['--y1' as string]: `${to.y}%`,
                }}
                onAnimationEnd={(event) => {
                  if (event.animationName !== 'piece-flight') return
                  setFlights((list) => list.filter((item) => item.id !== flight.id))
                }}
              >
                <img
                  className={isTallPiece(flight.piece) ? 'is-tall' : undefined}
                  src={pieceSrc(flight.piece)}
                  alt=""
                  draggable={false}
                />
              </span>
            )
          })}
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
