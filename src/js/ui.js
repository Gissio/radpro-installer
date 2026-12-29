// Page

import { installInfos, keyActions, languageNameFromCode } from './devices.js';
import { closePort } from './serial.js';

export function pushHTML(html) {
    document.getElementById('container').insertAdjacentHTML('beforeend', html);

    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' });
}

export function pushError(message, recoverable = true) {
    // The device may be disconnected
    closePort().catch(() => { });

    disableControls();

    pushHTML(`<h2>Error</h2>

<p>${message}${recoverable ? ' Please reload this page to try again.' : ''}</p>`);

    if (recoverable) {
        pushHTML(`<p>If your device has become irresponsive, refer to the <a href="https://github.com/Gissio/radpro/blob/main/docs/recovery.md">recovery instructions</a>. If you plan to recover your device later, we recommend removing or disconnecting the battery.</p>`);
    }
}

export function pushException(error) {
    pushError(`The previous action was unsuccessful: <b>${error.message}</b></p><p>`);
}

export function disableControls() {
    for (const element of document.querySelectorAll('button, input, select')) {
        element.disabled = true;
    }
}

// Shows a task, and returns a function which updates its progress (0 to 1)
export function pushProgress(task) {
    const id = `progress${document.querySelectorAll('span').length}`;
    pushHTML(`<p>${task} (<span id="${id}">0%</span>)...</p>`);

    return value => {
        document.getElementById(id).innerText = Math.floor(100 * value) + '%';
    };
}

export function getLanguagesHTML(selectedCode) {
    const options = Object.entries(languageNameFromCode)
        .sort(([, a], [, b]) => a.localeCompare(b))
        .map(([code, name]) => `<option value="${code}"${(code === selectedCode) ? ' selected' : ''}>${name}</option>`);

    return `<select id="languageCode">${options.join('')}</select>`;
}

export function getInstructionsHTML(hardware) {
    const { keys, selectTube } = installInfos[hardware];

    const sections = Object.entries(keyActions).map(([title, actions]) => {
        const items = Object.entries(actions)
            .filter(([action]) => action in keys)
            .map(([action, description]) => `<li><b>${keys[action]}:</b> ${description}</li>`);

        return `<p><b>${title}</b></p>
<ul>
${items.join('\n')}
</ul>`;
    });

    const tube = selectTube ? `<p>After installation:</p>

<ul>
<li>Open <b>Settings &gt; Geiger tube &gt; Tube type</b>.</li>
<li>Select the option matching your Geiger-Müller tube.</li>
</ul>` : '';

    return `<p>Use the following controls to operate your device:</p>

${sections.join('\n')}

${tube}`;
}

// Calls onFile when a file is dropped on the page
export function initDropZone(onFile) {
    const dropZone = document.getElementById('dropZone');

    // Entering an element of the page comes before leaving the previous one
    let dragCounter = 0;

    const setDragCounter = value => {
        dragCounter = Math.max(value, 0);
        dropZone.style.visibility = dragCounter ? '' : 'hidden';
        dropZone.style.opacity = dragCounter ? 1 : 0;
    };

    setDragCounter(0);

    window.addEventListener('dragenter', event => {
        setDragCounter(dragCounter + 1);

        event.dataTransfer.dropEffect = 'copy';
        event.preventDefault();
    });
    window.addEventListener('dragleave', () => setDragCounter(dragCounter - 1));
    dropZone.addEventListener('dragover', event => event.preventDefault());
    dropZone.addEventListener('drop', event => {
        setDragCounter(0);

        const [file] = event.dataTransfer.files;
        if (file?.size) {
            onFile(file);
        }

        event.preventDefault();
    });
}
