import type { RequiredDataFromCollectionSlug } from 'payload'
import type { z } from 'zod'

import { describe, expectTypeOf, it } from 'vitest'

import type { Media, Post } from './payload-types.js'
import type * as schemas from './payload-zod.js'

type Output<Name extends keyof typeof schemas> = z.output<(typeof schemas)[Name]>

// Checked by `pnpm typecheck`.
describe('generated types', () => {
  it('match what payload.create accepts', () => {
    expectTypeOf<Output<'PostCreateSchema'>>().toExtend<RequiredDataFromCollectionSlug<'posts'>>()
    expectTypeOf<Output<'CategoryCreateSchema'>>().toExtend<
      RequiredDataFromCollectionSlug<'categories'>
    >()
    expectTypeOf<Output<'MediaCreateSchema'>>().toExtend<RequiredDataFromCollectionSlug<'media'>>()
  })

  it('match the documents Payload returns', () => {
    // Payload's `User` type has a `collection` that only `req.user` really has.
    type Relations =
      | 'author'
      | 'categories'
      | 'createdBy'
      | 'layout'
      | 'related'
      | 'sections'
      | 'updatedBy'
      | 'uploadedBy'

    expectTypeOf<Omit<Output<'PostSchema'>, Relations>>().toExtend<Omit<Post, Relations>>()
    expectTypeOf<Omit<Output<'MediaSchema'>, Relations>>().toExtend<Omit<Media, Relations>>()
  })

  it('stay exact through relationships that lead back to the start', () => {
    type Author = Exclude<Output<'PostSchema'>['author'], null | number | undefined>
    type Avatar = Exclude<Author['avatar'], null | number | undefined>
    type Uploader = Exclude<Avatar['uploadedBy'], null | number | undefined>

    expectTypeOf<Uploader['email']>().toEqualTypeOf<string>()
    expectTypeOf<Output<'PostSchema'>['kind']>().toEqualTypeOf<'article' | 'video'>()
  })
})
