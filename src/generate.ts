import type { SanitizedConfig } from 'payload'

import { mkdirSync, readFileSync, writeFileSync } from 'fs'
import path from 'path'

import type { ZodPluginConfig } from './types.js'

import { emitZod } from './emit/zod.js'
import { parseConfig } from './parse/parseConfig.js'

export type GenerateResult = {
  outputFile: string
  /** False when the file was already up to date. */
  written: boolean
}

const readExisting = (file: string): string | undefined => {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return undefined
  }
}

/** Writes the schemas of a config to its output file. */
export const generateZodSchemas = (
  config: SanitizedConfig,
  options: ZodPluginConfig = {},
): GenerateResult => {
  const outputFile = options.outputFile
    ? path.resolve(options.outputFile)
    : path.resolve(path.dirname(config.typescript.outputFile), 'payload-zod.ts')
  const code = emitZod(parseConfig(config, options))

  // Rewriting the same content would make a dev server reload.
  if (readExisting(outputFile) === code) {
    return { outputFile, written: false }
  }

  mkdirSync(path.dirname(outputFile), { recursive: true })
  writeFileSync(outputFile, code)

  return { outputFile, written: true }
}
