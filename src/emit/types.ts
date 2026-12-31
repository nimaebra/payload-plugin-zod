import type { Declaration, Property, Schema } from '../model.js'

import { indent, quote, toKey } from './code.js'

/** What a schema accepts, or what it returns. They differ where a default is filled in. */
export type Side = 'input' | 'output'

type TypeEmitterArgs = {
  /** The constant that holds custom code. */
  getCustomName: (schema: Extract<Schema, { type: 'custom' }>) => string
  /** The interface of a declaration, if it has one. */
  getInterface: (name: string, side: Side) => string | undefined
}

/** Whether what goes in can differ from what comes out. */
export const hasSides = (schema: Schema): boolean => {
  switch (schema.type) {
    case 'array':
      return hasSides(schema.item)
    case 'custom':
      return true
    case 'document':
      return hasSides(schema.id)
    case 'object':
      return Object.values(schema.properties).some(
        (property) => property.default !== undefined || hasSides(property.schema),
      )
    case 'union':
      return schema.options.some(hasSides)
    default:
      return false
  }
}

export const createTypeEmitter = ({ getCustomName, getInterface }: TypeEmitterArgs) => {
  const emitMember = (name: string, property: Property, side: Side): string => {
    const isOptional = property.optional || (property.default !== undefined && side === 'input')
    const type = emitType(property.schema, side)

    return `  ${toKey(name)}${isOptional ? '?' : ''}: ${indent(type)}${property.nullable ? ' | null' : ''}${isOptional ? ' | undefined' : ''}`
  }

  const emitMembers = ({ properties }: Extract<Schema, { type: 'object' }>, side: Side): string =>
    `{\n${Object.entries(properties)
      .map(([name, property]) => emitMember(name, property, side))
      .join('\n')}\n}`

  const emitType = (schema: Schema, side: Side): string => {
    switch (schema.type) {
      case 'array':
        return `(${emitType(schema.item, side)})[]`
      case 'boolean':
      case 'number':
      case 'string':
      case 'unknown':
        return schema.type
      case 'custom':
        return `z.${side}<typeof ${getCustomName(schema)}>`
      case 'document':
        return `{ [key: string]: unknown; id: ${emitType(schema.id, side)} }`
      case 'enum':
        return schema.values.map(quote).join(' | ')
      case 'json':
        return schema.hasOwnType ? 'any' : 'z.core.util.JSONType'
      case 'literal':
        return quote(schema.value)
      case 'object':
        return emitMembers(schema, side)
      case 'point':
        return '[number, number]'
      case 'reference':
        return getInterface(schema.name, side) ?? `z.${side}<typeof ${schema.name}>`
      case 'richText':
        return `z.${side}<typeof richText>`
      case 'union':
        return schema.options.map((option) => emitType(option, side)).join(' | ')
    }
  }

  return {
    emitInterface: (name: string, { schema }: Declaration, side: Side): string =>
      `interface ${name} ${emitMembers(schema, side)}`,
    emitType,
  }
}
