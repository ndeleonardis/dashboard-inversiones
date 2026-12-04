import { defineConfig, mergeConfig } from 'vitest/config'
import viteConfig from './vite.config.ts'

// Cinco grupos de tests: los cuatro de la v1 y el de la lógica del flujo de n8n.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      passWithNoTests: true,
      projects: [
        {
          extends: true,
          test: { name: 'unidad', environment: 'node', include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'] },
        },
        {
          extends: true,
          test: {
            name: 'interfaz',
            environment: 'jsdom',
            include: ['src/**/*.test.tsx'],
            setupFiles: ['tests/interfaz/preparar.ts'],
            testTimeout: 15_000,
          },
        },
        {
          extends: true,
          // Cada archivo levanta su propia base PGlite con todas las migraciones.
          // En paralelo eso tarda, sobre todo el beforeAll que la crea.
          test: {
            name: 'base',
            environment: 'node',
            include: ['tests/base/**/*.test.ts'],
            testTimeout: 30_000,
            hookTimeout: 120_000,
          },
        },
        {
          extends: true,
          test: { name: 'repo', environment: 'node', include: ['tests/repo/**/*.test.ts'] },
        },
        {
          extends: true,
          test: { name: 'n8n', environment: 'node', include: ['tests/n8n/**/*.test.ts'] },
        },
      ],
    },
  }),
)
