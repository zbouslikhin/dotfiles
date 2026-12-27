// A new herdr tab for the pane's folder: Neovim on the left, Claude and a shell on the right.
// The programs run in shells, so quitting one leaves its shell. Rex has the same one (rex/init.lua).
import { basename } from 'node:path';
import { call, folderOf, type Pane } from '../../lib/herdr.ts';

export async function openDevTab(from: Pane): Promise<void> {
  const cwd = folderOf(from);
  const split = async (pane: string, direction: 'right' | 'down', ratio: number): Promise<string> =>
    (await call<{ pane: Pane }>('pane.split', { target_pane_id: pane, direction, ratio, cwd })).pane.pane_id;
  const run = (pane: string, command: string): Promise<void> =>
    call('pane.send_input', { pane_id: pane, text: command, keys: ['enter'] });

  const tab = { workspace_id: from.workspace_id, cwd, label: basename(cwd), focus: true };
  const editor = (await call<{ root_pane: Pane }>('tab.create', tab)).root_pane.pane_id;
  const agent = await split(editor, 'right', 0.6);
  await split(agent, 'down', 0.65);
  await run(editor, 'nvim');
  await run(agent, 'claude');
}
