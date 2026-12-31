// Runs a package script against Payload 4, in a copy of the project: node scripts/v4.mjs <script> [args]
// A copy is needed because the plugin must resolve `payload` to one version at a time.
import { spawnSync } from 'node:child_process'
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const target = path.join(root, '.v4')
const [script, ...args] = process.argv.slice(2)

const run = (...command) => {
  const { status } = spawnSync('pnpm', command, { cwd: target, stdio: 'inherit' })

  if (status !== 0) {
    process.exit(status ?? 1)
  }
}

const readJSON = (file) => JSON.parse(readFileSync(path.join(root, file), 'utf8'))

if (!script) {
  console.error('Usage: pnpm v4 <script>')
  process.exit(1)
}

mkdirSync(target, { recursive: true })

// Clear only the copied source, so that node_modules and the lockfile stay.
for (const folder of ['src', 'dev']) {
  rmSync(path.join(target, folder), { force: true, recursive: true })
  cpSync(path.join(root, folder), path.join(target, folder), {
    filter: (source) => !/\.db.*$|payload-(?:types|zod)\.ts$/.test(source),
    recursive: true,
  })
}

for (const file of ['.swcrc', 'pnpm-workspace.yaml', 'tsconfig.json', 'vitest.config.ts']) {
  cpSync(path.join(root, file), path.join(target, file))
}

// Payload 4 moved references to shared blocks into `blocks`.
for (const name of ['collections.ts', 'compile.spec.ts', 'generate.spec.ts']) {
  const file = path.join(target, 'dev', name)

  writeFileSync(
    file,
    readFileSync(file, 'utf8').replaceAll(
      /blockReferences: (\[[^\]]*\](?: as never)?),\s*blocks: \[\]/g,
      'blocks: $1',
    ),
  )
}

const packageJSON = readJSON('package.json')

Object.assign(packageJSON.devDependencies, readJSON('dev-v4/dependencies.json'))
delete packageJSON.peerDependencies
// Sets up Git hooks, which belong to the original.
delete packageJSON.scripts.prepare

writeFileSync(path.join(target, 'package.json'), `${JSON.stringify(packageJSON, null, 2)}\n`)

run('install', '--no-frozen-lockfile')
// Also writes the Zod schemas.
run('generate:types')
run(script, ...args)
