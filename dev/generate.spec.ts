import type { CollectionConfig, Config, Field, SanitizedConfig } from 'payload'

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import { buildConfig } from 'payload'
import { generateZodSchemas, zodPlugin, type ZodPluginConfig } from 'payload-plugin-zod'
import { afterAll, describe, expect, it } from 'vitest'

const directory = mkdtempSync(path.join(tmpdir(), 'payload-plugin-zod-'))
const outputFile = path.join(directory, 'nested/schemas.ts')

afterAll(() => rmSync(directory, { force: true, recursive: true }))

const build = (config: Partial<Config>, options?: ZodPluginConfig): Promise<SanitizedConfig> =>
  buildConfig({
    collections: [],
    // Only the ID type matters here, so there is no need for a real database.
    db: { defaultIDType: 'text', init: () => ({}) } as never,
    plugins: [zodPlugin(options)],
    secret: 'test',
    typescript: { autoGenerate: false, outputFile: path.join(directory, 'payload-types.ts') },
    ...config,
  })

const generate = async (config: Partial<Config>, options?: ZodPluginConfig): Promise<string> => {
  generateZodSchemas(await build(config, options), { ...options, outputFile })

  return readFileSync(outputFile, 'utf8')
}

const withFields = (fields: Field[], rest: Partial<CollectionConfig> = {}): Partial<Config> => ({
  collections: [{ slug: 'things', fields, ...rest }],
})

const getSchema = (code: string, name: string): string => {
  const start = code.indexOf(`export const ${name} =`)

  expect(start, name).toBeGreaterThan(-1)

  return code.slice(start).split('\n\n')[0]!
}

describe('fields', () => {
  it('makes everything under a condition optional', async () => {
    const condition = () => false
    const code = await generate(
      withFields([
        {
          type: 'row',
          admin: { condition },
          fields: [{ name: 'a', type: 'text', required: true }],
        },
        {
          name: 'group',
          type: 'group',
          admin: { condition },
          fields: [{ name: 'b', type: 'number', required: true }],
        },
        { name: 'c', type: 'number', required: true },
      ]),
    )
    const schema = getSchema(code, 'ThingCreateSchema')

    expect(schema).toContain('a: z.string().min(1).nullish()')
    expect(schema).toContain('b: z.number().nullish()')
    expect(schema).toContain('}).optional()')
    expect(schema).toContain('c: z.number(),')
  })

  it('uses defaults only when creating', async () => {
    const code = await generate(
      withFields([
        { name: 'fixed', type: 'number', defaultValue: 5, required: true },
        { name: 'computed', type: 'text', defaultValue: () => 'x', required: true },
        {
          name: 'hooked',
          type: 'text',
          hooks: { beforeValidate: [() => 'x'] },
          required: true,
        },
      ]),
    )

    expect(getSchema(code, 'ThingCreateSchema')).toContain('fixed: z.number().default(5)')
    expect(getSchema(code, 'ThingCreateSchema')).toContain('computed: z.string().min(1).optional()')
    expect(getSchema(code, 'ThingCreateSchema')).toContain('hooked: z.string().min(1).optional()')
    expect(getSchema(code, 'ThingUpdateSchema')).toContain('fixed: z.number().optional()')
    expect(getSchema(code, 'ThingSchema')).toContain('fixed: z.number(),')
  })

  it('uses custom code, also inside rows', async () => {
    const code = await generate(
      withFields([
        { name: 'site', type: 'text', custom: { zod: 'z.url()' } },
        {
          name: 'links',
          type: 'array',
          fields: [{ name: 'url', type: 'text', custom: { zod: 'z.url()' }, required: true }],
        },
      ]),
    )

    expect(getSchema(code, 'ThingCreateSchema')).toContain('site: z.url().nullish()')
    expect(getSchema(code, 'ThingCreateSchema')).toContain('url: z.url(),')
  })

  it('escapes names, options and descriptions', async () => {
    const value = 'it\'s "\\" ${x}\n'
    const code = await generate(
      withFields([
        { name: 'my-field', type: 'select', admin: { description: value }, options: [value] },
      ]),
    )
    const quoted = String.raw`'it\'s "\\" ${'${x}'}\n'`

    expect(getSchema(code, 'ThingSchema')).toContain(
      `'my-field': z.enum([${quoted}]).nullish().describe(${quoted})`,
    )
  })

  it('applies a custom text limit, but leaves out the one Payload always has', async () => {
    // Payload changes the config it is given, so each call needs a new one.
    const createConfig = () => withFields([{ name: 'title', type: 'text' }])

    expect(await generate(createConfig())).not.toContain('.max(')
    expect(await generate({ ...createConfig(), defaultMaxTextLength: 200 })).toContain(
      'title: z.string().max(200)',
    )
  })

  it('keeps project fields that share a name with an upload field', async () => {
    const code = await generate(
      withFields([{ name: 'prefix', type: 'text', required: true }], { upload: true }),
    )

    expect(getSchema(code, 'ThingCreateSchema')).toContain('prefix: z.string()')
    expect(getSchema(code, 'ThingCreateSchema')).not.toContain('filename')
    expect(getSchema(code, 'ThingSchema')).toContain('filename')
  })
})

