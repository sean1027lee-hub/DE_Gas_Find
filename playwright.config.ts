import { defineConfig, devices } from "@playwright/test";

const PORT = 3210;
const webkit = process.env.PWA_WEBKIT === "1";

export default defineConfig({
  testDir: "e2e",
  timeout: 30_000,
  retries: 0,
  grep: webkit ? /WebKit reopens|cooldown|installation is|locate →|German device|GPX/ : undefined,
  grepInvert: webkit ? undefined : /WebKit reopens/,
  use: {
    baseURL: `http://localhost:${PORT}`,
    ...devices["iPhone 13"],
    browserName: webkit ? "webkit" : "chromium",
    viewport: { width: 390, height: 844 },
    locale: "ko-KR",
    timezoneId: "Europe/Berlin",
    geolocation: { latitude: 49.8728, longitude: 8.6512 },
    permissions: ["geolocation"],
  },
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    reuseExistingServer: !process.env.CI,
    env: { TANKERKOENIG_MODE: "mock" },
  },
});
