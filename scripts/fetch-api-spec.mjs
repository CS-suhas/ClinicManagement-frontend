import { writeFile } from "node:fs/promises";

const SPEC_PATH = new URL("../api/openapi.json", import.meta.url);
const url = process.env.API_SPEC_URL || "http://localhost:5294/openapi/v1.json";

const response = await fetch(url).catch((error) => {
  throw new Error(
    `Could not reach ${url}. Start the backend in Development, or set API_SPEC_URL. (${error.message})`,
  );
});
if (!response.ok) throw new Error(`GET ${url} returned ${response.status}`);
await writeFile(
  SPEC_PATH,
  `${JSON.stringify(await response.json(), null, 2)}\n`,
);
console.log(`Saved spec from ${url}`);
