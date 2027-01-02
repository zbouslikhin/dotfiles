import { expect, test } from 'bun:test';
import { generateKeyPairSync } from 'node:crypto';
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { $ } from 'bun';
import { extensionId, isInstalled, request } from '../home/conf.d/browser-extensions/setup.ts';
import { findVaults, hasPlugin, install } from '../home/conf.d/obsidian/setup.ts';
import { applyConfig, missing } from '../home/conf.d/personal/setup.ts';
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

test('an extension is requested once, and never over one that is installed', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dotfiles-test-'));
  try {
    const entry = { external_update_url: 'https://example.com/crx' };
    expect(await request(`${root}/new`, 'abc', entry)).toBe(true);
    expect(await Bun.file(`${root}/new/External Extensions/abc.json`).json()).toEqual(entry);
    expect(await request(`${root}/new`, 'abc', entry)).toBe(false);

    expect(await request(`${root}/new`, 'abc', { external_update_url: 'https://example.com/2' })).toBe(true);

    await mkdir(`${root}/used/Profile 1/Extensions/abc`, { recursive: true });
    expect(await isInstalled(`${root}/used`, 'abc')).toBe(true);
    expect(await request(`${root}/used`, 'abc', entry)).toBe(false);
    expect(await readdir(`${root}/used`)).toEqual(['Profile 1']);
  } finally {
    await rm(root, { recursive: true });
  }
});

test('an extension id is 32 letters from a to p, and depends only on the key', () => {
  const key = () =>
    generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const mine = key();
  expect(extensionId(mine)).toMatch(/^[a-p]{32}$/);
  expect(extensionId(mine)).toBe(extensionId(mine));
  expect(extensionId(key())).not.toBe(extensionId(mine));
});

test('every module folder holds a mise file', async () => {
  const modules = join(import.meta.dir, '../home/conf.d');
  for (const module of await readdir(modules)) {
    const files = await readdir(join(modules, module));
    expect(files.some((file) => /^mise(\.\w+)?\.toml$/.test(file))).toBe(true);
  }
});

test('the Obsidian plugin goes into the vaults that exist, next to the plugins already on', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dotfiles-test-'));
  try {
    const [used, fresh] = [join(root, 'used'), join(root, 'fresh')];
    await Bun.write(join(used, '.obsidian', 'community-plugins.json'), '["dataview"]');
    await mkdir(fresh);
    const registry = join(root, 'obsidian.json');
    expect(await findVaults(registry)).toEqual([]);
    const vaults = { a: { path: used }, b: { path: fresh }, c: { path: join(root, 'gone') } };
    await Bun.write(registry, JSON.stringify({ vaults }));
    expect(await findVaults(registry)).toEqual([used, fresh]);

    const enabled = (vault: string) => Bun.file(join(vault, '.obsidian', 'community-plugins.json')).json();
    for (const vault of [used, fresh]) {
      expect(hasPlugin(vault)).toBe(false);
      await install(vault, new Map([['manifest.json', new TextEncoder().encode('{}')]]));
      expect(hasPlugin(vault)).toBe(true);
    }
    expect(await enabled(used)).toEqual(['dataview', 'obsidian-local-rest-api']);
    expect(await enabled(fresh)).toEqual(['obsidian-local-rest-api']);
  } finally {
    await rm(root, { recursive: true });
  }
});

test('only the apps Windows does not list are missing', () => {
  const names = (installed: string[]) => missing(installed).map((app) => app.name);
  expect(names([])).toEqual(['Equalizer APO', 'NVIDIA app', 'Razer Synapse', 'Sonnox Soften']);
  expect(names(['NVIDIA GeForce Experience 3.28.0.417', 'Razer Synapse', 'Sonnox Soften 1.00.0.6004'])).toEqual([
    'Equalizer APO',
  ]);
});

test('the equalizer config replaces another one once, and keeps it', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dotfiles-test-'));
  try {
    await mkdir(`${root}/config`);
    await Bun.write(`${root}/ours.txt`, 'Preamp: -8 dB\n');
    await Bun.write(`${root}/config/config.txt`, 'Preamp: 0 dB\r\n');
    expect(await applyConfig(`${root}/ours.txt`, `${root}/config`)).toBe(true);
    expect(await applyConfig(`${root}/ours.txt`, `${root}/config`)).toBe(false);
    expect(await Bun.file(`${root}/config/config.txt`).text()).toBe('Preamp: -8 dB\n');
    expect(await Bun.file(`${root}/config/config.before-dotfiles.txt`).text()).toBe('Preamp: 0 dB\r\n');
    await Bun.write(`${root}/config/config.txt`, 'Preamp: -8 dB\r\n');
    expect(await applyConfig(`${root}/ours.txt`, `${root}/config`)).toBe(false);
  } finally {
    await rm(root, { recursive: true });
  }
});
