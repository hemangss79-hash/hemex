'use strict';

/* ---------- Helpers ---------- */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const el = (tag, cls = '', text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
const btn = (label, fn) => Object.assign(el('button', '', label), { type: 'button', onclick: fn });
function toast(text) {
  const t = $('#toast');
  t.textContent = text; t.hidden = false;
  clearTimeout(t.timer);
  t.timer = setTimeout(() => t.hidden = true, 2500);
}
async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Copied'); }
  catch { toast('Your browser blocked copying'); }
}
function speak(text, done) {
  if (!('speechSynthesis' in window)) { toast('Voice is not supported here'); return false; }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  if (done) u.onend = done;
  speechSynthesis.speak(u);
  return true;
}
function actions(get) {
  const row = el('div', 'row');
  row.append(btn('Copy', () => copy(get())), btn('Read', () => speak(get())), btn('Save', () => saveNote(get())));
  return row;
}

/* ---------- Tabs ---------- */
function showTab(id) {
  halt();
  if (id !== 'productAd') stopAdPreview();
  $$('.panel').forEach(p => p.hidden = p.id !== id);
  $$('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === id));
}
$$('[data-tab]').forEach(b => b.onclick = () => showTab(b.dataset.tab));
$('#newChat').onclick = () => { log.replaceChildren(); $('#prompt').value = ''; setComposerAttachment(''); showTab('chat'); $('#prompt').focus(); };
const sidebarToggle = $('#sidebarToggle');
const sidebarReopen = $('#sidebarReopen');
const drawerScrim = $('#drawerScrim');
const mobileSidebar = window.matchMedia('(max-width: 1024px)');
if (mobileSidebar.matches) sidebarToggle.setAttribute('aria-expanded', 'false');
const AI_CONFIG = Object.freeze({
  provider: 'backend',
  endpoint: '/.netlify/functions/gemini',
  imageEndpoint: '/.netlify/functions/gemini'
});
// Server routes own credentials. The browser sends provider and content only; never API keys.
const VOICE_LANGUAGE_KEY = 'creatorStudioVoiceLanguage';
let defaultVoiceLanguage = 'en-US';
try {
  const savedLanguage = localStorage.getItem(VOICE_LANGUAGE_KEY);
  if (savedLanguage === 'en-US' || savedLanguage === 'hi-IN') defaultVoiceLanguage = savedLanguage;
} catch { /* Keep the in-memory default when storage is unavailable. */ }
$('#voiceLanguage').value = defaultVoiceLanguage;
$('#settingsVoiceLanguage').value = defaultVoiceLanguage;
function setVoiceLanguage(value) {
  if (value !== 'en-US' && value !== 'hi-IN') return;
  defaultVoiceLanguage = value;
  $('#voiceLanguage').value = value;
  $('#settingsVoiceLanguage').value = value;
  try { localStorage.setItem(VOICE_LANGUAGE_KEY, value); } catch { /* Preference remains active for this page. */ }
}
$('#voiceLanguage').onchange = event => setVoiceLanguage(event.target.value);
$('#settingsVoiceLanguage').onchange = event => setVoiceLanguage(event.target.value);
function closeDrawer() { document.body.classList.remove('drawer-open'); sidebarReopen.setAttribute('aria-expanded', 'false'); sidebarToggle.setAttribute('aria-expanded', 'false'); }
function openDrawer() { document.body.classList.add('drawer-open'); sidebarReopen.setAttribute('aria-expanded', 'true'); sidebarToggle.setAttribute('aria-expanded', 'true'); }
sidebarToggle.onclick = () => {
  if (mobileSidebar.matches) {
    document.body.classList.contains('drawer-open') ? closeDrawer() : openDrawer();
    return;
  }
  const collapsed = document.body.classList.toggle('sidebar-collapsed');
  sidebarToggle.setAttribute('aria-expanded', String(!collapsed));
  sidebarToggle.setAttribute('aria-label', 'Toggle sidebar');
};
sidebarReopen.onclick = () => {
  if (mobileSidebar.matches) {
    document.body.classList.contains('drawer-open') ? closeDrawer() : openDrawer();
  }
  else {
    document.body.classList.remove('sidebar-collapsed');
    sidebarToggle.setAttribute('aria-expanded', 'true');
    sidebarToggle.setAttribute('aria-label', 'Toggle sidebar');
  }
};
$$('[data-tab]').forEach(button => button.addEventListener('click', () => { if (mobileSidebar.matches) closeDrawer(); }));
drawerScrim.onclick = closeDrawer;
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeDrawer(); });
mobileSidebar.addEventListener('change', () => {
  closeDrawer();
  document.body.classList.remove('sidebar-collapsed');
  sidebarToggle.setAttribute('aria-expanded', 'true');
  sidebarToggle.setAttribute('aria-label', 'Toggle sidebar');
});
async function refreshBackendStatus() {
  const status = $('#backendStatus'), dot = $('#backendStatusDot');
  status.textContent = 'Checking backend…';
  dot.dataset.state = 'checking';
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);
  try {
    const response = await fetch(AI_CONFIG.endpoint, { method: 'HEAD', cache: 'no-store', signal: controller.signal });
    if (response.status === 405 || (response.status >= 200 && response.status < 500 && response.status !== 404)) {
      status.textContent = 'Netlify function reachable';
      dot.dataset.state = 'ok';
    } else {
      status.textContent = 'Local Live Server fallback';
      dot.dataset.state = 'local';
    }
  } catch {
    status.textContent = 'Local Live Server fallback';
    dot.dataset.state = 'local';
  } finally {
    clearTimeout(timeout);
  }
}
$('#settingsOpen').onclick = () => {
  if (mobileSidebar.matches) closeDrawer();
  $('#settingsDialog').showModal();
  refreshBackendStatus();
};
$('#settingsClose').onclick = () => $('#settingsDialog').close();
$('#checkBackend').onclick = refreshBackendStatus;

