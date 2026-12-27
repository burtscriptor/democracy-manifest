import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  use: { baseURL: 'http://127.0.0.1:4800', viewport: { width: 390, height: 844 }, permissions: ['clipboard-read', 'clipboard-write'] },
  webServer: [
    { command: 'node e2e/stand-ins.ts', url: 'http://127.0.0.1:4801/health' },
    {
      command: 'node server/index.ts',
      url: 'http://127.0.0.1:4800/api/divisions',
      env: {
        PORT: '4800',
        ROSTER_REFRESH: 'off',
        ADDRESSR_URL: 'http://127.0.0.1:4801',
        ANTHROPIC_BASE_URL: 'http://127.0.0.1:4801',
        ANTHROPIC_API_KEY: 'stand-in',
      },
    },
  ],
})
