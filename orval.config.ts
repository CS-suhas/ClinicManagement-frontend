import { defineConfig } from "orval";
import normalizeSpec from "./scripts/normalize-spec.mjs";

export default defineConfig({
  clinic: {
    input: {
      target: "./api/openapi.json",
      override: { transformer: normalizeSpec },
    },
    output: {
      mode: "tags-split",
      target: "./src/lib/api/gen",
      schemas: "./src/lib/api/model",
      client: "react-query",
      httpClient: "fetch",
      clean: true,
      mock: {
        indexMockFiles: true,
        generators: [{ type: "msw", delay: false }],
      },
      override: {
        mutator: { path: "./src/lib/api/fetcher.ts", name: "apiFetch" },
        fetch: { includeHttpResponseReturnType: false },
        query: { signal: true },
      },
    },
  },
});
