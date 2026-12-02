import { createPortal } from 'react-dom'
import { cardArt, cardFrame } from './cardArt'

export interface CardFlyState {
  id: number
  abilityId: string
  phase: 'fly' | 'burst'
  from: { x: number; y: number; w: number }
  to: { x: number; y: number }
}

export function CardFly({
  fly,
  onArrived,
  onBurstDone,
}: {
  fly: CardFlyState
  onArrived: () => void
  onBurstDone: () => void
}) {
  const card = (
      <div
        key={fly.id}
        className="card-fly"
        style={{
          ['--x0' as string]: `${fly.from.x}px`,
          ['--y0' as string]: `${fly.from.y}px`,
          ['--x1' as string]: `${fly.to.x}px`,
          ['--y1' as string]: `${fly.to.y}px`,
          ['--w' as string]: `${fly.from.w}px`,
        }}
        onAnimationEnd={(event) => {
          if (event.animationName !== 'card-fly-move') return
          onArrived()
        }}
      >
        <div className="card-fly-scene">
          <div className="card-fly-spin">
            <span className="card-fly-face">
              <img className="card-fly-art" src={cardArt(fly.abilityId)} alt="" draggable={false} />
              <img className="card-fly-frame" src={cardFrame} alt="" draggable={false} />
            </span>
            <span className="card-fly-back">
              <img src="/assets/BackSide.png" alt="" draggable={false} />
            </span>
          </div>
        </div>
      </div>
  )

  return (
    <>
      {createPortal(card, document.body)}
      {fly.phase === 'burst' && (
        <span
          className="card-fly-fx"
          onAnimationEnd={(event) => {
            if (event.animationName !== 'card-fly-fx') return
            onBurstDone()
          }}
        />
      )}
    </>
  )
}
