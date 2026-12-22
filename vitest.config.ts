import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: { exclude: process.env.FIRESTORE_EMULATOR_HOST ? configDefaults.exclude : [...configDefaults.exclude, 'tests/firestore.rules.test.ts'] },
})