describe('blocks', () => {
  it('can contain themselves', async () => {
    const config = await build({
      blocks: [
        { slug: 'text', fields: [{ name: 'text', type: 'text', required: true }] },
        {
          slug: 'columns',
          // The demo's generated types don't know these blocks.
          fields: [
            {
              name: 'content',
              type: 'blocks',
              blockReferences: ['text', 'columns'] as never,
              blocks: [],
            },
          ],
        },
      ],
      collections: [
        {
          slug: 'pages',
          fields: [
            { name: 'layout', type: 'blocks', blockReferences: ['columns'] as never, blocks: [] },
          ],
        },
      ],
    })

    // Inside the project, so that the file can import Zod.
    const file = path.resolve('node_modules/.cache/payload-plugin-zod/recursive.ts')

    generateZodSchemas(config, { outputFile: file })

    const { PageCreateSchema } = await import(file)
    const columns = (...content: unknown[]) => ({ blockType: 'columns', content })
    const isValid = (block: unknown) => PageCreateSchema.safeParse({ layout: [block] }).success

    expect(isValid(columns(columns({ blockType: 'text', text: 'Hi' })))).toBe(true)
    expect(isValid(columns(columns({ blockType: 'text' })))).toBe(false)
  })
})

describe('names and selection', () => {
  const createCollections = (): CollectionConfig[] => [
    {
      slug: 'blog-posts',
      fields: [{ name: 'tag', type: 'relationship', relationTo: 'tags' as never, required: true }],
    },
    { slug: 'tags', fields: [], typescript: { interface: 'Label' } },
  ]

  it('follows the names in payload-types.ts and skips internal collections', async () => {
    const code = await generate({ collections: createCollections() })

    expect(code).toContain('export const BlogPostSchema')
    expect(code).toContain('export const LabelSchema')
    expect(code).not.toContain('PayloadLockedDocument')
  })

  it('describes a related document that has no schema', async () => {
    const code = await generate(
      { collections: createCollections() },
      { collections: ['blog-posts' as never] },
    )

    expect(code).not.toContain('LabelSchema')
    expect(code).toContain('tag: z.union([z.string(), z.looseObject({ id: z.string() })])')
  })

  it('never uses a name twice', async () => {
    const code = await generate({
      collections: [
        { slug: 'post', fields: [] },
        { slug: 'posts', fields: [] },
      ],
    })

    expect(code).toContain('export const PostSchema')
    expect(code).toContain('export const Post2Schema')
  })
})

describe('plugin', () => {
  it('writes the file only when something changed', async () => {
    const config = await build(withFields([]))
    const options = { outputFile: path.join(directory, 'once.ts') }

    expect(generateZodSchemas(config, options).written).toBe(true)
    expect(generateZodSchemas(config, options).written).toBe(false)
    writeFileSync(options.outputFile, 'old')
    expect(generateZodSchemas(config, options).written).toBe(true)
  })

  it('runs with type generation, unless turned off', async () => {
    const { typescript } = await build(withFields([]))

    expect(typescript.postProcess).toHaveLength(1)

    const manual = await build(withFields([]), { autoGenerate: false })

    expect(manual.typescript.postProcess ?? []).toHaveLength(0)
  })

  it('changes nothing when disabled', async () => {
    const config = await build(withFields([]), { disabled: true })

    expect(config).not.toHaveProperty('bin.0')
    expect(config).not.toHaveProperty(['cli', 'commands', 'generate:zod'])
    expect(config.custom).not.toHaveProperty('payload-plugin-zod')
  })
})
