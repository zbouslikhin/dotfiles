// WinGet has no Hack Nerd Font, so take it from the Nerd Fonts release, for this user only (no admin).
import { cp, mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { $ } from 'bun';
import { info } from '../../lib/setup.ts';

const URL = 'https://github.com/ryanoasis/nerd-fonts/releases/latest/download/Hack.zip';
const REGISTRY = String.raw`Software\Microsoft\Windows NT\CurrentVersion\Fonts`;
const { LOCALAPPDATA, WINDIR } = process.env;
if (LOCALAPPDATA === undefined || WINDIR === undefined) throw new Error('This script runs on Windows only.');

const userFonts = join(LOCALAPPDATA, 'Microsoft', 'Windows', 'Fonts');

/** Registered under any name: older releases call it "Hack Regular Nerd Font Complete". */
async function isInstalled(): Promise<boolean> {
  for (const hive of ['HKCU', 'HKLM']) {
    const fonts = await $`reg.exe query ${`${hive}\\${REGISTRY}`}`.quiet().nothrow().text();
    if (/^\s*Hack\b.*(Nerd|NF)/m.test(fonts)) return true;
  }
  return false;
}

if (!(await isInstalled())) {
  const temporary = await mkdtemp(join(tmpdir(), 'hack-font-'));
  try {
    const zip = join(temporary, 'Hack.zip');
    const response = await fetch(URL);
    if (!response.ok) throw new Error(`${URL}: ${response.status}`);
    await Bun.write(zip, response);
    await $`${join(WINDIR, 'System32', 'tar.exe')} -xf ${zip} -C ${temporary}`;
    await mkdir(userFonts, { recursive: true });
    for (const file of await readdir(temporary)) {
      if (!file.endsWith('.ttf')) continue;
      const font = join(userFonts, file);
      await cp(join(temporary, file), font);
      await $`reg.exe add ${`HKCU\\${REGISTRY}`} /v ${`${file.slice(0, -4)} (TrueType)`} /t REG_SZ /d ${font} /f`.quiet();
    }
    info('Hack Nerd Font installed');
  } finally {
    await rm(temporary, { recursive: true });
  }
}
