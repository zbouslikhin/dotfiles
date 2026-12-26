// On a new machine LazyVim's first start rewrites lazy-lock.json before it has read all its pins, and
// installs the rest at their latest version. Install once, then put the pinned versions back.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { $ } from 'bun';
import { info } from '../../lib/setup.ts';

if (!existsSync(`${homedir()}/.local/share/nvim/lazy`)) {
  info('Installing the Neovim plugins');
  const lock = Bun.file(`${import.meta.dir}/lazyvim/lazy-lock.json`);
  const pinned = await lock.text();
  await $`nvim --headless +qa`.quiet().nothrow();
  await Bun.write(lock, pinned);
  await $`nvim --headless ${'+Lazy! restore'} +qa`.quiet();
}
