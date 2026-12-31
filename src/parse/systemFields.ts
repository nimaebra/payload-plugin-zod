import type { SanitizedCollectionConfig, SanitizedGlobalConfig } from 'payload'

const authFields = [
  '_verificationToken',
  'apiKeyIndex',
  'apiKeyLast4',
  'hash',
  'lockUntil',
  'loginAttempts',
  'resetPasswordExpiration',
  'resetPasswordRequestedAt',
  'resetPasswordToken',
  'salt',
  'sessions',
]

const uploadFields = [
  '_key',
  '_objectKey',
  '_stored',
  'filename',
  'filesize',
  'height',
  'mimeType',
  'original',
  'prefix',
  'sizes',
  'thumbnailURL',
  'url',
  'variants',
  'width',
]

/** Finds the fields that Payload adds and fills in itself, so a request shouldn't send them. */
export const createSystemFieldCheck = (
  entity: SanitizedCollectionConfig | SanitizedGlobalConfig,
): ((field: { admin?: object; name: string }) => boolean) => {
  const names = new Set(['createdAt', 'updatedAt'])

  if ('auth' in entity && entity.auth) {
    authFields.forEach((name) => names.add(name))
  }

  if ('trash' in entity && entity.trash) {
    names.add('deletedAt')
  }

  // Added in Payload 4.
  if ('authorship' in entity && entity.authorship) {
    names.add('createdBy').add('updatedBy')
  }

  const isUpload = 'upload' in entity && Boolean(entity.upload)

  return ({ name, admin }) =>
    names.has(name) ||
    // These names are common, so make sure it's Payload's field and not one from the project.
    (isUpload &&
      uploadFields.includes(name) &&
      Boolean(
        admin && (('hidden' in admin && admin.hidden) || ('disabled' in admin && admin.disabled)),
      ))
}
