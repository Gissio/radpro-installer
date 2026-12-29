import { languageNameFromCode } from './devices.js';
import { closePort } from './serial.js';

// Page

export function pushHTML(s) {
    const container = document.getElementById('container');
    container.insertAdjacentHTML('beforeend', s);

    window.scrollTo({
        top: document.body.scrollHeight,
        behavior: 'smooth'
    });
}

export function pushError(message = null, recoverable = true) {
    closePort();

    disableButtonsAndSelects();

    pushHTML(`<h2>Error</h2>`);

    if (message === null) {
        message = 'The previous action was unsuccessful.'
    }

    if (!recoverable) {
        pushHTML(`<p>${message}</p>`);
    } else {
        pushHTML(`<p>${message} Please reload this page to try again.</p>

        <p>If your device has become irresponsive, refer to the <a href="https://github.com/Gissio/radpro/blob/main/docs/recovery.md">recovery instructions</a>. If you plan to recover your device later, we recommend removing or disconnecting the battery.</p>`);
    }
}

export function disableButtonsAndSelects() {
    for (let element of document.getElementsByTagName('button')) {
        element.disabled = true;
    }

    for (let element of document.getElementsByTagName('input')) {
        element.disabled = true;
    }

    for (let element of document.getElementsByTagName('select')) {
        element.disabled = true;
    }
}

export function updateIndicator(indicator, value) {
    document.getElementById(indicator).innerText = Math.floor(100 * value) + '%';
}

// Languages

export function getLanguageCodeHTML(defaultLanguageCode) {
    const sortedLanguageCodes = Object.entries(languageNameFromCode)
        .sort((a, b) => a[1].localeCompare(b[1]))
        .map(([code]) => code);

    let languageCodeHTML = '<select id="languageCode">';
    sortedLanguageCodes.forEach(languageCode => {
        let language = languageNameFromCode[languageCode];
        let selected = (languageCode === defaultLanguageCode) ? ' selected' : '';
        languageCodeHTML += `<option value="${languageCode}"${selected}>${language}</option>`;
    });
    languageCodeHTML += '</select>';

    return languageCodeHTML;
}

// Drop zone

let dragCounter = 0;

function showDropZone() {
    const dropZone = document.getElementById('dropZone');
    dropZone.style.visibility = '';
    dropZone.style.opacity = 1;
}

function hideDropZone() {
    const dropZone = document.getElementById('dropZone');
    dropZone.style.visibility = 'hidden';
    dropZone.style.opacity = 0;

    dragCounter = 0;
}

export function initDropZone(onFile) {
    const dropZone = document.getElementById('dropZone');

    hideDropZone();

    window.addEventListener('dragenter', (event) => {
        if (dragCounter == 0) {
            showDropZone();
        }

        dragCounter += 1;

        event.dataTransfer.dropEffect = 'copy';
        event.preventDefault();
    });
    dropZone.addEventListener('dragover', (event) => {
        event.preventDefault();
    });
    dropZone.addEventListener('drop', (event) => {
        hideDropZone();

        const files = event.dataTransfer.files;
        if (files.length > 0 && files[0].size > 0) {
            onFile(files[0]);
        }

        event.preventDefault();
    });
    window.addEventListener('dragleave', (event) => {
        if (dragCounter > 0) {
            dragCounter -= 1;
        }

        if (dragCounter == 0) {
            hideDropZone();
        }
    });
}
