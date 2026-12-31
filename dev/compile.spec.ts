import type { Block, CollectionConfig } from 'payload'

import { mkdirSync, rmSync, writeFileSync } from 'fs'
import path from 'path'
import { buildConfig } from 'payload'
import { generateZodSchemas } from 'payload-plugin-zod'
import ts from 'typescript'
import { afterAll, expect, it } from 'vitest'

// Inside the project, so that the files can import Zod.
const directory = path.resolve('node_modules/.cache/payload-plugin-zod/compile')

afterAll(() => rmSync(directory, { force: true, recursive: true }))

/** Generates schemas, then returns the type errors in them and in code that uses them. */
const getTypeErrors = async (
  name: string,
  config: { blocks?: Block[]; collections: CollectionConfig[] },
  usage: string,
): Promise<string[]> => {
  const schemas = path.join(directory, name, 'schemas.ts')
  const main = path.join(directory, name, 'main.ts')

  generateZodSchemas(
    await buildConfig({
      ...config,
      db: { defaultIDType: 'text', init: () => ({}) } as never,
      secret: 'test',
    }),
    { outputFile: schemas },
  )
  mkdirSync(path.dirname(main), { recursive: true })
  writeFileSync(main, usage)

  const program = ts.createProgram([main], {
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    noEmit: true,
    skipLibCheck: true,
    strict: true,
    target: ts.ScriptTarget.ES2022,
    types: [],
  })

  return ts
    .getPreEmitDiagnostics(program)
    .map(({ messageText }) => ts.flattenDiagnosticMessageText(messageText, '\n'))
}

it('keeps exact types in a project with many linked collections', async () => {
  const count = 50
  const collections = Array.from({ length: count }, (_, index): CollectionConfig => {
    const relationTo = (offset: number) => `c${(index + offset) % count}` as never

    return {
      slug: `c${index}`,
      fields: [
        { name: 'title', type: 'text', required: true },
        { name: 'next', type: 'relationship', relationTo: relationTo(1), required: true },
        { name: 'other', type: 'relationship', hasMany: true, relationTo: relationTo(7) },
        { name: 'far', type: 'relationship', relationTo: [relationTo(13), relationTo(29)] },
      ],
      typescript: { interface: `Doc${index}` },
    }
  })

  const errors = await getTypeErrors(
    'many',
    { collections },
    `import { Doc0Schema } from './schemas.js'

const doc = Doc0Schema.parse({})
const next = typeof doc.next === 'object' ? doc.next.next : ''

export const title: string = typeof next === 'object' ? next.title : ''
// @ts-expect-error A title isn't a number, unless the type got lost.
export const wrong: number = typeof next === 'object' ? next.title : 0
`,
  )

  expect(errors).toEqual([])
}, 30_000)

it('keeps exact types for blocks that contain themselves', async () => {
  const errors = await getTypeErrors(
    'recursive',
    {
      blocks: [
        {
          slug: 'box',
          fields: [
            { name: 'color', type: 'text', defaultValue: 'red', required: true },
            {
              name: 'size',
              type: 'text',
              custom: { zod: 'z.coerce.number<string>()' },
              required: true,
            },
            { name: 'content', type: 'blocks', blockReferences: ['box'] as never, blocks: [] },
          ],
        },
      ],
      collections: [
        {
          slug: 'pages',
          fields: [
            {
              name: 'layout',
              type: 'blocks',
              blockReferences: ['box'] as never,
              blocks: [],
              required: true,
            },
          ],
        },
      ],
    },
    `import type { z } from 'zod'
import type { PageCreateSchema } from './schemas.js'

type Input = z.input<typeof PageCreateSchema>['layout'][number]
type Output = z.output<typeof PageCreateSchema>['layout'][number]

// The default is optional going in, and always there coming out.
export const input: Input = {
  blockType: 'box',
  content: [{ blockType: 'box', size: '1' }],
  size: '1',
}
export const read = (output: Output): [string, number] => [
  output.content![0]!.color,
  output.content![0]!.size,
]
// @ts-expect-error The nested block has no size.
export const wrong: Input = { blockType: 'box', content: [{ blockType: 'box' }], size: '1' }
`,
  )

  expect(errors).toEqual([])
}, 30_000)
