// navigate.ts left|down|up|right [--leave]
// Ctrl+h/j/k/l in herdr: to the next pane, and past the left or right edge to the next tab. A
// full-screen program gets the key instead; Neovim comes back with --leave at the edge of its splits.
import { call, currentPane } from '../../lib/herdr.ts';

const KEYS = { left: 'ctrl+h', down: 'ctrl+j', up: 'ctrl+k', right: 'ctrl+l' } as const;
type Direction = keyof typeof KEYS;

const PROGRAMS = ['vim', 'git', 'fzf', 'zoxide', 'atuin'];

type Processes = { process_info: { foreground_processes: { name: string }[] } };
type Edges = { edges: Record<Direction, boolean> };
type Tabs = { tabs: { tab_id: string; focused: boolean }[] };

function takesKeys(pane: string): boolean {
  const running = call<Processes>('pane', 'process-info', '--pane', pane).process_info.foreground_processes;
  return running.some(({ name }) => PROGRAMS.some((program) => name.includes(program)));
}

function focusNextTab(pane: string, step: 1 | -1): void {
  const workspace = pane.split(':')[0] ?? '';
  const { tabs } = call<Tabs>('tab', 'list', '--workspace', workspace);
  const current = tabs.findIndex(({ focused }) => focused);
  const next = tabs[(current + step + tabs.length) % tabs.length];
  if (next !== undefined && tabs.length > 1) call('tab', 'focus', next.tab_id);
}

const direction = process.argv[2] as Direction;
if (!(direction in KEYS)) throw new Error('Expected left, down, up or right');
const pane = currentPane();

if (process.argv[3] !== '--leave' && takesKeys(pane)) {
  call('pane', 'send-keys', pane, KEYS[direction]);
} else if (!call<Edges>('pane', 'edges', '--pane', pane).edges[direction]) {
  call('pane', 'focus', '--direction', direction, '--pane', pane);
} else if (direction === 'left' || direction === 'right') {
  focusNextTab(pane, direction === 'left' ? -1 : 1);
}
