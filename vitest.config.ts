import { defineConfig } from 'vitest/config'

// The dosing plan is wall-clock based, so the tests pin a time zone: daylight-saving
// changes in Europe/Prague are part of what they verify.
const TZ = 'Europe/Prague'
process.env.TZ = TZ

export default defineConfig({
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
    env: { TZ },
  },
})
