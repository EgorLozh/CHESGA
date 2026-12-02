import { createAbilityPlugins } from './abilities/plugins'
import { armorHandler } from './effects/armor'
import { cloneHandler } from './effects/clone'
import { curseHandler } from './effects/curse'
import { doomedHandler } from './effects/doomed'
import { fireballHandler } from './effects/fireball'
import { freezeHandler } from './effects/freeze'
import { ghostHandler } from './effects/ghost'
import { linkHandler } from './effects/link'
import { sageHandler } from './effects/sage'
import { shieldHandler } from './effects/shield'
import { trapHandler } from './effects/trap'
import { wallHandler } from './effects/wall'
import { werewolfHandler } from './effects/werewolf'
import type { AbilityId, AbilityPlugin, EffectHandler } from './types'

export class AbilityCatalog {
  private plugins = new Map<AbilityId, AbilityPlugin>()
  private handlers = new Map<string, EffectHandler>()

  constructor(plugins: AbilityPlugin[], handlers: EffectHandler[]) {
    for (const h of handlers) this.handlers.set(h.typeId, h)
    for (const p of plugins) this.plugins.set(p.id, p)
  }

  get(id: AbilityId): AbilityPlugin | undefined {
    return this.plugins.get(id)
  }

  list(): AbilityPlugin[] {
    return [...this.plugins.values()]
  }

  handler(typeId: string): EffectHandler | undefined {
    return this.handlers.get(typeId)
  }

  allHandlers(): EffectHandler[] {
    return [...this.handlers.values()]
  }

  register(plugin: AbilityPlugin): void {
    this.plugins.set(plugin.id, plugin)
  }

  registerHandler(handler: EffectHandler): void {
    this.handlers.set(handler.typeId, handler)
  }
}

export function createDefaultCatalog(): AbilityCatalog {
  const handlers: EffectHandler[] = [
    shieldHandler,
    armorHandler,
    freezeHandler,
    wallHandler,
    trapHandler,
    cloneHandler,
    linkHandler,
    werewolfHandler,
    curseHandler,
    doomedHandler,
    fireballHandler,
    ghostHandler,
    sageHandler,
  ]
  return new AbilityCatalog(createAbilityPlugins(handlers), handlers)
}

export const defaultCatalog = createDefaultCatalog()
