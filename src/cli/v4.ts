import type { SanitizedConfig } from 'payload'

// Payload 3 has neither of these. It never loads this file.
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import { strictObject } from 'payload'
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import { defineCLICommand } from 'payload/cli'

import { generateZodSchemas } from '../generate.js'
import { getOptions } from '../options.js'

type Context = { getConfig: () => Promise<SanitizedConfig>; isJSON: boolean }

export const generateZodCommand: unknown = defineCLICommand({
  description: 'Generate Zod schemas from the Payload config.',
  handler: async ({ getConfig, isJSON }: Context) => {
    const config = await getConfig()
    const result = generateZodSchemas(config, getOptions(config))

    if (!isJSON) {
      // eslint-disable-next-line no-console
      console.log(
        `Zod schemas ${result.written ? 'written to' : 'already up to date in'} ${result.outputFile}`,
      )
    }

    return { result }
  },
  helpGroup: 'Core commands',
  input: strictObject({}),
})
