import { createApp } from "../server/_core/app";

// Vercel serverless entry: all /api/* requests are rewritten here (see vercel.json).
const app = createApp();

export default app;
