import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  AbilityAIPlayer,
  AbilityChessRules,
  CLOCK_MS,
  GameSession,
  HumanPlayer,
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
import type { PieceType, Square } from '@/core/rules/chess'
import { pieceColor } from '@/core/rules/chess'
import { AbilityHand } from './AbilityHand'
import { ActivationBanner } from './ActivationBanner'
import { CardFly, type CardFlyState } from './CardFly'
import { Board } from './Board'
import type { PieceTravel, SquareFx, SquareOverlay } from './Board'
import { DeckBuilder } from './DeckBuilder'
import { EnergyMeter } from './EnergyMeter'
import { GameClock } from './GameClock'
import './GameScreen.css'

type OpponentKind = 'computer' | 'human'
type TimeControlId = (typeof TIME_CONTROLS)[number]['id']
type Side = 'w' | 'b'

const TIME_CONTROLS = [
  { id: 'none', label: 'Без ограничения', ms: null },
  { id: '1', label: '1 минута', ms: 60_000 },
  { id: '3', label: '3 минуты', ms: 3 * 60_000 },
  { id: '5', label: '5 минут', ms: CLOCK_MS },
  { id: '10', label: '10 минут', ms: 10 * 60_000 },
] as const

function timeControl(id: TimeControlId) {
  return TIME_CONTROLS.find((item) => item.id === id) ?? TIME_CONTROLS[3]
}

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

function useMatchClock(
  limitMs: number | null,
  side: Side | null,
  onExpire: (side: Side) => void,
): { w: number; b: number } | null {
  const budgetRef = useRef<{ w: number; b: number } | null>(
    limitMs == null ? null : { w: limitMs, b: limitMs },
  )
  const runRef = useRef<{ side: Side; at: number } | null>(null)
  const [clocks, setClocks] = useState(budgetRef.current)
  const onExpireRef = useRef(onExpire)
  const expiredRef = useRef(false)
  onExpireRef.current = onExpire

  useEffect(() => {
    const budget = budgetRef.current
    if (limitMs == null || !budget || expiredRef.current) return

    const prev = runRef.current
    if (prev) {
      budget[prev.side] = Math.max(0, budget[prev.side] - (performance.now() - prev.at))
      if (budget[prev.side] === 0) {
        expiredRef.current = true
        runRef.current = null
        setClocks({ ...budget })
        onExpireRef.current(prev.side)
        return
      }
    }

    if (side == null) {
      runRef.current = null
      setClocks({ ...budget })
      return
    }

    runRef.current = { side, at: performance.now() }
    const tick = () => {
      const run = runRef.current
      if (!run || expiredRef.current) return
      const left = Math.max(0, budget[run.side] - (performance.now() - run.at))
      setClocks({ ...budget, [run.side]: left })
      if (left === 0) {
        expiredRef.current = true
        budget[run.side] = 0
        runRef.current = null
        onExpireRef.current(run.side)
      }
    }
    const id = window.setInterval(tick, 200)
    return () => window.clearInterval(id)
  }, [limitMs, side])

  return clocks
}

export function GameScreen() {
  const [opponent, setOpponent] = useState<OpponentKind>('computer')
  const [difficulty, setDifficulty] = useState<AIDifficulty>('medium')
  const [timeId, setTimeId] = useState<TimeControlId>('5')
  const [deck, setDeck] = useState<AbilityId[]>([])
  const [battle, setBattle] = useState(0)
  const [armed, setArmed] = useState(false)
  const control = timeControl(timeId)
  const versusComputer = opponent === 'computer'

  return (
    <div className={`game-screen ${armed ? 'is-battle' : ''}`}>
      <header className="game-hero">
        <img className="game-logo" src="/assets/logo.png" alt="CHESGA — шахматная игра" />
      </header>
      {armed ? (
        <AbilityMatch
          key={battle}
          deck={deck}
          difficulty={difficulty}
          onDifficulty={setDifficulty}
          timeLimitMs={control.ms}
          timeLabel={control.label}
          onNewGame={() => setArmed(false)}
        />
      ) : (
        <main className="game-main">
          <DeckBuilder
            chosen={deck}
            onChange={setDeck}
            canStart={versusComputer}
            startLabel={versusComputer ? 'В бой' : 'Пока недоступно'}
            onStart={() => {
              if (!versusComputer) return
              setBattle((n) => n + 1)
              setArmed(true)
            }}
          />
          <aside className="game-panel">
            <OpponentField opponent={opponent} onOpponent={setOpponent} />
            {versusComputer ? (
              <DifficultyField difficulty={difficulty} onDifficulty={setDifficulty} />
            ) : (
              <p className="hint">Игра с человеком появится позже.</p>
            )}
            <TimeField timeId={timeId} onTime={setTimeId} />
            <p className="hint">
              Соберите боевую колоду. В бою в руке четыре карты, сыгранная уходит в конец круга.
              {control.ms == null
                ? ' Время партии не ограничено.'
                : ' У каждой стороны свои часы: они идут на её ходу, ноль — поражение.'}
            </p>
          </aside>
        </main>
      )}
    </div>
  )
}

