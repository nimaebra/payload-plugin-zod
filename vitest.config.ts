import tsconfigPaths from 'vite-tsconfig-paths'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [tsconfigPaths({ ignoreConfigErrors: true })],
  test: {
    coverage: { include: ['src/**/*.ts'], exclude: ['src/types.ts', 'src/cli/v4.ts'] },
    environment: 'node',
    hookTimeout: 60_000,
    include: ['dev/**/*.spec.ts'],
    testTimeout: 60_000,
  },
})
