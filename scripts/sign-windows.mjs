// Authenticode-signs one Windows file. `tauri build` calls it for the app exe, the uninstaller and the installer
// (tauri.conf.json > bundle > windows > signCommand), so the portable exe and the setup exe are both signed.
// Signing is what turns SmartScreen's "Unknown publisher" into your name. See docs/CODE-SIGNING.md.
//
//   node scripts/sign-windows.mjs <file>        sign one file (what tauri build runs)
//   node scripts/sign-windows.mjs --status      say which signing setup is found, sign nothing
//
// Settings come from environment variables or, if none are set, from
// %USERPROFILE%\.tauri\cg-artist-file-browser-signing.json (outside the repo; never commit it). One of:
//   { "thumbprint": "<SHA-1 of a cert in your Windows store>" }       Certum SimplySign, a USB token, an installed .pfx
//   { "pfx": "C:\\path\\cert.pfx", "pfxPassword": "..." }              a .pfx file (password may also be in WIN_SIGN_PFX_PASSWORD)
//   { "artifactSigning": { "endpoint": "https://eus.codesigning.azure.net", "account": "<name>", "profile": "<name>" } }
//                                                                       Azure Artifact Signing, via trusted-signing-cli
// Optional: "timestampUrl" (default http://timestamp.digicert.com, Certum users can use http://time.certum.pl).
// Env names: WIN_SIGN_CERT_THUMBPRINT, WIN_SIGN_PFX, WIN_SIGN_PFX_PASSWORD, WIN_SIGN_TIMESTAMP_URL,
//            ARTIFACT_SIGNING_ENDPOINT, ARTIFACT_SIGNING_ACCOUNT, ARTIFACT_SIGNING_PROFILE (+ AZURE_* for the CLI).
//
// No setup found: the file is left unsigned and the build goes on (exit 0), as before.
// A setup found but signing fails: exit 1, so a half-signed release is never built.
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';

const DESCRIPTION = 'CG Artist File Browser';
const CONFIG_FILE = path.join(os.homedir(), '.tauri', 'cg-artist-file-browser-signing.json');

export function loadSigningConfig() {
  const env = process.env;
  if (env.WIN_SIGN_CERT_THUMBPRINT || env.WIN_SIGN_PFX || env.ARTIFACT_SIGNING_ACCOUNT) {
    return {
      source: 'environment variables',
      thumbprint: env.WIN_SIGN_CERT_THUMBPRINT,
      pfx: env.WIN_SIGN_PFX,
      pfxPassword: env.WIN_SIGN_PFX_PASSWORD,
      timestampUrl: env.WIN_SIGN_TIMESTAMP_URL,
      artifactSigning: env.ARTIFACT_SIGNING_ACCOUNT
        ? { endpoint: env.ARTIFACT_SIGNING_ENDPOINT, account: env.ARTIFACT_SIGNING_ACCOUNT, profile: env.ARTIFACT_SIGNING_PROFILE }
        : undefined,
    };
  }
  if (fs.existsSync(CONFIG_FILE)) {
    const cfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    return { source: CONFIG_FILE, ...cfg, pfxPassword: cfg.pfxPassword || env.WIN_SIGN_PFX_PASSWORD };
  }
  return null;
}

export function describe(cfg) {
  if (!cfg) return 'none';
  if (cfg.artifactSigning) return `Azure Artifact Signing (${cfg.artifactSigning.account}/${cfg.artifactSigning.profile})`;
  if (cfg.thumbprint) return `certificate ${cfg.thumbprint} from the Windows store`;
  if (cfg.pfx) return `.pfx file ${cfg.pfx}`;
  return 'incomplete';
}

// signtool.exe from PATH or the newest Windows SDK
function findSigntool() {
  const where = spawnSync('where', ['signtool.exe'], { encoding: 'utf8', shell: false });
  if (where.status === 0 && where.stdout.trim()) return where.stdout.trim().split(/\r?\n/)[0];
  const roots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles].filter(Boolean);
  for (const root of roots) {
    const bin = path.join(root, 'Windows Kits', '10', 'bin');
    if (!fs.existsSync(bin)) continue;
    const versions = fs.readdirSync(bin).filter(d => /^10\./.test(d)).sort().reverse();
    for (const v of versions) {
      const p = path.join(bin, v, 'x64', 'signtool.exe');
      if (fs.existsSync(p)) return p;
    }
  }
  return null;
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { stdio: 'inherit' });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${path.basename(cmd)} exited with ${r.status}`);
}

export function signFile(file, cfg) {
  const ts = cfg.timestampUrl || 'http://timestamp.digicert.com';
  if (cfg.artifactSigning) {
    const a = cfg.artifactSigning;
    if (!a.endpoint || !a.account || !a.profile) throw new Error('artifactSigning needs endpoint, account and profile');
    run('trusted-signing-cli', ['-e', a.endpoint, '-a', a.account, '-c', a.profile, '-d', DESCRIPTION, file]);
    return;
  }
  const signtool = findSigntool();
  if (!signtool) throw new Error('signtool.exe not found. Install the Windows SDK "Signing Tools" (it comes with Visual Studio Build Tools).');
  const args = ['sign', '/fd', 'sha256', '/tr', ts, '/td', 'sha256', '/d', DESCRIPTION];
  if (cfg.thumbprint) args.push('/sha1', cfg.thumbprint.replace(/\s/g, ''));
  else if (cfg.pfx) {
    args.push('/f', cfg.pfx);
    if (cfg.pfxPassword) args.push('/p', cfg.pfxPassword);
  } else throw new Error(`${cfg.source} has no thumbprint, pfx or artifactSigning`);
  args.push(file);
  run(signtool, args);
  run(signtool, ['verify', '/pa', '/q', file]);
}

const isMain = !!process.argv[1] && path.resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase();
if (isMain) {
  const arg = process.argv[2];
  let cfg;
  try {
    cfg = loadSigningConfig();
  } catch (e) {
    console.error(`❌ Could not read the signing settings: ${e.message}`);
    process.exit(1);
  }
  if (arg === '--status' || !arg) {
    console.log(`Code signing: ${describe(cfg)}${cfg ? ` (from ${cfg.source})` : ' set up. Files stay unsigned (SmartScreen shows "Unknown publisher"). See docs/CODE-SIGNING.md.'}`);
    process.exit(0);
  }
  if (!cfg) {
    console.log(`Code signing: not set up, ${path.basename(arg)} left unsigned. See docs/CODE-SIGNING.md.`);
    process.exit(0);
  }
  try {
    signFile(arg, cfg);
    console.log(`✓ Signed ${path.basename(arg)} with ${describe(cfg)}`);
  } catch (e) {
    console.error(`❌ Signing ${path.basename(arg)} failed: ${e.message}`);
    process.exit(1);
  }
}
