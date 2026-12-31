/**
 * What the parser knows about a Payload config, without saying how to validate it.
 * Nothing here may mention Zod, so that other validators can be added as another emitter.
 *
 * - `allowEmpty`: an empty string or array passes, even if it breaks the other rules
 * - `custom`: code from the project, used as it is
 * - `document`: an object with an ID and unknown other keys
 * - `hasOwnType`: Payload's type is more exact than plain JSON, which isn't checked
 * - `notEmpty`: refuses the values that Payload treats as missing, such as `null` and `0`
 * - `reference`: the name of a declaration
 * - `richText`: Lexical editor state
 * - `unique`: refuses a list that has the same value twice
 */
export type Schema =
  | { allowEmpty?: boolean; format?: 'date' | 'email'; max?: number; min?: number; type: 'string' }
  | {
      allowEmpty?: boolean
      item: Schema
      max?: number
      min?: number
      type: 'array'
      unique?: boolean
    }
  | { bounded: boolean; type: 'point' }
  | { code: string; type: 'custom' }
  | { discriminator?: string; options: Schema[]; type: 'union' }
  | { hasOwnType: boolean; notEmpty?: boolean; type: 'json' }
  | { id: Schema; type: 'document' }
  | { max?: number; min?: number; type: 'number' }
  | { name: string; type: 'reference' }
  | { properties: Properties; type: 'object' }
  | { type: 'boolean' }
  | { type: 'enum'; values: string[] }
  | { type: 'literal'; value: string }
  | { type: 'richText' }
  | { type: 'unknown' }

export type DefaultValue = (number | string)[] | boolean | number | string

export type Property = {
  /** Used when the value is missing. */
  default?: DefaultValue
  description?: string
  nullable?: boolean
  optional?: boolean
  schema: Schema
}

export type Properties = Record<string, Property>

export type Declaration = {
  name: string
  /** Set when every property equals this declaration's, but optional. */
  partialOf?: { name: string; omit: string[] }
  schema: Extract<Schema, { type: 'object' }>
}
