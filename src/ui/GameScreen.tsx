import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AbilityAIPlayer,
  AbilityChessRules,
  chessEvaluator,
  chessRules,
  CLOCK_MS,
  GameSession,
  HumanPlayer,
  SearchAIPlayer,
  type AbilityChessState,
  type AIDifficulty,
  type PlayerAction,
  type SessionSnapshot,
} from '@/core'
import {
  defaultCatalog,
  drawBattleDeck,
  handIds,
  REVEAL_MS,
  shuffleIds,
  type AbilityId,
} from '@/core/rules/ability'
import type { OverlayKind } from '@/core/rules/ability'
import type { ChessMove, ChessState, PieceType, Square } from '@/core/rules/chess'
import { pieceColor } from '@/core/rules/chess'
import { AbilityHand } from './AbilityHand'
import { ActivationBanner } from './ActivationBanner'
import { Board } from './Board'
import type { SquareFx, SquareOverlay } from './Board'
import { DeckBuilder } from './DeckBuilder'
import { EnergyMeter } from './EnergyMeter'
import { GameClock } from './GameClock'
import './GameScreen.css'

type PlayMode = 'ability' | 'classic'

function abilityStatusLabel(
  snap: SessionSnapshot<AbilityChessState, PlayerAction>,
): string {
  const { status, sideToMove, state } = snap
  if (state.pending) {
    const title = defaultCatalog.get(state.pending.abilityId)?.view.title ?? 'Карта'
    return state.pending.side === 'w'
      ? `Вы активируете: ${title}`
      : `Противник активирует: ${title}`
  }
  if (state.forcedMove?.expireAfter) {
    return sideToMove === 'w'
      ? 'Последний ход призрака'
      : 'Противник ходит призраком'
  }
  if (status.kind === 'won') {
    const winner = status.winner === 'w' ? 'Вы победили' : 'Победил противник'
    if (status.reason === 'king-capture') return `Король взят — ${winner}`
    if (status.reason === 'timeout') return `Время вышло — ${winner}`
    if (status.reason === 'no-moves') return `Нет ходов — ${winner}`
    return winner
  }
  if (status.kind === 'draw') return 'Ничья'
  if (sideToMove === 'w') return 'Ваш ход — карты, затем ход фигурой'
  return 'Ход противника'
}

function classicStatusLabel(snap: SessionSnapshot<ChessState, ChessMove>): string {
  const { status, sideToMove } = snap
  if (status.kind === 'won') {
    const you = status.winner === 'w'
    const winner = you ? 'вы победили' : 'победил противник'
    return status.reason === 'checkmate' ? `Мат — ${winner}` : winner
  }
  if (status.kind === 'draw') {
    if (status.reason === 'stalemate') return 'Ничья — пат'
    return 'Ничья'
  }
  const side = sideToMove === 'w' ? 'Ваш ход' : 'Ход противника'
  if (status.reason === 'check') return `${side} — шах`
  return side
}

function overlaysFrom(state: AbilityChessState): SquareOverlay[] {
  const out: SquareOverlay[] = []
  for (const key of Object.keys(state.effectsBySquare)) {
    const sq = Number(key) as Square
    const list = state.effectsBySquare[sq] ?? []
    for (const effect of list) {
      const overlay = defaultCatalog.handler(effect.typeId)?.view?.overlay as
        | OverlayKind
        | undefined
      if (overlay) out.push({ square: sq, kind: overlay })
    }
  }
  return out
}

export function GameScreen() {
  const [mode, setMode] = useState<PlayMode>('ability')
  const [difficulty, setDifficulty] = useState<AIDifficulty>('medium')
  const [deck, setDeck] = useState<AbilityId[]>([])
  const [battle, setBattle] = useState(0)
  const [armed, setArmed] = useState(false)

  return (
    <div className="game-screen">
      <header className="game-hero">
        <img className="game-logo" src="/assets/logo.png" alt="CHESGA — шахматная игра" />
      </header>
      {mode === 'ability' ? (
        armed ? (
          <AbilityMatch
            key={battle}
            deck={deck}
            difficulty={difficulty}
            onDifficulty={setDifficulty}
            mode={mode}
            onMode={setMode}
            onNewGame={() => setArmed(false)}
          />
        ) : (
          <main className="game-main">
            <DeckBuilder
              chosen={deck}
              onChange={setDeck}
              onStart={() => {
                setBattle((n) => n + 1)
                setArmed(true)
              }}
            />
            <aside className="game-panel">
              <ModeField mode={mode} onMode={setMode} />
              <p className="hint">
                Соберите боевую колоду. В бою в руке четыре карты, сыгранная уходит в конец круга.
              </p>
            </aside>
          </main>
        )
      ) : (
        <ClassicGame
          difficulty={difficulty}
          onDifficulty={setDifficulty}
          mode={mode}
          onMode={setMode}
        />
      )}
    </div>
  )
}

