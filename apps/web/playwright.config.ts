import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  use: {
    baseURL: "http://localhost:5173",
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  webServer: [
    {
      command: "python -m uvicorn app.main:app --port 8000",
      cwd: "../api",
      url: "http://127.0.0.1:8000/ready",
    },
    {
      command: "npm run dev -- --strictPort",
      env: { VITE_API_BASE_URL: "http://localhost:8000" },
      url: "http://localhost:5173",
    },
  ],
});
