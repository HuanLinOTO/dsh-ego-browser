// src/settings.ts — host-side bridge between the profile-owned `ego-browser`
// Config and the plugin's other halves (tool registration + RPC gateway).
//
// DSH 0.1.7-rc.1 moved plugin configuration into the profile-owned Cordis
// `Config`: the editable fields are marked `.volatile()` in `config.ts`, so the
// loader commits live edits into the running references without remounting, and
// the old `ctx.settings.register(namespace, schema)` API is gone. This module
// therefore only (a) records the plugin's page policy (`auto: false` — the
// plugin ships its own card on the Plugins page) and (b) exposes a `source()`
// thunk the gateway and the runtime getters read on every call.
//
// Values persist per profile in `cordis.patch.yml` under the entry id
// (`ego-browser`); that same entry id is the namespace the gateway writes with
// `ctx.settings.update`.
import { entrySource } from './config.ts'
import type { EgoBrowserEntryConfig, EgoContext, SettingsService } from './types.ts'

/** Settings namespace / composition row id under which ego-browser config persists. */
export const SETTINGS_NAMESPACE = 'ego-browser'

export interface SettingsBridge {
  source(): Record<string, unknown>
  onChange(cb: () => void): () => void
}

/**
 * Declare the plugin's settings page policy and return the bridge.
 *
 * `auto: false` suppresses a schema-generated page: this plugin ships its own
 * form through the `plugins.row.config` slot. A composition without a settings
 * provider still loads the plugin — the entry config is then the only source.
 *
 * @param ctx - host context.
 * @param config - the entry's resolved volatile Cordis config.
 * @returns the settings bridge.
 */
export function installEgoBrowserSettings(ctx: EgoContext, config: EgoBrowserEntryConfig): SettingsBridge {
  ctx.inject?.(['settings'], (sctx) => {
    const settings = sctx.settings as SettingsService | undefined
    sctx.effect?.(() => settings?.configure?.({ auto: false }, ctx.fiber))
  })
  return {
    source: () => entrySource(config) as Record<string, unknown>,
    onChange: (cb) => {
      // The Loader commits a volatile-only edit into the running references and
      // emits `loader/volatile-update` on the owning fiber; react to it so a
      // running cast worker picks up new capture settings.
      const off = ctx.on?.('loader/volatile-update', () => cb())
      return () => {
        if (typeof off === 'function') off()
      }
    },
  }
}