function ModeField({
  mode,
  onMode,
}: {
  mode: PlayMode
  onMode: (m: PlayMode) => void
}) {
  return (
    <label className="field">
      <span>Режим</span>
      <select value={mode} onChange={(e) => onMode(e.target.value as PlayMode)}>
        <option value="ability">Способности</option>
        <option value="classic">Классика</option>
      </select>
    </label>
  )
}

function AbilityMatch({
  deck,
  difficulty,
  onDifficulty,
  mode,
  onMode,
  onNewGame,
}: {
  deck: AbilityId[]
  difficulty: AIDifficulty
  onDifficulty: (d: AIDifficulty) => void
  mode: PlayMode
  onMode: (m: PlayMode) => void
  onNewGame: () => void
}) {
  const rulesRef = useRef<AbilityChessRules | null>(null)
  if (!rulesRef.current) {
    rulesRef.current = new AbilityChessRules(defaultCatalog, {
      decks: { w: shuffleIds(deck), b: drawBattleDeck() },
    })
  }
  const humanRef = useRef(new HumanPlayer<AbilityChessState, PlayerAction>('human'))
  const aiRef = useRef(
    new AbilityAIPlayer(rulesRef.current, difficulty, 'ai'),
  )
  const sessionRef = useRef<GameSession<AbilityChessState, PlayerAction> | null>(null)

  const [snapshot, setSnapshot] = useState<SessionSnapshot<
    AbilityChessState,
    PlayerAction
  > | null>(null)
  const [selected, setSelected] = useState<Square | null>(null)
  const [selectedAbility, setSelectedAbility] = useState<string | null>(null)
  const [picked, setPicked] = useState<Square[]>([])
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square
    to: Square
  } | null>(null)
  const [pendingTypePick, setPendingTypePick] = useState<{
    abilityId: string
    squares: Square[]
    types: PieceType[]
  } | null>(null)
  const [thinking, setThinking] = useState(false)
  const [clockMs, setClockMs] = useState(CLOCK_MS)
  const [fx, setFx] = useState<SquareFx[]>([])
  const fxSeq = useRef(0)
  const pendingRef = useRef(snapshot?.state.pending ?? null)

  useEffect(() => {
    const rules = rulesRef.current
    if (!rules) return
    const human = humanRef.current
    const ai = aiRef.current
    ai.setDifficulty(difficulty)
    const session = new GameSession<AbilityChessState, PlayerAction>({
      rules,
      players: { w: human, b: ai },
    })
    sessionRef.current = session
    const unsub = session.subscribe((snap) => {
      setSnapshot(snap)
      const showingCard = snap.state.pending !== null
      setThinking(
        snap.activePlayerId === 'ai' &&
          snap.status.kind === 'playing' &&
          !showingCard,
      )
      if (snap.sideToMove === 'w' && !showingCard) {
        setSelected(null)
        setPendingPromotion(null)
        setSelectedAbility(null)
        setPicked([])
        setPendingTypePick(null)
      }
    })
    void session.start()
    return () => {
      unsub()
      session.stop()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const prev = pendingRef.current
    const next = snapshot?.state.pending ?? null
    pendingRef.current = next
    if (next !== null || !prev) return
    if (prev.abilityId === 'leap') {
      const from = prev.squares[0]
      if (from === undefined) return
      const id = fxSeq.current + 1
      fxSeq.current = id
      setFx((list) => [...list, { id, square: from, kind: 'leap' }])
      return
    }
    if (prev.abilityId !== 'swap') return
    const from = prev.squares[0]
    const to = prev.squares[1]
    if (from === undefined || to === undefined) return
    const id = fxSeq.current + 1
    fxSeq.current = id
    setFx((list) => [...list, { id, square: from, to, kind: 'swap' }])
  }, [snapshot])

  const humanTurn = snapshot?.activePlayerId === 'human'
  const playing = snapshot?.status.kind === 'playing'
  const pending = snapshot?.state.pending ?? null
  const humanCanCancel = Boolean(
    pending &&
      humanTurn &&
      snapshot?.legalMoves.some(
        (a) => a.kind === 'ability' && a.abilityId === 'cancel',
      ),
  )

  useEffect(() => {
    if (!humanTurn || !playing || pending) return
    const id = window.setInterval(() => {
      setClockMs((ms) => Math.max(0, ms - 200))
    }, 200)
    return () => window.clearInterval(id)
  }, [humanTurn, playing, pending])

  useEffect(() => {
    if (clockMs <= 0 && playing) {
      sessionRef.current?.forfeit('w', 'timeout')
    }
  }, [clockMs, playing])

  useEffect(() => {
    if (!pending || !humanTurn || humanCanCancel) return
    const id = window.setTimeout(() => {
      humanRef.current.submitMove({ kind: 'pass' })
    }, REVEAL_MS)
    return () => window.clearTimeout(id)
  }, [pending, humanTurn, humanCanCancel])

  const chessMoves = useMemo(() => {
    if (!snapshot || pending) return []
    return snapshot.legalMoves
      .filter((a): a is Extract<PlayerAction, { kind: 'chess' }> => a.kind === 'chess')
      .map((a) => a.move)
  }, [snapshot, pending])

  const abilityActions = useMemo(() => {
    if (!snapshot) return []
    return snapshot.legalMoves.filter(
      (a): a is Extract<PlayerAction, { kind: 'ability' }> => a.kind === 'ability',
    )
  }, [snapshot])

  const playableIds = useMemo(() => {
    const ids = new Set<string>()
    for (const a of abilityActions) ids.add(a.abilityId)
    return ids
  }, [abilityActions])

  const abilityTargets = useMemo(() => {
    if (pending) return pending.squares
    if (!selectedAbility) return []
    return abilityActions
      .filter(
        (a) =>
          a.abilityId === selectedAbility &&
          picked.every((sq, i) => a.target.squares[i] === sq),
      )
      .map((a) => a.target.squares[picked.length])
      .filter((sq): sq is Square => sq !== undefined)
  }, [abilityActions, selectedAbility, picked, pending])

  const handCards = useMemo(() => {
    const ids = handIds(snapshot?.state.ring.w ?? [])
    return ids
      .map((id) => defaultCatalog.get(id))
      .filter((p): p is NonNullable<typeof p> => Boolean(p))
  }, [snapshot])

  const trySubmit = useCallback((action: PlayerAction) => {
    const human = humanRef.current
    if (!human.isWaiting) return
    const ok = human.submitMove(action)
    if (ok) {
      setSelected(null)
      setPendingPromotion(null)
      setPendingTypePick(null)
      setSelectedAbility(null)
      setPicked([])
    }
  }, [])

  const onSelectAbility = useCallback(
    (id: string | null) => {
      if (!id) {
        setSelectedAbility(null)
        setPicked([])
        setPendingTypePick(null)
        return
      }
      const mine = abilityActions.filter((a) => a.abilityId === id)
      const instant = mine.find((a) => a.target.squares.length === 0)
      if (instant && mine.every((a) => a.target.squares.length === 0)) {
        trySubmit(instant)
        return
      }
      if (selectedAbility === id) {
        setSelectedAbility(null)
        setPicked([])
        setPendingTypePick(null)
        return
      }
      setSelectedAbility(id)
      setPicked([])
      setPendingTypePick(null)
      setSelected(null)
    },
    [abilityActions, selectedAbility, trySubmit],
  )

  const onSquareClick = useCallback(
    (sq: Square) => {
      if (!snapshot || !humanTurn || pendingPromotion || pending || pendingTypePick) {
        return
      }

      const lastBreath = snapshot.state.forcedMove?.expireAfter
      if (lastBreath) {
        const origin = snapshot.state.forcedMove?.square
        const candidates = chessMoves.filter(
          (m) => m.from === origin && m.to === sq,
        )
        if (candidates.length === 0) return
        const needsPromo = candidates.some((m) => m.promotion)
        if (needsPromo && origin !== undefined) {
          setPendingPromotion({ from: origin, to: sq })
          return
        }
        trySubmit({ kind: 'chess', move: candidates[0] })
        return
      }

      if (selectedAbility) {
        const next = [...picked, sq]
        const matches = abilityActions.filter(
          (a) =>
            a.abilityId === selectedAbility &&
            next.every((square, i) => a.target.squares[i] === square),
        )
        const exactAtLength = matches.filter(
          (a) => a.target.squares.length === next.length,
        )
        const types = [
          ...new Set(
            exactAtLength
              .map((a) => a.target.pieceType)
              .filter((t): t is PieceType => Boolean(t)),
          ),
        ]
        if (types.length > 1) {
          setPendingTypePick({
            abilityId: selectedAbility,
            squares: next,
            types,
          })
          return
        }
        const exact = exactAtLength[0]
        if (exact && exactAtLength.length >= 1 && types.length <= 1) {
          if (matches.every((a) => a.target.squares.length === next.length)) {
            trySubmit(exact)
            return
          }
        }
        if (matches.some((a) => a.target.squares.length > next.length)) {
          setPicked(next)
          return
        }
        setSelectedAbility(null)
        setPicked([])
        return
      }

      const piece = snapshot.state.chess.board[sq]
      if (selected !== null) {
        const candidates = chessMoves.filter((m) => m.from === selected && m.to === sq)
        if (candidates.length > 0) {
          const needsPromo = candidates.some((m) => m.promotion)
          if (needsPromo) {
            setPendingPromotion({ from: selected, to: sq })
            return
          }
          trySubmit({ kind: 'chess', move: candidates[0] })
          return
        }
      }

      if (piece && pieceColor(piece) === 'w') setSelected(sq)
      else setSelected(null)
    },
    [
      snapshot,
      humanTurn,
      pendingPromotion,
      pendingTypePick,
      pending,
      selectedAbility,
      picked,
      abilityActions,
      selected,
      chessMoves,
      trySubmit,
    ],
  )

  const onPromote = useCallback(
    (promo: PieceType) => {
      if (!pendingPromotion) return
      const move = chessMoves.find(
        (m) =>
          m.from === pendingPromotion.from &&
          m.to === pendingPromotion.to &&
          m.promotion === promo,
      )
      if (move) trySubmit({ kind: 'chess', move })
    },
    [pendingPromotion, chessMoves, trySubmit],
  )

  const onPickType = useCallback(
    (type: PieceType) => {
      if (!pendingTypePick) return
      const action = abilityActions.find(
        (a) =>
          a.abilityId === pendingTypePick.abilityId &&
          a.target.pieceType === type &&
          a.target.squares.length === pendingTypePick.squares.length &&
          a.target.squares.every((sq, i) => sq === pendingTypePick.squares[i]),
      )
      if (action) trySubmit(action)
    },
    [pendingTypePick, abilityActions, trySubmit],
  )

  const label = snapshot ? abilityStatusLabel(snapshot) : 'Загрузка…'
  if (!snapshot) return null
  const announced = pending ? defaultCatalog.get(pending.abilityId) : undefined
  const lastBreath = snapshot.state.forcedMove?.expireAfter
  const boardSelected =
    lastBreath && snapshot.state.forcedMove
      ? snapshot.state.forcedMove.square
      : selected
  const typePickColor =
    pendingTypePick && snapshot.state.chess.board[pendingTypePick.squares[0]]
      ? pieceColor(snapshot.state.chess.board[pendingTypePick.squares[0]]!)
      : 'w'

  return (
    <main className="game-main">
      <div className="game-stage">
        <div className="board-wrap">
          <Board
            state={snapshot.state.chess}
            legalMoves={humanTurn && !selectedAbility && !pending ? chessMoves : []}
            selected={boardSelected}
            interactive={humanTurn && !pendingPromotion && !pending && !pendingTypePick}
            onSquareClick={onSquareClick}
            pendingPromotion={pendingPromotion}
            onPromote={onPromote}
            piecePicker={
              pendingTypePick
                ? {
                    types: pendingTypePick.types,
                    title: 'Ходит как',
                    color: typePickColor,
                  }
                : null
            }
            onPickPieceType={onPickType}
            overlays={overlaysFrom(snapshot.state)}
            abilityTargets={humanTurn || pending ? abilityTargets : []}
            fx={fx}
            onFxDone={(id) => setFx((list) => list.filter((burst) => burst.id !== id))}
          />
          {announced && pending && (
            <ActivationBanner
              plugin={announced}
              who={pending.side === 'w' ? 'Вы' : 'Противник'}
              canSkip={humanCanCancel}
              onSkip={() => trySubmit({ kind: 'pass' })}
            />
          )}
        </div>
        <AbilityHand
          cards={handCards}
          selectedId={selectedAbility}
          playableIds={playableIds}
          disabled={
            !humanTurn ||
            Boolean(pendingPromotion) ||
            Boolean(pendingTypePick) ||
            Boolean(lastBreath) ||
            (Boolean(pending) && !humanCanCancel)
          }
          onSelect={onSelectAbility}
        />
      </div>

      <aside className="game-panel">
        <p className={`game-status ${thinking ? 'is-thinking' : ''}`}>
          {thinking ? 'Компьютер думает…' : label}
        </p>
        <GameClock remainingMs={clockMs} />
        <EnergyMeter white={snapshot.state.energy.w} black={snapshot.state.energy.b} />

        <ModeField mode={mode} onMode={onMode} />

        <label className="field">
          <span>Сложность</span>
          <select
            value={difficulty}
            onChange={(e) => {
              const value = e.target.value as AIDifficulty
              onDifficulty(value)
              aiRef.current.setDifficulty(value)
            }}
          >
            <option value="easy">Легко</option>
            <option value="medium">Средне</option>
            <option value="hard">Сложно</option>
          </select>
        </label>

        <p className="hint">
          Карты тратят энергию. Сыгранная карта уходит в конец колоды. Отмена — единственная
          карта чужого хода. Побеждает тот, кто заберёт короля.
        </p>

        <button type="button" className="btn-primary" onClick={onNewGame}>
          Новая партия
        </button>
      </aside>
    </main>
  )
}

