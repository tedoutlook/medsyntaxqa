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

/* Workers for a remote run. The browsers run on the other machine, so we can
   start more than the local default (half of this machine's cores).
   PW_REMOTE_WORKERS sets the number; --workers on the command line wins. */
const remoteWorkers = Number(process.env.PW_REMOTE_WORKERS) || 32;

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
  /* Run tests in files in parallel */
  fullyParallel: true,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only */
  retries: process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI ? 1 : remoteServer ? remoteWorkers : undefined,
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

  /* Remote browsers run on another OS and render differently, so their
     screenshot baselines get their own '-remote' names and an
     --update-snapshots run never overwrites the local (-darwin) ones. */
  ...(remoteServer && {
    snapshotPathTemplate:
      '{snapshotDir}/{testFileDir}/{testFileName}-snapshots/{arg}{-projectName}-remote{ext}',
  }),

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

