// navigate.ts left|down|up|right KEY|--leave
// Ctrl or Alt+h/j/k/l in herdr: to the next pane, and past the left or right edge to the next tab. A
// full-screen program gets KEY instead; Neovim comes back with --leave at the edge of its splits.
import { cli, type Direction, focusedPane, focusNextTab, passThrough } from '../../lib/herdr.ts';

const direction = process.argv[2] as Direction;
const key = process.argv[3];
if (!['left', 'down', 'up', 'right'].includes(direction) || key === undefined) {
  throw new Error('Usage: navigate.ts left|down|up|right KEY|--leave');
}

const [passed, { pane_id, workspace_id }, { edges }] = await Promise.all([
  key !== '--leave' && passThrough(key),
  focusedPane(),
  cli<{ edges: Record<Direction, boolean> }>('pane', 'edges'),
]);
if (!passed) {
  if (!edges[direction]) await cli('pane', 'focus', '--direction', direction, '--pane', pane_id);
  else if (direction === 'left') await focusNextTab(workspace_id, -1);
  else if (direction === 'right') await focusNextTab(workspace_id, 1);
}
