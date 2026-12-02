import './GameClock.css'

function formatMs(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000))
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

export function GameClock({
  whiteMs,
  blackMs,
  active,
}: {
  whiteMs: number | null
  blackMs: number | null
  active: 'w' | 'b' | null
}) {
  if (whiteMs == null || blackMs == null) {
    return <p className="game-clock">Без ограничения по времени</p>
  }
  return (
    <div className="game-clocks" aria-label="Время партии">
      <ClockFace label="Вы" ms={whiteMs} hot={active === 'w'} />
      <ClockFace label="Враг" ms={blackMs} hot={active === 'b'} />
    </div>
  )
}

function ClockFace({
  label,
  ms,
  hot,
}: {
  label: string
  ms: number
  hot: boolean
}) {
  const low = ms <= 30_000
  return (
    <p className={`clock-face ${hot ? 'is-active' : ''} ${low ? 'is-low' : ''}`}>
      <span className="clock-label">{label}</span>
      <span className="clock-value">{formatMs(ms)}</span>
    </p>
  )
}
