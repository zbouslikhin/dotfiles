// mode.ts pane|tab|resize|scroll|session: runs in the popup that the mode's key opens, reads the next
// keys and does what they do in Rex. The mode's key also leaves it, and so do Escape and Enter.
//
// herdr opens the popup itself, so no key typed after the mode's key is lost to the pane. The popup is
// one line because it also shows for a moment when the key turns out to be for Neovim or fzf.
import { spawn } from 'node:child_process';
import { basename } from 'node:path';
import {
  call,
  type Direction,
  focusedPane,
  folderOf,
  type Pane,
  passThrough,
  split,
  type Tab,
  tabsOf,
  type Workspace,
} from '../../lib/herdr.ts';
import { openDevTab } from './dev.ts';

type Node = { type: 'pane' } | { type: 'split'; direction: 'right' | 'down'; ratio: number; first: Node; second: Node };

const DIRECTIONS: Record<string, Direction> = { h: 'left', j: 'down', k: 'up', l: 'right' };
const ESCAPE = '\x1b';
const BACKSPACE = '\x7f';

// The colours of the badge are the old zellij bar's (Nord).
const BLUE = '#81A1C1';
const YELLOW = '#EBCB8B';
const MODES: Record<string, { key: string; color: string; hint: string }> = {
  pane: { key: 'ctrl+p', color: BLUE, hint: 'hjkl n:new r:right d:down x:close f:full w:float c:name g:git' },
  tab: { key: 'ctrl+t', color: YELLOW, hint: 'h l 1-9 n:new d:dev x:close r:name b:break out' },
  resize: { key: 'ctrl+n', color: BLUE, hint: 'hjkl =:balance' },
  scroll: { key: 'ctrl+s', color: BLUE, hint: 'j k d u s:search v:copy' },
  session: { key: 'ctrl+o', color: BLUE, hint: 'w:switch n:new r:rename' },
};

const name = process.argv[2] ?? '';
const mode = MODES[name];
if (mode === undefined) throw new Error(`No such mode: ${name}`);

function draw(title: string, text: string): void {
  const badge = `${Bun.color(mode?.color ?? '', 'ansi-16m')}\x1b[7;1m ${title} \x1b[0m`;
  process.stdout.write(`\x1b[?25l\x1b[2J\x1b[H${badge} ${text}`);
}

// Keys typed quickly arrive together, so they queue up here.
const queue: string[] = [];
let wake = (): void => {};
process.stdin.setRawMode(true);
process.stdin.setEncoding('utf8');
process.stdin.on('data', (data: string) => {
  // An arrow or Alt key is Escape and more characters: keep it as one key.
  queue.push(...(data.length > 1 && data.startsWith(ESCAPE) ? [data] : data));
  wake();
});
async function nextKey(): Promise<string> {
  while (queue.length === 0) await new Promise<void>((resolve) => (wake = resolve));
  return queue.shift() ?? '';
}

/** Asks for a line of text; undefined when Escape is pressed. */
async function ask(question: string, initial: string): Promise<string | undefined> {
  let text = initial;
  for (;;) {
    draw(question, `${text}█`);
    const key = await nextKey();
    if (key === ESCAPE) return undefined;
    if (key === '\r') return text.trim();
    if (key === BACKSPACE) text = [...text].slice(0, -1).join('');
    else if (key === '\x15')
      text = ''; // Ctrl+u
    else if (key >= ' ' && !key.startsWith(ESCAPE)) text += key;
  }
}

/** Opens a popup in place of this one. */
function swapPopup(entrypoint: string, pane: Pane): void {
  const args = [`${import.meta.dir}/popup.ts`, entrypoint, folderOf(pane)];
  spawn(process.execPath, args, { detached: true, stdio: 'ignore' }).unref();
}

/** Panes in a row or column share it equally. */
async function balance(pane: Pane): Promise<void> {
  const { layout } = await call<{ layout: { root: Node } }>('layout.export', { tab_id: pane.tab_id });
  const lanes = (node: Node, direction: string): number =>
    node.type === 'split' && node.direction === direction
      ? lanes(node.first, direction) + lanes(node.second, direction)
      : 1;
  const visit = async (node: Node, path: boolean[]): Promise<void> => {
    if (node.type === 'pane') return;
    const first = lanes(node.first, node.direction);
    const ratio = first / (first + lanes(node.second, node.direction));
    await call('layout.set_split_ratio', { tab_id: pane.tab_id, path, ratio });
    await visit(node.first, [...path, false]);
    await visit(node.second, [...path, true]);
  };
  await visit(layout.root, []);
}

// Kept here because herdr reports the old position for a moment after scrolling.
let scrolledTo: number | undefined;

async function scroll(pane: Pane, rows: number): Promise<void> {
  if (pane.scroll === undefined) return;
  const from = scrolledTo ?? pane.scroll.offset_from_bottom;
  scrolledTo = Math.min(Math.max(from + rows, 0), pane.scroll.max_offset_from_bottom);
  await call('pane.scroll', { pane_id: pane.pane_id, offset_from_bottom: scrolledTo });
}

async function workspaces(): Promise<Workspace[]> {
  return (await call<{ workspaces: Workspace[] }>('workspace.list')).workspaces;
}

/** Shows the chosen one first, so that it always fits. */
function drawChoice(title: string, labels: string[], chosen: number): void {
  const [first, ...others] = labels.map((_, offset) => labels[(chosen + offset) % labels.length] ?? '');
  draw(title, `\x1b[7m ${first} \x1b[0m  ${others.join('  ')}`.slice(0, 65));
}

