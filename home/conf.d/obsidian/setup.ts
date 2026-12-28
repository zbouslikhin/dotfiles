// Adds the Local REST API plugin, which is also an MCP server, to every vault Obsidian knows on this
// machine. Obsidian has no command for it. Updates are left to Obsidian.
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { info, warn } from '../../lib/setup.ts';

const PLUGIN = 'obsidian-local-rest-api';
const RELEASE = `https://github.com/coddingtonbear/${PLUGIN}/releases/latest/download`;
// The manifest goes last: it marks the install as complete.
const FILES = ['main.js', 'styles.css', 'manifest.json'];

/** The folders of the vaults in Obsidian's own list, without those that are gone. */
export async function findVaults(registry: string): Promise<string[]> {
  if (!existsSync(registry)) return [];
  const { vaults = {} }: { vaults?: Record<string, { path: string }> } = await Bun.file(registry).json();
  return Object.values(vaults)
    .map(({ path }) => path)
    .filter((path) => existsSync(path));
}

/** A vault that has the plugin is left alone, so turning it off there lasts. */
export function hasPlugin(vault: string): boolean {
  return existsSync(join(vault, '.obsidian', 'plugins', PLUGIN, 'manifest.json'));
}

/** Writes the plugin's files, by name, into a vault and turns it on, next to the plugins already on. */
export async function install(vault: string, files: Map<string, Uint8Array>): Promise<void> {
  const settings = join(vault, '.obsidian');
  const list = join(settings, 'community-plugins.json');
  const enabled: string[] = existsSync(list) ? await Bun.file(list).json() : [];
  await mkdir(join(settings, 'plugins', PLUGIN), { recursive: true });
  if (!enabled.includes(PLUGIN)) await Bun.write(list, JSON.stringify([...enabled, PLUGIN], null, 2));
  for (const [name, content] of files) await Bun.write(join(settings, 'plugins', PLUGIN, name), content);
}

async function download(): Promise<Map<string, Uint8Array>> {
  const files = new Map<string, Uint8Array>();
  for (const name of FILES) {
    const response = await fetch(`${RELEASE}/${name}`);
    if (!response.ok) throw new Error(`${RELEASE}/${name}: ${response.status}`);
    files.set(name, await response.bytes());
  }
  return files;
}

/** Where Obsidian keeps its list of vaults, by platform. */
function registryFile(): string {
  const folder = {
    darwin: join(homedir(), 'Library', 'Application Support'),
    win32: process.env['APPDATA'] ?? '',
  }[process.platform as string];
  return join(folder ?? join(homedir(), '.config'), 'obsidian', 'obsidian.json');
}

async function main(): Promise<void> {
  const vaults = await findVaults(registryFile());
  if (vaults.length === 0) return warn('Obsidian has no vault yet; open one, then run `mise run setup:obsidian`.');
  const missing = vaults.filter((vault) => !hasPlugin(vault));
  if (missing.length === 0) return;
  const files = await download();
  for (const vault of missing) {
    await install(vault, files);
    info(`Local REST API added to ${basename(vault)}: restart Obsidian, and trust the vault's plugins if it asks`);
  }
}

if (import.meta.main) await main();
