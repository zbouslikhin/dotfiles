// For the commands herdr's keys run (conf.d/herdr): herdr's socket API, which is quicker than its CLI
// and can do more. `herdr api schema --json` lists the methods.
import { existsSync } from 'node:fs';

export type Direction = 'left' | 'down' | 'up' | 'right';
export type Layout = {
  zoomed: boolean;
  panes: { pane_id: string; focused: boolean; rect: { width: number; height: number } }[];
};
export type Pane = {
  pane_id: string;
  tab_id: string;
  workspace_id: string;
  foreground_cwd?: string;
  cwd?: string;
  scroll?: { offset_from_bottom: number; max_offset_from_bottom: number; viewport_rows: number };
};
export type Tab = { tab_id: string; label: string; focused: boolean };
export type Workspace = { workspace_id: string; label: string; focused: boolean };

const socketPath = process.env['HERDR_SOCKET_PATH'] ?? '';

/** Exists while Ctrl+g has our keys switched off. */
export const lockFile = `${socketPath}.locked`;

// While one of these is in front, our Ctrl and Alt keys go to it instead. Same list as Rex's.
const PROGRAMS = ['vim', 'git', 'fzf', 'zoxide', 'atuin'];

export async function call<Result>(method: string, params: object = {}): Promise<Result> {
  if (socketPath === '') throw new Error('Not inside herdr');
  // herdr looks for the request as soon as we connect, and if it isn't there yet, again only 100 ms
  // later. So it is ready beforehand; node:net is too slow for this.
  const request = Buffer.from(`${JSON.stringify({ id: method, method, params })}\n`);
  const reply = await new Promise<string>((resolve, reject) => {
    const chunks: Buffer[] = [];
    Bun.connect({
      unix: socketPath,
      socket: {
        open: (socket) => void socket.write(request),
        data(socket, chunk) {
          chunks.push(Buffer.from(chunk));
          if (chunk.at(-1) !== 10) return; // the reply is one line
          resolve(Buffer.concat(chunks).toString()); // first: end() calls close() at once
          socket.end();
        },
        close: () => reject(new Error(`herdr ${method}: no reply`)),
      },
    }).catch(reject);
  });
  const { result, error } = JSON.parse(reply) as { result?: Result; error?: { message: string } };
  if (error !== undefined) throw new Error(`herdr ${method}: ${error.message}`);
  return result as Result;
}

/** The pane that has the focus now. */
export async function focusedPane(): Promise<Pane> {
  return (await call<{ pane: Pane }>('pane.current')).pane;
}

export function folderOf(pane: Pane): string {
  return pane.foreground_cwd ?? pane.cwd ?? process.cwd();
}

/** Types the key into the pane if the program there should have it, and says whether it did. */
export async function passThrough(pane: string, key: string): Promise<boolean> {
  type Processes = { process_info: { foreground_processes: { name: string }[] } };
  const running = (await call<Processes>('pane.process_info', { pane_id: pane })).process_info.foreground_processes;
  const taken = running.some(({ name }) => PROGRAMS.some((program) => name.includes(program)));
  if (!taken && !existsSync(lockFile)) return false;
  await call('pane.send_keys', { pane_id: pane, keys: [key] });
  return true;
}

export async function tabsOf(workspace: string): Promise<Tab[]> {
  return (await call<{ tabs: Tab[] }>('tab.list', { workspace_id: workspace })).tabs;
}

/** Focuses the tab before or after the current one, going round at the ends. */
export async function focusNextTab(workspace: string, step: 1 | -1): Promise<void> {
  const tabs = await tabsOf(workspace);
  const current = tabs.findIndex(({ focused }) => focused);
  const next = tabs[(current + step + tabs.length) % tabs.length];
  if (next !== undefined && tabs.length > 1) await call('tab.focus', { tab_id: next.tab_id });
}

/** A new pane in the same folder: to the right, below, or whichever side has more room. */
export async function split(pane: Pane, direction: 'right' | 'down' | 'auto'): Promise<void> {
  let side = direction;
  if (side === 'auto') {
    const { layout } = await call<{ layout: Layout }>('pane.layout', { pane_id: pane.pane_id });
    const rect = layout.panes.find(({ pane_id }) => pane_id === pane.pane_id)?.rect;
    // A character is about twice as tall as it is wide.
    side = rect !== undefined && rect.width < rect.height * 2 ? 'down' : 'right';
  }
  await call('pane.split', { target_pane_id: pane.pane_id, direction: side, cwd: folderOf(pane), focus: true });
}

/** Opens one of herdr-plugin.toml's popups. */
export async function openPopup(entrypoint: string, cwd: string): Promise<void> {
  await call('plugin.pane.open', { plugin_id: 'dotfiles.keys', entrypoint, placement: 'popup', cwd, focus: true });
}
