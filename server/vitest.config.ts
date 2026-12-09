import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  test: { environment: "node", globals: true, include: ["test/**/*.{test,spec}.{ts,js}"] },
  resolve: { alias: { "@server": path.resolve(__dirname, "./src") } },
});
