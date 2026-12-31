import type { Block, CollectionConfig } from 'payload'

export const Quote: Block = {
  slug: 'quote',
  fields: [
    { name: 'text', type: 'textarea', maxLength: 500, required: true },
    { name: 'author', type: 'relationship', relationTo: 'users' },
  ],
}

export const Columns: Block = {
  slug: 'columns',
  fields: [{ name: 'content', type: 'blocks', blockReferences: ['quote'], blocks: [] }],
}

const Hero: Block = {
  slug: 'hero',
  fields: [
    { name: 'heading', type: 'text', required: true },
    { name: 'image', type: 'upload', relationTo: 'media', required: true },
  ],
  interfaceName: 'HeroBlock',
}

const CallToAction: Block = {
  slug: 'cta',
  fields: [
    { name: 'label', type: 'text', required: true },
    { name: 'link', type: 'text', custom: { zod: 'z.url()' }, required: true },
  ],
}

export const Users: CollectionConfig = {
  slug: 'users',
  auth: true,
  fields: [
    { name: 'name', type: 'text' },
    { name: 'avatar', type: 'upload', relationTo: 'media' },
  ],
}

export const Media: CollectionConfig = {
  slug: 'media',
  fields: [
    { name: 'alt', type: 'text', required: true },
    { name: 'uploadedBy', type: 'relationship', relationTo: 'users' },
  ],
  upload: true,
}

export const Categories: CollectionConfig = {
  slug: 'categories',
  fields: [
    { name: 'id', type: 'text', required: true },
    { name: 'title', type: 'text', required: true },
    { name: 'parent', type: 'relationship', relationTo: 'categories' },
    { name: 'posts', type: 'join', collection: 'posts', on: 'categories' },
  ],
}

export const Posts: CollectionConfig = {
  slug: 'posts',
  fields: [
    {
      type: 'tabs',
      tabs: [
        {
          fields: [
            {
              name: 'title',
              type: 'text',
              admin: { description: "The post's title" },
              maxLength: 60,
              minLength: 3,
              required: true,
            },
            {
              type: 'row',
              fields: [
                { name: 'contactEmail', type: 'email' },
                { name: 'publishedAt', type: 'date', required: true },
              ],
            },
            { name: 'summary', type: 'textarea', minLength: 10 },
            { name: 'content', type: 'richText' },
          ],
          label: 'Content',
        },
        {
          name: 'seo',
          fields: [
            { name: 'title', type: 'text', maxLength: 70, required: true },
            { name: 'noIndex', type: 'checkbox', required: true },
          ],
        },
      ],
    },
    {
      name: 'kind',
      type: 'select',
      defaultValue: 'article',
      options: ['article', 'video'],
      required: true,
    },
    {
      name: 'videoUrl',
      type: 'text',
      admin: { condition: (data) => data.kind === 'video' },
      required: true,
    },
    { name: 'level', type: 'radio', options: [{ label: 'Easy', value: 'easy' }, 'hard'] },
    { name: 'topics', type: 'select', hasMany: true, options: ['cms', 'design'], required: true },
    { name: 'rating', type: 'number', max: 5, min: 0 },
    { name: 'scores', type: 'number', hasMany: true, max: 10, minRows: 2 },
    { name: 'keywords', type: 'text', hasMany: true, maxRows: 3 },
    {
      name: 'steps',
      type: 'array',
      fields: [{ name: 'name', type: 'text', required: true }],
      maxRows: 4,
      minRows: 2,
    },
    { name: 'location', type: 'point' },
    { name: 'settings', type: 'json' },
    {
      name: 'colors',
      type: 'json',
      jsonSchema: {
        fileMatch: ['a://b/colors.json'],
        schema: { type: 'array', items: { type: 'string' } },
        uri: 'a://b/colors.json',
      },
    },
    { name: 'snippet', type: 'code' },
    { name: 'categories', type: 'relationship', hasMany: true, relationTo: 'categories' },
    { name: 'related', type: 'relationship', relationTo: ['posts', 'media'] },
    { name: 'authorName', type: 'text', virtual: 'author.name' },
    { name: 'author', type: 'relationship', relationTo: 'users' },
    { name: 'layout', type: 'blocks', blocks: [Hero, CallToAction] },
    { name: 'sections', type: 'blocks', blockReferences: ['quote', 'columns'], blocks: [] },
  ],
  versions: { drafts: true },
}
