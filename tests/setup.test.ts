import { expect, test } from 'bun:test';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { $ } from 'bun';
import { cloneOrPull, isEnabled } from '../home/lib/setup.ts';

test('a switch is only ever true or false', () => {
  expect(isEnabled('true')).toBe(true);
  expect(isEnabled('false')).toBe(false);
  expect(() => isEnabled('yes')).toThrow();
  expect(() => isEnabled(undefined)).toThrow();
});

test('cloneOrPull clones, then pulls, and says when it has no access', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dotfiles-test-'));
  try {
    const git = (...args: string[]) =>
      $`git -c user.name=test -c user.email=test@example.com -C ${root}/origin ${args}`.quiet();
    await $`git init -q ${root}/origin`;
    await git('commit', '--allow-empty', '-m', 'first');
    expect(await cloneOrPull(`${root}/origin`, `${root}/copy`)).toBe(true);
    await git('commit', '--allow-empty', '-m', 'second');
    expect(await cloneOrPull(`${root}/origin`, `${root}/copy`)).toBe(true);
    expect(await $`git -C ${root}/copy log -1 --format=%s`.text()).toBe('second\n');
    expect(await cloneOrPull(`${root}/missing`, `${root}/other`)).toBe(false);
  } finally {
    await rm(root, { recursive: true });
  }
});

test('every module folder holds a mise file', async () => {
  const modules = join(import.meta.dir, '../home/conf.d');
  for (const module of await readdir(modules)) {
    const files = await readdir(join(modules, module));
    expect(files.some((file) => /^mise(\.\w+)?\.toml$/.test(file))).toBe(true);
  }
});
