import type { CollectionConfig, Field, GlobalConfig, Payload } from 'payload'
import type { ZodType } from 'zod'

import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import * as payloadModule from 'payload'
import { generateZodSchemas } from 'payload-plugin-zod'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// Less common configs, each in a small collection of its own. Like `payload.spec.ts`, these send
// the same data to Payload and to the schemas.

const { buildConfig, getPayload } = payloadModule
const directory = mkdtempSync(path.join(tmpdir(), 'payload-plugin-zod-'))
// Inside the project, so that the file can import Zod.
const outputFile = path.resolve('node_modules/.cache/payload-plugin-zod/edge.ts')

// Payload 4 replaced the `slugField()` helper with a field type.
const { slugField } = payloadModule as { slugField?: () => Field }
const slug = slugField?.() ?? ({ name: 'slug', type: 'slug', useAsSlug: 'title' } as never)

const relation = (relationTo: string | string[], rest: object = {}): Field =>
  ({ name: 'tag', type: 'relationship', relationTo, ...rest }) as Field

const collections: CollectionConfig[] = [
  { slug: 'tags', fields: [{ name: 'id', type: 'text', required: true }] },
  {
    slug: 'optionals',
    fields: [
      relation('tags'),
      relation('tags', { name: 'tags', hasMany: true }),
      relation(['tags', 'optionals'], { name: 'mixed', hasMany: true, minRows: 2 }),
      { name: 'colors', type: 'select', hasMany: true, options: ['red', 'blue'] },
      { name: 'contact', type: 'email' },
      { name: 'short', type: 'text', minLength: 3 },
      { name: 'words', type: 'text', hasMany: true, minLength: 2 },
      { name: 'point', type: 'point' },
      { name: 'data', type: 'json' },
      {
        name: 'group',
        type: 'group',
        fields: [{ name: 'count', type: 'number', defaultValue: 1, required: true }],
      },
    ],
  },
  { slug: 'json-docs', fields: [{ name: 'data', type: 'json', required: true }] },
  { slug: 'links', fields: [relation('tags', { required: true })] },
  { slug: 'places', fields: [{ name: 'point', type: 'point', required: true }] },
  { slug: 'snippets', fields: [{ name: 'code', type: 'code', required: true }] },
  {
    slug: 'defaults',
    fields: [{ name: 'title', type: 'text', defaultValue: '', required: true }],
  },
  {
    slug: 'events',
    fields: [{ name: 'startsAt', type: 'date', required: true, timezone: true }],
  },
  { slug: 'articles', fields: [{ name: 'title', type: 'text' }, slug] },
  { slug: 'members', auth: { loginWithUsername: true }, fields: [] },
  {
    slug: 'staff',
    auth: { loginWithUsername: { requireEmail: true, requireUsername: true } },
    fields: [],
  },
  { slug: 'clients', auth: { disableLocalStrategy: true, useAPIKey: true }, fields: [] },
  {
    slug: 'images',
    fields: [],
    trash: true,
    // Payload 4 moved image sizes to a separate package.
    upload: slugField ? ({ imageSizes: [{ name: 'small', width: 10 }] } as object) : true,
  },
  {
    slug: 'notes',
    fields: [{ name: 'title', type: 'text', required: true }],
    versions: { drafts: true },
  },
  {
    slug: 'folders',
    fields: [{ name: 'items', type: 'join', collection: ['files', 'pictures'], on: 'folder' }],
  } as unknown as CollectionConfig,
  { slug: 'files', fields: [relation('folders', { name: 'folder' })] },
  { slug: 'pictures', fields: [relation('folders', { name: 'folder' })] },
]

const globals: GlobalConfig[] = [{ slug: 'options', fields: [{ name: 'theme', type: 'text' }] }]

type Data = Record<string, unknown>

/** The demo's generated types don't know these collections. */
type UntypedPayload = {
  create: (args: { collection: string; data: Data; draft?: boolean }) => Promise<Data>
  findByID: (args: { collection: string; depth?: number; id: unknown }) => Promise<Data>
  findGlobal: (args: { slug: string }) => Promise<Data>
  updateGlobal: (args: { data: Data; slug: string }) => Promise<Data>
} & Pick<Payload, 'destroy'>

let payload: UntypedPayload
let schemas: Record<string, ZodType>

beforeAll(async () => {
  const config = await buildConfig({
    collections,
    db: sqliteAdapter({ client: { url: `file:${path.join(directory, 'edge.db')}` } }),
    editor: lexicalEditor(),
    globals,
    secret: 'test',
    typescript: { autoGenerate: false },
  })

  generateZodSchemas(config, { outputFile })
  schemas = await import(outputFile)
  payload = (await getPayload({ config, key: 'edge' })) as unknown as UntypedPayload
  await payload.create({ collection: 'tags', data: { id: 'a' }, overrideAccess: true } as never)
})

afterAll(async () => {
  await payload?.destroy()
  rmSync(directory, { force: true, recursive: true })
})

const create = (collection: string, data: Data, draft = false) =>
  payload.create({
    collection,
    // Payload changes the data it is given.
    data: structuredClone(data),
    draft,
    overrideAccess: true,
  } as never)

