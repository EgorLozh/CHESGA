import armor from '../../assets/cards/Armor.jpg'
import cancel from '../../assets/cards/Cancel.jpg'
import clone from '../../assets/cards/Clone.jpg'
import conversion from '../../assets/cards/Conversion.jpg'
import destruction from '../../assets/cards/Destruction.jpeg'
import doubleMove from '../../assets/cards/Double Move.jpg'
import freeze from '../../assets/cards/Freeze.jpg'
import leap from '../../assets/cards/Leap.jpeg'
import shield from '../../assets/cards/Shield.jpg'
import silence from '../../assets/cards/Silence.jpg'
import swap from '../../assets/cards/Swap.jpg'
import teleport from '../../assets/cards/Teleport.jpg'
import trap from '../../assets/cards/Trap.jpg'
import wall from '../../assets/cards/Wall.jpeg'
import frame from '../../assets/borders.png'

const ART: Record<string, string> = {
  shield,
  armor,
  freeze,
  conversion,
  teleport,
  doubleMove,
  wall,
  destruction,
  trap,
  swap,
  clone,
  leap,
  silence,
  cancel,
}

export function cardArt(id: string): string {
  return ART[id] ?? shield
}

export const cardFrame = frame
