import { sendDetectAnalytics, sendInstallAnalytics, sendSuccessAnalytics, setCurrentOp } from './analytics.js';
import { detectBootloaderDevice, startApp, syncBootloader, unprotectReadout } from './bootloader.js';
import { Software, currentRadProVersion, installInfos, isOriginalGMC800V2, isPublished } from './devices.js';
import { detectGQDevice, resetGQDevice, startGQBootloader } from './gq.js';
import { checkFirmware, downloadFirmware, eraseFirmware, flashBase, readOldSettings, writeFirmware, writeNewSettings } from './installer.js';
import { detectLoaderDevice, reconnectTimeout, startLoader } from './loaders.js';
import { detectRadProDevice, startRadProBootloader, syncRadProDateAndTime } from './radpro.js';
import { closePort, openPort, requestPort, waitForPort } from './serial.js';
import { disableControls, getInstructionsHTML, getLanguagesHTML, initDropZone, pushError, pushHTML, pushProgress } from './ui.js';
import { FirmwareError, log, sleep } from './utils.js';

const startBootloaderTime = 500;
const startAppTime = 1000;

const reloadHTML = 'Please reload this page to try again.';

// Lower speed of the system bootloader, for bad connections
const isSlow = new URLSearchParams(window.location.search).has('slow');

let deviceInfo = null;
let customFirmware = null;
let isInstalling = false;

// Firmware selection

function onCustomFirmware(file) {
    customFirmware = file;

    sendInstallAnalytics(file.name, true);

    showCustomFirmwareName('step1');
    updateOptions();
}

function showCustomFirmwareName(step) {
    // Not shown if the browser is not supported
    const nameP = document.getElementById(`${step}FirmwareP`);
    if (nameP) {
        nameP.style.display = customFirmware ? '' : 'none';
        document.getElementById(`${step}FirmwareSpan`).innerText = customFirmware?.name ?? '';
    }
}

// Only allows installing a custom firmware if it is right for the device
async function checkCustomFirmware() {
    const file = customFirmware;
    const errorDiv = document.getElementById('customFirmwareErrorDiv');
    const button = document.getElementById('step2Button');

    errorDiv.style.display = 'none';
    button.disabled = true;

    let message = '';
    try {
        checkFirmware(new Uint8Array(await file.arrayBuffer()), deviceInfo.hardware);
    } catch (error) {
        message = error.message;
    }

    // Another file may have been dropped in the meantime
    if (file !== customFirmware) {
        return;
    }

    if (message) {
        errorDiv.innerHTML = `<h2>Error</h2>

<p>${message} Drag another file, or reload this page to install Rad Pro ${currentRadProVersion}.</p>`;
        errorDiv.style.display = '';
    } else {
        button.disabled = false;
    }
}

// Updates the options of step 2, if shown
function updateOptions() {
    const element = id => document.getElementById(id);

    if (element('step2InstructionsP') === null) {
        return;
    }

    const isCustom = (customFirmware !== null);
    const canInstall = isCustom || isPublished(installInfos[deviceInfo.hardware]);
    // Loaders are only started by Rad Pro
    const isRadPro = [Software.RadPro, Software.Loader].includes(deviceInfo.software);

    let action = `install Rad Pro ${currentRadProVersion}`;
    if (isCustom) {
        action = 'install your custom firmware';
    } else if (isRadPro) {
        const isCurrent = (deviceInfo.version === `Rad Pro ${currentRadProVersion}`);
        action = `${isCurrent ? 'reinstall' : 'update to'} Rad Pro ${currentRadProVersion}`;
    }
    element('step2InstructionsP').innerText = canInstall ?
        `Now, select your preferred options to ${action}:` :
        `Rad Pro ${currentRadProVersion} is not available for this device here. To install another version, drag its firmware file to this page.`;
    element('step2Button').disabled = !canInstall;

    element('defaultFirmwareP').style.display = (isCustom || !canInstall) ? 'none' : '';
    showCustomFirmwareName('custom');

    // The memory of other firmwares is always erased
    const canKeepData = isCustom || isRadPro;
    element('factoryResetP').style.display = canKeepData ? '' : 'none';
    element('factoryResetInput').checked = !canKeepData;

    if (isCustom) {
        checkCustomFirmware();
    }
}

