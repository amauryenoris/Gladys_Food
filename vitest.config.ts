import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

if (existsSync('.env.local')) process.loadEnvFile('.env.local')

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('.', import.meta.url)) } },
  test: { fileParallelism: false, testTimeout: 60_000, hookTimeout: 120_000 },
})
