import type { Block, Field, TabAsField } from 'payload'

import type { DefaultValue, Properties, Property, Schema } from '../model.js'

/**
 * - `create`: data for a new document
 * - `update`: changes to a document, where anything can be left out
 * - `read`: a document that Payload returns
 */
export type Operation = 'create' | 'read' | 'update'

export type ParseContext = {
  /** Declares a block that is shared, and returns its name. */
  declareBlock: (block: Block, operation: 'create' | 'read') => string | undefined
  defaultMaxTextLength?: number
  getBlock: (slug: string) => Block | undefined
  /** The schema of a collection's ID. */
  getID: (collection: string) => Schema
  /** The name of a collection's read schema, if it has one. */
  getReadName: (collection: string) => string | undefined
  /** True inside a field with `admin.condition`, where Payload may skip validation. */
  isConditional?: boolean
  operation: Operation
}

type NamedField = { name: string } & (
  Exclude<Field, { type: 'collapsible' | 'row' | 'tabs' | 'ui' }> | TabAsField
)

const getDescription = (field: object): string | undefined => {
  const description = (field as { admin?: { description?: unknown } }).admin?.description

  if (typeof description === 'string') {
    return description
  }

  const english = (description as { en?: unknown } | undefined)?.en

  return typeof english === 'string' ? english : undefined
}

const hasCondition = (field: object): boolean =>
  Boolean((field as { admin?: { condition?: unknown } }).admin?.condition)

const isStaticValue = (value: unknown): value is DefaultValue =>
  Array.isArray(value)
    ? value.every((item) => typeof item === 'string' || typeof item === 'number')
    : ['boolean', 'number', 'string'].includes(typeof value)

/** Payload treats these as missing, so a required field can't use them as its default. */
const isMissing = (value: unknown, { type }: NamedField): boolean =>
  value === undefined ||
  value === null ||
  (value === '' && type !== 'code') ||
  (Array.isArray(value) && value.length === 0)

/**
 * Whether a hook fills in the field before Payload checks for missing values. `beforeChange` hooks
 * run early enough too, but most only change a value that is there, so they don't count.
 */
const isFilledByHook = (field: NamedField): boolean => {
  const { type, custom, hooks } = field as {
    custom?: object
    hooks?: { beforeValidate?: unknown[] }
    type: string
  }

  return Boolean(
    hooks?.beforeValidate?.length ||
    // Payload 4 has a field type for slugs. In Payload 3, `slugField()` leaves this mark.
    type === 'slug' ||
    (custom && 'slugify' in custom),
  )
}

const isOptional = ({ default: value, optional }: Property): boolean =>
  optional || value !== undefined

const parseBlock = (block: Block, context: ParseContext): Schema => ({
  type: 'object',
  properties: {
    ...parseFields(block.fields, context),
    blockType: { schema: { type: 'literal', value: block.slug } },
  },
})

const parseRelation = (relationTo: string, context: ParseContext): Schema => {
  const id = context.getID(relationTo)

  if (context.operation !== 'read') {
    // An empty string is never an ID.
    return id.type === 'string' ? { ...id, min: 1 } : id
  }

  const name = context.getReadName(relationTo)

  return {
    type: 'union',
    options: [id, name ? { name, type: 'reference' } : { id, type: 'document' }],
  }
}

const parseRelationTo = (relationTo: string | string[], context: ParseContext): Schema => {
  if (!Array.isArray(relationTo)) {
    return parseRelation(relationTo, context)
  }

  return {
    type: 'union',
    discriminator: 'relationTo',
    options: relationTo.map((slug) => ({
      type: 'object',
      properties: {
        relationTo: { schema: { type: 'literal', value: slug } },
        value: { schema: parseRelation(slug, context) },
      },
    })),
  }
}

