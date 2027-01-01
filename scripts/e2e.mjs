// Builds the app, starts it on a test database, runs the end-to-end tests and stops it.
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';

try { process.loadEnvFile('.env.local'); } catch {} // the variables may already be set
const uri = process.env.TEST_MONGODB_URI || process.env.MONGODB_URI;
if (!uri) {
  console.error('Set MONGODB_URI in .env.local, or TEST_MONGODB_URI.');
  process.exit(1);
}

const base = 'http://localhost:3100';
const env = {
  ...process.env, MONGODB_URI: uri, MONGODB_DB: 'municipality_test', NEXTAUTH_URL: base,
  NEXTAUTH_SECRET: randomBytes(32).toString('hex'), TEST_BASE_URL: base, TEST_MONGODB_URI: uri,
};
const next = 'node_modules/next/dist/bin/next';
const run = (args) => spawnSync(process.execPath, args, { stdio: 'inherit', env }).status;

// Only the test database is ever erased
await mongoose.connect(uri, { dbName: 'municipality_test' });
await mongoose.connection.dropDatabase();
await mongoose.disconnect();

if (run([next, 'build'])) process.exit(1);
if (await fetch(base).then(() => true, () => false)) {
  console.error('Port 3100 is already in use. Stop that program and try again.');
  process.exit(1);
}
const server = spawn(process.execPath, [next, 'start', '-p', '3100'], { stdio: 'inherit', env });
let status = 1;
try {
  let up = false;
  for (let i = 0; i < 60 && !up && server.exitCode === null; i++) {
    up = await fetch(`${base}/api/auth/csrf`).then((r) => r.ok, () => false);
    if (!up) await new Promise((done) => setTimeout(done, 500));
  }
  if (up) status = run(['--test', 'tests/integration.test.mjs']);
  else console.error('The server did not start.');
} finally {
  server.kill();
}
process.exit(status);
