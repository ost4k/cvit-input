import { createBrowserInput } from '../dist/browser.js';
import { createDomNavigation } from '../dist/dom.js';
import { createFeedbackBridge } from './haptics-bridge.mjs';

const app = document.querySelector('main');
const dialog = document.querySelector('#settings');
const input = createBrowserInput({ root: app });
const navigation = createDomNavigation({ root: app });
const view = document.querySelector('#view');
const sourceIndicator = document.querySelector('#source');
const note = document.querySelector('#notes');
const preview = document.querySelector('#preview');
const startDictation = document.querySelector('#start');
const insert = document.querySelector('#insert');
const cancel = document.querySelector('#cancel');
const demoListeners = new AbortController();
const { signal } = demoListeners;
let chapter = 1;
let speech;
let playFeedback;
let pendingFeedback;
let haptics;

function navigate(event) {
  pendingFeedback = playFeedback?.(event);
  try {
    if (event.phase === 'press' && (event.action === 'next' || event.action === 'previous')) {
      return changeChapter(chapter + (event.action === 'next' ? 1 : -1));
    }
    return navigation.handle(event);
  } finally {
    pendingFeedback = undefined;
  }
}

input.pushContext('default', navigate);
input.onSourceChange(source => { sourceIndicator.value = source?.kind ?? 'unknown'; });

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
  next.innerHTML = `<article><h2>Chapter ${chapter}</h2><p>A sample chapter for testing reading controls.</p></article>
    <div class="shelf" aria-label="Chapters" aria-orientation="horizontal" data-snav="container">
      ${[1, 2, 3].map(number => `<button data-chapter="${number}" data-cvit-focus="chapter-${number}">${number === chapter ? 'Current · ' : ''}Chapter ${number}</button>`).join('')}
    </div>
    <button data-cvit-focus="settings" data-action="settings">Reading settings</button>
    <button data-cvit-focus="bookmark" data-action="bookmark" aria-pressed="false">Bookmark</button>
    <h2>Audio controls</h2>
    <button data-cvit-focus="play" data-action="play" aria-pressed="false">Play sample</button>
    <button data-cvit-focus="seek" data-action="seek">Seek forward</button>
    <output aria-label="Playback time">0 seconds</output>`;
  view.replaceChildren(next);
  input.resetHeld();
  if (restore && key) navigation.replaceRoot(app, key);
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
  startDictation.disabled = true;
  cancel.disabled = false;
  preview.textContent = 'Mock preview: A small note…';
  session.timer = setTimeout(() => {
    if (speech !== session) return;
    session.final = 'A small note about this chapter.';
    preview.textContent = `Mock result: ${session.final}`;
    insert.disabled = false;
  }, 350);
}, { signal });
cancel.addEventListener('click', cancelSpeech, { signal });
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
      const leave = input.pushContext('default', event => navigation.handle(event), { priority: 10, exclusive: true });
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
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.textContent = 'Enable haptics';
  status.before(toggle);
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
  if (event.persisted) return;
  demoListeners.abort();
  input.dispose();
  navigation.dispose();
  haptics?.dispose();
}, { signal });
renderChapter(false);
