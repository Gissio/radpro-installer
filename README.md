# Rad Pro web installer

The [Rad Pro web installer](https://gissio.github.io/radpro-installer/) allows you to install or update the [Rad Pro](https://github.com/Gissio/radpro) custom firmware on compatible Geiger counters.

## Supported Devices

The Rad Pro Web Installer is compatible with the following Geiger counter models:

* **FS2011:** Supports firmware updates only, from Rad Pro 4.0.
* **Bosean FS-600, FS-1000:** Supports firmware updates only, from Rad Pro 4.0.
* **Bosean FS-5000:** Supports firmware updates only.
* **FNIRSI GC-01, GC-03:** Supports firmware updates only, from Rad Pro 4.0.
* **GQ GMC-800:** Supports both installation and firmware updates.
* **GQ GMC-800V2:** Supports firmware updates only, from Rad Pro 4.0.

## Development

The web installer is a single page, `index.html`, which is built from the files in the `src` folder. Do not edit `index.html` directly.

Building requires [Node.js](https://nodejs.org/):

```sh
npm install     # first time only
npm run build   # builds index.html
npm test        # tests index.html with simulated counters
```

Build `index.html` before committing: GitHub Pages publishes it as it is. `npm run check` checks that it is up to date.

To add a Rad Pro release:

* Build the firmware and the loaders, and sign the firmware, in the `radpro` repository, which is expected next to this one.
* Set `currentRadProVersion` in `src/js/devices.js`.
* Run `npm run firmware` to replace the files in the `firmware` and `src/loaders` folders.
* Run `npm run build` and `npm test`.

To try the page locally, run `python -m http.server` in this folder and open <http://localhost:8000>.