function ClassicGame({
  difficulty,
  onDifficulty,
  mode,
  onMode,
}: {
  difficulty: AIDifficulty
  onDifficulty: (d: AIDifficulty) => void
  mode: PlayMode
  onMode: (m: PlayMode) => void
}) {
  const humanRef = useRef(new HumanPlayer<ChessState, ChessMove>('human'))
  const aiRef = useRef(new SearchAIPlayer(chessRules, chessEvaluator, difficulty, 'ai'))
  const sessionRef = useRef<GameSession<ChessState, ChessMove> | null>(null)

  const [snapshot, setSnapshot] = useState<SessionSnapshot<ChessState, ChessMove> | null>(
    null,
  )
  const [selected, setSelected] = useState<Square | null>(null)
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
        const candidates = legalMoves.filter((m) => m.from === selected && m.to === sq)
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

      if (piece && pieceColor(piece) === 'w') setSelected(sq)
      else setSelected(null)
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

  const restart = () => {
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

  const label = snapshot ? classicStatusLabel(snapshot) : 'Загрузка…'
  if (!snapshot) return null

  return (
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
          {thinking ? 'Компьютер думает…' : label}
        </p>

        <ModeField mode={mode} onMode={onMode} />

        <label className="field">
          <span>Сложность</span>
          <select
            value={difficulty}
            onChange={(e) => {
              const value = e.target.value as AIDifficulty
              onDifficulty(value)
              aiRef.current.setDifficulty(value)
            }}
          >
            <option value="easy">Легко</option>
            <option value="medium">Средне</option>
            <option value="hard">Сложно</option>
          </select>
        </label>

        <p className="hint">Вы играете белыми. Нажмите фигуру, затем клетку.</p>

        <button type="button" className="btn-primary" onClick={restart}>
          Новая партия
        </button>
      </aside>
    </main>
  )
}
