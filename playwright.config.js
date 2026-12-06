// @ts-check
import { defineConfig, devices } from '@playwright/test';

/* All browsers start at 1920x1080. Set after the device preset, which
   brings its own viewport. */
const viewport = { width: 1920, height: 1080 };

/* Optional remote Playwright server (`npx playwright run-server` on another
   machine), e.g. PW_REMOTE_SERVER=ws://192.168.1.26:3000/. Its version must
   match ours up to the minor number. The tests still run here and server.js
   still serves 127.0.0.1 here: exposeNetwork sends the remote browser's
   requests for loopback addresses back through this machine. */
const remoteServer = process.env.PW_REMOTE_SERVER;

/* Workers: 5 for a local run, 40 for a remote run, whose browsers run on the
   other machine. PW_REMOTE_WORKERS sets the remote number; --workers on the
   command line wins over both. */
const localWorkers = 5;
const remoteWorkers = Number(process.env.PW_REMOTE_WORKERS) || 40;

/* The screenshot specs. A remote run leaves them out: the remote browsers
   render differently and there are no -remote baselines. PW_LAYOUT_ONLY runs
   only them (playwright/run-tests.mjs runs them locally after a remote run). */
const layoutSpecs = '**/*-layout.spec.ts';

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// import dotenv from 'dotenv';
// import path from 'path';
// dotenv.config({ path: path.resolve(__dirname, '.env') });

/**
 * @see https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './playwright',
  ...(remoteServer && { testIgnore: layoutSpecs }),
  ...(process.env.PW_LAYOUT_ONLY && { testMatch: layoutSpecs }),
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : remoteServer ? remoteWorkers : localWorkers,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: 'html',
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('')`. */
    baseURL: 'http://127.0.0.1:8080',

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',

    connectOptions: remoteServer
      ? { wsEndpoint: remoteServer, exposeNetwork: '<loopback>' }
      : undefined,
  },

  /* All three browsers run. Use --project=<name> to run one. */
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], viewport },
    },

    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'], viewport },
    },

    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'], viewport },
    },

    /* Test against mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  /* Serve site/ (including /workspace/) before starting the tests */
  webServer: {
    command: 'node server.js',
    url: 'http://127.0.0.1:8080/workspace/',
    reuseExistingServer: !process.env.CI,
  },
});

