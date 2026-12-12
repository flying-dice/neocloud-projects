/**
 * The project view selector as a tab list: each segment keeps its test id (project-view-board, …), only the selected
 * one is in the Tab order, and the arrow keys move the selection (the ARIA tabs pattern). Use as `use:viewTabs={tab}`.
 */
import { tabs as names } from './project.js';

export function viewTabs(segment) {
  const select = index => {
    segment.select(index);
    segment.shadowRoot.querySelector(`[data-index="${index}"]`)?.focus({ preventScroll: true });
  };
  const sync = async () => {
    await segment.updateComplete;
    for (const button of segment.shadowRoot.querySelectorAll('[role="tab"]')) {
      const index = Number(button.dataset.index);
      button.dataset.testid = `project-view-${names[index].toLowerCase()}`;
      button.tabIndex = index === segment.selectedSegmentIndex ? 0 : -1;
    }
  };
  const keydown = event => {
    const tab = event.composedPath()[0]?.closest?.('[role="tab"]');
    if (!tab) return;
    const index = Number(tab.dataset.index);
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    const target = step ? (index + step + names.length) % names.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? names.length - 1 : -1;
    if (target < 0) return;
    event.preventDefault();
    select(target);
  };
  segment.addEventListener('keydown', keydown);
  segment.addEventListener('valueChanged', sync);
  void sync();
  return {
    update: sync,
    destroy() {
      segment.removeEventListener('keydown', keydown);
      segment.removeEventListener('valueChanged', sync);
    },
  };
}