function OpponentField({
  opponent,
  onOpponent,
}: {
  opponent: OpponentKind
  onOpponent: (opponent: OpponentKind) => void
}) {
  return (
    <label className="field">
      <span>Противник</span>
      <select
        value={opponent}
        onChange={(e) => onOpponent(e.target.value as OpponentKind)}
      >
        <option value="computer">Компьютер</option>
        <option value="human">Человек</option>
      </select>
    </label>
  )
}

function DifficultyField({
  difficulty,
  onDifficulty,
}: {
  difficulty: AIDifficulty
  onDifficulty: (difficulty: AIDifficulty) => void
}) {
  return (
    <label className="field">
      <span>Сложность</span>
      <select
        value={difficulty}
        onChange={(e) => onDifficulty(e.target.value as AIDifficulty)}
      >
        <option value="easy">Легко</option>
        <option value="medium">Средне</option>
        <option value="hard">Сложно</option>
      </select>
    </label>
  )
}

function TimeField({
  timeId,
  onTime,
}: {
  timeId: TimeControlId
  onTime: (id: TimeControlId) => void
}) {
  return (
    <label className="field">
      <span>Время на игрока</span>
      <select
        value={timeId}
        onChange={(e) => onTime(e.target.value as TimeControlId)}
      >
        {TIME_CONTROLS.map((item) => (
          <option key={item.id} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  )
}

function AbilityMatch({
  deck,
  difficulty,
  onDifficulty,
  timeLimitMs,
  timeLabel,
  onNewGame,
}: {
  deck: AbilityId[]
  difficulty: AIDifficulty
  onDifficulty: (d: AIDifficulty) => void
  timeLimitMs: number | null
  timeLabel: string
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
  const [fx, setFx] = useState<SquareFx[]>([])
  const [travels, setTravels] = useState<PieceTravel[]>([])
  const [cardFly, setCardFly] = useState<CardFlyState | null>(null)
  const fxSeq = useRef(0)
  const boardRef = useRef<HTMLDivElement>(null)
  const flyOrigin = useRef<{ x: number; y: number; w: number } | null>(null)
  const pendingRef = useRef(snapshot?.state.pending ?? null)

  const onExpire = useCallback((side: Side) => {
    const session = sessionRef.current
    if (!session) return
    if (session.getSnapshot().status.kind !== 'playing') return
    session.forfeit(side, 'timeout')
  }, [])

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

  const playing = snapshot?.status.kind === 'playing'
  const pending = snapshot?.state.pending ?? null
  const turnSide: Side | null =
    playing && snapshot ? (snapshot.sideToMove === 'b' ? 'b' : 'w') : null
  const clocks = useMatchClock(timeLimitMs, pending ? null : turnSide, onExpire)

  useLayoutEffect(() => {
    const prev = pendingRef.current
    const next = snapshot?.state.pending ?? null
    pendingRef.current = next
    if (next && next !== prev) {
      const board = boardRef.current?.getBoundingClientRect()
      const to = board
        ? { x: board.left + board.width / 2, y: board.top + board.height / 2 }
        : { x: window.innerWidth / 2, y: window.innerHeight / 2 }
      const origin = flyOrigin.current
      flyOrigin.current = null
      const from = origin ?? {
        x: to.x,
        y: board ? board.top - 28 : 36,
        w: board ? Math.min(118, board.width * 0.22) : 100,
      }
      const id = fxSeq.current + 1
      fxSeq.current = id
      setCardFly({ id, abilityId: next.abilityId, phase: 'fly', from, to })
    }
    if (!next) setCardFly(null)
    if (next !== null || !prev) return
    if (prev.abilityId === 'leap') {
      const from = prev.squares[0]
      const to = prev.squares[1]
      const bursts: SquareFx[] = []
      if (from !== undefined) {
        const id = fxSeq.current + 1
        fxSeq.current = id
        bursts.push({ id, square: from, kind: 'leap' })
      }
      if (to !== undefined) {
        const id = fxSeq.current + 1
        fxSeq.current = id
        bursts.push({ id, square: to, kind: 'leap-land' })
      }
      if (bursts.length === 0) return
      setFx((list) => [...list, ...bursts])
      return
    }
    if (prev.abilityId !== 'swap') return
    const from = prev.squares[0]
    const to = prev.squares[1]
    if (from === undefined || to === undefined) return
    const id = fxSeq.current + 1
    fxSeq.current = id
    setFx((list) => [...list, { id, square: from, to, kind: 'swap' }])
    const pieceFrom = snapshot?.state.chess.board[from]
    const pieceTo = snapshot?.state.chess.board[to]
    if (pieceFrom && pieceFrom === pieceTo) {
      const a = fxSeq.current + 1
      const b = a + 1
      fxSeq.current = b
      setTravels([
        { id: a, from, to },
        { id: b, from: to, to: from },
      ])
    }
  }, [snapshot])

  const humanTurn = snapshot?.activePlayerId === 'human'
  const humanCanCancel = Boolean(
    pending &&
      humanTurn &&
      snapshot?.legalMoves.some(
        (a) => a.kind === 'ability' && a.abilityId === 'cancel',
      ),
  )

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
    if (action.kind === 'ability') {
      const el = document.querySelector(
        `.ability-hand [data-ability-id="${action.abilityId}"] .card-art-wrap`,
      )
      if (el) {
        const rect = el.getBoundingClientRect()
        flyOrigin.current = {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
          w: rect.width,
        }
      }
    }
    const ok = human.submitMove(action)
    if (!ok) flyOrigin.current = null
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
    <main className="game-main is-match">
      <div className="game-stage">
        <div className="board-wrap" ref={boardRef}>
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
            travels={travels}
          />
          {cardFly && (
            <CardFly
              fly={cardFly}
              onArrived={() =>
                setCardFly((current) =>
                  current && current.phase === 'fly' ? { ...current, phase: 'burst' } : current,
                )
              }
              onBurstDone={() => setCardFly(null)}
            />
          )}
          {announced && pending && !cardFly && humanCanCancel && (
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
        <div className="match-hud">
          <p className={`game-status ${thinking ? 'is-thinking' : ''}`} aria-live="polite">
            {thinking ? 'Компьютер думает…' : label}
          </p>
          <GameClock
            whiteMs={timeLimitMs == null ? null : (clocks?.w ?? timeLimitMs)}
            blackMs={timeLimitMs == null ? null : (clocks?.b ?? timeLimitMs)}
            active={turnSide}
          />
        </div>
        <div className="match-rest">
          <EnergyMeter white={snapshot.state.energy.w} black={snapshot.state.energy.b} />
          <DifficultyField
            difficulty={difficulty}
            onDifficulty={(value) => {
              onDifficulty(value)
              aiRef.current.setDifficulty(value)
            }}
          />
          <p className="hint">
            {timeLimitMs == null
              ? 'Контроль времени: без ограничения.'
              : `Контроль времени: ${timeLabel.toLowerCase()} на каждого.`}
            {' '}
            Карты тратят энергию. Сыгранная карта уходит в конец колоды. Побеждает тот, кто
            заберёт короля.
          </p>
          <button type="button" className="btn-primary" onClick={onNewGame}>
            Новая партия
          </button>
        </div>
      </aside>
    </main>
  )
}
