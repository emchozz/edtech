import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '~~': fileURLToPath(new URL('./', import.meta.url)),
      '#shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
    // graphql ships both a CJS and an ESM build. Without deduping, the test file
    // and graphql-yoga can end up holding different copies, which fails with
    // "Cannot use GraphQLSchema from another module or realm".
    dedupe: ['graphql'],
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.spec.ts', 'tests/api/**/*.spec.ts'],
    globals: false,
    server: {
      deps: {
        inline: [/graphql/, /@graphql-tools/],
      },
    },
  },
})
