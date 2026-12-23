// Puts ə ı ö ü ş ç ğ back into the selected text or the focused text field, from the context menu
// or the keyboard shortcut. The model runs here, in the extension: nothing leaves the device.
// Page code is injected only when asked (activeTab + scripting), so the extension reads no page
// until the user calls it there.
import { createRestorer } from './restorer.js';

let ready;
const restorer = () => (ready ??= Promise.all([
  fetch(chrome.runtime.getURL('model/restorer.json')).then((r) => r.json()),
  fetch(chrome.runtime.getURL('model/restorer.bin')).then((r) => r.arrayBuffer()),
]).then(([meta, bin]) => createRestorer(meta, bin)));

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: 'fix', title: chrome.i18n.getMessage('menu'), contexts: ['editable', 'selection'] });
});
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'fix' && tab?.id != null) fix(tab.id, [info.frameId ?? 0]);
});
chrome.commands.onCommand.addListener((command, tab) => {
  if (command === 'fix' && tab?.id != null) fix(tab.id);
});

const words = () => Object.fromEntries(['working', 'copy', 'copied', 'close', 'nothing'].map((k) => [k, chrome.i18n.getMessage(k)]));

self.fix = fix; // reachable from the service worker console, for testing

async function fix(tabId, frameIds) {
  const target = frameIds ? { tabId, frameIds } : { tabId, allFrames: true };
  let found;
  try {
    found = (await chrome.scripting.executeScript({ target, func: grab, args: [words()] })).find((r) => r.result);
  } catch {
    return; // a page the extension may not touch (the browser's own pages, the web store)
  }
  if (!found) {
    await chrome.scripting.executeScript({ target: { tabId }, func: toast, args: [words(), null] });
    return;
  }
  const r = await restorer();
  const out = r.restore(found.result.text);
  await chrome.scripting.executeScript({ target: { tabId, frameIds: [found.frameId] }, func: put, args: [out, found.result.mode, words()] });
}

// --- Injected into the page: each function must stand alone ---

/** The text to fix: the field's selection, else the whole field; or a selection on the page */
function grab(w) {
  if (!document.hasFocus()) return null;
  const el = document.activeElement;
  const field = el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && /^(text|search|email|url|)$/i.test(el.type)));
  let result = null;
  if (field) {
    if (el.selectionStart === el.selectionEnd) el.select();
    result = { text: el.value.slice(el.selectionStart, el.selectionEnd), mode: 'field' };
  } else if (el && el.isContentEditable) {
    const sel = getSelection();
    if (sel.isCollapsed) {
      const range = document.createRange();
      range.selectNodeContents(el.closest('[contenteditable]:not([contenteditable="false"])') ?? el);
      sel.removeAllRanges();
      sel.addRange(range);
    }
    result = { text: sel.toString(), mode: 'editable' };
  } else {
    const text = getSelection().toString();
    if (text.trim()) result = { text, mode: 'page' };
  }
  if (!result || !result.text.trim()) return null;
  // A note while the model works on long text
  if (result.text.length > 300) {
    const n = document.createElement('div');
    n.id = 'azadbilik-herfler-wait';
    n.textContent = w.working;
    n.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;padding:8px 12px;background:#1a1410;color:#f4efe6;font:14px system-ui,sans-serif;border-radius:8px;box-shadow:0 4px 16px rgba(0,0,0,.25)';
    document.documentElement.append(n);
  }
  return result;
}

/** Writes the fixed text back where it came from, as typing would (so undo works) */
function put(out, mode, w) {
  document.getElementById('azadbilik-herfler-wait')?.remove();
  if (mode === 'page') {
    // Not editable: show it with a copy button
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:min(32rem,calc(100vw - 32px));max-height:50vh;overflow:auto;padding:12px 14px;background:#f8f5ef;color:#1a1410;font:15px/1.5 Georgia,serif;border:1px solid #e2dbd0;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.2);white-space:pre-wrap';
    const p = document.createElement('div');
    p.textContent = out;
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:8px;margin-top:10px;font:13px system-ui,sans-serif';
    const btn = (label, fn) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'padding:4px 10px;border:1px solid #c9bfb2;border-radius:6px;background:#fff;color:#1a1410;cursor:pointer';
      b.onclick = fn;
      bar.append(b);
      return b;
    };
    const copy = btn(w.copy, async () => { await navigator.clipboard.writeText(out); copy.textContent = w.copied; });
    btn(w.close, () => box.remove());
    box.append(p, bar);
    document.documentElement.append(box);
    return;
  }
  const el = document.activeElement;
  el.focus();
  if (!document.execCommand('insertText', false, out) && mode === 'field') {
    el.setRangeText(out, el.selectionStart, el.selectionEnd, 'end');
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

/** A short note when there is nothing to fix */
function toast(w) {
  const n = document.createElement('div');
  n.textContent = w.nothing;
  n.style.cssText = 'position:fixed;z-index:2147483647;right:16px;bottom:16px;padding:8px 12px;background:#1a1410;color:#f4efe6;font:14px system-ui,sans-serif;border-radius:8px';
  document.documentElement.append(n);
  setTimeout(() => n.remove(), 2500);
}