describe('create schemas agree with Payload on', () => {
  it.each<[string, string, string, Data, boolean]>([
    ['an empty optional ID', 'optionals', 'Optional', { tag: '' }, true],
    ['an empty required ID', 'links', 'Link', { tag: '' }, false],
    ['a required ID', 'links', 'Link', { tag: 'a' }, true],
    ['an empty ID in a list', 'optionals', 'Optional', { tags: [''] }, false],
    [
      'too few relationships',
      'optionals',
      'Optional',
      { mixed: [{ relationTo: 'tags', value: 'a' }] },
      false,
    ],
    ['no relationships', 'optionals', 'Optional', { mixed: [] }, true],
    ['the same option twice', 'optionals', 'Optional', { colors: ['red', 'red'] }, false],
    ['different options', 'optionals', 'Optional', { colors: ['red', 'blue'] }, true],
    ['an email with a symbol', 'optionals', 'Optional', { contact: 'a&b@example.com' }, true],
    ['a domain that ends with a hyphen', 'optionals', 'Optional', { contact: 'a@b-.com' }, false],
    ['an email with two dots', 'optionals', 'Optional', { contact: 'a..b@example.com' }, false],
    ['an empty text with minLength', 'optionals', 'Optional', { short: '' }, false],
    ['a short text in a list', 'optionals', 'Optional', { words: ['a'] }, false],
    ['the point 0, 0', 'optionals', 'Optional', { point: [0, 0] }, true],
    ['null as optional JSON', 'optionals', 'Optional', { data: null }, true],
    ['an empty group', 'optionals', 'Optional', { group: {} }, true],
    ['null inside a group', 'optionals', 'Optional', { group: { count: null } }, false],
    ['null as required JSON', 'json-docs', 'JsonDoc', { data: null }, false],
    ['false as required JSON', 'json-docs', 'JsonDoc', { data: false }, false],
    ['0 as required JSON', 'json-docs', 'JsonDoc', { data: 0 }, false],
    ['an empty object as required JSON', 'json-docs', 'JsonDoc', { data: {} }, true],
    ['no required JSON', 'json-docs', 'JsonDoc', {}, false],
    ['no required point', 'places', 'Place', {}, false],
    ['the required point 0, 0', 'places', 'Place', { point: [0, 0] }, true],
    ['an empty default', 'defaults', 'Default', {}, false],
    ['a date without its time zone', 'events', 'Event', { startsAt: '2026-01-01' }, false],
    [
      'a date with its time zone',
      'events',
      'Event',
      { startsAt: '2026-01-01', startsAt_tz: 'Europe/London' },
      true,
    ],
    ['a slug that Payload generates', 'articles', 'Article', { title: 'Hello there' }, true],
    ['a slug', 'articles', 'Article', { slug: 'mine', title: 'Hello' }, true],
    ['no username', 'members', 'Member', { password: 'secret' }, false],
    ['a username', 'members', 'Member', { password: 'secret', username: 'ada' }, true],
    ['a user without a password', 'members', 'Member', { username: 'bob' }, false],
    ['no required email', 'staff', 'Staff', { password: 'secret', username: 'ada' }, false],
    [
      'a username and an email',
      'staff',
      'Staff',
      { email: 'ada@example.com', password: 'secret', username: 'ada' },
      true,
    ],
    ['a user without a login', 'clients', 'Client', { apiKey: 'key', enableAPIKey: true }, true],
  ])('%s', async (_, collection, name, data, expected) => {
    let accepted = true

    try {
      await create(collection, data)
    } catch (error) {
      // Anything else would be a broken test.
      expect((error as Error).name).toBe('ValidationError')
      accepted = false
    }

    const result = schemas[`${name}CreateSchema`]!.safeParse(data)

    expect({ payload: accepted, zod: result.success }).toEqual({ payload: expected, zod: expected })
  })
})

// Payload 4 refuses it. The schemas are the same for both versions, so they follow the looser one.
it.runIf(slugField)('accept empty required code, like Payload 3', async () => {
  await create('snippets', { code: '' })

  expect(schemas.SnippetCreateSchema!.safeParse({ code: '' }).success).toBe(true)
})

describe('read schemas', () => {
  it.each([0, 2])('accept a join over several collections at depth %i', async (depth) => {
    const { id } = await create('folders', {})

    await create('files', { folder: id })
    await create('pictures', { folder: id })

    const folder = await payload.findByID({
      id,
      collection: 'folders',
      depth,
      overrideAccess: true,
    } as never)
    const result = schemas.FolderSchema!.safeParse(folder)

    expect(result.error).toBeUndefined()
    expect((folder.items as { docs: unknown[] }).docs).toHaveLength(2)
  })

  it('refuse a draft that misses a required field, but accept it when partial', async () => {
    const draft = await create('notes', {}, true)
    const schema = schemas.NoteSchema as { partial: () => ZodType } & ZodType

    expect(schema.safeParse(draft).success).toBe(false)

    // Payload returns null here, so the field has to be left out as well.
    expect(schema.partial().safeParse({ ...draft, title: undefined }).success).toBe(true)
  })

  it('accept a global once it is saved', async () => {
    const find = () => payload.findGlobal({ slug: 'options', overrideAccess: true } as never)

    expect(schemas.OptionSchema!.safeParse(await find()).success).toBe(false)
    await payload.updateGlobal({ slug: 'options', data: {}, overrideAccess: true } as never)
    expect(schemas.OptionSchema!.safeParse(await find()).error).toBeUndefined()
  })
})

it('keeps the fields that Payload manages out of requests', () => {
  const getKeys = (name: string) =>
    Object.keys((schemas[name] as unknown as { shape: object }).shape)

  // Payload 4 also takes `_transforms`, which holds the crop.
  expect(getKeys('ImageCreateSchema').filter((key) => key !== '_transforms')).toEqual([
    'focalX',
    'focalY',
  ])
  expect(getKeys('ImageSchema')).toEqual(
    expect.arrayContaining(['deletedAt', 'url', ...(slugField ? ['sizes'] : [])]),
  )
  expect(getKeys('ClientCreateSchema')).not.toContain('password')
  expect(getKeys('MemberSchema')).not.toContain('password')
})
