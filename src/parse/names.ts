import type { SanitizedCollectionConfig, SanitizedGlobalConfig } from 'payload'

import { formatNames } from 'payload'

export const toPascalCase = (value: string): string => {
  const name = value
    .split(/[^\p{L}\p{N}]+/u)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('')

  return /^\p{N}/u.test(name) ? `_${name}` : name
}

/** The same name that Payload gives the entity in `payload-types.ts`. */
export const getEntityName = (entity: SanitizedCollectionConfig | SanitizedGlobalConfig): string =>
  toPascalCase(entity.typescript?.interface || formatNames(entity.slug).singular)
