// Fetches the mpv DLLs for the full video viewer's mpv engine (docs/MPV.md) into src-tauri/lib:
//   libmpv-2.dll        mpv's LGPL build (mpv-dev-lgpl-x86_64 from zhongfly/mpv-winbuild, FFmpeg built as LGPL)
//   libmpv-wrapper.dll  the small LGPL library tauri-plugin-libmpv talks to
// The download is done by tauri-plugin-libmpv-api's own `setup-lib` tool (dev dependency); this script skips it when the
// DLLs are already there, writes MPV-BUILD.txt (which builds were fetched, for the licence notice) and decides how
// loudly to fail.
//
//   node scripts/mpv-setup.mjs            fetch if missing; a failure only warns (used before `tauri dev`)
//   node scripts/mpv-setup.mjs --strict   fetch if missing; a failure stops (used before `tauri build` and by release.js)
//   npm run mpv:setup                     (= --force) fetch the latest builds again
//
// Windows only: other systems use their own libmpv and the app turns the mpv engine off there.
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const libDir = path.join(rootDir, 'src-tauri', 'lib');
const NEEDED = ['libmpv-2.dll', 'libmpv-wrapper.dll'];
const args = process.argv.slice(2);
const strict = args.includes('--strict');
const force = args.includes('--force');

function fail(message) {
  if (strict || force) {
    console.error(`\n❌ mpv setup: ${message}`);
    process.exit(1);
  }
  console.warn(`\n⚠ mpv setup: ${message}\n  The app still runs; the mpv engine stays off until the DLLs are there (npm run mpv:setup).`);
  process.exit(0);
}

if (process.platform !== 'win32') {
  console.log('mpv setup: skipped (Windows only).');
  process.exit(0);
}

const missing = () => NEEDED.filter((name) => !fs.existsSync(path.join(libDir, name)));
if (!force && missing().length === 0) {
  console.log('mpv setup: DLLs already in src-tauri/lib.');
  process.exit(0);
}

const cli = path.join(rootDir, 'node_modules', 'tauri-plugin-libmpv-api', 'dist-js', 'cli.cjs');
if (!fs.existsSync(cli)) fail('tauri-plugin-libmpv-api is not installed. Run npm install first.');

if (force) for (const name of NEEDED) fs.rmSync(path.join(libDir, name), { force: true });

console.log('mpv setup: downloading libmpv (LGPL build) and libmpv-wrapper, about 30 MB...');
const run = spawnSync(process.execPath, [cli, 'setup-lib'], { cwd: rootDir, encoding: 'utf8' });
process.stdout.write(run.stdout || '');
process.stderr.write(run.stderr || '');
if (run.status !== 0) fail(`download failed (exit ${run.status}).`);
const still = missing();
if (still.length) fail(`still missing after download: ${still.join(', ')}`);

// The tool prints "Found version: <archive>" for each download; keep those names with the licence notice
const found = [...(run.stdout || '').matchAll(/Found version:\s*(\S+)/g)].map((m) => m[1]);
const lgpl = found.find((f) => f.startsWith('mpv-dev-'));
if (lgpl && !lgpl.includes('-lgpl-')) fail(`expected an LGPL mpv build but got ${lgpl}. Not shipping it.`);
fs.writeFileSync(
  path.join(libDir, 'MPV-BUILD.txt'),
  [
    `Fetched ${new Date().toISOString()} by scripts/mpv-setup.mjs`,
    ...found.map((f) => `- ${f}`),
    '',
    'libmpv: https://github.com/zhongfly/mpv-winbuild/releases (mpv-dev-lgpl-*, mpv + FFmpeg built as LGPL)',
    'libmpv-wrapper: https://github.com/nini22P/libmpv-wrapper/releases',
    'Licences and source links: THIRD-PARTY-NOTICES.md',
    ''
  ].join('\n')
);
console.log('mpv setup: done.');
