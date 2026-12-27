// A new herdr tab for the current pane's folder: Neovim on the left, Claude and a shell on the right.
// The programs run in shells, so quitting one leaves its shell. Rex has the same one (rex/init.lua).
import { basename } from 'node:path';
import { call, currentPane } from '../../lib/herdr.ts';

type Pane = { pane: { pane_id: string } };
type Tab = { root_pane: { pane_id: string } };

const cwd = process.env['HERDR_ACTIVE_PANE_CWD'] ?? process.cwd();
const workspace = currentPane().split(':')[0] ?? '';

function split(pane: string, direction: 'right' | 'down', ratio: string): string {
  const where = ['--direction', direction, '--ratio', ratio, '--cwd', cwd, '--no-focus'];
  return call<Pane>('pane', 'split', pane, ...where).pane.pane_id;
}

const editor = call<Tab>('tab', 'create', '--workspace', workspace, '--cwd', cwd, '--label', basename(cwd), '--focus')
  .root_pane.pane_id;
const agent = split(editor, 'right', '0.6');
split(agent, 'down', '0.65');
call('pane', 'run', editor, 'nvim');
call('pane', 'run', agent, 'claude');
