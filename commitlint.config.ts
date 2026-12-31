import type { UserConfig } from '@commitlint/types'

const config: UserConfig = {
  extends: ['@commitlint/config-conventional'],
  rules: {
    // Links and long explanations are fine in the body.
    'body-max-line-length': [0],
    'footer-max-line-length': [0],
  },
}

export default config
