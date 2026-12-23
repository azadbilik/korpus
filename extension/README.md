# Hərfləri qaytar: browser extension

Puts ə ı ö ü ş ç ğ back into Azerbaijani text typed with e i o u s c g, in any text field or selection, offline. The model is the korpus diacritics restorer (3.2M parameters) in plain JavaScript (`tools/restorer/web/restorer.js`); nothing leaves the device.

- **Right-click → «Hərfləri qaytar»** on a selection or in a text field. In a field it fixes the selection, or the whole field if nothing is selected, as typing would, so Ctrl+Z undoes it. On a selection outside a field it shows the fixed text with a copy button.
- **Alt+Shift+A** does the same (change it at chrome://extensions/shortcuts).
- **The toolbar button** opens a box to paste text into.

Permissions: `contextMenus`, `activeTab` and `scripting` only. The extension touches a page only when called on it, and asks for no host access.

Speed: about 200 characters a second, so a long email takes a few seconds (a note shows while it works).

## Build and load

```sh
node extension/build.mjs        # copies the model in, writes data/extension/herfler-<version>.zip
```

Chrome, Edge, Brave: chrome://extensions → Developer mode → Load unpacked → `extension/`. Firefox: about:debugging → This Firefox → Load Temporary Add-on → `extension/manifest.json`. The zip is what goes to the Chrome Web Store and Firefox Add-ons.