// Port

async function openBootloaderPort() {
    setCurrentOp('openBootloaderPort');

    await openPort(isSlow ? 19200 : 57600, 'even');

    await resetGQDevice(true);
}

async function openAppPort() {
    await openPort(115200, 'none');
}

// Sets the date and time after an installation. Returns whether it worked: the
// firmware is already installed, and may be off, or not be Rad Pro.
async function setDateAndTime() {
    for (let i = 0; i < 5; i++) {
        await sleep(startAppTime);

        try {
            await openAppPort();

            if (await detectRadProDevice() !== null) {
                await syncRadProDateAndTime();

                return true;
            }
        } catch (error) {
            log(`setDateAndTime: ${error.message}`);
        }
    }

    return false;
}

// Shows a failure of the device or the connection
function pushFailure(message) {
    // Loaders use a fixed speed
    const slowHTML = (isSlow || installInfos[deviceInfo?.hardware]?.usesLoader) ? '' :
        ' If it keeps failing, <a href="?slow">try a slower connection</a>.';

    pushError(`${message} ${reloadHTML}${slowHTML}`);

    pushHTML(`<p>If your device has become irresponsive, refer to the <a href="https://github.com/Gissio/radpro/blob/main/docs/recovery.md">recovery instructions</a>. If you plan to recover your device later, we recommend removing or disconnecting the battery.</p>`);
}

// Steps

function start() {
    initDropZone(onCustomFirmware, () => !isInstalling);

    pushHTML(`<h1><a href=".">Rad Pro Web Installer</a></h1>

<p>This tool allows you to easily install or update the Rad Pro custom firmware on your compatible Geiger counter.<p>`);

    if (!('serial' in navigator)) {
        pushHTML(`<p>Unfortunately, your browser does not support <a href="https://wicg.github.io/serial/">Web Serial</a>.

Please try one of these compatible browsers:</p>

<ul>
<li><b><a href="https://www.google.com/chrome/">Google Chrome</a></b> (desktop version 89 or later)</li>
<li><b><a href="https://www.microsoft.com/edge/">Microsoft Edge</a></b> (desktop version 89 or later)</li>
<li><b><a href="https://www.firefox.com/">Firefox</a></b> (desktop version, using the <a href="https://addons.mozilla.org/es-ES/firefox/addon/webserial-for-firefox/">WebSerial for Firefox</a> extension)</li>
<li><b><a href="https://www.chromium.org/">Chromium</a></b> (version 89 or later)</li>
<li><b><a href="https://www.opera.com/">Opera</a></b> (desktop version 76 or later)</li>
</ul>`);

        return;
    }

    pushHTML(`<h2>Step 1: Device Detection</h2>

<p>To begin, make sure your device is powered on and connected via USB, then click <b>Continue</b>. This step is safe and will not modify your device.</p>

<p id="step1FirmwareP"><span class="tableEntry">File:</span><span id="step1FirmwareSpan"></span></p>

<p><button type="button" id="step1Button">Continue</button></p>`);

    showCustomFirmwareName('step1');

    document.getElementById('step1Button').addEventListener('click', step1);
}

