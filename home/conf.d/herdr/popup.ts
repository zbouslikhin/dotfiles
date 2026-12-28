// popup.ts shell|lazygit FOLDER: swaps the mode's popup for this one. herdr shows one popup at a time,
// and closing the mode's also ends mode.ts, so this runs on its own.
import { call, openPopup } from '../../lib/herdr.ts';

const [entrypoint = '', folder = ''] = process.argv.slice(2);
await call('popup.close').catch(() => undefined); // it may have closed itself already
await openPopup(entrypoint, folder);
