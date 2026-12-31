import type {
  Block,
  Field,
  SanitizedCollectionConfig,
  SanitizedConfig,
  SanitizedGlobalConfig,
} from 'payload'

import type { Declaration, Properties, Schema } from '../model.js'
import type { ZodPluginConfig } from '../types.js'
import type { Operation, ParseContext } from './parseFields.js'

import { getEntityName, toPascalCase } from './names.js'
import { parseFields } from './parseFields.js'
import { createSystemFieldCheck } from './systemFields.js'

const payloadMaxTextLength = 40000

type Entity = SanitizedCollectionConfig | SanitizedGlobalConfig

const findIDField = (fields: Field[]): Field | undefined => {
  for (const field of fields) {
    if ('name' in field && field.name) {
      if (field.name === 'id' && (field.type === 'number' || field.type === 'text')) {
        return field
      }
      continue
    }

    const nested =
      field.type === 'tabs'
        ? field.tabs.flatMap((tab) => ('name' in tab && tab.name ? [] : tab.fields))
        : 'fields' in field
          ? field.fields
          : []
    const idField = findIDField(nested)

    if (idField) {
      return idField
    }
  }
}

/** Turns the config into named schemas, in the order they should be written. */
export const parseConfig = (
  config: SanitizedConfig,
  { collections, globals }: Pick<ZodPluginConfig, 'collections' | 'globals'> = {},
): Declaration[] => {
  const includedCollections = config.collections.filter(({ slug }) =>
    collections ? collections.includes(slug) : !slug.startsWith('payload-'),
  )
  const includedGlobals = config.globals.filter(({ slug }) => !globals || globals.includes(slug))
  const usedNames = new Set<string>()

  const claimName = (base: string, suffix: string): string => {
    let name = `${base}${suffix}`

    for (let count = 2; usedNames.has(name); count++) {
      name = `${base}${count}${suffix}`
    }

    usedNames.add(name)

    return name
  }

  const collectionNames = new Map<string, { create: string; read: string; update: string }>(
    includedCollections.map((collection) => {
      const base = getEntityName(collection)

      return [
        collection.slug,
        {
          create: claimName(base, 'CreateSchema'),
          read: claimName(base, 'Schema'),
          update: claimName(base, 'UpdateSchema'),
        },
      ]
    }),
  )
  const globalNames = new Map<string, { read: string; update: string }>(
    includedGlobals.map((global) => {
      const base = getEntityName(global)

      return [
        global.slug,
        { read: claimName(base, 'Schema'), update: claimName(base, 'UpdateSchema') },
      ]
    }),
  )

  const defaultID: Schema = { type: config.db.defaultIDType === 'number' ? 'number' : 'string' }
  const idSchemas = new Map(
    config.collections.map(({ slug, fields }): [string, Schema] => {
      const idField = findIDField(fields)

      return [slug, idField ? { type: idField.type === 'number' ? 'number' : 'string' } : defaultID]
    }),
  )

  const blockNames = { create: new Map<Block, string>(), read: new Map<Block, string>() }
  const blockDeclarations: Declaration[] = []

  const createContext = (operation: Operation): ParseContext => ({
    declareBlock: (block, blockOperation) => {
      const isShared = config.blocks?.some((shared) => shared === block)

      if (!isShared && !block.interfaceName) {
        return undefined
      }

      const names = blockNames[blockOperation]
      const existing = names.get(block)

      if (existing) {
        return existing
      }

      const base = toPascalCase(block.interfaceName || `${toPascalCase(block.slug)}Block`)
      const name = claimName(base, blockOperation === 'read' ? 'Schema' : 'InputSchema')

      // Saved first, because a block can contain itself.
      names.set(block, name)

      const properties: Properties = {
        ...parseFields(block.fields, createContext(blockOperation)),
        blockType: { schema: { type: 'literal', value: block.slug } },
      }

      blockDeclarations.push({ name, schema: { type: 'object', properties } })

      return name
    },
    // Payload sets this limit when the config doesn't. Repeating it on every field is just noise.
    defaultMaxTextLength:
      config.defaultMaxTextLength === payloadMaxTextLength
        ? undefined
        : config.defaultMaxTextLength,
    getBlock: (slug) => config.blocks?.find((block) => block.slug === slug),
    getID: (collection) => idSchemas.get(collection) ?? defaultID,
    getReadName: (collection) => collectionNames.get(collection)?.read,
    operation,
  })

  const parseEntity = (entity: Entity, operation: Operation): Properties => {
    const properties = parseFields(
      entity.fields,
      createContext(operation),
      operation === 'read' ? undefined : createSystemFieldCheck(entity),
    )

    if (operation === 'read') {
      const { id: _, ...rest } = properties

      for (const name of ['createdAt', 'updatedAt']) {
        if ('timestamps' in entity && entity.timestamps !== false && rest[name]) {
          rest[name] = { schema: rest[name].schema }
        }
      }

      return {
        id: { schema: idSchemas.get(entity.slug) ?? defaultID },
        ...rest,
        // Only set on the signed-in user.
        ...('auth' in entity &&
          entity.auth && {
            collection: { optional: true, schema: { type: 'literal', value: entity.slug } },
          }),
      }
    }

    // Payload sets the ID, unless the collection has its own ID field. It can't change later.
    if (operation === 'update') {
      delete properties.id
    }

    if ('auth' in entity && entity.auth && !entity.auth.disableLocalStrategy) {
      properties.password = {
        ...(operation === 'update' && { optional: true }),
        schema: { type: 'string', min: 3 },
      }
    }

    return properties
  }

  const declarations: Declaration[] = []

  for (const collection of includedCollections) {
    const names = collectionNames.get(collection.slug)!
    const create = parseEntity(collection, 'create')
    const update = parseEntity(collection, 'update')
    const omit = Object.keys(create).filter((key) => !(key in update))
    const partial = Object.fromEntries(
      Object.entries(create)
        .filter(([key]) => key in update)
        .map(([key, property]) => [key, { ...property, optional: true }]),
    )
    const isPartial = JSON.stringify(sortKeys(partial)) === JSON.stringify(sortKeys(update))

    declarations.push(
      { name: names.create, schema: { type: 'object', properties: create } },
      {
        name: names.update,
        ...(isPartial && { partialOf: { name: names.create, omit } }),
        schema: { type: 'object', properties: update },
      },
      { name: names.read, schema: { type: 'object', properties: parseEntity(collection, 'read') } },
    )
  }

  for (const global of includedGlobals) {
    const names = globalNames.get(global.slug)!

    declarations.push(
      { name: names.update, schema: { type: 'object', properties: parseEntity(global, 'update') } },
      { name: names.read, schema: { type: 'object', properties: parseEntity(global, 'read') } },
    )
  }

  return [...blockDeclarations, ...declarations]
}

/** Makes two schemas comparable, whatever order their keys were added in. */
const sortKeys = (value: unknown): unknown => {
  if (Array.isArray(value)) {
    return value.map(sortKeys)
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => (a < b ? -1 : 1))
        .map(([key, child]) => [key, sortKeys(child)]),
    )
  }

  return value
}
