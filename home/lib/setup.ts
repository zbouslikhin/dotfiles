// Shared by the modules' setup scripts. They need only Bun: no npm packages.
import { $ } from 'bun';

/** Each script gets its on/off switch from [vars] as its first argument. */
export function isEnabled(argument: string | undefined): boolean {
  if (argument === 'true') return true;
  if (argument === 'false') return false;
  throw new Error(`Expected "true" or "false", got ${JSON.stringify(argument)}`);
}

export function info(message: string): void {
  console.log(`==> ${message}`);
}

/** For what a new machine may not have yet: say so and carry on. */
export function warn(message: string): void {
  console.warn(`warning: ${message}`);
}

/** A Windows folder from its environment variable, as a WSL path; undefined if Windows can't say. */
export async function windowsFolder(variable: 'APPDATA' | 'LOCALAPPDATA'): Promise<string | undefined> {
  const cmd = '/mnt/c/Windows/System32/cmd.exe';
  const result = await $`${cmd} /c echo %${variable}%`.cwd('/mnt/c').quiet().nothrow();
  const path = result.stdout.toString().trim();
  if (result.exitCode !== 0 || path === '' || path.startsWith('%')) return undefined;
  return (await $`wslpath -u ${path}`.text()).trim();
}

/** Clones a private repo, or pulls its latest default branch. False when there is no copy to use. */
export async function cloneOrPull(url: string, directory: string): Promise<boolean> {
  const env = { ...process.env, GIT_SSH_COMMAND: 'ssh -o BatchMode=yes' };
  const isClone = (await $`git -C ${directory} rev-parse --git-dir`.quiet().nothrow()).exitCode === 0;
  if (isClone) {
    const pull = await $`git -C ${directory} pull --ff-only --quiet`.env(env).nothrow();
    if (pull.exitCode !== 0) warn(`couldn't pull the latest ${directory}; kept the version there.`);
    return true;
  }
  const clone = await $`git clone --quiet ${url} ${directory}`.env(env).nothrow();
  if (clone.exitCode !== 0) warn(`skipped ${url}: no access to it, or ${directory} is in the way.`);
  return clone.exitCode === 0;
}
