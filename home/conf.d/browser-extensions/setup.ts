// Asks Helium to install extensions at its next start. It keeps a new one off until you approve it, once
// per profile. Brave gets no setup, but on Windows it reads the same registry keys and lists them, turned off.
import { createHash, createPublicKey, generateKeyPairSync } from 'node:crypto';
import { existsSync } from 'node:fs';
import { copyFile, cp, mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { $ } from 'bun';
import { info, warn } from '../../lib/setup.ts';

const EXTENSIONS = [{ name: 'Bitwarden', id: 'nngceckbapebfimnlniiiahkandclblb' }];

// Helium can't download from the web store's own address, only through its proxy.
const HELIUM_PROXY = 'https://services.helium.imput.net/ext';

/** Whether any profile in a browser's data folder has the extension. */
export async function isInstalled(dataFolder: string, id: string): Promise<boolean> {
  if (!existsSync(dataFolder)) return false;
  const profiles = await readdir(dataFolder);
  return profiles.some((profile) => existsSync(join(dataFolder, profile, 'Extensions', id)));
}

/**
 * Adds or updates the file that makes Helium install an extension; false when there was nothing to do. The
 * file has to stay: without it Helium removes the extension. One you installed by hand is left alone, or
 * it would be turned off.
 */
export async function request(dataFolder: string, id: string, entry: Record<string, string>): Promise<boolean> {
  const folder = join(dataFolder, 'External Extensions');
  const file = join(folder, `${id}.json`);
  const text = `${JSON.stringify(entry)}\n`;
  if (existsSync(file) ? (await Bun.file(file).text()) === text : await isInstalled(dataFolder, id)) return false;
  await mkdir(folder, { recursive: true });
  await Bun.write(file, text);
  return true;
}

/** The id browsers derive from an extension's signing key: its public half, hashed, in the letters a to p. */
export function extensionId(privateKey: string): string {
  const der = createPublicKey(privateKey).export({ type: 'spki', format: 'der' });
  const hash = createHash('sha256').update(der).digest('hex').slice(0, 32);
  return [...hash].map((digit) => String.fromCharCode(97 + Number.parseInt(digit, 16))).join('');
}

/**
 * Our own extension, which Helium packs itself. The signing key is made here and stays on this machine; it
 * sets the id, and so which saved options the extension finds. Helium takes a change only when the
 * manifest's version goes up.
 */
export async function pack(source: string, store: string, helium: string) {
  const { version }: { version: string } = await Bun.file(join(source, 'manifest.json')).json();
  await mkdir(store, { recursive: true });
  const keyFile = join(store, 'key.pem');
  if (!existsSync(keyFile)) {
    const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
    await writeFile(keyFile, privateKey.export({ type: 'pkcs8', format: 'pem' }), { mode: 0o600 });
  }
  const crx = join(store, `${version}.crx`);
  const packed = { id: extensionId(await Bun.file(keyFile).text()), version, crx };
  if (existsSync(crx)) return packed;

  const temporary = await mkdtemp(join(tmpdir(), 'pack-extension-'));
  try {
    const copy = join(temporary, 'packed');
    await cp(source, copy, { recursive: true });
    const flags = [`--user-data-dir=${join(temporary, 'profile')}`, '--no-message-box', '--use-mock-keychain'];
    const task = [`--pack-extension=${copy}`, `--pack-extension-key=${keyFile}`];
    await Bun.spawn([helium, ...flags, ...task], { stdout: 'ignore', stderr: 'ignore', timeout: 30_000 }).exited;
    if (!existsSync(`${copy}.crx`)) throw new Error(`Helium could not pack ${source}.`);
    await copyFile(`${copy}.crx`, crx);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
  return packed;
}

/** Sets the values of a registry key; false when they were already there. */
async function setRegistry(key: string, values: Record<string, string>): Promise<boolean> {
  let isChanged = false;
  for (const [name, value] of Object.entries(values)) {
    const current = await $`reg.exe query ${key} /v ${name}`.quiet().nothrow();
    if (current.exitCode === 0 && current.stdout.toString().trimEnd().endsWith(`    ${value}`)) continue;
    await $`reg.exe add ${key} /v ${name} /t REG_SZ /d ${value} /f`.quiet();
    isChanged = true;
  }
  return isChanged;
}

/** Where Helium is, by platform. */
function findHelium(): { program: string; data: string } | undefined {
  if (process.platform === 'darwin') {
    const program = '/Applications/Helium.app/Contents/MacOS/Helium';
    const data = join(homedir(), 'Library', 'Application Support', 'net.imput.helium');
    return existsSync(program) ? { program, data } : undefined;
  }
  const { LOCALAPPDATA = '', ProgramFiles = '' } = process.env;
  const program = [LOCALAPPDATA, ProgramFiles]
    .map((folder) => join(folder, 'imput', 'Helium', 'Application', 'chrome.exe'))
    .find((file) => existsSync(file));
  return program === undefined ? undefined : { program, data: join(LOCALAPPDATA, 'imput', 'Helium', 'User Data') };
}

async function main(): Promise<void> {
  const helium = findHelium();
  if (helium === undefined) return warn('Helium is not installed; its extensions are skipped.');
  const { program, data } = helium;
  const isWindows = process.platform === 'win32';
  const registryKey = (id: string) => `HKCU\\Software\\Google\\Chrome\\Extensions\\${id}`;

  for (const { name, id } of EXTENSIONS) {
    if (isWindows && (await isInstalled(data, id))) continue;
    const isNew = isWindows
      ? await setRegistry(registryKey(id), { update_url: HELIUM_PROXY })
      : await request(data, id, { external_update_url: HELIUM_PROXY });
    if (isNew) info(`${name}: restart Helium, then approve it there`);
  }

  const source = join(import.meta.dir, '..', 'chromium', 'extensions', 'tabs-to-obsidian');
  const { id, version, crx } = await pack(source, join(homedir(), '.local', 'share', 'tabs-to-obsidian'), program);
  const isNew = isWindows
    ? await setRegistry(registryKey(id), { path: crx, version })
    : await request(data, id, { external_crx: crx, external_version: version });
  if (isNew) info('Tabs to Obsidian: restart Helium; approve it there the first time');
}

if (import.meta.main) await main();
