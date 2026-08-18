// Writes public/version.txt with the build stamp: 0.1.YYYYMMDDHHmm (local time).
// Run automatically by the predev/prebuild npm hooks, so a shipped bundle
// carries the moment it was compiled as a fixed number.
import fs from 'node:fs';

const BASE = '0.1';

const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const stamp = [
  now.getFullYear(),
  pad(now.getMonth() + 1),
  pad(now.getDate()),
  pad(now.getHours()),
  pad(now.getMinutes()),
].join('');

const version = `${BASE}.${stamp}`;
const out = new URL('../public/version.txt', import.meta.url);
fs.writeFileSync(out, `${version}\n`);
console.log(`version ${version}`);
