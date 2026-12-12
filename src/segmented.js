/**
 * The project view selector's segments keep their test ids (project-view-board, …). The Kit's segmented control is one
 * Tab stop, its selected segment, and moves the selection with the arrow keys. Use as `use:viewTabs={tab}`.
 */
import { tabs as names } from './project.js';

export function viewTabs(segment) {
  const sync = async () => {
    await segment.updateComplete;
    for (const button of segment.shadowRoot.querySelectorAll('[data-index]')) {
      button.dataset.testid = `project-view-${names[Number(button.dataset.index)].toLowerCase()}`;
    }
  };
  segment.addEventListener('valueChanged', sync);
  void sync();
  return {
    update: sync,
    destroy() { segment.removeEventListener('valueChanged', sync); },
  };
}