import type { SanitizedConfig } from 'payload'

import { generateZodSchemas } from '../generate.js'
import { getOptions } from '../options.js'

/** Payload 3 looks for this export. */
export const script = (config: SanitizedConfig): Promise<void> => {
  const { outputFile, written } = generateZodSchemas(config, getOptions(config))

  // eslint-disable-next-line no-console
  console.log(`Zod schemas ${written ? 'written to' : 'already up to date in'} ${outputFile}`)

  return Promise.resolve()
}
