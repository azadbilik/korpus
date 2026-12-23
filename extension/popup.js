import { createRestorer } from './restorer.js';

const t = (k) => chrome.i18n.getMessage(k);
document.querySelectorAll('[data-i18n]').forEach((e) => { e.textContent = t(e.dataset.i18n); });
document.querySelectorAll('[data-i18n-placeholder]').forEach((e) => { e.placeholder = t(e.dataset.i18nPlaceholder); });
document.querySelectorAll('[data-i18n-empty]').forEach((e) => { e.dataset.empty = t(e.dataset.i18nEmpty); });

const input = document.getElementById('in');
const out = document.getElementById('out');
const status = document.getElementById('status');
status.textContent = t('loading');
const ready = Promise.all([
  fetch('model/restorer.json').then((r) => r.json()),
  fetch('model/restorer.bin').then((r) => r.arrayBuffer()),
]).then(([meta, bin]) => createRestorer(meta, bin));

let fixed = '';
let timer;
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
async function run() {
  const r = await ready;
  status.textContent = t('ready');
  const text = input.value;
  fixed = r.restore(text);
  const a = [...text];
  out.innerHTML = [...fixed].map((c, i) => (c !== a[i] ? `<b style="color:var(--accent)">${esc(c)}</b>` : esc(c))).join('');
}
input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 250); });
document.getElementById('copy').addEventListener('click', async () => {
  await navigator.clipboard.writeText(fixed);
  status.textContent = t('copied');
});
ready.then(() => { status.textContent = t('ready'); });
input.focus();
