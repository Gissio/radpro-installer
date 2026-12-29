# Rad Pro web installer

The [Rad Pro web installer](https://gissio.github.io/radpro-installer/) allows you to install or update the [Rad Pro](https://github.com/Gissio/radpro) custom firmware on compatible Geiger counters.

## Supported Devices

The Rad Pro Web Installer is compatible with the following Geiger counter models:

* **Bosean FS-600/FS-1000/FS-5000:** Supports firmware updates only.
* **GQ GMC-800:** Supports both installation and firmware updates.

## Development

The web installer is a single page, `index.html`, which is built from the files in the `src` folder. Do not edit `index.html` directly.

Building requires [Node.js](https://nodejs.org/):

```sh
npm install     # first time only
npm run build   # builds index.html
npm test        # tests index.html with simulated counters
```

Build `index.html` before committing: GitHub Pages publishes it as it is. `npm run check` checks that it is up to date.

To try the page locally, run `python -m http.server` in this folder and open <http://localhost:8000>.