/** Applies the row limits of a field that holds a list. */
const toList = (
  item: Schema,
  field: { maxRows?: number; minRows?: number; required?: boolean },
  { operation }: ParseContext,
): Schema => {
  if (operation === 'read') {
    return { type: 'array', item }
  }

  const min = Math.max(field.minRows ?? 0, field.required ? 1 : 0)

  return {
    type: 'array',
    item,
    ...(min > 0 && { min }),
    ...(field.maxRows && { max: field.maxRows }),
    // Payload only applies `minRows` to an optional field once it has a row.
    ...(min > 0 && !field.required && { allowEmpty: true }),
  }
}

const parseString = (
  field: { maxLength?: number; minLength?: number; required?: boolean; type: string },
  { defaultMaxTextLength, operation }: ParseContext,
): Schema => {
  // Rules may have changed since a document was saved, so reading only checks types.
  if (operation === 'read') {
    return { type: 'string' }
  }

  if (field.type === 'email' || field.type === 'date') {
    return { type: 'string', format: field.type, ...(!field.required && { allowEmpty: true }) }
  }

  // Payload 3 accepts empty code in a required field, and Payload 4 doesn't.
  if (field.type === 'code') {
    return { type: 'string' }
  }

  const min = Math.max(field.minLength ?? 0, field.required ? 1 : 0)
  const max = field.maxLength ?? defaultMaxTextLength

  return {
    type: 'string',
    ...(min > 0 && { min }),
    ...(typeof max === 'number' && { max }),
    // Unlike text, an optional textarea may be empty even with `minLength`.
    ...(min > 0 && !field.required && field.type === 'textarea' && { allowEmpty: true }),
  }
}

const parseSchema = (field: NamedField, context: ParseContext): Schema => {
  const { operation } = context
  const code: unknown = 'custom' in field ? field.custom?.zod : undefined

  if (typeof code === 'string' && code.trim()) {
    return { type: 'custom', code }
  }

  // Rows are replaced as a whole, so they must be complete even in an update.
  const rowContext: ParseContext = {
    ...context,
    operation: operation === 'read' ? 'read' : 'create',
  }

  switch (field.type) {
    case 'array':
      return toList(
        { type: 'object', properties: parseFields(field.fields, rowContext) },
        field,
        context,
      )

    case 'blocks': {
      // Payload 3 has a separate property for references to `config.blocks`.
      const { blockReferences } = field as { blockReferences?: (Block | string)[] }
      const options = (blockReferences ?? field.blocks).flatMap((blockOrSlug): Schema[] => {
        const block = typeof blockOrSlug === 'string' ? context.getBlock(blockOrSlug) : blockOrSlug

        if (!block) {
          return []
        }

        const name = context.declareBlock(block, rowContext.operation as 'create' | 'read')

        return [name ? { name, type: 'reference' } : parseBlock(block, rowContext)]
      })

      return toList(
        options.length
          ? { type: 'union', discriminator: 'blockType', options }
          : { type: 'unknown' },
        field,
        context,
      )
    }

    case 'checkbox':
      return { type: 'boolean' }

    case 'group':
    case 'tab':
      return { type: 'object', properties: parseFields(field.fields, context) }

    case 'join': {
      const item: Schema = parseRelationTo(field.collection, context)

      return {
        type: 'object',
        properties: {
          docs: { optional: true, schema: { type: 'array', item } },
          hasNextPage: { optional: true, schema: { type: 'boolean' } },
          totalDocs: { optional: true, schema: { type: 'number' } },
        },
      }
    }

    case 'json':
      return {
        type: 'json',
        hasOwnType: Boolean(field.jsonSchema),
        ...(operation !== 'read' && field.required && { notEmpty: true }),
      }

    case 'number': {
      const schema: Schema =
        operation === 'read'
          ? { type: 'number' }
          : {
              type: 'number',
              ...(typeof field.min === 'number' && { min: field.min }),
              ...(typeof field.max === 'number' && { max: field.max }),
            }

      return field.hasMany ? toList(schema, field, context) : schema
    }

    case 'point':
      return { type: 'point', bounded: operation !== 'read' }

    case 'radio':
    case 'select': {
      const values = field.options.map((option) =>
        typeof option === 'string' ? option : option.value,
      )
      const schema: Schema = values.length ? { type: 'enum', values } : { type: 'string' }

      return field.type === 'select' && field.hasMany
        ? {
            ...toList(schema, { required: field.required }, context),
            ...(operation !== 'read' && { unique: true }),
          }
        : schema
    }

    case 'relationship':
    case 'upload': {
      const schema = parseRelationTo(field.relationTo, context)

      if (field.hasMany) {
        return toList(schema, field, context)
      }

      // Forms send an empty string when nothing is selected. Payload allows that in optional fields.
      return schema.type === 'string' && !field.required
        ? context.getID(field.relationTo as string)
        : schema
    }

    case 'richText':
      return field.editor && 'editorConfig' in field.editor
        ? { type: 'richText' }
        : { type: 'array', item: { type: 'unknown' } }

    case 'text': {
      const schema = parseString(field, context)

      if (!field.hasMany) {
        return schema
      }

      // `required` asks for a value in the list, not for text in each value.
      return toList(parseString({ ...field, required: false }, context), field, context)
    }

    default:
      return parseString(field, context)
  }
}

