import type { Config, Plugin } from 'payload'

import path from 'path'
import { fileURLToPath } from 'url'

import type { ZodPluginConfig } from './types.js'

import { generateZodSchemas } from './generate.js'
import { saveOptions } from './options.js'

export { type GenerateResult, generateZodSchemas } from './generate.js'
export type { ZodPluginConfig } from './types.js'

declare module 'payload' {
  interface FieldCustom {
    /** Zod code to use for this field, for example `z.url()`. `z` is the only import. */
    zod?: string
  }
}

const command = 'generate:zod'

/**
 * A full path, because Payload looks up package names from its own folder. With pnpm it wouldn't
 * find this package there, and in Payload 4 that breaks every other command too.
 */
const getCommandPath = (version: 'v3' | 'v4'): string =>
  path.resolve(path.dirname(fileURLToPath(import.meta.url)), `cli/${version}.js`)

/** Adds the `generate:zod` command, and keeps the schemas in step with Payload's types. */
export const zodPlugin =
  (options: ZodPluginConfig = {}): Plugin =>
  (config: Config): Config => {
    if (options.disabled) {
      return config
    }

    // Each version of Payload reads its own property and ignores the other.
    const { cli } = config as { cli?: { commands?: Record<string, unknown> } | false }
    const { bin } = config as { bin?: { key: string; scriptPath: string }[] }

    return {
      ...config,
      bin: [
        ...(bin ?? []),
        {
          key: command,
          scriptPath: getCommandPath('v3'),
        },
      ],
      ...(cli !== false && {
        cli: {
          ...cli,
          commands: { ...cli?.commands, [command]: `${getCommandPath('v4')}#generateZodCommand` },
        },
      }),
      custom: { ...config.custom, ...saveOptions(options) },
      typescript: {
        ...config.typescript,
        ...(options.autoGenerate !== false && {
          postProcess: [
            ...(config.typescript?.postProcess ?? []),
            ({ compiledTypes, config: sanitizedConfig }) => {
              generateZodSchemas(sanitizedConfig, options)

              return compiledTypes
            },
          ],
        }),
      },
    } as Config
  }
