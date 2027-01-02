// Agent Deck, a Stream Deck plugin (private repo streamdeck-workflow): what each coding agent is doing, and
// the equalizer's presets. Stream Deck loads plugins only at start, so it is restarted when the copy changed.
import { existsSync, lstatSync } from 'node:fs';
import { cp, readdir, rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { $ } from 'bun';
import { cloneOrPull, info, warn } from '../../lib/setup.ts';

const PLUGIN = 'com.zaid.claude-agents.sdPlugin';

/** Whether two folders hold the same files. */
export async function isSame(one: string, other: string): Promise<boolean> {
  if (!existsSync(one) || !existsSync(other)) return false;
  const files = async (folder: string) =>
    (await readdir(folder, { recursive: true, withFileTypes: true }))
      .filter((entry) => entry.isFile())
      .map((entry) => join(entry.parentPath, entry.name).slice(folder.length))
      .sort();
  const names = await files(one);
  if (names.join('\n') !== (await files(other)).join('\n')) return false;
  for (const name of names) {
    const [a, b] = await Promise.all([one, other].map((folder) => Bun.file(join(folder, name)).bytes()));
    if (a === undefined || b === undefined || !Bun.deepEquals(a, b)) return false;
  }
  return true;
}

async function install(source: string, target: string): Promise<void> {
  if (await isSame(source, target)) return;
  const tasks = await $`tasklist.exe /FI ${'IMAGENAME eq StreamDeck.exe'} /NH`.nothrow().text();
  const wasRunning = tasks.includes('StreamDeck.exe');
  if (wasRunning) {
    await $`taskkill.exe /IM StreamDeck.exe /F`.quiet();
    await Bun.sleep(2000);
  }
  await rm(target, { recursive: true, force: true });
  await cp(source, target, { recursive: true });
  if (wasRunning) {
    // Start-Process detaches it; started directly it would hold this script open.
    const start = String.raw`Start-Process (Join-Path $env:ProgramFiles 'Elgato\StreamDeck\StreamDeck.exe')`;
    await $`powershell.exe -NoProfile -Command ${start}`;
  }
  info('Agent Deck installed in Stream Deck');
}

async function main(): Promise<void> {
  const streamDeck = join(process.env['APPDATA'] ?? '', 'Elgato', 'StreamDeck');
  if (!existsSync(streamDeck)) return info("Stream Deck isn't installed yet; its plugin is skipped.");
  const target = join(streamDeck, 'Plugins', PLUGIN);
  if (lstatSync(target, { throwIfNoEntry: false })?.isSymbolicLink()) {
    // A development link (scripts\dev-link.cmd): copying into it would overwrite the checkout.
    return warn(`${target} links to a development checkout; left as it is.`);
  }
  const repo = join(homedir(), '.local', 'share', 'streamdeck-workflow');
  if (!(await cloneOrPull('git@github.com:zbouslikhin/streamdeck-workflow.git', repo))) return;
  await $`npm.cmd ci --omit=dev --silent`.cwd(join(repo, PLUGIN));
  await install(join(repo, PLUGIN), target);
}

if (import.meta.main && process.platform === 'win32') await main();