async function step1() {
    try {
        await requestPort();
    } catch (error) {
        return;
    }

    disableControls();

    try {
        await openBootloaderPort();

        pushHTML(`<p>Detecting device...</p>`);

        deviceInfo = await detectBootloaderDevice();
        if (deviceInfo === null) {
            await openAppPort();

            deviceInfo = await detectRadProDevice() ?? await detectGQDevice() ?? await detectLoaderDevice();
        }

        if (deviceInfo === null) {
            pushFailure(`We couldn't detect your device.`);

            return;
        }

        sendDetectAnalytics(deviceInfo);

        const article = deviceInfo.hardware.startsWith('FS2011') ? 'an' : 'a';
        pushHTML(`<p>We have detected ${article} <b>${deviceInfo.hardware}</b>, serial number <b>${deviceInfo.id}</b> running <b>${deviceInfo.version}</b>.</p>`);

        if (deviceInfo.hardware === 'GQ GMC-800DE') {
            deviceInfo.hardware = 'GQ GMC-800';
        }

        if (isOriginalGMC800V2(deviceInfo)) {
            await closePort();

            pushHTML(`<h2>Step 2: Installation</h2>

<p>To install Rad Pro on the GQ GMC-800V2, follow the <a href="https://github.com/Gissio/radpro/blob/main/docs/devices/GQ%20GMC-800/install.md#installing-on-the-gmc-800v2">GQ GMC-800V2 installation instructions</a>.</p>`);

            return;
        }

        if (!(deviceInfo.hardware in installInfos)) {
            pushError(`Unfortunately, Rad Pro is not compatible with this device.`);

            return;
        }

        const installInfo = installInfos[deviceInfo.hardware];
        const { folder, firstSupportedVersion } = installInfo;
        if (firstSupportedVersion && (deviceInfo.software === Software.RadPro) && (deviceInfo.version < `Rad Pro ${firstSupportedVersion}`)) {
            pushError(`This device can be updated from this page starting with Rad Pro ${firstSupportedVersion}. To install Rad Pro ${currentRadProVersion} for the first time, follow the <a href="https://github.com/Gissio/radpro/blob/main/docs/devices/${encodeURIComponent(folder)}/install.md">installation instructions</a>.`);

            return;
        }

        if (!('env' in installInfo) || installInfo.disabled) {
            pushError(`Unfortunately, the Rad Pro web installer is not compatible with this device. Visit the <a href="https://github.com/Gissio/radpro">Rad Pro website</a> for detailed update instructions.`);

            return;
        }

        if (deviceInfo.hardware === 'GQ GMC-800') {
            pushHTML(`<p>To revert to the original firmware after installing Rad Pro, contact GQ Electronics at <a href="mailto:support@gqelectronicsllc.com">support@gqelectronicsllc.com</a>. Provide your device model and serial number, and request the latest firmware update.</p>`);
        }

        pushHTML(`<h2>Step 2: Configure Installation</h2>

<p id="step2InstructionsP"></p>

<p id="defaultFirmwareP"><span class="tableEntry">Language:</span>${getLanguagesHTML(deviceInfo.languageCode)}</p>
<p id="customFirmwareP"><span class="tableEntry">File:</span><span id="customFirmwareSpan"></span></p>
<div id="customFirmwareErrorDiv" class="error" style="display: none"></div>
<p id="factoryResetP"><span class="tableEntry">Factory reset:</span><input type="checkbox" id="factoryResetInput"/> Erases the settings and the data log</p>

<p>To start the installation, click <b>Continue</b>. During the process:</p>

<ul>
    <li><b>Do not disconnect your device.</b></li>
    <li><b>Do not close this window.</b></li>
    <li><b>Do not shut down your computer.</b></li>
</ul>

<p><button type="button" id="step2Button">Continue</button></p>`);

        document.getElementById('step2Button').addEventListener('click', step2);

        updateOptions();
    } catch (error) {
        pushFailure(`The previous action was unsuccessful: <b>${error.message}</b></p>

<p>`);

        throw error;
    }
}

