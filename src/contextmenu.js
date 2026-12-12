/**
 * A card's or a row's menu without a button the approved card does not draw (story 006's card actions, story 003's
 * Delete Project): a secondary click, the keyboard's menu key or Shift+F10, or a touch long press (500 ms within
 * 10 pt, the Kit's UIContextMenuInteraction timing) opens it. Use as `use:contextMenu={() => menu(item)}` on the
 * focusable control.
 */
const LONG_PRESS_MS = 500;
const SLOP = 10;

export function contextMenu(node, open) {
  let timer = null;
  let origin = null;
  let touching = false;
  let opened = false;

  const clear = () => { clearTimeout(timer); timer = null; };
  const down = event => {
    opened = false;
    if (event.pointerType === 'mouse' || !event.isPrimary) return;
    touching = true;
    origin = { x: event.clientX, y: event.clientY };
    clear();
    timer = setTimeout(() => { timer = null; opened = true; open(); }, LONG_PRESS_MS);
  };
  const move = event => {
    if (timer && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > SLOP) clear();
  };
  const up = () => { touching = false; clear(); };
  const context = event => {
    event.preventDefault();
    clear();
    if (opened) return;
    opened = touching;
    open();
  };
  const key = event => {
    if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
    event.preventDefault();
    open();
  };
  // The tap that ends a long press is not also a tap on the card.
  const click = event => {
    if (!opened) return;
    opened = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  const listeners = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, contextmenu: context, keydown: key };
  for (const [type, listener] of Object.entries(listeners)) node.addEventListener(type, listener);
  node.addEventListener('click', click, true);
  node.setAttribute('aria-keyshortcuts', 'Shift+F10');
  return {
    update(next) { open = next; },
    destroy() {
      clear();
      for (const [type, listener] of Object.entries(listeners)) node.removeEventListener(type, listener);
      node.removeEventListener('click', click, true);
    },
  };
}
