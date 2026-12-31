import { execFileSync } from 'child_process'
import { readFileSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { expect, it } from 'vitest'

const dirname = path.dirname(fileURLToPath(import.meta.url))
const schemas = path.join(dirname, 'payload-zod.ts')

const run = (command: string): string =>
  execFileSync('pnpm', ['exec', 'payload', command], {
    cwd: path.resolve(dirname, '..'),
    encoding: 'utf8',
    env: { ...process.env, PAYLOAD_CONFIG_PATH: path.join(dirname, 'payload.config.ts') },
  })

// Fails when `dev/payload-zod.ts` is out of date. Run `pnpm generate:zod` to fix it.
it('payload generate:zod runs and changes nothing', () => {
  const before = readFileSync(schemas, 'utf8')

  expect(run('generate:zod')).toContain('already up to date')
  expect(readFileSync(schemas, 'utf8')).toBe(before)
})
