import { defineConfig } from "vitest/config";

// Kept separate so tests don't inherit root: "web" from vite.config.ts.
export default defineConfig({ test: { include: ["test/**/*.test.ts"] } });
