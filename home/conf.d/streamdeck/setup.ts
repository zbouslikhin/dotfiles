// Claude Agents, a Stream Deck plugin (private repo streamdeck-workflow): one key per Claude agent
// running in herdr. Stream Deck runs on Windows, so the plugin is copied there, not linked. Stream
// Deck loads plugins only at start, so it is restarted when the copy changed.
import { existsSync, lstatSync } from 'node:fs';
import { homedir } from 'node:os';
import { $ } from 'bun';
import { cloneOrPull, info, isEnabled, warn, windowsFolder } from '../../lib/setup.ts';

const PLUGIN = 'com.zaid.claude-agents.sdPlugin';
const SYSTEM32 = '/mnt/c/Windows/System32';

async function isStreamDeckRunning(): Promise<boolean> {
  const tasks = await $`${SYSTEM32}/tasklist.exe /FI ${'IMAGENAME eq StreamDeck.exe'} /NH`
    .cwd('/mnt/c')
    .nothrow()
    .text();
  return tasks.includes('StreamDeck.exe');
}

async function install(source: string, target: string): Promise<void> {
  const changes = await $`rsync -rLcn --delete --itemize-changes ${source}/ ${target}/`.quiet().nothrow();
  if (changes.exitCode === 0 && changes.stdout.length === 0) return;

  const wasRunning = await isStreamDeckRunning();
  if (wasRunning) {
    await $`${SYSTEM32}/taskkill.exe /IM StreamDeck.exe /F`.cwd('/mnt/c').quiet();
    await Bun.sleep(2000);
  }
  await $`mkdir -p ${target}`;
  await $`rsync -rL --delete --chmod=ugo=rwX ${source}/ ${target}/`;
  if (wasRunning) {
    // Start-Process detaches it; started directly it would hold this script open.
    const start = String.raw`Start-Process (Join-Path $env:ProgramFiles 'Elgato\StreamDeck\StreamDeck.exe')`;
    await $`${SYSTEM32}/WindowsPowerShell/v1.0/powershell.exe -NoProfile -Command ${start}`.cwd('/mnt/c');
  }
  info('Stream Deck plugin installed');
}

async function main(): Promise<void> {
  const appData = await windowsFolder('APPDATA');
  if (appData === undefined) return warn("couldn't find Windows' %APPDATA%; Stream Deck plugin not installed.");
  const streamDeck = `${appData}/Elgato/StreamDeck`;
  if (!existsSync(streamDeck)) return info("Stream Deck isn't installed on Windows; its plugin is skipped.");
  const target = `${streamDeck}/Plugins/${PLUGIN}`;
  if (lstatSync(target, { throwIfNoEntry: false })?.isSymbolicLink()) {
    // A development link (scripts\dev-link.cmd): copying into it would overwrite the checkout.
    return warn(`${target} links to a development checkout; left as it is.`);
  }
  const repo = `${homedir()}/.local/share/streamdeck-workflow`;
  if (!(await cloneOrPull('git@github.com:zbouslikhin/streamdeck-workflow.git', repo))) return;
  await $`npm ci --omit=dev --silent`.cwd(`${repo}/${PLUGIN}`);
  await install(`${repo}/${PLUGIN}`, target);
}

if (isEnabled(process.argv[2])) await main();
