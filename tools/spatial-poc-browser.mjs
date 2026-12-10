import { createIntentBus, spatialPlugin } from '/standar.mjs';
import { SpatialNavigationService, ROOT_FOCUS_KEY } from '/norigin.mjs';
import { GamePadManager } from '/gameinput.mjs';

function fixture() {
  const root = document.createElement('main');
  root.innerHTML = `<section style="width:420px;display:grid;grid-template-columns:repeat(3,1fr);gap:10px">
    <button id="first">First</button><button id="disabled" disabled>Disabled</button>
    <button id="right">Right</button><button id="below">Below</button>
    <button id="hidden" hidden>Hidden</button><div inert><button id="inert">Inert</button></div>
    <input id="editor" value="abc">
    </section><section id="shelf" style="width:150px;overflow:auto;display:flex">
    <button id="shelfOne" style="min-width:150px">One</button>
    <button id="shelfTwo" style="min-width:150px">Two</button></section>
    <dialog><button id="inside">Inside</button><button id="alsoInside">Also inside</button></dialog>`;
  document.body.append(root);
  return root;
}

function useStandar(root) {
  const bus = createIntentBus();
  let scope = root;
  let plugin;
  let cleanup;
  return {
    mount(next) {
      cleanup?.();
      scope = next;
      plugin = spatialPlugin({ root: scope, pointerFollowsFocus: false, analogueScroll: false });
      cleanup = plugin.setup({ doc: document, bus, emit: init => bus.dispatch(init),
        setModality() {}, getModality: () => 'gamepad' });
    },
    focus: element => element.focus(),
    move: direction => plugin.move(direction),
    dispose: () => cleanup?.(),
  };
}

function useNorigin() {
  const service = new SpatialNavigationService();
  service.init({ shouldFocusDOMNode: true, useGetBoundingClientRect: true, focusOnPresetKey: false });
  let registered = [];
  const noop = () => {};
  return {
    mount(root) {
      for (const focusKey of registered) service.removeFocusable({ focusKey });
      const nodes = [...root.querySelectorAll('button, input')];
      registered = nodes.map(node => node.id);
      for (const node of nodes) service.addFocusable({
        focusKey: node.id, node, parentFocusKey: ROOT_FOCUS_KEY, focusable: true,
        onEnterPress: noop, onEnterRelease: noop, onArrowPress: () => true, onArrowRelease: noop,
        onFocus: noop, onBlur: noop, onUpdateFocus: noop, onUpdateHasFocusedChild: noop,
        saveLastFocusedChild: false, trackChildren: false, autoRestoreFocus: false,
        forceFocus: false, isFocusBoundary: false,
      });
    },
    focus: element => service.setFocus(element.id),
    move: direction => service.navigateByDirection(direction),
    dispose: () => service.destroy(),
  };
}

function key(target, options) {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true,
    key: 'ArrowRight', keyCode: 39, ...options });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}

async function compare(make) {
  const root = fixture();
  const get = id => root.querySelector(`#${id}`);
  const engine = make(root);
  try {
    engine.mount(root);
    await engine.focus(get('first'));
    await engine.move('right');
    const gridSkipsDisabled = document.activeElement === get('right');
    await engine.focus(get('first'));
    await engine.move('down');
    const gridMovesDown = document.activeElement === get('below');

    await engine.focus(get('editor'));
    const editorDefaultPrevented = key(get('editor'), {});
    const imeDefaultPrevented = key(get('editor'), { isComposing: true });
    const shortcutDefaultPrevented = key(get('editor'), { ctrlKey: true });

    await engine.focus(get('shelfOne'));
    await engine.move('right');
    const shelfMoves = document.activeElement === get('shelfTwo');

    await engine.focus(get('first'));
    const beforeDialog = document.activeElement;
    const dialog = root.querySelector('dialog');
    dialog.showModal();
    engine.mount(dialog);
    await engine.focus(get('inside'));
    await engine.move('right');
    const dialogMovesInside = document.activeElement === get('alsoInside');
    await engine.move('right');
    const dialogStaysInside = dialog.contains(document.activeElement);
    dialog.close();
    engine.mount(root);
    const dialogRestoresFocus = document.activeElement === beforeDialog;

    const replacement = get('first').cloneNode(true);
    get('first').replaceWith(replacement);
    const routeRestoresAutomatically = document.activeElement === replacement;
    engine.mount(root);
    await engine.focus(replacement);
    const routeRestoresExplicitly = document.activeElement === replacement;
    return { gridSkipsDisabled, gridMovesDown, editorDefaultPrevented, imeDefaultPrevented,
      shortcutDefaultPrevented, shelfMoves, dialogMovesInside, dialogStaysInside,
      dialogRestoresFocus, routeRestoresAutomatically, routeRestoresExplicitly };
  } finally {
    engine.dispose();
    root.remove();
  }
}

const result = {};
for (const [name, make] of Object.entries({ standar: useStandar, norigin: useNorigin })) {
  try { result[name] = await compare(make); }
  catch (error) { result[name] = { error: String(error) }; }
}
try {
  const manager = new GamePadManager();
  try { new GamePadManager(); result.gameinputAllowsTwoOwners = true; }
  catch { result.gameinputAllowsTwoOwners = false; }
  manager.unregisterEvents();
} catch (error) { result.gameinput = { error: String(error) }; }
document.querySelector('#result').textContent = JSON.stringify(result);
