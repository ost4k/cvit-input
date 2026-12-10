import { createBrowserInput } from '../dist/browser.js';
import { createDomNavigation } from '../dist/dom.js';
import { defaultMapping, parseMapping } from '../dist/index.js';
import { createFeedbackBridge } from './haptics-bridge.mjs';

const app = document.querySelector('main');
const testArea = document.querySelector('#test-area');
const dialog = document.querySelector('#settings');
const mappingNames = { actions: ['bookmark'], contexts: ['settings'] };
function bindingsFor(key) {
  const modal = defaultMapping.bindings.filter(entry => ['navigate', 'activate', 'back'].includes(entry.action))
    .map(entry => ({ ...entry, context: 'settings' }));
  const bookmark = key ? [{ context: 'default', action: 'bookmark', control: `key:${key}` }] : [];
  return parseMapping({ version: 1, bindings: [...defaultMapping.bindings, ...modal, ...bookmark] }, mappingNames);
}
let mapping = bindingsFor();
const input = createBrowserInput({ root: app, mapping });
const navigation = createDomNavigation({ root: testArea });
const view = document.querySelector('#view');
const sourceIndicator = document.querySelector('#source');
const note = document.querySelector('#notes');
const magnitude = document.querySelector('#magnitude');
const scrollSample = document.querySelector('#scroll-sample');
const preview = document.querySelector('#preview');
const startDictation = document.querySelector('#start');
const insert = document.querySelector('#insert');
const cancel = document.querySelector('#cancel');
const demoListeners = new AbortController();
const { signal } = demoListeners;
const virtualSource = { kind: 'gamepad', controllerId: 'workbench-virtual' };
const sourceName = source => source === virtualSource ? 'Virtual gamepad' : ({
  keyboard: 'Keyboard', gamepad: 'Gamepad', pointer: 'Pointer', touch: 'Touch', remote: 'Remote',
}[source?.kind] ?? 'unknown');
const trace = [];
const results = document.querySelector('#events');
const traceFrame = document.querySelector('#events-frame');
const emptyTrace = document.querySelector('#empty-events');
const clearEvents = document.querySelector('#clear-events');
const downloadEvents = document.querySelector('#download-events');
const focusState = document.querySelector('#focus-state');
let lastTarget;
let heldVirtual;
let chapter = 1;
let speech;
let playFeedback;
let pendingFeedback;
let haptics;

function describeFocus(element = document.activeElement) {
  if (!testArea.contains(element) && !dialog.contains(element)) return 'Outside test area';
  return element?.getAttribute('aria-label') || element?.labels?.[0]?.textContent.trim() ||
    element?.textContent.trim().slice(0, 60) || 'Test area';
}

function updateFocus() {
  const active = document.activeElement;
  if (testArea.contains(active)) lastTarget = active;
  focusState.textContent = describeFocus(active);
}

function showTraceState() {
  traceFrame.hidden = !trace.length;
  emptyTrace.hidden = !!trace.length;
  clearEvents.disabled = downloadEvents.disabled = !trace.length;
}

function record(event, consumed) {
  const row = { action: event.action, phase: event.phase, direction: event.direction, value: event.value,
    source: sourceName(event.source), context: event.context, consumed, timeMs: Math.round(event.time) };
  const tr = document.createElement('tr');
  const values = [[row.action, row.direction].filter(Boolean).join(' '), row.phase, row.source, row.context, row.value?.toFixed(2) ?? '—',
    row.consumed ? 'Consumed' : 'Passed through'];
  for (const value of values) {
    const td = document.createElement('td');
    td.textContent = value;
    tr.append(td);
  }
  tr.lastElementChild.dataset.consumed = String(consumed);
  trace.unshift(row);
  results.prepend(tr);
  if (trace.length > 80) { trace.pop(); results.lastElementChild.remove(); }
  showTraceState();
  updateFocus();
}

function downloadJson(filename, value) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2) + '\n'], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

function navigate(event) {
  const target = document.activeElement;
  const within = testArea.contains(target) || dialog.contains(target);
  let consumed = false;
  pendingFeedback = playFeedback?.(event);
  try {
    if (!within) return false;
    if (event.context === 'default' && event.phase === 'press') {
      if (event.action === 'next' || event.action === 'previous') {
        consumed = changeChapter(chapter + (event.action === 'next' ? 1 : -1));
        return consumed;
      }
      if (event.action === 'bookmark') {
        view.querySelector('[data-action="bookmark"]').click();
        consumed = true;
        return true;
      }
    }
    if (event.phase !== 'release' && event.action === 'navigate' && target === magnitude &&
        (event.source.kind === 'gamepad' || event.source.kind === 'remote') &&
        (event.direction === 'left' || event.direction === 'right')) {
      if (event.direction === 'left') magnitude.stepDown();
      else magnitude.stepUp();
      magnitude.dispatchEvent(new Event('input', { bubbles: true }));
      consumed = true;
    } else if (event.phase !== 'release' && event.action === 'scroll' && event.source === virtualSource) {
      // Route the virtual stick to the excerpt and leave its controls ready for the next action.
      scrollSample.focus({ preventScroll: true });
      try { consumed = navigation.handle(event); }
      finally { target.focus({ preventScroll: true }); }
    } else consumed = navigation.handle(event);
    return consumed;
  } finally {
    pendingFeedback = undefined;
    record(event, consumed);
  }
}

