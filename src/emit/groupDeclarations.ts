import type { Declaration, Schema } from '../model.js'

const getReferences = (schema: Schema): string[] => {
  switch (schema.type) {
    case 'array':
      return getReferences(schema.item)
    case 'document':
      return getReferences(schema.id)
    case 'object':
      return Object.values(schema.properties).flatMap((property) => getReferences(property.schema))
    case 'reference':
      return [schema.name]
    case 'union':
      return schema.options.flatMap(getReferences)
    default:
      return []
  }
}

export type Group = {
  declarations: Declaration[]
  /** The declarations lead back to each other, or to themselves. */
  isCircular: boolean
}

/**
 * Sorts declarations so that each one comes after those it uses. Declarations that use each other
 * can't be sorted, so they end up in one group. (Tarjan's algorithm.)
 */
export const groupDeclarations = (declarations: Declaration[]): Group[] => {
  const byName = new Map(declarations.map((declaration) => [declaration.name, declaration]))
  const groups: Group[] = []
  const order = new Map<string, number>()
  const lowest = new Map<string, number>()
  const stack: string[] = []

  const visit = (declaration: Declaration): void => {
    const { name, partialOf, schema } = declaration
    const position = order.size

    order.set(name, position)
    lowest.set(name, position)
    stack.push(name)

    const references = partialOf ? [partialOf.name] : getReferences(schema)

    for (const reference of references) {
      if (!order.has(reference)) {
        visit(byName.get(reference)!)
        lowest.set(name, Math.min(lowest.get(name)!, lowest.get(reference)!))
      } else if (stack.includes(reference)) {
        lowest.set(name, Math.min(lowest.get(name)!, order.get(reference)!))
      }
    }

    if (lowest.get(name) === position) {
      const names = stack.splice(stack.indexOf(name))

      groups.push({
        declarations: names.map((member) => byName.get(member)!),
        isCircular: names.length > 1 || references.includes(name),
      })
    }
  }

  for (const declaration of declarations) {
    if (!order.has(declaration.name)) {
      visit(declaration)
    }
  }

  return groups
}
