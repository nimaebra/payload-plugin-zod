# payload-plugin-zod

[![npm version](https://img.shields.io/npm/v/payload-plugin-zod?style=flat-square)](https://www.npmjs.com/package/payload-plugin-zod)
[![npm downloads](https://img.shields.io/npm/dm/payload-plugin-zod?style=flat-square)](https://www.npmjs.com/package/payload-plugin-zod)
[![CI](https://img.shields.io/github/actions/workflow/status/nimaebra/payload-plugin-zod/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/nimaebra/payload-plugin-zod/actions/workflows/ci.yml)
[![Zod 4](https://img.shields.io/badge/Zod-4-3068b7?style=flat-square&logo=zod&logoColor=white)](#compatibility)
[![Payload 3 and 4 beta](https://img.shields.io/badge/Payload-3%20%7C%204%20beta-black?style=flat-square)](#compatibility)
[![Conventional Commits](https://img.shields.io/badge/commits-conventional-fe5196?style=flat-square)](https://www.conventionalcommits.org)
[![MIT license](https://img.shields.io/npm/l/payload-plugin-zod?style=flat-square)](LICENSE)

Generate [Zod](https://zod.dev) schemas from your [Payload](https://payloadcms.com) collections and globals.

Payload generates TypeScript types, but those are gone at runtime. This plugin writes a `payload-zod.ts` next to your `payload-types.ts`, so you can validate forms, server actions and API responses without describing your fields a second time.

```ts
// Your collection
{
  slug: 'posts',
  fields: [
    { name: 'title', type: 'text', required: true, minLength: 3, maxLength: 60 },
    { name: 'kind', type: 'select', options: ['article', 'video'], defaultValue: 'article', required: true },
    { name: 'author', type: 'relationship', relationTo: 'users' },
  ],
}
```

```ts
// Generated
export const PostCreateSchema = z.object({
  title: z.string().min(3).max(60),
  kind: z.enum(['article', 'video']).default('article'),
  author: z.number().nullish(),
})
```

## Features

- **Your limits are included.** `minLength`, `max`, `minRows`, email and date formats are all carried over. Payload's own types and JSON schema leave most of them out.
- **Separate schemas for creating, updating and reading**, because each needs different fields.
- **Tested against Payload.** The tests send the same data to the schemas and to Payload, and expect the same answer.
- **All field types**, including blocks, nested blocks, tabs, uploads, joins and Lexical rich text.
- **Always up to date.** The schemas are written whenever Payload generates its types.
- **Nothing added at runtime.** The output is a plain file that only imports Zod, so it also works in the browser.

## Install

```bash
pnpm add payload-plugin-zod zod
```

```ts
// payload.config.ts
import { buildConfig } from 'payload'
import { zodPlugin } from 'payload-plugin-zod'

export default buildConfig({
  // Put it last, so it sees fields added by other plugins.
  plugins: [zodPlugin()],
})
```

Then generate the schemas:

```bash
pnpm payload generate:zod
```

`payload generate:types` writes them too, and so does the dev server when it updates your types.

## Usage

A collection called `posts` gets three schemas. Globals get the last two.

| Schema             | For                                                                                          |
| ------------------ | -------------------------------------------------------------------------------------------- |
| `PostCreateSchema` | Data for a new document. Fills in fixed default values.                                      |
| `PostUpdateSchema` | The same fields, all optional. Rows of arrays and blocks must be complete.                   |
| `PostSchema`       | A document that Payload returned, at any depth. Checks types only, so old data still passes. |

The names follow `payload-types.ts`, including `typescript.interface`.

### Validate a request

```ts
import { PostCreateSchema } from './payload-zod'

const result = PostCreateSchema.safeParse(await request.json())

if (!result.success) {
  return Response.json({ issues: result.error.issues }, { status: 400 })
}

await payload.create({ collection: 'posts', data: result.data })
```

### Validate a form

Schemas are normal Zod objects, so you can pick, extend and pass them to any form library:

```ts
const formSchema = PostCreateSchema.pick({ title: true, author: true }).extend({
  acceptTerms: z.literal(true),
})
```

### Change the schema of one field

Put Zod code in `custom.zod`. It replaces the generated schema, and `z` is available:

```ts
{ name: 'website', type: 'text', custom: { zod: 'z.url()' } }
```

The code has to be a string because it is copied into the generated file. Whether the field is required still comes from the field.

## Options

| Option         | Type               | Default                                    | Description                                         |
| -------------- | ------------------ | ------------------------------------------ | --------------------------------------------------- |
| `collections`  | `CollectionSlug[]` | All except Payload's own (`payload-*`)     | Collections to generate schemas for                 |
| `globals`      | `GlobalSlug[]`     | All                                        | Globals to generate schemas for. Use `[]` for none. |
| `outputFile`   | `string`           | `payload-zod.ts` beside `payload-types.ts` | Where to write the schemas                          |
| `autoGenerate` | `boolean`          | `true`                                     | Also write them when Payload generates its types    |
| `disabled`     | `boolean`          | `false`                                    | Turns the plugin off without uninstalling it        |

## Good to know

- **Payload still validates everything.** The schemas catch mistakes earlier and give you types. They don't replace access control or Payload's own validation.
- **Custom `validate` functions are not included**, because they can use the database or the current user. Use `custom.zod` if you want the same rule in the schema.
- **Fields with a condition are always optional**, since the schema doesn't evaluate `admin.condition`. Payload still requires them when the condition is met.
- **Drafts** may skip required fields in Payload. To create one, use `PostCreateSchema.partial()`. `PostSchema` refuses a draft that misses a required field, and so does the schema of a global that was never saved.
- **Documents with fields left out**, because of `select` or field access, need `PostSchema.partial()` too.
- **Fields filled in by a hook** are optional if the hook is the field's own `beforeValidate`, and so are Payload's slug fields. With any other hook, use `PostCreateSchema.partial({ field: true })`.
- **Localized fields** have the value of one language. Documents fetched with `locale: 'all'` don't match.
- **Unknown fields are removed**, as Zod objects do by default. Use `.strict()` to refuse them instead.
- **Uploads:** the schemas describe the document's fields, not the file.

## Troubleshooting

**A new field is missing from the schemas.** Run `pnpm payload generate:zod`, and check that `zodPlugin()` is the last plugin.

**Payload can't find `generate:zod`.** Check that the plugin isn't `disabled`, and that `payload` runs with the right config. Set `PAYLOAD_CONFIG_PATH` if yours isn't in a usual place.

**The schema accepts something Payload refuses, or the other way around.** Unless it's listed above, that's a bug. Please [open an issue](https://github.com/nimaebra/payload-plugin-zod/issues/new/choose) with the field's config.

## Compatibility

|         | Version                                                                         |
| ------- | ------------------------------------------------------------------------------- |
| Payload | 3.97 or later                                                                   |
|         | 4 beta. Tested with 4.0.0-beta.15, and later betas may need a plugin update too |
| Zod     | 4.0 or later                                                                    |

Every change is tested on both Payload versions.

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains the setup, the tests and how releases work.

## License

MIT