input.pushContext('default', navigate);
input.onSourceChange(source => { sourceIndicator.value = sourceName(source).toLowerCase(); updateDevices(); });

function updateDevices() {
  const gamepads = input.getCapabilities().gamepad;
  const count = gamepads.controllers.length;
  document.querySelector('#devices').value = !gamepads.available ? 'API unavailable' :
    count ? `${count} detected` : 'None detected';
}

function focusScenario() {
  if (dialog.open) {
    if (document.activeElement?.matches('[data-pad]')) dialog.querySelector('[autofocus]').focus();
  } else if (!testArea.contains(document.activeElement)) {
    const target = lastTarget?.isConnected ? lastTarget : view.querySelector('[aria-current]');
    target?.focus({ preventScroll: true });
  }
  updateFocus();
}

function startVirtual(control, repeat) {
  stopVirtual();
  const analog = control.startsWith('pad:right:');
  focusScenario();
  const send = phase => input.emit({ source: virtualSource, control, phase, time: performance.now(),
    value: phase === 'release' ? 0 : analog ? magnitude.valueAsNumber : 1 });
  const current = { send, delay: undefined, interval: undefined };
  heldVirtual = current;
  send('press');
  if (repeat && (analog || control.startsWith('pad:direction:')) && heldVirtual === current) {
    current.delay = setTimeout(() => {
      send('repeat');
      current.interval = setInterval(() => send('repeat'), 100);
    }, 350);
  }
}

function stopVirtual() {
  if (!heldVirtual) return;
  const current = heldVirtual;
  heldVirtual = undefined;
  clearTimeout(current.delay);
  clearInterval(current.interval);
  current.send('release');
}

for (const button of app.querySelectorAll('[data-pad]')) {
  button.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    button.setPointerCapture(event.pointerId);
    if (button.dataset.pad.startsWith('pad:right:')) button.focus({ preventScroll: true });
    startVirtual(button.dataset.pad, true);
  }, { signal });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, stopVirtual, { signal });
  button.addEventListener('click', event => {
    if (event.detail !== 0) return;
    startVirtual(button.dataset.pad, false);
    stopVirtual();
  }, { signal });
}

document.querySelector('#focus-test').addEventListener('click', event => {
  event.preventDefault();
  view.querySelector('[aria-current]')?.focus();
}, { signal });
magnitude.addEventListener('input', event => {
  document.querySelector('#magnitude-value').value = event.target.valueAsNumber.toFixed(2);
}, { signal });
document.addEventListener('focusin', updateFocus, { signal });
document.addEventListener('visibilitychange', () => { if (document.hidden) stopVirtual(); updateDevices(); }, { signal });
for (const name of ['gamepadconnected', 'gamepaddisconnected', 'focus']) window.addEventListener(name, updateDevices, { signal });
window.addEventListener('blur', stopVirtual, { signal });

function updateMapping(key) {
  mapping = bindingsFor(key);
  input.setMapping(mapping);
  document.querySelector('#mapping-json').textContent = JSON.stringify(mapping, null, 2);
  document.querySelector('#mapping-status').textContent = key ? `Bookmark mapped to ${key.toUpperCase()}.` : 'Default bindings active.';
}

document.querySelector('#apply-mapping').addEventListener('click', () => updateMapping(document.querySelector('#bookmark-key').value), { signal });
document.querySelector('#reset-mapping').addEventListener('click', () => updateMapping(), { signal });
document.querySelector('#download-mapping').addEventListener('click', () => downloadJson('cvit-input-mapping.json', mapping), { signal });
clearEvents.addEventListener('click', () => { trace.length = 0; results.replaceChildren(); showTraceState(); }, { signal });
downloadEvents.addEventListener('click', () => downloadJson('cvit-input-trace.json', [...trace].reverse()), { signal });

function changeChapter(number) {
  if (number < 1 || number > 3) return false;
  cancelSpeech();
  chapter = number;
  renderChapter(true);
  pendingFeedback?.('selection');
  return true;
}

