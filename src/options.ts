import type { SanitizedConfig } from 'payload'

import type { ZodPluginConfig } from './types.js'

const key = 'payload-plugin-zod'

/** Keeps the options in the config, where the commands can find them. */
export const saveOptions = (options: ZodPluginConfig): Record<string, ZodPluginConfig> => ({
  [key]: options,
})

export const getOptions = (config: SanitizedConfig): ZodPluginConfig => config.custom?.[key] ?? {}
