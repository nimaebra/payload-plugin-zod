// @ts-expect-error It comes without types.
import payloadEsLintConfig from '@payloadcms/eslint-config'

export default [
  {
    ignores: [
      '**/.*',
      '**/dist/',
      '**/coverage/',
      '**/node_modules/',
      '*.config.ts',
      'scripts/**',
      '**/payload-types.ts',
      '**/payload-zod.ts',
    ],
  },
  ...payloadEsLintConfig,
  {
    rules: {
      'no-restricted-exports': 'off',
    },
  },
  {
    languageOptions: {
      parserOptions: {
        sourceType: 'module',
        ecmaVersion: 'latest',
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
]
