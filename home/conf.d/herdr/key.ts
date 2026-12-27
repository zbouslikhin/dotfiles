// key.ts KEY: what Rex's other keys that need no mode do, in herdr.
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import {
  call,
  focusedPane,
  folderOf,
  lockFile,
  openPopup,
  type Pane,
  passThrough,
  split,
  tabsOf,
} from '../../lib/herdr.ts';

async function moveTab(pane: Pane, step: 1 | -1): Promise<void> {
  const tabs = await tabsOf(pane.workspace_id);
  const index = tabs.findIndex(({ tab_id }) => tab_id === pane.tab_id);
  // herdr counts the places between the tabs, with this one still where it is.
  const place = step === 1 ? index + 2 : index - 1;
  if (place >= 0 && place <= tabs.length) await call('tab.move', { tab_id: pane.tab_id, insert_index: place });
}

const KEYS: Record<string, (pane: Pane) => Promise<void>> = {
  'alt+n': (pane) => split(pane, 'auto'),
  'alt+f': (pane) => openPopup('shell', folderOf(pane)),
  'alt+i': (pane) => moveTab(pane, -1),
  'alt+o': (pane) => moveTab(pane, 1),
};

const key = process.argv[2] ?? '';
if (key === 'ctrl+g') {
  if (existsSync(lockFile)) rmSync(lockFile);
  else writeFileSync(lockFile, '');
} else {
  const run = KEYS[key];
  if (run === undefined) throw new Error(`No such key: ${key}`);
  const pane = await focusedPane();
  if (!(await passThrough(pane.pane_id, key))) await run(pane);
}