/* ---------- Mentor, code, blueprint ---------- */
function mentor(input) {
  const rules = [
    [/\bi\b(?!\.)/g, 'I'],
    [/\bI am agree\b/gi, 'I agree'],
    [/(^|[.?!] )(he|she|it) go\b/gi, '$1$2 goes'],
    [/\b(he|she|it) don't\b/gi, "$1 doesn't"],
    [/\bdidn't went\b/gi, "didn't go"],
    [/\bmore better\b/gi, 'better'],
    [/\bdiscuss about\b/gi, 'discuss']
  ];
  let s = rules.reduce((out, [a, b]) => out.replace(a, b), input.trim());
  s = s.charAt(0).toUpperCase() + s.slice(1);
  if (!/[.?!]$/.test(s)) s += '.';
  return `Suggested: ${s}\n\n(This checks only a few common mistakes.)`;
}
const SNIPPETS = {
  button: `<button id="btn">Click</button>\n<script>btn.onclick = () => alert('Hi');</script>`,
  form: `<form>\n  <label>Email <input type="email" required></label>\n  <button>Send</button>\n</form>`,
  fetch: `async function getData(url) {\n  const res = await fetch(url);\n  if (!res.ok) throw new Error(res.status);\n  return res.json();\n}`,
  sort: `const sorted = [...numbers].sort((a, b) => a - b);`
};
function codeGen(input) {
  const key = Object.keys(SNIPPETS).find(k => input.toLowerCase().includes(k));
  return key ? SNIPPETS[key]
    : `// Demo templates: ${Object.keys(SNIPPETS).join(', ')}\nfunction solve(input) {\n  // TODO: ${input}\n  return input;\n}`;
}
const blueprint = idea => `Goal: ${idea}
Audience: Who needs this most?
Must-haves: core action, save or share, mobile layout
Steps: sketch, build, test with 3 people

Prompt: "Act as a product designer. Plan ${idea}. List the screens, data and edge cases."`;

/* ---------- Chat ---------- */
const TOOLS = { mentor, code: codeGen, blueprint };
const log = $('#log');
function addMsg(who, text = '', img) {
  $('#welcome').hidden = true;
  const m = el('div', `msg ${who}`);
  if (text) m.append(who === 'bot' ? messageText(text) : el('pre', '', text));
  if (img) m.append(Object.assign(el('img'), { src: img, alt: 'Attached image' }));
  if (who === 'bot' && text) m.append(actions(() => text));
  log.append(m);
  log.scrollTop = log.scrollHeight;
  if (who === 'bot' && text && studioPrefs.readReplies) speak(text);
  return m;
}
$$('[data-prompt]').forEach(b => b.onclick = () => {
  $('#prompt').value = b.dataset.prompt;
  $('#prompt').focus();
});
async function askBackend(message) {
  if (AI_CONFIG.provider !== 'backend') throw new Error('AI backend is disabled.');
  recordStudioActivity('Chat request');
  const context = studioPrefs.personal && importedMemory ? '\n\nUser-provided context:\n' + importedMemory : '';
  const response = await fetch(AI_CONFIG.endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'chat', message: message + context })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `AI service returned ${response.status}.`);
  const answer = data.reply || data.text || data.message;
  if (typeof answer !== 'string' || !answer.trim()) throw new Error('AI service returned no text.');
  return answer.trim();
}
function isImageRequest(message) {
  return /\b(draw|sketch|paint)\b/i.test(message)
    || /\b(generate|create|make)\s+(?:me\s+)?(?:an?\s+)?(?:image|picture|photo|illustration)\b/i.test(message)
    || /\b(?:image|picture|photo|tasveer)\b.*\b(?:bnao|banao|bana\s+do|draw|generate|create|make)\b/i.test(message);
}
async function requestChatImage(message) {
  recordStudioActivity('Image request');
  const response = await fetch(AI_CONFIG.imageEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'image', prompt: message })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Image service returned ${response.status}.`);
  const image = data.imageUrl || data.image || (data.base64 ? `data:${data.mimeType || 'image/png'};base64,${data.base64}` : '');
  if (!image) throw new Error('Image service returned no image.');
  return image;
}
function offlineReply(message) {
  const clean = message.trim().toLowerCase().replace(/[.!?,;]+$/g, '');
  const setup = 'For live AI replies, set GEMINI_API_KEY in your Netlify environment variables.';
  let reply;
  if (/^(hi|hello|hey|hiya|howdy|good morning|good afternoon|good evening)$/.test(clean)) {
    reply = 'Hi! Good to have you here. What are you working on today?';
  } else if (/^(namaste|नमस्ते|नमस्कार)$/.test(clean)) {
    reply = 'Namaste! Aaj aap kya banana ya samajhna chahte hain?';
  } else if (/^(kaise ho|kaisi ho|कैसे हो|कैसी हो|how are you)$/.test(clean)) {
    reply = /^(kaise ho|kaisi ho|कैसे हो|कैसी हो)$/.test(clean)
      ? 'Main badhiya hoon, shukriya! Aaj main aapki kis cheez mein madad karoon?'
      : 'I’m doing well, thanks for asking! How can I help you today?';
  } else if (/^(thanks|thank you|thx|shukriya|धन्यवाद)$/.test(clean)) {
    reply = 'You’re welcome! What would you like to work on next?';
  } else if (/^(bye|goodbye|see you|alvida|अलविदा)$/.test(clean)) {
    reply = 'See you later! Your notes and creative tools will be here when you need them.';
  } else if (/^(help|what can you do|what do you do)$/.test(clean)) {
    reply = 'I can help you draft a story or document, plan a storyboard, save notes, edit an image, or try the built-in writing and code helpers. What sounds useful?';
  } else {
    reply = 'I couldn’t reach the live AI service just now. Please check your connection and set the server API key in Netlify to enable AI replies.';
  }
  return `${reply}\n\n${setup}`;
}
const SpeechRecognitionAPI = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognition = null;
let listening = false;
let dictationPrefix = '';
function setListening(active) {
  listening = active;
  $('#micButton').setAttribute('aria-pressed', String(active));
  $('#micButton').setAttribute('aria-label', active ? 'Stop voice dictation' : 'Start voice dictation');
  $('#micButton').title = active ? 'Stop voice dictation' : 'Start voice dictation';
}
$('#micButton').onclick = () => {
  if (!SpeechRecognitionAPI) { toast('Voice dictation is not available in this browser.'); return; }
  if (listening && recognition) { recognition.stop(); return; }
  recognition = new SpeechRecognitionAPI();
  recognition.lang = $('#voiceLanguage').value;
  recognition.interimResults = true;
  recognition.continuous = true;
  dictationPrefix = $('#prompt').value.trim();
  recognition.onstart = () => setListening(true);
  recognition.onresult = event => {
    const finalParts = [], interimParts = [];
    for (let i = 0; i < event.results.length; i++) {
      const part = event.results[i][0].transcript.trim();
      if (!part) continue;
      (event.results[i].isFinal ? finalParts : interimParts).push(part);
    }
    const spoken = [...finalParts, ...interimParts].join(' ');
    $('#prompt').value = [dictationPrefix, spoken].filter(Boolean).join(dictationPrefix && spoken ? ' ' : '');
  };
  recognition.onerror = event => {
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') toast('Microphone access is off. You can allow it in your browser settings.');
    else if (event.error === 'audio-capture') toast('No microphone was found. You can keep typing.');
    else if (event.error === 'network') toast('Voice input could not connect. Please try again.');
    setListening(false);
  };
  recognition.onend = () => setListening(false);
  try { recognition.start(); }
  catch { setListening(false); toast('Voice input could not start. Please try again.'); }
};
$('#chatForm').onsubmit = async e => {
  e.preventDefault();
  const text = $('#prompt').value.trim();
  const attachment = composerImage;
  if (!text && !attachment) return;
  $('#prompt').value = '';
  setComposerAttachment('');
  addMsg('user', text, attachment);
  if (!text) return;
  const wait = addMsg('bot');
  wait.classList.add('shimmer');
  wait.textContent = '✨ Creating…';
  const m = text.match(/^(mentor|code|blueprint):\s*(.+)/is);
  if (m) {
    wait.remove();
    addMsg('bot', TOOLS[m[1].toLowerCase()](m[2]));
    return;
  }
  if (isImageRequest(text)) {
    try {
      const image = await requestChatImage(text);
      wait.remove();
      addMsg('bot', 'Here’s the image you asked for.', image);
    } catch {
      wait.remove();
      addMsg('bot', 'I couldn’t create that image just now. Check your connection and set GEMINI_API_KEY in your Netlify environment variables to enable image generation.');
    }
    return;
  }
  try {
    const answer = await askBackend(text);
    wait.remove();
    addMsg('bot', answer);
  } catch {
    wait.remove();
    addMsg('bot', offlineReply(text));
  }
};

/* ---------- Photo editor ---------- */
const cv = $('#canvas');
const ctx = cv.getContext('2d', { willReadFrequently: true });
const base = document.createElement('canvas');
const bx = base.getContext('2d');
let source = null, style = 'Original', mode = 'select', sel = null, start = null;
let composerImage = '', editorRevision = 0, editorDestination = 'chat';
const undoStack = [], redoStack = [];
const editor = $('#editor');

function setComposerAttachment(url) {
  composerImage = url || '';
  $('#composerAttachment').hidden = !composerImage;
  if (composerImage) $('#thumb').src = composerImage;
  else $('#thumb').removeAttribute('src');
  $('#file').value = '';
}

function updateHistoryButtons() {
  $('#editorUndo').disabled = !undoStack.length;
  $('#editorRedo').disabled = !redoStack.length;
}
function snapshot() {
  const canvas = document.createElement('canvas');
  canvas.width = base.width; canvas.height = base.height;
  canvas.getContext('2d').drawImage(base, 0, 0);
  return { canvas, style };
}
function pushHistory(stack, state) {
  stack.push(state);
  if (stack.length > 6) stack.shift();
}
function rememberState() {
  pushHistory(undoStack, snapshot());
  redoStack.length = 0;
  updateHistoryButtons();
}
function restoreState(state) {
  setBase(state.canvas, state.canvas.width, state.canvas.height);
  style = state.style; mode = 'select';
  clearSel(); render(); selectTool('select');
}
function clearHistory() {
  undoStack.length = 0; redoStack.length = 0; updateHistoryButtons();
}
function showEditor() {
  if (!editor.open) {
    editor.classList.remove('closing');
    editor.showModal();
  }
}
let closeTimer;
function closeImageEditor(focusComposer = false) {
  if (!editor.open || editor.classList.contains('closing')) return;
  editorRevision++;
  closeEditorMenu();
  editor.classList.add('closing');
  clearTimeout(closeTimer);
  closeTimer = setTimeout(() => {
    editor.close();
    editor.classList.remove('closing');
    if (focusComposer) $('#prompt').focus();
  }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 180);
}
function closeEditorMenu() {
  $('#editorMenu').hidden = true;
  $('#editorMore').setAttribute('aria-expanded', 'false');
}
function selectTool(name) {
  $$('[data-tool]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.tool === name)));
  $('#styles').hidden = name !== 'style';
  $('#resizeOptions').hidden = name !== 'resize';
}

const FX = {
  'Original': ['No filter'],
  'Mini me': ['Flat toy colors', (r, g, b) => [r, g, b].map(v => Math.round(v / 64) * 64 + 10)],
  'Soft fable': ['Warm pastel', (r, g, b) => [r * .8 + 60, g * .8 + 48, b * .8 + 40]],
  'Whimsical': ['Pink and violet', (r, g, b) => [r * .9 + b * .2 + 20, g * .9 + 10, b * .8 + r * .25 + 35]]
};
const info = text => $('#info').textContent = text;

function setBase(src, w, h) {
  const temp = document.createElement('canvas');
  temp.width = Math.max(1, Math.round(w));
  temp.height = Math.max(1, Math.round(h));
  temp.getContext('2d').drawImage(src, 0, 0, temp.width, temp.height);
  base.width = temp.width; base.height = temp.height;
  bx.drawImage(temp, 0, 0);
  $('#width').value = base.width;
}
function render() {
  cv.width = base.width; cv.height = base.height;
  ctx.drawImage(base, 0, 0);
  const fn = FX[style][1];
  if (fn) {
    const data = ctx.getImageData(0, 0, cv.width, cv.height), p = data.data;
    for (let i = 0; i < p.length; i += 4) [p[i], p[i + 1], p[i + 2]] = fn(p[i], p[i + 1], p[i + 2]);
    ctx.putImageData(data, 0, 0);
  }
  $$('[data-style]').forEach(b => b.setAttribute('aria-pressed', b.dataset.style === style));
}
function clearSel() { sel = null; $('#selection').hidden = true; }

const TOOL = {
  style() { mode = 'select'; info('Choose a style below, or select an area on the image.'); },
  select() { mode = 'select'; info('Drag on the image to select an area.'); },
  erase() {
    if (sel) { rememberState(); [ctx, bx].forEach(c => c.clearRect(...sel)); clearSel(); info('Selection erased.'); }
    else { mode = 'erase'; info('Drag on the image to brush-erase.'); }
  },
  resize() {
    mode = 'select';
    info('Choose a width and apply it.');
    $('#width').focus();
  },
  applyResize() {
    const w = Number($('#width').value);
    if (!Number.isFinite(w) || w < 50 || w > 4000 || base.height * w / base.width > 4000) return info('Choose a width from 50 to 4000 with a height under 4000.');
    rememberState();
    setBase(base, w, base.height * w / base.width);
    clearSel(); render();
    info(`Resized to ${base.width} × ${base.height}.`);
  },
  describe() {
    mode = 'select';
    const d = ctx.getImageData(0, 0, cv.width, cv.height).data, sum = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < d.length; i += 40) {
      if (!d[i + 3]) continue;
      sum.forEach((_, c) => sum[c] += d[i + c]); n++;
    }
    const rgb = sum.map(v => Math.round(v / (n || 1)));
    const light = (rgb[0] + rgb[1] + rgb[2]) / 3;
    const shape = cv.width === cv.height ? 'square' : cv.width > cv.height ? 'landscape' : 'portrait';
    info(`${cv.width} × ${cv.height} ${shape}, ${light > 150 ? 'bright' : light > 80 ? 'mid-toned' : 'dark'}, average color rgb(${rgb}).`);
  },
  reset() {
    const k = Math.min(1, 1000 / Math.max(source.width, source.height));
    setBase(source, source.width * k, source.height * k);
    style = 'Original'; mode = 'select';
    clearSel(); render(); selectTool('select');
    info('Drag on the image to select an area.');
  }
};
$$('[data-tool]').forEach(b => b.onclick = () => {
  if (!source) return;
  selectTool(b.dataset.tool);
  TOOL[b.dataset.tool]();
});
$('#resizeApply').onclick = () => source && TOOL.applyResize();

for (const [name, [note]] of Object.entries(FX)) {
  const card = btn(name, () => { if (style !== name) { rememberState(); style = name; render(); } });
  card.dataset.style = name;
  card.append(el('small', '', note));
  $('#styles').append(card);
}

function handleImageFile(e, selectedTarget) {
  const file = e.target.files[0];
  const target = selectedTarget || 'composer';
  e.target.value = '';
  if (!file) return;
  const revision = ++editorRevision;
  const img = new Image(), url = URL.createObjectURL(file);
  img.onload = () => {
    URL.revokeObjectURL(url);
    if (revision !== editorRevision) return;
    source = img; TOOL.reset(); clearHistory();
    const previewUrl = cv.toDataURL('image/png');
    if (target === 'composer') {
      setComposerAttachment(previewUrl);
      return;
    }
    showEditor();
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('That image could not be opened'); };
  img.src = url;
}
$('#file').onchange = e => handleImageFile(e);
$('#editorFile').onchange = e => handleImageFile(e, 'editor');
$('#editAttachment').onclick = () => {
  if (!composerImage) return;
  editorDestination = 'chat';
  const revision = ++editorRevision;
  const img = new Image();
  img.onload = () => {
    if (revision !== editorRevision || !composerImage) return;
    source = img; TOOL.reset(); clearHistory(); showEditor();
  };
  img.onerror = () => toast('That image could not be opened');
  img.src = composerImage;
};
$('#removeAttachment').onclick = () => {
  editorRevision++;
  setComposerAttachment('');
  $('#prompt').focus();
};

const clamp = (v, max) => Math.max(0, Math.min(max, v));
function pos(e) {
  const r = cv.getBoundingClientRect();
  return [clamp((e.clientX - r.left) * cv.width / (r.width || 1), cv.width),
          clamp((e.clientY - r.top) * cv.height / (r.height || 1), cv.height)];
}
function drag(e) {
  if (!start) return;
  const [x, y] = pos(e);
  if (mode === 'erase') {
    const s = cv.width / 20;
    [ctx, bx].forEach(c => c.clearRect(x - s / 2, y - s / 2, s, s));
    return;
  }
  sel = [Math.min(x, start[0]), Math.min(y, start[1]), Math.abs(x - start[0]), Math.abs(y - start[1])];
  const kx = cv.offsetWidth / cv.width, ky = cv.offsetHeight / cv.height, box = $('#selection');
  Object.assign(box.style, {
    left: `${cv.offsetLeft + sel[0] * kx}px`, top: `${cv.offsetTop + sel[1] * ky}px`,
    width: `${sel[2] * kx}px`, height: `${sel[3] * ky}px`
  });
  box.hidden = false;
}
cv.onpointerdown = e => {
  if (!source || e.button !== 0) return;
  cv.setPointerCapture(e.pointerId);
  if (mode === 'erase') rememberState();
  clearSel(); start = pos(e); drag(e);
};
cv.onpointermove = drag;
cv.onpointerup = cv.onpointercancel = () => {
  start = null;
  if (sel && (sel[2] < 4 || sel[3] < 4)) clearSel();
};

$('#editorAttach').onclick = () => {
  $('#editorFile').value = '';
  $('#editorFile').click();
};
$('#closeEditor').onclick = () => closeImageEditor();
editor.addEventListener('cancel', e => { e.preventDefault(); closeImageEditor(); });
$('#editorMore').onclick = () => {
  const open = $('#editorMenu').hidden;
  $('#editorMenu').hidden = !open;
  $('#editorMore').setAttribute('aria-expanded', String(open));
};
editor.addEventListener('click', e => {
  if (!e.target.closest('.editor-more-wrap')) closeEditorMenu();
});
$('#editorUndo').onclick = () => {
  if (!undoStack.length) return;
  pushHistory(redoStack, snapshot()); restoreState(undoStack.pop()); updateHistoryButtons();
};
$('#editorRedo').onclick = () => {
  if (!redoStack.length) return;
  pushHistory(undoStack, snapshot()); restoreState(redoStack.pop()); updateHistoryButtons();
};
$('#editorReset').onclick = () => {
  if (!source) return;
  rememberState(); TOOL.reset(); closeEditorMenu();
};
async function runImageBackend(action) {
  if ($('#aiEdit').disabled) return;
  const prompt = $('#imagePrompt').value.trim();
  if (!prompt) { info('Describe the change or image you want first.'); $('#imagePrompt').focus(); return; }
  const edit = action === 'edit';
  const revision = editorRevision;
  closeEditorMenu();
  recordStudioActivity('Image ' + action);
  const buttons = [$('#aiEdit'), $('#aiGenerate')];
  buttons.forEach(button => { button.disabled = true; });
  info('Contacting the image service…');
  try {
    const response = await fetch(AI_CONFIG.imageEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action,
        prompt,
        image: edit && source ? cv.toDataURL('image/png') : undefined
      })
    });
    if (!response.ok) throw new Error(`Image service returned ${response.status}.`);
    const data = await response.json();
    let imageSrc = data.imageUrl || data.image || (data.base64 ? `data:${data.mimeType || 'image/png'};base64,${data.base64}` : '');
    if (!imageSrc) throw new Error('Image service returned no image.');
    if (/^https?:/i.test(imageSrc) && new URL(imageSrc, location.href).origin !== location.origin) {
      throw new Error('Image service must return a same-origin URL or data image.');
    }
    const result = new Image();
    result.onload = () => {
      if (revision !== editorRevision || !editor.open) return;
      rememberState();
      const original = source;
      source = result; TOOL.reset(); source = original;
      info(action === 'generate' ? 'Generated image is ready. Canvas tools remain available.' : 'AI edit is ready. Canvas tools remain available.');
      $('#imagePrompt').value = '';
    };
    result.onerror = () => info('Could not open the returned image. Your original canvas is unchanged.');
    result.src = imageSrc;
  } catch {
    info('Image service is unavailable or has no server key configured. Your local canvas tools still work.');
  } finally {
    buttons.forEach(button => { button.disabled = false; });
  }
}
$('#aiEdit').onclick = () => runImageBackend('edit');
$('#aiGenerate').onclick = () => runImageBackend('generate');
$('#imagePrompt').addEventListener('keydown', e => {
  if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); runImageBackend('edit'); }
});
$('#download').onclick = () => Object.assign(document.createElement('a'),
  { href: cv.toDataURL('image/png'), download: 'creator-studio.png' }).click();
$('#apply').onclick = () => {
  if (!source) return;
  const image = cv.toDataURL('image/png');
  if (editorDestination === 'studio') {
    setStudioReference(image);
    closeImageEditor();
  } else {
    setComposerAttachment(image);
    closeImageEditor(true);
    showTab('chat');
  }
};

/* ---------- Storyboard and slide player ---------- */
let scenes = [], index = 0, run = 0;
function show() {
  $('#slide').textContent = scenes[index] || 'Make a storyboard to see slides.';
  $('#count').textContent = scenes.length ? `${index + 1} / ${scenes.length}` : '';
}
function halt() { run++; window.speechSynthesis?.cancel(); }
function go(i) { halt(); index = clamp(i, Math.max(0, scenes.length - 1)); show(); }
function play() {
  if (!scenes.length) return toast('Make a storyboard first');
  halt();
  if (index === scenes.length - 1) index = 0;
  const id = run;
  const step = () => {
    show();
    const next = () => {
      if (id === run && index < scenes.length - 1) { index++; step(); }
    };
    if (!speak(scenes[index], next)) setTimeout(next, 3000);
  };
  step();
}
$('#makeBoard').onclick = () => {
  scenes = $('#script').value.split(/\n+|(?<=[.!?।])\s+/).map(s => s.trim()).filter(Boolean).slice(0, 12);
  $('#cards').replaceChildren(...scenes.map((s, i) => btn(`Scene ${i + 1}: ${s}`, () => go(i))));
  go(0);
};
$('#prev').onclick = () => go(index - 1);
$('#next').onclick = () => go(index + 1);
$('#play').onclick = play;
$('#halt').onclick = halt;

/* ---------- Book & Doc ---------- */
const today = () => new Date().toLocaleDateString('en-IN');
const DOCS = {
  Comic: (t, n, d) => `Panel 1\n${n} discovers ${t}.\n“Something is different today…”\n\nPanel 2\nThe problem: ${d}\n“Now what?”\n\nPanel 3\n${n} tries a bold idea.\n“Watch this!”\n\nPanel 4\nIt works, with a funny twist.\n“Same time tomorrow?”`,
  Story: (t, n, d) => `Nobody expected ${t} to change anything, least of all ${n}.\n\nIt began simply. ${d}\n\nThe first try failed. The second came closer. By evening, ${n} knew the hardest part had been finding the courage to start.`,
  Shayari: (t, n) => `${t} ka zikr hua, to dil muskura diya,\nKhamosh si raahon ko kisi ne jagmaga diya.\nHum dhoondte rahe jise door sitaaron mein,\nWaqt ne, ${n}, use paas hi dikha diya.`,
  Essay: (t, n, d) => `Introduction\n${t} matters because it touches everyday life.\n\nMain points\n${d}\nAdd an example and explain its effect.\n\nConclusion\n${t} deserves careful thought and practical action.`,
  Application: (t, n, d) => `To,\nThe Principal / Manager,\n[Institution name]\n\nSubject: ${t}\n\nRespected Sir/Madam,\n\nI respectfully request your attention to the following. ${d}\n\nKindly consider my request. I shall be grateful.\n\nYours faithfully,\n${n}\nDate: ${today()}`,
  Letter: (t, n, d) => `${today()}\n\nDear Friend,\n\nI am writing to you about ${t}. ${d}\n\nI hope you are well and look forward to hearing from you.\n\nWarmly,\n${n}`
};
$('#makeDoc').onclick = () => {
  const type = $('#docType').value;
  const t = $('#docTitle').value.trim() || 'A new beginning';
  const n = $('#docName').value.trim() || '[Your name]';
  const d = $('#docDetails').value.trim() || '[Add your details]';
  let text = DOCS[type](t, n, d);
  if (!['Application', 'Letter'].includes(type)) text = `${t}\n\n${text}`;
  $('#doc').className = type === 'Comic' ? 'comic' : '';
  $('#doc').replaceChildren(...text.split('\n\n').map(p => el('p', '', p)));
};
$('#printDoc').onclick = () => window.print();
$('#docActions').append(actions(() => $('#doc').innerText));

/* ---------- Saved notes ---------- */
const KEY = 'creatorStudioNotes';
let notes = [];
try { notes = JSON.parse(localStorage.getItem(KEY)) || []; } catch { notes = []; }

function renderNotes() {
  $('#noteList').replaceChildren(...notes.map((note, i) => {
    const card = el('article', 'card'), row = el('div', 'row');
    row.append(btn('Copy', () => copy(note)), btn('Read', () => speak(note)),
      btn('Delete', () => { notes.splice(i, 1); store('Note deleted'); }));
    card.append(el('pre', '', note), row);
    return card;
  }));
}
function store(message) {
  try { localStorage.setItem(KEY, JSON.stringify(notes)); toast(message); }
  catch { toast('Storage is unavailable. Notes last only until you close this page.'); }
  renderNotes();
}
function saveNote(text) {
  if (!text.trim()) return toast('Write something first');
  notes.unshift(text);
  store('Note saved');
}
$('#addNote').onclick = () => { saveNote($('#noteText').value); $('#noteText').value = ''; };
$('#clearChat').onclick = () => {
  if (!window.confirm('Clear this chat history? This cannot be undone.')) return;
  log.replaceChildren();
  $('#welcome').hidden = false;
  toast('Chat history cleared');
};
$('#clearNotes').onclick = () => {
  if (!window.confirm('Clear all saved notes? This cannot be undone.')) return;
  notes = [];
  store('Saved notes cleared');
};

/* ---------- Product Ad Maker ---------- */
const adImages = [];
let adPlan = null, adTimer = null, adRequest = 0, adLoading = false;
let adController = null, adBusy = false, adResultUrl = null, adLocalUrl = null;
const AD_ENDPOINT = '/.netlify/functions/video-ad';
const presenterNames = { hands: 'Hands only', studio: 'Studio host', lifestyle: 'Lifestyle creator', none: 'Product only' };
function adStatus(text, state = 'idle') {
  $('#adProgressArea').hidden = !text;
  $('#adStatus').textContent = text;
  $('#adProgress').hidden = state !== 'busy';
  $('#cancelAd').hidden = state !== 'busy';
  $('#retryAd').hidden = state !== 'failed' && state !== 'cancelled';
}
function clearAdResult() {
  const video = $('#adVideo');
  video.pause();
  video.removeAttribute('src');
  video.load();
  $('#adVideoResult').hidden = true;
  $('#downloadAd').removeAttribute('href');
  adResultUrl = null;
  if (adLocalUrl) URL.revokeObjectURL(adLocalUrl);
  adLocalUrl = null;
}
function cancelAdWork() {
  adRequest++;
  adController?.abort();
  adController = null;
  adBusy = false;
  $('#generateAd').disabled = false;
}

function stopAdPreview() {
  clearTimeout(adTimer);
  adTimer = null;
  $('#adPreviewFrame').classList.remove('playing');
}
function invalidateAdPlan() {
  cancelAdWork();
  adPlan = null;
  stopAdPreview();
  $('#adPlanArea').hidden = true;
  $('#adPreview').hidden = true;
  clearAdResult();
  adStatus('');
}
function renderAdImages() {
  $('#adThumbnails').replaceChildren(...adImages.map((image, index) => {
    const card = el('div', 'ad-thumb');
    card.append(Object.assign(el('img'), { src: image.src, alt: image.name }));
    const remove = btn('×', () => {
      adImages.splice(index, 1);
      invalidateAdPlan();
      renderAdImages();
    });
    remove.setAttribute('aria-label', 'Remove ' + image.name);
    card.append(remove);
    return card;
  }));
  $('#adUpload').disabled = $('#adSnap').disabled = adImages.length >= 4 || adLoading;
}
function prepareAdImage(file) {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/') || file.size > 20 * 1024 * 1024) {
      reject(new Error('Choose an image smaller than 20 MB.'));
      return;
    }
    const image = new Image(), url = URL.createObjectURL(file);
    image.onload = () => {
      URL.revokeObjectURL(url);
      try {
        const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const context = canvas.getContext('2d');
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        resolve({ src: canvas.toDataURL('image/jpeg', .82), name: file.name || 'Product photo' });
      } catch { reject(new Error('That image could not be prepared.')); }
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That image could not be opened.')); };
    image.src = url;
  });
}
async function addAdImages(files) {
  if (adLoading) return;
  const selected = [...files];
  const room = 4 - adImages.length;
  if (!room) return;
  adLoading = true;
  renderAdImages();
  for (const file of selected.slice(0, room)) {
    try { adImages.push(await prepareAdImage(file)); }
    catch (error) { toast(error.message); }
  }
  adLoading = false;
  invalidateAdPlan();
  renderAdImages();
  if (selected.length > room) toast('You can use up to 4 product images.');
}
$('#adUpload').onclick = () => $('#adFiles').click();
$('#adSnap').onclick = () => $('#adCamera').click();
['#adFiles', '#adCamera'].forEach(selector => {
  $(selector).onchange = event => {
    const files = [...event.target.files];
    event.target.value = '';
    if (files.length) addAdImages(files);
  };
});
['#adName', '#adMessage', '#adFormat', '#adDuration', '#adPresenter', '#adAudio'].forEach(selector => {
  $(selector).addEventListener('input', invalidateAdPlan);
});
function buildAdPlan() {
  if (!adImages.length) { adStatus('Add at least one product image first.'); return; }
  const product = $('#adName').value.trim() || 'the product';
  const message = $('#adMessage').value.trim();
  const format = $('#adFormat').value, duration = Number($('#adDuration').value);
  const presenter = $('#adPresenter').value, audio = $('#adAudio').value;
  const presenterShot = presenter === 'none' ? 'Show the product in use without a presenter.'
    : `Feature the ${presenterNames[presenter].toLowerCase()} showcasing the product.`;
  const descriptions = [
    ['Hook', `Open with a striking view of ${product}. ${message ? 'Introduce the message: ' + message + '.' : 'Make the product instantly recognizable.'}`],
    ['Close-up', `Move in on a detail of ${product}. Keep the label and texture clearly visible.`],
    ['Showcase', presenterShot],
    ['Outro', `End on a clean hero frame of ${product}.${message ? ' On-screen text: ' + message + '.' : ' Leave room for a call to action.'}`]
  ];
  const times = [.2, .3, .3, .2].map(fraction => Math.round(duration * fraction * 10) / 10);
  let elapsed = 0;
  const shots = descriptions.map(([title, description], index) => {
    const start = Math.round(elapsed * 10) / 10;
    elapsed += times[index];
    return { title, description, start, duration: times[index], imageIndex: index % adImages.length };
  });
  adPlan = { product, message, format, duration, presenter, audio, shots };
  $('#adShots').replaceChildren(...shots.map(shot => {
    const card = el('article', 'ad-shot');
    const title = el('h3', '', shot.title + ' ');
    title.append(el('time', '', `${shot.start.toFixed(1)}–${(shot.start + shot.duration).toFixed(1)}s`));
    card.append(title, el('p', '', shot.description));
    return card;
  }));
  $('#adPlanArea').hidden = false;
  $('#adPreview').hidden = true;
  clearAdResult();
  adStatus('Shot plan ready.');
}
function adPlanText() {
  if (!adPlan) return '';
  const { product, message, format, duration, presenter, audio, shots } = adPlan;
  return [`Product Ad Plan — ${product}`, `${format} · ${duration}s · ${presenterNames[presenter]} · Audio: ${audio}`,
    ...(message ? [`Key message: ${message}`] : []),
    ...shots.map(shot => `${shot.title} (${shot.start.toFixed(1)}–${(shot.start + shot.duration).toFixed(1)}s) — ${shot.description}`)
  ].join('\n');
}
function playAdPreview() {
  if (!adPlan) return;
  stopAdPreview();
  clearAdResult();
  $('#adPreview').hidden = false;
  const frame = $('#adPreviewFrame');
  frame.style.setProperty('--ad-ratio', adPlan.format.replace(':', '/'));
  const showShot = index => {
    if (!adPlan || index >= adPlan.shots.length) {
      stopAdPreview();
      $('#adPreviewCount').textContent = 'Preview complete';
      return;
    }
    const shot = adPlan.shots[index];
    $('#adPreviewImage').src = adImages[shot.imageIndex].src;
    $('#adPreviewScene').textContent = `Scene ${index + 1} · ${shot.title}`;
    $('#adPreviewText').textContent = adPlan.message || adPlan.product;
    $('#adPreviewCount').textContent = `${index + 1} / ${adPlan.shots.length}`;
    frame.style.setProperty('--scene-duration', shot.duration + 's');
    frame.classList.remove('playing');
    void frame.offsetWidth;
    frame.classList.add('playing');
    adTimer = setTimeout(() => showShot(index + 1), shot.duration * 1000);
  };
  showShot(0);
}
function isLocalStaticHost() {
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  return location.protocol === 'file:' || (local && ['5500', '5501', ''].includes(location.port));
}
async function videoRequest(payload, signal) {
  const status = payload.jobId && payload.action === 'status';
  if (!status) recordStudioActivity('Video request');
  const endpoint = status ? AD_ENDPOINT + '?jobId=' + encodeURIComponent(payload.jobId) : AD_ENDPOINT;
  const response = await fetch(endpoint, status ? { method: 'GET', signal, cache: 'no-store' } : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal
  });
  const data = await response.json().catch(() => null);
  // Try the endpoint first, even on localhost. A proxy or Netlify Dev can
  // serve a fully configured function from a local address.
  if (response.status === 404 && isLocalStaticHost()) {
    const error = new Error('The local server has no video function.');
    error.code = 'UNCONFIGURED';
    throw error;
  }
  if (!data || typeof data !== 'object') throw new Error('The video service returned an invalid response.');
  if (!response.ok || data.code === 'UNCONFIGURED') {
    const error = new Error(data.error || 'Video service unavailable.');
    error.code = data.code;
    throw error;
  }
  return data;
}
function showAdVideo(url, local = false) {
  stopAdPreview();
  $('#adPreview').hidden = true;
  clearAdResult();
  adResultUrl = url;
  if (local) adLocalUrl = url;
  const video = $('#adVideo');
  video.src = url;
  $('#adVideoTitle').textContent = local ? 'Local preview export' : 'Generated video';
  $('#adVideoNote').textContent = local
    ? 'Silent WebM scene preview made in your browser.'
    : 'Your video is ready to play and download.';
  const download = $('#downloadAd');
  delete download.dataset.direct;
  download.removeAttribute('target');
  download.href = url;
  download.download = local ? 'product-ad-preview.webm' : 'product-ad-video.mp4';
  download.textContent = local ? 'Download WebM preview' : 'Download video';
  $('#adVideoResult').hidden = false;
  if (studioPrefs.autoplay) video.play().catch(() => {});
}
async function recordLocalAd(signal) {
  if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) {
    throw new Error('This browser cannot export a local WebM preview.');
  }
  const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
    .find(type => MediaRecorder.isTypeSupported(type));
  if (!mimeType) throw new Error('This browser cannot export a local WebM preview.');
  const images = await Promise.all(adImages.map(item => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('A product image could not be opened.'));
    image.src = item.src;
  })));
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  const plan = adPlan;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = { '9:16': [720, 1280], '1:1': [720, 720], '16:9': [1280, 720] }[plan.format];
  const context = canvas.getContext('2d');
  const stream = canvas.captureStream(30);
  let recorder;
  try { recorder = new MediaRecorder(stream, { mimeType }); }
  catch (error) { stream.getTracks().forEach(track => track.stop()); throw error; }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let frame = 0, failed = false;
    const cleanup = () => {
      cancelAnimationFrame(frame);
      stream.getTracks().forEach(track => track.stop());
      signal.removeEventListener('abort', abort);
    };
    const abort = () => { if (recorder.state !== 'inactive') recorder.stop(); };
    signal.addEventListener('abort', abort, { once: true });
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.onerror = () => {
      failed = true;
      cleanup();
      reject(new Error('Local recording could not finish.'));
    };
    recorder.onstop = () => {
      cleanup();
      if (failed) return;
      if (signal.aborted) reject(new DOMException('Cancelled', 'AbortError'));
      else if (!chunks.length) reject(new Error('Local recording was empty.'));
      else resolve(new Blob(chunks, { type: 'video/webm' }));
    };
    const draw = elapsed => {
      const shot = plan.shots.find(s => elapsed < s.start + s.duration) || plan.shots.at(-1);
      const image = images[shot.imageIndex];
      const fraction = Math.min(1, Math.max(0, (elapsed - shot.start) / shot.duration));
      const scale = Math.max(canvas.width / image.width, canvas.height / image.height) * (1.03 + fraction * .14);
      const w = image.width * scale, h = image.height * scale;
      context.drawImage(image, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
      const gradient = context.createLinearGradient(0, canvas.height * .65, 0, canvas.height);
      gradient.addColorStop(0, 'rgba(15,15,25,0)');
      gradient.addColorStop(1, 'rgba(15,15,25,.85)');
      context.fillStyle = gradient;
      context.fillRect(0, canvas.height * .65, canvas.width, canvas.height * .35);
      const size = Math.round(canvas.width * .045);
      context.fillStyle = '#fff';
      context.font = `600 ${size}px system-ui, sans-serif`;
      const words = (plan.message || plan.product).split(/\s+/), lines = [];
      let line = '';
      for (const word of words) {
        const next = line ? line + ' ' + word : word;
        if (line && context.measureText(next).width > canvas.width * .88) { lines.push(line); line = word; }
        else line = next;
      }
      if (line) lines.push(line);
      const visible = lines.slice(0, 3);
      visible.forEach((text, i) => context.fillText(text, canvas.width * .06,
        canvas.height * .94 - (visible.length - 1 - i) * size * 1.2, canvas.width * .88));
    };
    draw(0);
    recorder.start();
    const start = performance.now();
    const tick = now => {
      const elapsed = (now - start) / 1000;
      if (signal.aborted || elapsed >= plan.duration) {
        if (recorder.state !== 'inactive') recorder.stop();
        return;
      }
      draw(elapsed);
      $('#adProgress').value = elapsed / plan.duration;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  });
}
async function generateAdVideo() {
  if (adBusy) return;
  if (!adPlan) buildAdPlan();
  if (!adPlan) return;
  clearAdResult();
  stopAdPreview();
  const token = ++adRequest;
  adController = new AbortController();
  const signal = adController.signal;
  adBusy = true;
  $('#generateAd').disabled = true;
  const progress = $('#adProgress');
  progress.removeAttribute('value');
  progress.max = 1;
  adStatus('Submitting video request…', 'busy');
  try {
    let result;
    try {
      if (location.protocol === 'file:' || !navigator.onLine) {
        const error = new Error('Local environment');
        error.code = 'UNCONFIGURED';
        throw error;
      }
      result = await videoRequest({ action: 'generate', ...adPlan, images: adImages.map(image => image.src) }, signal);
    } catch (error) {
      if (signal.aborted) throw error;
      // Only an explicit configuration state or an unreachable connection
      // permits the local export. Provider errors remain visible for retry.
      if (error.code !== 'UNCONFIGURED' && !(error instanceof TypeError) && navigator.onLine) throw error;
      adStatus('Exporting a silent local WebM preview…', 'busy');
      progress.value = 0;
      const blob = await recordLocalAd(signal);
      if (token !== adRequest) return;
      showAdVideo(URL.createObjectURL(blob), true);
      adStatus('Local preview export ready.');
      return;
    }
    const jobId = result.jobId;
    if (result.status === 'failed') throw new Error(result.error || 'Video generation failed. Please retry.');
    for (let attempt = 0; !result.videoUrl && jobId && attempt < 120; attempt++) {
      if (token !== adRequest) return;
      if (result.status === 'failed') throw new Error('Video generation failed.');
      if (result.status === 'completed') throw new Error('The video URL was not returned.');
      if (Number.isFinite(result.progress)) progress.value = Math.max(0, Math.min(1, result.progress / 100));
      else progress.removeAttribute('value');
      adStatus(result.status === 'queued' ? 'Video queued…' : 'Video processing…', 'busy');
      await new Promise(resolve => setTimeout(resolve, 2000));
      if (token !== adRequest) return;
      result = await videoRequest({ action: 'status', jobId }, signal);
    }
    if (token !== adRequest) return;
    if (result.status === 'failed') throw new Error(result.error || 'Video generation failed. Please retry.');
    if (!result.videoUrl) throw new Error('No video was returned yet.');
    const url = new URL(result.videoUrl, location.href);
    if (!['https:', 'http:'].includes(url.protocol)) throw new Error('Invalid video URL.');
    showAdVideo(url.href);
    adStatus('Video ready.');
  } catch (error) {
    if (token !== adRequest) return;
    adStatus(error.name === 'AbortError' ? 'Video request cancelled.' : (error.message || 'Video generation failed.'), 'failed');
  } finally {
    if (token === adRequest) {
      adBusy = false;
      adController = null;
      $('#generateAd').disabled = false;
    }
  }
}
$('#makeAdPlan').onclick = buildAdPlan;
$('#copyAdPlan').onclick = () => adPlan && copy(adPlanText());
$('#saveAdPlan').onclick = () => adPlan && saveNote(adPlanText());
$('#previewAd').onclick = playAdPreview;
$('#adStop').onclick = stopAdPreview;
$('#generateAd').onclick = generateAdVideo;
$('#cancelAd').onclick = () => {
  cancelAdWork();
  adStatus('Cancelled. A remote job may continue at the provider.', 'cancelled');
};
$('#retryAd').onclick = generateAdVideo;
$('#downloadAd').onclick = async event => {
  const download = $('#downloadAd');
  if (!adResultUrl || adLocalUrl || download.dataset.direct) return;
  event.preventDefault();
  const url = adResultUrl;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error('Download unavailable');
    const blob = await response.blob();
    const blobUrl = URL.createObjectURL(blob);
    const extension = blob.type.includes('webm') ? 'webm' : 'mp4';
    const link = Object.assign(document.createElement('a'), { href: blobUrl, download: 'product-ad-video.' + extension });
    link.click();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
  } catch {
    download.dataset.direct = 'true';
    download.target = '_blank';
    download.rel = 'noopener';
    download.textContent = 'Open video to save';
    toast('The provider limits direct downloads. Open the video to save it.');
  }
};

/* ---------- Settings and preferences ---------- */
const PREFS_KEY = 'creatorStudioPreferences';
const defaults = {
  theme: 'system', personal: false, developer: false, avatar: '✦',
  readReplies: false, autoplay: false, previewLinks: false, locationMode: 'auto', city: ''
};
let savedPrefs = {};
try { savedPrefs = JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch { /* Use defaults. */ }
const studioPrefs = { ...defaults };
for (const key of ['personal', 'developer', 'readReplies', 'autoplay', 'previewLinks']) {
  if (typeof savedPrefs[key] === 'boolean') studioPrefs[key] = savedPrefs[key];
}
if (['light', 'dark', 'system'].includes(savedPrefs.theme)) studioPrefs.theme = savedPrefs.theme;
if (['auto', 'manual'].includes(savedPrefs.locationMode)) studioPrefs.locationMode = savedPrefs.locationMode;
if (typeof savedPrefs.city === 'string') studioPrefs.city = savedPrefs.city.slice(0, 80);
if (['✦', '🌿', '🌙', '🎨', '🪐'].includes(savedPrefs.avatar)
  || (typeof savedPrefs.avatar === 'string' && /^data:image\/png;base64,[a-z0-9+/=]+$/i.test(savedPrefs.avatar) && savedPrefs.avatar.length < 100000)) {
  studioPrefs.avatar = savedPrefs.avatar;
}
let importedMemory = '', usageCount = 0;
const activityLog = [];
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
function savePreferences() {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(studioPrefs)); } catch { toast('Preferences could not be saved on this device.'); }
  applyPreferences();
}
function applyPreferences() {
  const dark = studioPrefs.theme === 'dark' || (studioPrefs.theme === 'system' && systemTheme.matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $$('input[name="theme"]').forEach(input => { input.checked = input.value === studioPrefs.theme; });
  $('#themeSummary').textContent = studioPrefs.theme[0].toUpperCase() + studioPrefs.theme.slice(1);
  $('#personalIntelligence').checked = studioPrefs.personal;
  $('#developerMode').checked = studioPrefs.developer;
  $('#debugPanel').hidden = !studioPrefs.developer;
  const avatar = $('#profileAvatar');
  avatar.replaceChildren();
  if (studioPrefs.avatar.startsWith('data:')) avatar.append(Object.assign(el('img'), { src: studioPrefs.avatar, alt: '' }));
  else avatar.textContent = studioPrefs.avatar;
  $('#avatarSummary').textContent = studioPrefs.avatar.startsWith('data:') ? 'Custom' : studioPrefs.avatar;
  $('#locationSummary').textContent = studioPrefs.locationMode === 'auto' ? 'Automatic' : (studioPrefs.city || 'Manual');
  $('#usageSummary').textContent = usageCount + ' requests this session';
}
function recordStudioActivity(label) {
  usageCount++;
  activityLog.unshift(new Date().toLocaleTimeString() + ' · ' + label);
  activityLog.splice(30);
  $('#debugLog').textContent = activityLog.join('\n');
  $('#usageSummary').textContent = usageCount + ' requests this session';
}
systemTheme.addEventListener('change', applyPreferences);
$$('input[name="theme"]').forEach(input => input.onchange = () => { studioPrefs.theme = input.value; savePreferences(); });
$('#personalIntelligence').onchange = event => { studioPrefs.personal = event.target.checked; savePreferences(); };
$('#developerMode').onchange = event => { studioPrefs.developer = event.target.checked; savePreferences(); };
$('#debugClear').onclick = () => { activityLog.length = 0; $('#debugLog').textContent = ''; };

function openDetail(title, ...content) {
  $('#detailTitle').textContent = title;
  $('#detailBody').replaceChildren(...content);
  if (!$('#settingsDetail').open) $('#settingsDetail').showModal();
}
const detailText = text => el('p', '', text);
function preferenceToggle(label, key) {
  const row = el('label', 'setting-item');
  const input = Object.assign(el('input'), { type: 'checkbox', checked: studioPrefs[key] });
  input.onchange = () => { studioPrefs[key] = input.checked; savePreferences(); };
  row.append(el('span', '', label), input);
  return row;
}
function showSetting(name) {
  switch (name) {
    case 'usage':
      openDetail('Usage limits', detailText(usageCount + ' AI and video requests initiated in this session.'),
        detailText('Netlify and your configured providers apply their own quotas. Hemex cannot read your remaining provider allowance.'));
      break;
    case 'upgrade': {
      const link = Object.assign(el('a', '', 'Visit Google One'), { href: 'https://one.google.com/', target: '_blank', rel: 'noopener noreferrer' });
      openDetail('Google AI Plus', detailText('Google manages AI Plus subscriptions. Plans and availability are shown on Google One.'), link);
      break;
    }
    case 'avatar': {
      const choices = el('div', 'avatar-choices');
      ['✦', '🌿', '🌙', '🎨', '🪐'].forEach(symbol => choices.append(btn(symbol, () => {
        studioPrefs.avatar = symbol; savePreferences(); toast('Avatar updated');
      })));
      const upload = Object.assign(el('input'), { type: 'file', accept: 'image/*' });
      upload.onchange = () => {
        const file = upload.files[0];
        if (!file || !file.type.startsWith('image/') || file.size > 5 * 1024 * 1024) { toast('Choose an image under 5 MB.'); return; }
        const image = new Image(), url = URL.createObjectURL(file);
        image.onload = () => {
          try {
            const canvas = document.createElement('canvas'); canvas.width = canvas.height = 96;
            const context = canvas.getContext('2d');
            const side = Math.min(image.width, image.height);
            context.drawImage(image, (image.width-side)/2, (image.height-side)/2, side, side, 0, 0, 96, 96);
            studioPrefs.avatar = canvas.toDataURL('image/png'); savePreferences(); toast('Avatar updated');
          } catch { toast('That image could not be used.'); }
          URL.revokeObjectURL(url);
        };
        image.onerror = () => { URL.revokeObjectURL(url); toast('That image could not be opened.'); };
        image.src = url;
      };
      const label = el('label', 'detail-field', 'Custom avatar'); label.append(upload);
      openDetail('Avatar', detailText('Choose a preset or upload an image from your device.'), choices, label);
      break;
    }
    case 'tasks':
      openDetail('Task settings', preferenceToggle('Read chat replies aloud', 'readReplies'),
        preferenceToggle('Play video previews automatically', 'autoplay'));
      break;
    case 'browser':
      openDetail('Browser', preferenceToggle('Preview links before opening', 'previewLinks'),
        detailText('When enabled, links in replies open a preview with the destination address.'));
      break;
    case 'shortcuts':
      openDetail('Keyboard shortcuts', detailText('Ctrl+/ opens keyboard shortcuts.'), detailText('Escape closes a dialog or the navigation drawer.'));
      break;
    case 'memory': {
      const text = Object.assign(el('textarea'), { rows: 6, maxLength: 4000, value: importedMemory, placeholder: 'Paste context to use in this session' });
      const file = Object.assign(el('input'), { type: 'file', accept: '.txt,text/plain' });
      file.onchange = async () => {
        const selected = file.files[0];
        if (!selected || selected.size > 16000) { toast('Choose a text file under 16 KB.'); return; }
        try { text.value = (await selected.text()).slice(0, 4000); } catch { toast('Could not read that file.'); }
      };
      const save = btn('Use this memory for this session', () => {
        importedMemory = text.value.trim().slice(0, 4000);
        toast(importedMemory ? 'Session memory updated' : 'Session memory cleared');
        $('#settingsDetail').close();
      });
      openDetail('Import memory to Gemini', detailText('Paste text or choose a text file. Memory stays in this page session and is sent with live chat requests only when Personal Intelligence is enabled. This does not import into your Google account.'), text, file, save);
      break;
    }
    case 'links':
      openDetail('Your public links', detailText('There are no public links managed by Hemex in this session.'));
      break;
    case 'feedback': {
      const text = Object.assign(el('textarea'), { rows: 5, maxLength: 2000, placeholder: 'Describe your feedback' });
      const draft = btn('Open email draft', () => {
        if (!text.value.trim()) { text.focus(); return; }
        location.href = 'mailto:?subject=' + encodeURIComponent('Hemex feedback') + '&body=' + encodeURIComponent(text.value.trim());
      });
      openDetail('Send feedback', detailText('Write feedback, then copy it or open an email draft and choose a recipient.'), text,
        btn('Copy feedback', () => text.value.trim() ? copy(text.value.trim()) : text.focus()), draft);
      break;
    }
    case 'help':
      openDetail('Help', detailText('Use Chat for replies and images, Storyboard for scenes, and Product Ad for video plans and exports. Save useful responses to Notes.'),
        detailText('Live AI requires the Gemini Netlify function and its server environment variable.'));
      break;
    case 'location': {
      const mode = Object.assign(el('select'), { ariaLabel: 'Location mode' });
      for (const [value, label] of [['auto', 'Automatic from device time zone'], ['manual', 'Manual city']]) {
        mode.append(Object.assign(el('option', '', label), { value }));
      }
      mode.value = studioPrefs.locationMode;
      const city = Object.assign(el('input'), { type: 'text', maxLength: 80, placeholder: 'City', value: studioPrefs.city });
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      const approximate = zone.split('/').pop().replace(/_/g, ' ') || 'Unknown';
      city.hidden = mode.value !== 'manual';
      mode.onchange = () => { city.hidden = mode.value !== 'manual'; };
      openDetail('Location', detailText('Automatic uses the device time zone for an approximate city. Current estimate ' + approximate + '.'),
        mode, city, btn('Save location', () => {
          if (mode.value === 'manual' && !city.value.trim()) { city.focus(); return; }
          studioPrefs.locationMode = mode.value; studioPrefs.city = city.value.trim(); savePreferences(); $('#settingsDetail').close();
        }));
      break;
    }
    case 'history': {
      const messages = [...log.querySelectorAll('.msg pre')].map(node => node.textContent);
      openDetail('Gemini history', detailText('Hemex chat history for this page. Google account activity is managed separately.'),
        el('pre', 'history-preview', messages.length ? messages.join('\n\n') : 'No chat messages in this session.'),
        btn('Clear chat history', () => { $('#clearChat').click(); if (!log.children.length) $('#settingsDetail').close(); }));
      break;
    }
  }
}
$$('[data-setting]').forEach(button => button.onclick = () => showSetting(button.dataset.setting));
$('#detailClose').onclick = () => $('#settingsDetail').close();
document.addEventListener('keydown', event => {
  if ((event.ctrlKey || event.metaKey) && event.key === '/') {
    event.preventDefault();
    if (!$('#settingsDialog').open) $('#settingsDialog').showModal();
    showSetting('shortcuts');
  }
});
function messageText(text) {
  const pre = el('pre');
  const pattern = /https?:\/\/[^\s<>]+/g;
  let last = 0;
  for (const match of text.matchAll(pattern)) {
    const url = match[0].replace(/[.,!?;:)]+$/, '');
    pre.append(document.createTextNode(text.slice(last, match.index)));
    const link = Object.assign(el('a', '', url), { href: url, target: '_blank', rel: 'noopener noreferrer' });
    link.onclick = event => {
      if (!studioPrefs.previewLinks) return;
      event.preventDefault();
      openDetail('Link preview', detailText(url),
        Object.assign(el('a', '', 'Open link in new tab'), { href: url, target: '_blank', rel: 'noopener noreferrer' }));
    };
    pre.append(link);
    last = match.index + url.length;
  }
  pre.append(document.createTextNode(text.slice(last)));
  return pre;
}
applyPreferences();

/* ---------- Start ---------- */
renderNotes();
show();

/* ---------- Image Studio ---------- */
const studioCategories = ['Featured', 'Holiday', 'Restyle', 'Design', 'Visualise', 'By creators'];
const studioPresets = [
  { id: 'king', title: 'KING film poster', tag: 'Cinematic poster', categories: ['Featured', 'Design', 'By creators'], ratio: '2:3',
    prompt: 'Create an original cinematic film poster titled KING. A solitary figure stands before a vast city at sunset, with dramatic backlighting and bold title typography.',
    style: 'Epic theatrical key art, warm gold and deep charcoal, atmospheric haze' },
  { id: 'festival', title: 'Festival lights', tag: 'Holiday', categories: ['Featured', 'Holiday', 'By creators'], ratio: '3:4',
    prompt: 'Create a festive evening scene with glowing lanterns, marigold garlands and warm lights reflected in a courtyard.',
    style: 'Rich jewel tones, luminous bokeh, elegant editorial photography' },
  { id: 'portrait', title: 'Editorial portrait', tag: 'Restyle', categories: ['Featured', 'Restyle', 'By creators'], ratio: '3:4',
    prompt: 'Create a contemporary editorial portrait with sculptural lighting and a clean studio backdrop.',
    style: 'Fashion magazine photography, soft shadows, muted lavender and coral' },
  { id: 'product', title: 'Product concept', tag: 'Design', categories: ['Featured', 'Design'], ratio: '1:1',
    prompt: 'Create a premium product campaign image of a minimalist skincare bottle on a sculptural pedestal.',
    style: 'High-end studio still life, pale mint, precise highlights and glass reflections' },
  { id: 'dream', title: 'Dreamscape', tag: 'Visualise', categories: ['Featured', 'Visualise', 'Restyle'], ratio: '16:9',
    prompt: 'Visualise an otherworldly mountain valley with a luminous moon and a reflective river.',
    style: 'Dreamlike landscape illustration, midnight indigo and electric blue' },
  { id: 'postcard', title: 'Holiday postcard', tag: 'Holiday', categories: ['Holiday', 'Design'], ratio: '4:3',
    prompt: 'Design a warm holiday postcard of a cozy snow-covered cabin beneath a starry sky.',
    style: 'Vintage illustrated travel print, evergreen and warm cream' },
  { id: 'collage', title: 'Paper collage', tag: 'Creator preset', categories: ['By creators', 'Restyle', 'Design'], ratio: '1:1',
    prompt: 'Create an abstract paper collage with layered cutout shapes and tactile edges.',
    style: 'Playful handmade cut paper, vermilion, blush and cobalt' },
  { id: 'chart', title: 'Data visualisation', tag: 'Visualise', categories: ['Visualise', 'Design'], ratio: '16:9',
    prompt: 'Create a clear conceptual infographic showing the growth of a fictional garden over four seasons.',
    style: 'Minimal modern information design, precise geometric forms and restrained colors' }
];

// Original vector illustrations keep template previews available without remote assets.
const studioArt = {
  king: '<rect width="240" height="300" fill="url(#bg~)"/><circle cx="120" cy="111" r="64" fill="#ffb14c" opacity=".32"/><circle cx="120" cy="111" r="44" fill="#ffcf7b"/><path d="M0 174 21 165 21 141 34 141 34 160 46 153 46 125 56 125 56 151 73 145 73 134 84 134 84 144 99 138 99 166 140 163 140 141 154 141 154 132 165 132 165 151 182 147 182 123 197 123 197 153 214 146 214 137 230 137 230 156 240 152V235H0Z" fill="#49312b"/><path d="M0 195Q54 167 95 180T240 172V300H0Z" fill="#261e22"/><path d="M102 169q-7-18 6-25 13-5 19 8l-2 15 14 13 10 48-17 6-5-32-2 49h-37l4-48-9 26-14-7 13-45Z" fill="#11151c"/><path d="M105 149q12-10 23 3l-6-13-13 1Z" fill="#17151a"/><text x="120" y="35" text-anchor="middle" fill="#f8d89e" font-size="9" letter-spacing="4">A CINEMATIC TALE</text><text x="120" y="270" text-anchor="middle" fill="#ffcf83" font-size="42" font-weight="800" letter-spacing="7">KING</text>',
  festival: '<rect width="240" height="300" fill="url(#bg~)"/><path d="M0 39Q120 95 240 36M0 84Q120 124 240 78" fill="none" stroke="#ffe0a2" stroke-width="2"/><g fill="#ffc35f"><circle cx="20" cy="47" r="4"/><circle cx="48" cy="57" r="4"/><circle cx="78" cy="65" r="5"/><circle cx="111" cy="68" r="5"/><circle cx="145" cy="67" r="5"/><circle cx="179" cy="61" r="4"/><circle cx="214" cy="48" r="4"/><circle cx="34" cy="98" r="4"/><circle cx="77" cy="109" r="4"/><circle cx="120" cy="112" r="5"/><circle cx="163" cy="106" r="4"/><circle cx="207" cy="94" r="4"/></g><path d="M0 220Q120 186 240 218V300H0Z" fill="#421f37"/><g fill="#e99a42"><path d="M42 228q15 22 30 0Z"/><path d="M97 243q23 26 46 0Z"/><path d="M171 222q16 22 32 0Z"/></g><g fill="#ffe7a3"><path d="M57 227q-9-10 1-23 9 15-1 23"/><path d="M120 241q-12-13 1-30 12 18-1 30"/><path d="M187 220q-9-11 1-23 9 16-1 23"/></g>',
  portrait: '<rect width="240" height="300" fill="url(#bg~)"/><circle cx="171" cy="80" r="54" fill="#ffd0be" opacity=".65"/><path d="M53 300q7-65 38-87l20-13-2-33 43-2-2 39q42 20 58 96Z" fill="#443857"/><path d="M100 88q34-32 61 0 18 26 4 62l-12 35-25 13-24-18-16-33q-17-37 12-59Z" fill="#c47e70"/><path d="M88 144q-21-38 0-70 31-40 72-13 35 21 19 75l-12 17-3-47q-28 2-53-20-2 30-23 58Z" fill="#362a43"/><path d="M112 135q10-5 19 0m17-4 10-2m-28 27q10 5 18-1" fill="none" stroke="#603e4b" stroke-width="3"/><path d="M99 219l29 43 25-45 20 14-23 69H89l-9-65Z" fill="#e7acaa"/>',
  product: '<rect width="240" height="300" fill="url(#bg~)"/><path d="M0 236 240 190v110H0Z" fill="#72aca4"/><path d="M34 229 120 209l90 20-84 26Z" fill="#d2e8db"/><path d="M34 229v30l92 25v-29Z" fill="#97c4b4"/><path d="M126 255l84-26v30l-84 25Z" fill="#6fa69a"/><rect x="88" y="98" width="62" height="125" rx="14" fill="#dff3e6"/><rect x="98" y="78" width="42" height="25" rx="5" fill="#446b62"/><path d="M94 117v84" stroke="#fff" opacity=".8" stroke-width="5"/><rect x="98" y="143" width="43" height="38" rx="2" fill="#a3c9b8"/><path d="M107 155h25m-21 6h17m-12 6h8" stroke="#42675d" stroke-width="2"/>',
  dream: '<rect width="240" height="300" fill="url(#bg~)"/><circle cx="151" cy="86" r="37" fill="#d4e5ff"/><path d="M0 175 47 94l30 44 35-56 52 81 32-36 44 48v125H0Z" fill="#5a68b1"/><path d="m0 193 44-38 43 37 34-39 46 42 39-29 34 23v111H0Z" fill="#343f83"/><path d="M0 222q53-23 111-3t129-5v86H0Z" fill="#222958"/><path d="M102 219q57 10 30 26t35 55h-68q-36-29 15-53t-12-28Z" fill="#7892d9"/>',
  postcard: '<rect width="240" height="300" fill="url(#bg~)"/><circle cx="172" cy="72" r="25" fill="#f8e9be"/><path d="M0 178 49 100l43 65 39-47 109 63v119H0Z" fill="#729390"/><path d="m0 208 48-19 48 12 53-25 91 32v92H0Z" fill="#e1e6d6"/><path d="M64 213v-50l40-33 42 33v50Z" fill="#8b4335"/><path d="m53 166 50-42 54 42-9 7-45-35-43 35Z" fill="#f5ead9"/><rect x="83" y="177" width="18" height="22" fill="#ffd27f"/><rect x="115" y="178" width="17" height="35" fill="#56392e"/><path d="M12 226 31 168l20 58Zm165 1 22-70 25 70Z" fill="#27564d"/>',
  collage: '<rect width="240" height="300" fill="url(#bg~)"/><path d="m-20 92 128-59 67 76-119 63Z" fill="#e65d48"/><circle cx="163" cy="103" r="48" fill="#f4ad98"/><path d="m35 196 93-62 54 63-96 66Z" fill="#294d9b"/><path d="m131 186 81-40 48 82-77 53Z" fill="#f3cb85"/><path d="M19 250q48-51 85-31l-32 81H0Z" fill="#ba3d3b"/>',
  chart: '<rect width="240" height="300" fill="url(#bg~)"/><g stroke="#a7c9c7" opacity=".5"><path d="M30 70h180M30 110h180M30 150h180M30 190h180M30 230h180"/></g><g fill="#5ca99a"><rect x="39" y="175" width="28" height="55" rx="4"/><rect x="83" y="148" width="28" height="82" rx="4"/><rect x="127" y="112" width="28" height="118" rx="4"/><rect x="171" y="72" width="28" height="158" rx="4"/></g><path d="m53 154 44-32 44-34 44-39" fill="none" stroke="#f1aa72" stroke-width="5" stroke-linecap="round"/>'
};
const studioColors = {
  king: ['#171821', '#815039'], festival: ['#27152e', '#a23e56'], portrait: ['#826c94', '#d99e9c'],
  product: ['#d5eee0', '#84b7ad'], dream: ['#151a47', '#6974c6'], postcard: ['#314f56', '#9bb2a5'],
  collage: ['#f3d1b8', '#d98372'], chart: ['#18383c', '#356b6d']
};
function studioArtwork(id) {
  const colors = studioColors[id];
  return '<svg viewBox="0 0 240 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="bg' + id + '" x2=".8" y2="1"><stop stop-color="' + colors[0] + '"/><stop offset="1" stop-color="' + colors[1] + '"/></linearGradient></defs>' + studioArt[id].replaceAll('~', id) + '</svg>';
}

let studioCategory = 'Featured', studioSelected = '', studioReference = '', studioRefRevision = 0;
let studioGenerating = false, studioReferenceLoading = false;
function studioStatus(message = '', kind = '') {
  $('#studioStatus').textContent = message;
  $('#studioStatus').dataset.kind = kind;
}
function updateStudioButton() {
  const busy = studioGenerating || studioReferenceLoading;
  $('#studioGenerate').disabled = busy;
  $('#studioGenerate').setAttribute('aria-busy', String(studioGenerating));
}
function renderStudioCards() {
  const container = $('#studioTemplates');
  container.replaceChildren();
  for (const preset of studioPresets.filter(item => item.categories.includes(studioCategory))) {
    const card = btn('', () => {
      studioSelected = preset.id;
      $('#studioPrompt').value = preset.prompt + ' Style: ' + preset.style + '.';
      $('#studioAspect').value = preset.ratio;
      renderStudioCards();
      studioStatus('Template added. Customize the prompt or generate an image.');
      $('#studioPrompt').focus();
    });
    card.className = 'studio-template';
    card.setAttribute('aria-pressed', String(studioSelected === preset.id));
    const art = el('span', 'studio-art');
    art.innerHTML = studioArtwork(preset.id);
    const caption = el('span', 'studio-card-caption');
    caption.append(el('strong', '', preset.title), el('small', '', preset.tag));
    card.append(art, caption);
    container.append(card);
  }
}
function renderStudioCategories() {
  const nav = $('#studioCategories');
  nav.replaceChildren();
  for (const category of studioCategories) {
    const button = btn(category, () => {
      studioCategory = category;
      if (!studioPresets.find(item => item.id === studioSelected)?.categories.includes(category)) studioSelected = '';
      renderStudioCategories();
      renderStudioCards();
      [...nav.children].find(item => item.textContent === category)?.focus();
    });
    button.setAttribute('aria-pressed', String(category === studioCategory));
    nav.append(button);
  }
}
function setStudioReference(url) {
  studioRefRevision++;
  studioReference = url || '';
  studioReferenceLoading = false;
  $('#studioReference').hidden = !studioReference;
  if (studioReference) $('#studioReferencePreview').src = studioReference;
  else $('#studioReferencePreview').removeAttribute('src');
  $('#studioFile').value = '';
  updateStudioButton();
}
function normalizeStudioImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      try {
        const scale = Math.min(1, 1600 / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let data = canvas.toDataURL('image/jpeg', .86);
        if (data.length > 4_400_000) data = canvas.toDataURL('image/jpeg', .65);
        if (data.length > 4_400_000) throw new Error('Reference photo is too large.');
        resolve(data);
      } catch (error) { reject(error); }
    };
    image.onerror = () => reject(new Error('That photo could not be opened.'));
    image.src = src;
  });
}
function pickStudioPhoto() {
  $('#studioFile').value = '';
  $('#studioFile').click();
}
$('#studioHero').onclick = pickStudioPhoto;
$('#studioAttach').onclick = pickStudioPhoto;
$('#studioFile').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 15 * 1024 * 1024) {
    studioStatus('Choose a PNG, JPEG, or WebP photo under 15 MB.', 'error');
    return;
  }
  const revision = ++studioRefRevision;
  const url = URL.createObjectURL(file);
  studioReferenceLoading = true; updateStudioButton();
  studioStatus('Preparing reference photo…');
  try {
    const image = await normalizeStudioImage(url);
    if (revision !== studioRefRevision) return;
    setStudioReference(image);
    studioStatus('Reference photo attached.');
    $('#studioPrompt').focus();
  } catch {
    if (revision === studioRefRevision) studioStatus('That photo could not be opened. Try another image.', 'error');
  } finally {
    URL.revokeObjectURL(url);
    if (revision === studioRefRevision) { studioReferenceLoading = false; updateStudioButton(); }
  }
};
$('#studioRemoveReference').onclick = () => { setStudioReference(''); studioStatus('Reference photo removed.'); };
function openStudioEditor(url) {
  if (!url) return;
  const revision = ++editorRevision;
  const image = new Image();
  image.onload = () => {
    if (revision !== editorRevision) return;
    editorDestination = 'studio';
    source = image; TOOL.reset(); clearHistory(); showEditor();
  };
  image.onerror = () => studioStatus('That image could not be opened in the editor.', 'error');
  image.src = url;
}
$('#studioEditReference').onclick = () => openStudioEditor(studioReference);
function showStudioResult(url, provider) {
  const content = $('#studioResultContent');
  const image = Object.assign(el('img'), { src: url, alt: 'Generated image' });
  const actions = el('div', 'studio-result-actions');
  const download = Object.assign(el('a', '', 'Download'), {
    href: url, download: 'studio-image.' + (url.startsWith('data:image/jpeg') ? 'jpg' : 'png')
  });
  actions.append(download,
    btn('Use as reference', async () => {
      try {
        const normalized = await normalizeStudioImage(url);
        setStudioReference(normalized); studioStatus('Generated image added as a reference.');
        $('#studioPrompt').focus();
      } catch { studioStatus('Could not prepare that image as a reference.', 'error'); }
    }),
    btn('Edit image', () => openStudioEditor(url)),
    el('small', '', provider === 'openai' ? 'OpenAI' : 'Gemini')
  );
  content.replaceChildren(image, actions);
  $('#studioResults').hidden = false;
}
$('#studioPrompt').addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault(); $('#studioForm').requestSubmit();
  }
});
$('#studioForm').onsubmit = async event => {
  event.preventDefault();
  if (studioGenerating || studioReferenceLoading) return;
  const prompt = $('#studioPrompt').value.trim();
  if (!prompt) { studioStatus('Describe the image you want to create first.', 'error'); $('#studioPrompt').focus(); return; }
  const localLiveServer = location.protocol === 'file:' ||
    (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && ['5500', '5501'].includes(location.port));
  if (!navigator.onLine || localLiveServer) {
    studioStatus('Image API not configured on this server. Run with Netlify Functions and set an image API key.', 'error');
    return;
  }
  studioGenerating = true; updateStudioButton();
  studioStatus('Generating your image…');
  try {
    const reference = studioReference ? await normalizeStudioImage(studioReference) : null;
    const response = await fetch('/.netlify/functions/image-gen', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, aspectRatio: $('#studioAspect').value, referenceImage: reference })
    });
    const data = await response.json().catch(() => null);
    if (!data || response.status === 404 || response.status === 405) throw new Error('Image API not configured on this server.');
    if (!response.ok) throw new Error(data.error || 'Image generation failed. Please try again.');
    const url = data.base64Data && /^image\/(png|jpeg|webp)$/.test(data.mimeType || '')
      ? 'data:' + data.mimeType + ';base64,' + data.base64Data : '';
    if (!url) throw new Error('The image service returned no image. Please try again.');
    await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = resolve; image.onerror = () => reject(new Error('The generated image could not be opened.'));
      image.src = url;
    });
    showStudioResult(url, data.provider);
    studioStatus('Image ready.');
    $('#studioResults').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (error) {
    studioStatus(error instanceof TypeError ? 'Image API not configured on this server or unavailable.' : error.message, 'error');
  } finally {
    studioGenerating = false; updateStudioButton();
  }
};
renderStudioCategories();
renderStudioCards();
