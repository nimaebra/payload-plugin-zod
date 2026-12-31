import type { CollectionSlug, GlobalSlug } from 'payload'

export type ZodPluginConfig = {
  /**
   * Also write the schemas whenever Payload generates its types.
   *
   * @default true
   */
  autoGenerate?: boolean
  /** Collections to generate schemas for. Defaults to all except Payload's own (`payload-*`). */
  collections?: CollectionSlug[]
  /** Turns the plugin off. */
  disabled?: boolean
  /** Globals to generate schemas for. Defaults to all. */
  globals?: GlobalSlug[]
  /**
   * Where to write the schemas. Relative paths start at the working directory.
   *
   * @default `payload-zod.ts`, next to `payload-types.ts`
   */
  outputFile?: string
}
