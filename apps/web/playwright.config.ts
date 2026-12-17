import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: "http://127.0.0.1:5173",
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  webServer: [
    {
      command: "python -m uvicorn app.main:app --port 8000",
      cwd: "../api",
      env: { CORS_ORIGINS: "http://127.0.0.1:5173" },
      url: "http://127.0.0.1:8000/ready",
    },
    {
      command: "npm run build && npm run preview -- --host 127.0.0.1 --port 5173 --strictPort",
      env: { VITE_API_BASE_URL: "http://127.0.0.1:8000" },
      url: "http://127.0.0.1:5173",
    },
  ],
});
