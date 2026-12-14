import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/start-preview.ts',
  use: {
    baseURL: 'http://127.0.0.1:4179/msp-azure-blueprint/',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    {
      name: 'firefox',
      testMatch: [
        '**/starter-journey.spec.ts',
        '**/inventory.spec.ts',
        '**/implementation-plan.spec.ts',
      ],
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      testMatch: [
        '**/starter-journey.spec.ts',
        '**/inventory.spec.ts',
        '**/implementation-plan.spec.ts',
      ],
      use: { ...devices['Desktop Safari'] },
    },
  ],
});
