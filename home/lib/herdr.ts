// For the commands herdr's keys run (conf.d/herdr). `cli` for what herdr's CLI can do, and `call`, its
// socket API, for the rest: `call` is quick too, but one in three waits 100 ms, which shows when moving.
// `herdr api schema --json` lists the methods.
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

// While one of these is in front, our Ctrl and Alt keys go to it instead. Whole names, because Claude's
// helpers share its pane and can be called, say, github-mcp-server.
const PROGRAMS = /^(lazygit|fzf|zoxide|atuin)$/;
const VIM = /^(n?vim|vi|vimdiff)$/;

// Except these, which work in Neovim too.
const OVER_VIM = new Set(['ctrl+t', 'ctrl+p']);

export async function cli<Result>(...args: string[]): Promise<Result> {
  const herdr = Bun.spawn([process.env['HERDR_BIN_PATH'] ?? 'herdr', ...args], { stdout: 'pipe', stderr: 'pipe' });
  const [out, error, code] = await Promise.all([
    new Response(herdr.stdout).text(),
    new Response(herdr.stderr).text(),
    herdr.exited,
  ]);
  if (code !== 0) throw new Error(`herdr ${args.join(' ')}: ${error || out}`);
  return (out.trim() === '' ? undefined : JSON.parse(out).result) as Result;
}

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
  return (await cli<{ pane: Pane }>('pane', 'current')).pane;
}

export function folderOf(pane: Pane): string {
  return pane.foreground_cwd ?? pane.cwd ?? process.cwd();
}

type Processes = {
  process_info: { foreground_process_group_id: number; foreground_processes: { pid: number; name: string }[] };
};

/** Types the key into the focused pane if the program there should have it, and says whether it did. */
export async function passThrough(key: string): Promise<boolean> {
  // Without a pane they mean the focused one.
  const [{ pane_id }, { process_info }] = await Promise.all([focusedPane(), cli<Processes>('pane', 'process-info')]);
  const taken = process_info.foreground_processes.some(
    ({ pid, name }) =>
      PROGRAMS.test(name) ||
      (VIM.test(name) && !OVER_VIM.has(key)) ||
      // git only when it was started from the shell: Claude also runs it.
      (name === 'git' && pid === process_info.foreground_process_group_id),
  );
  if (!taken && !existsSync(lockFile)) return false;
  await cli('pane', 'send-keys', pane_id, key);
  return true;
}

export async function tabsOf(workspace: string): Promise<Tab[]> {
  return (await cli<{ tabs: Tab[] }>('tab', 'list', '--workspace', workspace)).tabs;
}

/** Focuses the tab before or after the current one, going round at the ends. */
export async function focusNextTab(workspace: string, step: 1 | -1): Promise<void> {
  const tabs = await tabsOf(workspace);
  const current = tabs.findIndex(({ focused }) => focused);
  const next = tabs[(current + step + tabs.length) % tabs.length];
  if (next !== undefined && tabs.length > 1) await cli('tab', 'focus', next.tab_id);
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
