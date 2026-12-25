import { $ } from 'bun';
import { info, isEnabled, warn, windowsFolder } from '../../lib/setup.ts';

if (isEnabled(process.argv[2])) {
  const localAppData = await windowsFolder('LOCALAPPDATA');
  if (localAppData === undefined) {
    warn("couldn't find Windows' %LOCALAPPDATA%; browser extensions not copied.");
  } else {
    const target = `${localAppData}/chromium-extensions`;
    await $`mkdir -p ${target}`;
    await $`rsync -r --delete --chmod=ugo=rwX ${import.meta.dir}/extensions/ ${target}/`;
    info(`Browser extensions copied to ${target}`);
  }
}
