import '../site/assets/js/vendor-globals.js';
import { mountExplorer } from '../site/assets/js/main.js';
import legacy from '../site/index.html?raw';

// Old settings, pose serialization and input listeners use these DOM fields.
// Keep them inert and outside React. There is only one renderer and one RAF.
export function connect(events) {
  const host = document.createElement('div');
  host.hidden = host.inert = true;
  host.id = 'legacy-settings';
  const body = legacy.split('<body>')[1].split('<!-- JS Libraries')[0];
  host.innerHTML = body.replace('<div id="canvas-container"></div>', '');
  document.body.append(host);
  return mountExplorer(events);
}
