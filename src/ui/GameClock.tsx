import './GameClock.css'

function formatMs(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function GameClock({
  remainingMs,
}: {
  remainingMs: number
}) {
  const low = remainingMs <= 30_000
  return (
    <p className={`game-clock ${low ? 'is-low' : ''}`}>
      Время {formatMs(remainingMs)}
    </p>
  )
}
