import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { $ } from 'bun';
import { cloneOrPull, info, isEnabled, warn } from '../../lib/setup.ts';

// The private zaid-mods repo, always at its latest main, never pinned.
const mods = `${homedir()}/.claude/zaid-mods`;

if (isEnabled(process.argv[2]) && (await cloneOrPull('git@github.com:zbouslikhin/zaid-mods.git', mods))) {
  if (Bun.which('claude') === null) {
    warn('Claude Code is not installed yet; run `mise install`, then `mise bootstrap` again.');
  } else if (existsSync(`${mods}/install.sh`)) {
    const install = await $`sh ${mods}/install.sh`.nothrow();
    if (install.exitCode === 0) info('Claude Code mods installed');
    else warn("couldn't install the Claude Code mods.");
  }
}