const parseField = (field: NamedField, context: ParseContext): Property => {
  const { operation } = context
  const isConditional = Boolean(context.isConditional || hasCondition(field))
  const schema = parseSchema(field, { ...context, isConditional })
  const description = getDescription(field)
  const base = { ...(description && { description }), schema }

  // Payload fills in a missing group or tab, then checks the fields inside it.
  if (field.type === 'group' || field.type === 'tab') {
    const optional =
      operation === 'update' ||
      isConditional ||
      schema.type !== 'object' ||
      Object.values(schema.properties).every(isOptional)

    return optional ? { ...base, optional } : base
  }

  if (field.type === 'join') {
    return { ...base, optional: true }
  }

  const isRequired = 'required' in field && Boolean(field.required)

  if (!isRequired || isConditional) {
    return { ...base, nullable: true, optional: true }
  }

  if (operation === 'read') {
    return base
  }

  // Unlike a create, an update must not reset a missing field to its default.
  if (operation === 'update') {
    return { ...base, optional: true }
  }

  const defaultValue: unknown = 'defaultValue' in field ? field.defaultValue : undefined

  if (isMissing(defaultValue, field)) {
    return isFilledByHook(field) ? { ...base, optional: true } : base
  }

  if (isStaticValue(defaultValue)) {
    return { ...base, default: defaultValue }
  }

  // A function, or a value that can't be written as code.
  return { ...base, optional: true }
}

export const parseFields = (
  fields: (Field | TabAsField)[],
  context: ParseContext,
  isSystemField?: (field: { admin?: object; name: string }) => boolean,
): Properties => {
  const properties: Properties = {}

  for (const field of fields) {
    if (field.type === 'ui') {
      continue
    }

    const nested = { ...context, isConditional: context.isConditional || hasCondition(field) }

    if (field.type === 'tabs') {
      for (const tab of field.tabs) {
        Object.assign(
          properties,
          parseFields([{ ...tab, type: 'tab' } as TabAsField], nested, isSystemField),
        )
      }
      continue
    }

    // Rows, collapsibles, and groups and tabs without a name only change the layout.
    if (!('name' in field && field.name)) {
      if ('fields' in field) {
        Object.assign(properties, parseFields(field.fields, nested, isSystemField))
      }
      continue
    }

    const isReadOnly = field.type === 'join' || ('virtual' in field && Boolean(field.virtual))

    if (
      context.operation === 'read'
        ? 'hidden' in field && field.hidden
        : isReadOnly || isSystemField?.(field as NamedField)
    ) {
      continue
    }

    properties[field.name] = parseField(field as NamedField, context)
  }

  return properties
}