// herdr shows a popup only on the tab it was opened on. So h and l in tab mode choose a tab, and
// leaving the mode or pressing another key goes to it.
let chosenTab: Tab | undefined;

async function chooseTab(workspace: string, step: 1 | -1): Promise<void> {
  const tabs = await tabsOf(workspace);
  const current = tabs.findIndex((tab) => (chosenTab ? tab.tab_id === chosenTab.tab_id : tab.focused));
  const next = (current + step + tabs.length) % tabs.length;
  chosenTab = tabs[next];
  drawChoice(
    'TAB',
    tabs.map(({ label }) => label),
    next,
  );
}

async function goToChosenTab(): Promise<void> {
  if (chosenTab !== undefined) await call('tab.focus', { tab_id: chosenTab.tab_id });
  chosenTab = undefined;
}

async function switchSession(): Promise<void> {
  const all = await workspaces();
  let index = all.findIndex(({ focused }) => focused);
  for (;;) {
    drawChoice(
      'SWITCH',
      all.map(({ label }) => label),
      index,
    );
    const key = await nextKey();
    if (key === ESCAPE) return;
    if (key === 'j' || key === '\x1b[B') index = (index + 1) % all.length;
    if (key === 'k' || key === '\x1b[A') index = (index - 1 + all.length) % all.length;
    if (key === '\r') {
      const chosen = all[index];
      if (chosen !== undefined) await call('workspace.focus', { workspace_id: chosen.workspace_id });
      return;
    }
  }
}

/** Runs the key; true to stay in the mode. */
async function press(key: string): Promise<boolean> {
  if (key !== 'h' && key !== 'l') await goToChosenTab();
  const pane = await focusedPane();
  const { pane_id, tab_id, workspace_id } = pane;
  const direction = DIRECTIONS[key];

  switch (name) {
    case 'pane':
      if (direction !== undefined) {
        await call('pane.focus_direction', { direction, pane_id });
        return true;
      }
      if (key === 'n') await split(pane, 'auto');
      else if (key === 'r') await split(pane, 'right');
      else if (key === 'd') await split(pane, 'down');
      else if (key === 'x') await call('pane.close', { pane_id });
      else if (key === 'f') await call('pane.zoom', { pane_id });
      else if (key === 'w') swapPopup('shell', pane);
      else if (key === 'g') swapPopup('lazygit', pane);
      else if (key === 'c') {
        const label = await ask('RENAME PANE', '');
        if (label !== undefined) await call('pane.rename', { pane_id, label: label === '' ? null : label });
      } else return true;
      return false;

    case 'tab':
      if (key === 'h' || key === 'l') {
        await chooseTab(workspace_id, key === 'h' ? -1 : 1);
        return true;
      }
      if (/^[1-9]$/.test(key)) {
        const tab = (await tabsOf(workspace_id))[Number(key) - 1];
        if (tab !== undefined) await call('tab.focus', { tab_id: tab.tab_id });
      } else if (key === 'n') await call('tab.create', { workspace_id, cwd: folderOf(pane), focus: true });
      else if (key === 'x') await call('tab.close', { tab_id });
      else if (key === 'b') await call('pane.move', { pane_id, destination: { type: 'new_tab' }, focus: true });
      else if (key === 'd') await openDevTab(pane);
      else if (key === 'r') {
        const current = (await tabsOf(workspace_id)).find((tab) => tab.tab_id === tab_id);
        const label = await ask('RENAME TAB', current?.label ?? '');
        if (label !== undefined && label !== '') await call('tab.rename', { tab_id, label });
      } else return true;
      return false;

    case 'resize':
      if (direction !== undefined) await call('pane.resize', { direction, pane_id });
      else if (key === '=') await balance(pane);
      return true;

    case 'scroll': {
      const half = Math.ceil((pane.scroll?.viewport_rows ?? 0) / 2);
      if (key === 'j') await scroll(pane, -1);
      else if (key === 'k') await scroll(pane, 1);
      else if (key === 'd') await scroll(pane, -half);
      else if (key === 'u') await scroll(pane, half);
      else if (key === 's' || key === 'v') {
        // A script can't start herdr's copy mode (Ctrl+a [), so these open the scrollback in Neovim.
        await call('pane.edit_scrollback', { pane_id });
        return false;
      }
      return true;
    }

    case 'session':
      if (key === 'w') await switchSession();
      else if (key === 'n') {
        const cwd = folderOf(pane);
        await call('workspace.create', { cwd, label: basename(cwd), focus: true });
      } else if (key === 'r') {
        const current = (await workspaces()).find((workspace) => workspace.workspace_id === workspace_id);
        const label = await ask('RENAME SESSION', current?.label ?? '');
        if (label !== undefined && label !== '') await call('workspace.rename', { workspace_id, label });
      } else return true;
      return false;
  }
  return false;
}

const { pane_id: startPane } = await focusedPane();
if (await passThrough(startPane, mode.key)) {
  if (queue.length > 0) await call('pane.send_text', { pane_id: startPane, text: queue.join('') });
  process.exit(0);
}
draw(name.toUpperCase(), mode.hint);
const enteredWith = String.fromCharCode((mode.key.at(-1)?.charCodeAt(0) ?? 0) % 32); // Ctrl+letter
for (;;) {
  const key = await nextKey();
  if (key === ESCAPE || key === '\r' || key === enteredWith) break;
  if (!(await press(key))) break;
}
await goToChosenTab();
process.exit(0);
