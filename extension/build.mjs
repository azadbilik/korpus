#!/usr/bin/env node
/**
 * Builds the browser extension: copies the restorer (tools/restorer/web/restorer.js) and its
 * weights (data/restorer/web/, from tools/restorer/export-web.py) into extension/, then zips it
 * as data/extension/herfler-<version>.zip, for the Chrome Web Store and Firefox Add-ons.
 *
 *   node extension/build.mjs
 * Then load extension/ unpacked: chrome://extensions → Developer mode → Load unpacked, or
 * about:debugging → This Firefox → Load Temporary Add-on → extension/manifest.json.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const here = import.meta.dirname;
const root = path.resolve(here, '..');
fs.copyFileSync(path.join(root, 'tools/restorer/web/restorer.js'), path.join(here, 'restorer.js'));
fs.mkdirSync(path.join(here, 'model'), { recursive: true });
for (const f of ['restorer.json', 'restorer.bin']) fs.copyFileSync(path.join(root, 'data/restorer/web', f), path.join(here, 'model', f));
const { version } = JSON.parse(fs.readFileSync(path.join(here, 'manifest.json'), 'utf8'));
const out = path.join(root, 'data/extension', `herfler-${version}.zip`);
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.rmSync(out, { force: true });
execFileSync('zip', ['-qr', out, 'manifest.json', 'background.js', 'restorer.js', 'popup.html', 'popup.js', 'model', 'icons', '_locales'], { cwd: here });
console.log(`${out} (${(fs.statSync(out).size / 1e6).toFixed(1)} MB)`);
