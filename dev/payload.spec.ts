import type { Payload } from 'payload'

import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'
import { getPayload } from 'payload'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import {
  CategoryCreateSchema,
  CategorySchema,
  HeaderSchema,
  HeaderUpdateSchema,
  PostCreateSchema,
  PostSchema,
  PostUpdateSchema,
  UserCreateSchema,
  UserSchema,
} from './payload-zod.js'

const directory = mkdtempSync(path.join(tmpdir(), 'payload-plugin-zod-'))

let payload: Payload
let userID: number

const validPost = {
  publishedAt: '2026-01-01',
  seo: { title: 'SEO title' },
  title: 'Hello world',
  topics: ['cms'],
}

beforeAll(async () => {
  process.env.DATABASE_URL = `file:${path.join(directory, 'test.db')}`

  const { default: config } = await import('./payload.config.js')

  payload = await getPayload({ config })

  const user = await payload.create({
    collection: 'users',
    data: UserCreateSchema.parse({ name: 'Ada', email: 'ada@example.com', password: 'secret' }),
    overrideAccess: true,
  })

  userID = user.id
  await payload.create({
    collection: 'categories',
    data: CategoryCreateSchema.parse({ id: 'news', title: 'News' }),
    overrideAccess: true,
  })
})

afterAll(async () => {
  await payload?.destroy()
  rmSync(directory, { force: true, recursive: true })
})

const isAccepted = async (action: () => Promise<unknown>): Promise<boolean> => {
  try {
    await action()

    return true
  } catch (error) {
    // Anything else would be a broken test.
    expect((error as Error).name).toBe('ValidationError')

    return false
  }
}

const lexical = {
  root: {
    type: 'root',
    children: [
      {
        type: 'paragraph',
        children: [
          { type: 'text', detail: 0, format: 0, mode: 'normal', style: '', text: 'Hi', version: 1 },
        ],
        direction: 'ltr',
        format: '',
        indent: 0,
        textFormat: 0,
        version: 1,
      },
    ],
    direction: 'ltr',
    format: '',
    indent: 0,
    version: 1,
  },
}

describe('create schemas agree with Payload', () => {
  it.each<[string, Record<string, unknown>, boolean]>([
    ['only the required fields', {}, true],
    ['a missing required field', { title: undefined }, false],
    ['null in a required field', { title: null }, false],
    ['an empty required field', { title: '' }, false],
    ['text below minLength', { title: 'ab' }, false],
    ['text above maxLength', { title: 'a'.repeat(61) }, false],
    ['a valid email', { contactEmail: 'a@example.com' }, true],
    ['an invalid email', { contactEmail: 'nope' }, false],
    ['an empty optional email', { contactEmail: '' }, true],
    ['null in an optional field', { contactEmail: null }, true],
    ['an invalid date', { publishedAt: 'soon' }, false],
    ['a full date', { publishedAt: '2026-01-01T10:00:00.000Z' }, true],
    ['a short optional textarea', { summary: 'short' }, false],
    ['an empty optional textarea', { summary: '' }, true],
    ['a missing tab with required fields', { seo: undefined }, false],
    ['a missing field inside a tab', { seo: {} }, false],
    ['an unknown select value', { kind: 'podcast' }, false],
    ['an unknown radio value', { level: 'medium' }, false],
    ['an empty required select list', { topics: [] }, false],
    ['a number in range', { rating: 5 }, true],
    ['a number above max', { rating: 6 }, false],
    ['a number below min', { rating: -1 }, false],
    ['a list of numbers that is too short', { scores: [1] }, false],
    ['a list with a number above max', { scores: [1, 11] }, false],
    ['an empty optional list with minRows', { scores: [] }, true],
    ['too many texts', { keywords: ['a', 'b', 'c', 'd'] }, false],
    ['too few rows', { steps: [{ name: 'One' }] }, false],
    ['enough rows', { steps: [{ name: 'One' }, { name: 'Two' }] }, true],
    ['too many rows', { steps: Array.from({ length: 5 }, () => ({ name: 'x' })) }, false],
    ['no rows', { steps: [] }, true],
    ['a row without its required field', { steps: [{ name: 'One' }, {}] }, false],
    ['a point', { location: [13.4, 52.5] }, true],
    ['a point outside the map', { location: [200, 52.5] }, false],
    ['JSON', { settings: { a: [1, null, 'b'] } }, true],
    ['rich text', { content: lexical }, true],
    ['a hidden conditional field', { kind: 'article', videoUrl: undefined }, true],
    ['a block', { layout: [{ blockType: 'cta', label: 'Go', link: 'https://a.dev' }] }, true],
    [
      'a block without its required field',
      { layout: [{ blockType: 'cta', link: 'https://a.dev' }] },
      false,
    ],
    [
      'nested shared blocks',
      { sections: [{ blockType: 'columns', content: [{ blockType: 'quote', text: 'Hi' }] }] },
      true,
    ],
    [
      'a mistake in a nested shared block',
      { sections: [{ blockType: 'columns', content: [{ blockType: 'quote' }] }] },
      false,
    ],
    ['a wrong type of ID', { categories: [5] }, false],
  ])('%s', async (_, changes, expected) => {
    const data = { ...validPost, _status: 'published', ...changes }

    const accepted = await isAccepted(() =>
      payload.create({ collection: 'posts', data: data as never, overrideAccess: true }),
    )

    expect({ payload: accepted, zod: PostCreateSchema.safeParse(data).success }).toEqual({
      payload: expected,
      zod: expected,
    })
  })

  it.each<[string, Record<string, unknown>, boolean]>([
    ['a short password', { email: 'b@example.com', password: 'ab' }, false],
    ['no email', { password: 'secret' }, false],
    ['a user', { email: 'c@example.com', password: 'secret' }, true],
  ])('%s', async (_, data, expected) => {
    const accepted = await isAccepted(() =>
      payload.create({ collection: 'users', data: data as never, overrideAccess: true }),
    )

    expect({ payload: accepted, zod: UserCreateSchema.safeParse(data).success }).toEqual({
      payload: expected,
      zod: expected,
    })
  })
})