async function step2() {
    isInstalling = true;

    disableControls();

    const installInfo = installInfos[deviceInfo.hardware];

    pushHTML(`<h2>Step 3: Flashing Firmware</h2>`);

    try {
        const isCustom = (customFirmware !== null);

        let firmware;
        if (isCustom) {
            firmware = new Uint8Array(await customFirmware.arrayBuffer());
        } else {
            pushHTML(`<p>Downloading firmware...</p>`);

            firmware = await downloadFirmware(installInfo.env,
                document.getElementById('languageCode').value);
        }

        try {
            checkFirmware(firmware, deviceInfo.hardware);
        } catch (error) {
            if (!(error instanceof FirmwareError)) {
                throw error;
            }

            const message = isCustom ? error.message :
                'The firmware was not downloaded correctly: its checksum is wrong.';
            pushError(`${message} Your device has not been changed. ${reloadHTML}`);

            return;
        }

        const { flashSize, firmwareOffset = 0, usesUSB } = installInfo;

        // What follows the firmware may not fit
        firmware = firmware.subarray(0, flashSize - firmwareOffset);

        if (deviceInfo.software === Software.RadPro && installInfo.usesLoader) {
            await startLoader(deviceInfo.hardware);
        } else if ((deviceInfo.software === Software.RadPro) || (deviceInfo.software === Software.GQ)) {
            if (deviceInfo.software === Software.RadPro) {
                await startRadProBootloader();
            } else {
                await startGQBootloader();
            }

            await openBootloaderPort();
            await sleep(startBootloaderTime);
            await syncBootloader();
        }

        const factoryReset = document.getElementById('factoryResetInput').checked;
        const oldSettings = (deviceInfo.readoutProtected || factoryReset) ? null :
            await readOldSettings(installInfo, firmware, deviceInfo);

        const onErased = pushProgress('Erasing flash memory');
        if (deviceInfo.readoutProtected) {
            await unprotectReadout();
            onErased(1);
        } else {
            await eraseFirmware(installInfo, firmware, factoryReset, onErased);
        }

        // Before the firmware: if the installation is interrupted, they are kept
        if (oldSettings) {
            await writeNewSettings(installInfo, firmware, oldSettings);
        }

        await writeFirmware(installInfo, firmware, pushProgress('Flashing firmware'));

        pushHTML(`<p>Restarting device...</p>`);

        setCurrentOp('restartDevice');

        if (deviceInfo.hardware === 'GQ GMC-800') {
            await resetGQDevice(false);
        } else {
            const isReady = usesUSB ? waitForPort(reconnectTimeout) : null;

            await startApp(flashBase + firmwareOffset);

            // The firmware is already installed
            await isReady?.catch(error => log(error.message));
        }

        pushHTML(`<p>Syncing date and time...</p>`);

        if (!await setDateAndTime()) {
            pushHTML(`<p>The date and time could not be set. Make sure your device is on, and set them in <b>Settings &gt; Date and time</b>.</p>`);
        }

        pushHTML(`<p class="success"><b>${isCustom ? 'Your custom firmware' : `Rad Pro ${currentRadProVersion}`} has been installed.</b></p>`);

        await closePort();

        sendSuccessAnalytics();

        pushHTML(`<h2>Step 4: Configure Your Device</h2>

${getInstructionsHTML(deviceInfo.hardware, firmware)}

<h2>Step 5: Final Steps</h2>

<ul>
<li>📖 <b>Read the documentation</b>:
    <ul>
<li><a href="https://github.com/Gissio/radpro/blob/main/docs/users-manual.md">Rad Pro user's manual</a></li>
<li><a href="https://github.com/Gissio/radpro/blob/main/docs/reference-manual.md">Rad Pro reference manual</a></li>
<li><a href="https://github.com/Gissio/ionizing-radiation-field-guide">Ionizing radiation field guide</a></li>
    </ul>
</li>
<li>⭐ <b>Support the project</b> by starring the repository: <a href="https://github.com/Gissio/radpro">https://github.com/Gissio/radpro</a></li>
<li>👥 <b>Help us grow</b> — share Rad Pro on social networks, forums, or with fellow enthusiasts!</li>
</ul>`);
    } catch (error) {
        pushFailure(`The previous action was unsuccessful: <b>${error.message}</b></p>

<p>`);

        throw error;
    }
}

start();
