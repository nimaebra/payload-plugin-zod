import { sqliteAdapter } from '@payloadcms/db-sqlite'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import path from 'path'
import { buildConfig } from 'payload'
import { zodPlugin } from 'payload-plugin-zod'
import { fileURLToPath } from 'url'

import { Categories, Columns, Media, Posts, Quote, Users } from './collections.js'

const dirname = path.dirname(fileURLToPath(import.meta.url))

export default buildConfig({
  blocks: [Quote, Columns],
  collections: [Posts, Categories, Media, Users],
  db: sqliteAdapter({
    client: { url: process.env.DATABASE_URL || `file:${path.resolve(dirname, 'dev.db')}` },
  }),
  editor: lexicalEditor(),
  globals: [
    {
      slug: 'header',
      fields: [
        { name: 'title', type: 'text', required: true },
        {
          name: 'links',
          type: 'array',
          fields: [{ name: 'page', type: 'relationship', relationTo: 'posts', required: true }],
        },
      ],
    },
  ],
  plugins: [zodPlugin()],
  secret: 'test-secret',
  typescript: {
    autoGenerate: false,
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
})