describe('update schemas agree with Payload', () => {
  it.each<[string, Record<string, unknown>, boolean]>([
    ['nothing', {}, true],
    ['one field', { title: 'New title' }, true],
    ['one field of a tab', { seo: { noIndex: true } }, true],
    ['an empty required field', { title: '' }, false],
    ['null in a required field', { title: null }, false],
    ['a row without its required field', { steps: [{ name: 'One' }, {}] }, false],
  ])('%s', async (_, data, expected) => {
    const post = await payload.create({
      collection: 'posts',
      data: { ...PostCreateSchema.parse(validPost), _status: 'published' },
      overrideAccess: true,
    })
    const accepted = await isAccepted(() =>
      payload.update({
        id: post.id,
        collection: 'posts',
        data: { ...data, _status: 'published' } as never,
        overrideAccess: true,
      }),
    )

    expect({ payload: accepted, zod: PostUpdateSchema.safeParse(data).success }).toEqual({
      payload: expected,
      zod: expected,
    })
  })
})

describe('read schemas', () => {
  it.each([0, 1, 3])('accept documents at depth %i', async (depth) => {
    const { id } = await payload.create({
      collection: 'posts',
      data: {
        ...PostCreateSchema.parse({ ...validPost, categories: ['news'], content: lexical }),
        _status: 'published',
        author: userID,
        layout: [{ blockType: 'cta', label: 'Go', link: 'https://a.dev' }],
        sections: [{ author: userID, blockType: 'quote', text: 'Hi' }],
      },
      overrideAccess: true,
    })
    const post = await payload.findByID({ id, collection: 'posts', depth, overrideAccess: true })
    const result = PostSchema.safeParse(post)

    expect(result.error).toBeUndefined()
    expect(result.data).toMatchObject({ id, title: 'Hello world' })

    const category = await payload.findByID({
      id: 'news',
      collection: 'categories',
      depth,
      overrideAccess: true,
    })

    expect(CategorySchema.safeParse(category).error).toBeUndefined()
  })

  it('leave out hidden fields', async () => {
    const user = await payload.findByID({
      id: userID,
      collection: 'users',
      overrideAccess: true,
      showHiddenFields: true,
    })

    expect(user).toHaveProperty('hash')
    expect(UserSchema.parse(user)).not.toHaveProperty('hash')
  })

  it('accept globals', async () => {
    const data = HeaderUpdateSchema.parse({ title: 'Menu' })

    await payload.updateGlobal({ slug: 'header', data, overrideAccess: true })

    const header = await payload.findGlobal({ slug: 'header', overrideAccess: true })

    expect(HeaderSchema.safeParse(header).error).toBeUndefined()
  })
})
