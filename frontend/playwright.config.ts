import { defineConfig } from '@playwright/test';

const origin = 'http://127.0.0.1:8766';

export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: origin,
    browserName: 'chromium',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined },
  },
  webServer: {
    command: 'uv run --locked uvicorn race_story.api:create_app --factory --host 127.0.0.1 --port 8766',
    cwd: '..',
    url: origin,
    timeout: 15_000,
  },
});
