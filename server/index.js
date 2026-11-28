import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Load .env BEFORE creating the app (env vars must be ready when modules initialize).
// In production (Render), env vars are set in the dashboard — no .env file needed.
const __dirname = dirname(fileURLToPath(import.meta.url));
const envPath = join(__dirname, '..', '.env');
try {
  const lines = readFileSync(envPath, 'utf8').split('\n');
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx < 1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    const val = trimmed.slice(eqIdx + 1).trim();
    if (!(key in process.env)) process.env[key] = val;
  }
  console.log('[env] .env fayli yuklandi');
} catch {
  // .env not found — normal in production
}

// Dynamic import so env vars are set BEFORE app.js evaluates
const { createApp } = await import('./app.js');

const PORT = Number(process.env.PORT || 3000);
const { app } = createApp();

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Toshkent360 serveri ishga tushdi: http://localhost:${PORT}`);
});
