import { cloneChessState } from '../chess/moves'
import type { Color, Square } from '../chess/types'
import type { AbilityChessState, EffectHandler, EffectInstance } from './types'

export function cloneAbilityState(state: AbilityChessState): AbilityChessState {
  const effectsBySquare: AbilityChessState['effectsBySquare'] = {}
  for (const key of Object.keys(state.effectsBySquare)) {
    const sq = Number(key) as Square
    const list = state.effectsBySquare[sq]
    if (list && list.length > 0) {
      effectsBySquare[sq] = list.map((e) => ({
        ...e,
        payload:
          e.payload && typeof e.payload === 'object'
            ? { ...(e.payload as object) }
            : e.payload,
      }))
    }
  }
  return {
    chess: cloneChessState(state.chess),
    energy: { ...state.energy },
    ring: { w: [...state.ring.w], b: [...state.ring.b] },
    effectsBySquare,
    pending: state.pending
      ? {
          ...state.pending,
          squares: [...state.pending.squares],
        }
      : null,
    cancelled: state.cancelled
      ? {
          ...state.cancelled,
          squares: [...state.cancelled.squares],
        }
      : null,
    silence: { ...state.silence },
    forcedMove: state.forcedMove
      ? { ...state.forcedMove }
      : null,
  }
}

export function effectsAt(
  state: AbilityChessState,
  sq: Square,
): EffectInstance[] {
  return state.effectsBySquare[sq] ?? []
}

export function hasEffectType(
  state: AbilityChessState,
  sq: Square,
  typeId: string,
): boolean {
  return effectsAt(state, sq).some((e) => e.typeId === typeId)
}

export function addEffect(
  state: AbilityChessState,
  sq: Square,
  incoming: EffectInstance,
  handler: EffectHandler | undefined,
): AbilityChessState {
  const next = cloneAbilityState(state)
  const current = [...(next.effectsBySquare[sq] ?? [])]
  const idx = current.findIndex((e) => e.typeId === incoming.typeId)
  const policy = handler?.stack ?? 'replace'

  if (idx === -1) {
    current.push(incoming)
  } else if (policy === 'reject') {
    return next
  } else if (policy === 'replace') {
    current[idx] = incoming
  } else {
    current[idx] = {
      ...current[idx],
      remainingTurns: incoming.remainingTurns,
    }
  }

  next.effectsBySquare[sq] = current
  return next
}

export function removeEffectsOfType(
  state: AbilityChessState,
  sq: Square,
  typeId: string,
): AbilityChessState {
  const next = cloneAbilityState(state)
  const current = next.effectsBySquare[sq] ?? []
  const kept = current.filter((e) => e.typeId !== typeId)
  if (kept.length === 0) delete next.effectsBySquare[sq]
  else next.effectsBySquare[sq] = kept
  return next
}

export function removeDispellable(
  state: AbilityChessState,
  sq: Square,
  handlers: EffectHandler[],
): AbilityChessState {
  const dispellable = new Set(
    handlers.filter((h) => h.dispellable).map((h) => h.typeId),
  )
  const next = cloneAbilityState(state)
  const current = next.effectsBySquare[sq] ?? []
  const kept = current.filter((e) => !dispellable.has(e.typeId))
  if (kept.length === 0) delete next.effectsBySquare[sq]
  else next.effectsBySquare[sq] = kept
  return next
}

export function hasDispellable(
  state: AbilityChessState,
  sq: Square,
  handlers: EffectHandler[],
): boolean {
  const dispellable = new Set(
    handlers.filter((h) => h.dispellable).map((h) => h.typeId),
  )
  return effectsAt(state, sq).some((e) => dispellable.has(e.typeId))
}

function retargetPartners(
  map: AbilityChessState['effectsBySquare'],
  from: Square,
  to: Square,
): AbilityChessState['effectsBySquare'] {
  const next: AbilityChessState['effectsBySquare'] = {}
  for (const key of Object.keys(map)) {
    const sq = Number(key) as Square
    const list = map[sq]
    if (!list) continue
    next[sq] = list.map((e) => {
      const payload = e.payload
      if (
        payload &&
        typeof payload === 'object' &&
        'partner' in payload &&
        (payload as { partner: Square }).partner === from
      ) {
        return {
          ...e,
          payload: { ...(payload as object), partner: to },
        }
      }
      return e
    })
  }
  return next
}

export function migrateEffects(
  state: AbilityChessState,
  from: Square,
  to: Square,
  capturedAt: Square | null,
): AbilityChessState {
  const next = cloneAbilityState(state)
  let map = { ...next.effectsBySquare }

  if (capturedAt !== null && capturedAt !== to) {
    delete map[capturedAt]
  }

  const fromList = map[from] ?? []
  const moving = fromList.filter((e) => e.migrateWithPiece)
  const staying = fromList.filter((e) => !e.migrateWithPiece)
  const destStay = (map[to] ?? []).filter((e) => !e.migrateWithPiece)

  if (staying.length > 0) map[from] = staying
  else delete map[from]

  const dest = [...destStay, ...moving]
  if (dest.length > 0) map[to] = dest
  else delete map[to]

  map = retargetPartners(map, from, to)

  next.effectsBySquare = map
  if (next.forcedMove && next.forcedMove.square === from) {
    next.forcedMove = { ...next.forcedMove, square: to }
  }
  return next
}

export function spendEnergy(
  state: AbilityChessState,
  side: Color,
  amount: number,
): AbilityChessState {
  const next = cloneAbilityState(state)
  next.energy[side] = Math.max(0, next.energy[side] - amount)
  return next
}
