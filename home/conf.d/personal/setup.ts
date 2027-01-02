// Apps WinGet can't install, or can't tell are installed: say which are missing. Then Equalizer APO's config.
import { existsSync } from 'node:fs';
import { copyFile } from 'node:fs/promises';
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

/** A copy: the sound service can't follow a link into the user's folder. False when it's already this one. */
export async function applyConfig(source: string, folder: string): Promise<boolean> {
  const target = join(folder, 'config.txt');
  const read = async (path: string) => (await Bun.file(path).text()).replaceAll('\r\n', '\n');
  if (existsSync(target)) {
    if ((await read(target)) === (await read(source))) return false;
    await copyFile(target, join(folder, 'config.before-dotfiles.txt'));
  }
  await copyFile(source, target);
  return true;
}

if (import.meta.main && process.platform === 'win32') {
  for (const app of missing(await installedApps())) warn(`${app.name} is not installed; get it from ${app.from}`);
  const folder = join(process.env['ProgramFiles'] ?? 'C:\\Program Files', 'EqualizerAPO', 'config');
  if (existsSync(folder) && (await applyConfig(join(import.meta.dir, 'equalizer-apo.txt'), folder))) {
    info('Equalizer APO config applied; the previous one is config.before-dotfiles.txt next to it');
  }
}
