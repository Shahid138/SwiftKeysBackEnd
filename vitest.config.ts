import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Test-only values so config/env.ts loads without a real .env.
    env: {
      PORT: "4000",
      DATABASE_URL: "postgresql://test:test@localhost:5432/test",
      FIREBASE_PROJECT_ID: "test-project",
    },
  },
});
