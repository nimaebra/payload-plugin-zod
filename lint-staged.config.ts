import type { Configuration } from 'lint-staged'

const config: Configuration = {
  '*': 'prettier --write --ignore-unknown',
  '{src,dev}/**/*.ts': 'eslint --fix',
}

export default config
