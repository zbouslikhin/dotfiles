// For the commands herdr's keys run (herdr/config.toml): calls herdr and returns its result.
const herdr = process.env['HERDR_BIN_PATH'] ?? 'herdr';

export function call<Result>(...args: string[]): Result {
  // spawnSync: a key press waits on this, and it is quicker than Bun's shell.
  const { exitCode, stdout, stderr } = Bun.spawnSync([herdr, ...args]);
  if (exitCode !== 0) throw new Error(`herdr ${args.join(' ')}: ${stderr.toString() || stdout.toString()}`);
  const text = stdout.toString().trim();
  return (text === '' ? undefined : JSON.parse(text).result) as Result;
}

/** The pane the key was pressed in, or the one this was started from. */
export function currentPane(): string {
  const pane = process.env['HERDR_ACTIVE_PANE_ID'] ?? process.env['HERDR_PANE_ID'];
  if (pane === undefined) throw new Error('Not inside herdr');
  return pane;
}
