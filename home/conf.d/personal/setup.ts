// Apps WinGet can't install, or can't tell are installed: say which are missing. Then Equalizer APO's presets.
import { existsSync } from 'node:fs';
import { copyFile, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { $ } from 'bun';
import { info, warn } from '../../lib/setup.ts';

const byHand = [
  { name: 'Equalizer APO', installed: /^Equalizer APO/, from: 'https://sourceforge.net/projects/equalizerapo/' },
  // NVIDIA replaced GeForce Experience with the NVIDIA app; either will do.
  {
    name: 'NVIDIA app',
    installed: /GeForce Experience|^NVIDIA app/i,
    from: 'https://www.nvidia.com/en-us/software/nvidia-app/',
  },
  { name: 'Razer Synapse', installed: /^Razer Synapse/, from: 'https://www.razer.com/synapse-4' },
  // Comes with the Scarlett: the download and its licence are in the Focusrite account.
  { name: 'Sonnox Soften', installed: /^Sonnox Soften/, from: 'https://customer.focusritegroup.com/' },
];

/** The preset a new machine starts with. */
const FIRST = 'Deep bass.txt';

export function missing(installed: string[]): typeof byHand {
  return byHand.filter((app) => !installed.some((name) => app.installed.test(name)));
}

/** Names as Windows' "Installed apps" shows them. */
async function installedApps(): Promise<string[]> {
  const uninstall = String.raw`Microsoft\Windows\CurrentVersion\Uninstall`;
  const names: string[] = [];
  for (const key of [
    `HKLM\\SOFTWARE\\${uninstall}`,
    `HKLM\\SOFTWARE\\WOW6432Node\\${uninstall}`,
    `HKCU\\SOFTWARE\\${uninstall}`,
  ]) {
    const found = await $`reg.exe query ${key} /s /v DisplayName`.quiet().nothrow().text();
    for (const match of found.matchAll(/^\s+DisplayName\s+REG_SZ\s+(.+?)\s*$/gm)) names.push(match[1] ?? '');
  }
  return names;
}

/**
 * Copies our presets next to Equalizer APO's config.txt, which includes the one in use: the Stream Deck switches
 * that line. Copies, as the sound service can't follow a link into the user's folder. A config.txt that already
 * includes a preset keeps it; another one is replaced, and the first one replaced is kept. False if nothing changed.
 */
export async function applyPresets(source: string, folder: string): Promise<boolean> {
  const presets = join(folder, 'presets');
  const config = join(folder, 'config.txt');
  const read = async (path: string) => (existsSync(path) ? await Bun.file(path).text() : undefined);
  let isChanged = false;
  await mkdir(presets, { recursive: true });
  for (const file of await readdir(source)) {
    const ours = await Bun.file(join(source, file)).text();
    if ((await read(join(presets, file))) === ours) continue;
    await Bun.write(join(presets, file), ours);
    isChanged = true;
  }

  const current = await read(config);
  const chosen = /^[ \t]*Include:[ \t]*presets\\(.+?)[ \t]*$/m.exec(current ?? '')?.[1];
  if (chosen !== undefined && existsSync(join(presets, chosen))) return isChanged;
  const backup = join(folder, 'config.before-dotfiles.txt');
  if (current !== undefined && !existsSync(backup)) await copyFile(config, backup);
  await Bun.write(
    config,
    `# The preset in use. From the dotfiles; the Stream Deck changes it.\nInclude: presets\\${FIRST}\n`,
  );
  return true;
}

if (import.meta.main && process.platform === 'win32') {
  for (const app of missing(await installedApps())) warn(`${app.name} is not installed; get it from ${app.from}`);
  const folder = join(process.env['ProgramFiles'] ?? 'C:\\Program Files', 'EqualizerAPO', 'config');
  if (existsSync(folder) && (await applyPresets(join(import.meta.dir, 'presets'), folder))) {
    info('Equalizer APO presets applied');
  }
}