function renderChapter(restore) {
  const key = document.activeElement?.dataset.cvitFocus;
  const next = document.createElement('section');
  next.innerHTML = `<article class="reading-card"><h2>Chapter ${chapter}</h2><p>${[
    'Use directional input to move across controls without leaving the page.',
    'Switch chapters and check whether focus returns to the matching control.',
    'Open Reading settings to test how a modal takes and returns focus.',
  ][chapter - 1]}</p></article>
    <div class="shelf" aria-label="Chapters" aria-orientation="horizontal" data-snav="container">
      ${[1, 2, 3].map(number => `<button type="button" data-chapter="${number}" data-cvit-focus="chapter-${number}"${number === chapter ? ' aria-current="true"' : ''}>${number === chapter ? 'Current · ' : ''}Chapter ${number}</button>`).join('')}
    </div>
    <div class="reader-actions"><button type="button" data-cvit-focus="settings" data-action="settings">Reading settings</button>
    <button type="button" data-cvit-focus="bookmark" data-action="bookmark" aria-pressed="false">Bookmark</button></div>
    <div class="audio-controls" role="group" aria-label="Simulated playback controls"><h3>Simulated playback</h3>
    <button type="button" data-cvit-focus="play" data-action="play" aria-pressed="false">Play sample</button>
    <button type="button" data-cvit-focus="seek" data-action="seek">Seek forward</button>
    <output aria-label="Playback time">0 seconds</output></div>`;
  view.replaceChildren(next);
  input.resetHeld();
  if (restore && key) navigation.replaceRoot(testArea, key);
}

function cancelSpeech() {
  if (!speech) return;
  clearTimeout(speech.timer);
  speech = undefined;
  preview.textContent = '';
  startDictation.disabled = false;
  insert.disabled = true;
  cancel.disabled = true;
}

startDictation.addEventListener('click', () => {
  const session = { start: note.selectionStart, end: note.selectionEnd, original: note.value };
  speech = session;
  cancel.disabled = false;
  cancel.focus({ preventScroll: true });
  startDictation.disabled = true;
  preview.textContent = 'Mock preview: A small note…';
  session.timer = setTimeout(() => {
    if (speech !== session) return;
    session.final = 'A small note about this chapter.';
    preview.textContent = `Mock result: ${session.final}`;
    insert.disabled = false;
  }, 350);
}, { signal });
cancel.addEventListener('click', () => {
  if (!speech) return;
  cancelSpeech();
  preview.textContent = 'Dictation canceled.';
  startDictation.focus({ preventScroll: true });
}, { signal });
insert.addEventListener('click', () => {
  if (!speech?.final) return;
  const { start, end, original, final } = speech;
  cancelSpeech();
  if (note.value === original) note.setRangeText(final, start, end, 'end');
  else note.setRangeText(final, note.selectionStart, note.selectionEnd, 'end');
  note.dispatchEvent(new Event('input', { bubbles: true }));
  note.focus();
}, { signal });

app.addEventListener('click', event => {
  const button = event.target.closest('button');
  if (button?.dataset.chapter) { changeChapter(Number(button.dataset.chapter)); return; }
  switch (button?.dataset.action) {
    case 'settings': {
      const leave = input.pushContext('settings', navigate, { priority: 10, exclusive: true });
      navigation.openModal(dialog);
      dialog.addEventListener('close', leave, { once: true, signal });
      break;
    }
    case 'bookmark':
    case 'play':
      button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
      pendingFeedback?.('selection');
      break;
    case 'seek': {
      const time = view.querySelector('output');
      time.value = `${Number.parseInt(time.value, 10) + 10} seconds`;
      pendingFeedback?.('tick');
      break;
    }
  }
}, { signal });
document.querySelector('#large').addEventListener('change', event => {
  app.classList.toggle('large', event.target.checked);
}, { signal });

if (new URLSearchParams(location.search).has('haptics')) {
  const status = document.querySelector('#feedback');
  const toggle = document.querySelector('#toggle-haptics');
  document.querySelector('#haptics-panel').hidden = false;
  toggle.addEventListener('click', async () => {
    if (haptics) {
      haptics.dispose();
      haptics = playFeedback = undefined;
      toggle.textContent = 'Enable haptics';
      return;
    }
    toggle.disabled = true;
    try {
      const { createBrowserHaptics } = await import('./optional/haptics/browser.js');
      if (signal.aborted) return;
      haptics = createBrowserHaptics({ automatic: true });
      playFeedback = createFeedbackBridge(input, haptics);
      toggle.textContent = 'Disable haptics';
      status.textContent = '';
    } catch {
      status.textContent = 'The optional local Haptics build is unavailable.';
    } finally { toggle.disabled = false; }
  }, { signal });
}

window.addEventListener('pagehide', event => {
  cancelSpeech();
  stopVirtual();
  if (event.persisted) return;
  demoListeners.abort();
  input.dispose();
  navigation.dispose();
  haptics?.dispose();
}, { signal });
renderChapter(false);
updateMapping();
updateDevices();
