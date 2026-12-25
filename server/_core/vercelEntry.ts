import { createApp } from "./app";

// Bundled by esbuild during the Vercel build into api/index.js (see vercel.json).
// All /api/* requests are rewritten to that function.
export default createApp();
