import { sendDetectAnalytics, sendInstallAnalytics, sendSuccessAnalytics, setCurrentOp } from './analytics.js';
import { detectSystemBootloaderDevice, runSystemBootloaderApp, syncSystemBootloader, unprotectSystemBootloaderReadout } from './bootloader.js';
import { Software, currentRadProVersion, installInfos, isGQGMC800V2 } from './devices.js';
import { detectGQDevice, gqStartBootloaderTime, setGQDeviceBootApp, setGQDeviceBootSystem, startGQDeviceBootloader, triggerGQDeviceReset } from './gq.js';
import { downloadFirmware, eraseFirmwareMemory, flashFirmware } from './installer.js';
import { detectRadProDevice, radProBootTime, radProStartBootloaderTime, startRadProDeviceBootloader, syncRadProDateAndTime } from './radpro.js';
import { closePort, openPort, requestPort } from './serial.js';
import { disableButtonsAndSelects, getLanguageCodeHTML, initDropZone, pushError, pushHTML, updateIndicator } from './ui.js';
import { sleep } from './utils.js';

let deviceInfo = null;
let customFirmware = null;

// Firmware selection

function onCustomFirmware(file) {
    customFirmware = file;

    sendInstallAnalytics(file.name, true);

    updateFirmwareDiv();
}

function updateFirmwareDiv() {
    const step2InstructionsP = document.getElementById('step2InstructionsP');
    const defaultFirmwareP = document.getElementById('defaultFirmwareP');
    const customFirmwareP = document.getElementById('customFirmwareP');
    const factoryResetP = document.getElementById('factoryResetP');
    const factoryResetInput = document.getElementById('factoryResetInput');

    if ((defaultFirmwareP !== null)) {
        if (customFirmware !== null) {
            step2InstructionsP.innerText =
                'Now, select your preferred options to install your custom firmware:';

            defaultFirmwareP.style.display = 'none';
            customFirmwareP.style.display = '';

            document.getElementById('customFirmwareFileSpan').innerText = customFirmware.name;

            factoryResetP.style.display = '';
            factoryResetInput.checked = false;
        } else {
            let installationType;
            if (deviceInfo.software === Software.RadPro) {
                const currentVersionString = 'Rad Pro ' + currentRadProVersion;
                if (deviceInfo.version === currentVersionString) {
                    installationType = 'reinstall'
                } else {
                    installationType = 'update to'
                }

                factoryResetP.style.display = '';
                factoryResetInput.checked = false;
            } else {
                installationType = 'install'

                factoryResetP.style.display = 'none';
                factoryResetInput.checked = true;
            }
            step2InstructionsP.innerText =
                `Now, select your preferred options to ${installationType} Rad Pro ${currentRadProVersion}:`;

            defaultFirmwareP.style.display = '';
            customFirmwareP.style.display = 'none';
        }
    }
}

// Port

async function openSystemBootloaderPort() {
    setCurrentOp('openSystemBootloaderPort');

    let baudRate = document.getElementById('slowBaudRateInput').checked ? 19200 : 57600;
    await openPort(baudRate, 8, 'even', 1);

    await setGQDeviceBootSystem();
    await triggerGQDeviceReset();
}

async function openAppPort() {
    await openPort(115200, 8, 'none', 1);
}

// Steps

function start() {
    initDropZone(onCustomFirmware);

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

<p>To begin, ensure sure your device is powered on and connected via USB, then click <b>Continue</b>. This step is safe and will not modify your device.</p>

<p><span class="tableEntry">Slow baud rate:</span><input type="checkbox" id="slowBaudRateInput"/></p>

<p><button type="button" id="step1Button">Continue</button></p>`);

    document.getElementById('step1Button').addEventListener('click', step1);
}

async function step1() {
    try {
        await requestPort();
    } catch (error) {
        return;
    }

    disableButtonsAndSelects();

    try {
        await openSystemBootloaderPort();

        pushHTML(`<p>Detecting device...</p>`);

        deviceInfo = await detectSystemBootloaderDevice();
        if (deviceInfo === null) {
            await openAppPort();

            deviceInfo = await detectRadProDevice() ?? await detectGQDevice();
        }

        if (deviceInfo === null) {
            pushError(`We couldn't detect your device.`);

            return;
        }

        sendDetectAnalytics(deviceInfo);

        if (deviceInfo.hardware.startsWith('FS2011'))
            pushHTML(`<p>We have detected an <b>${deviceInfo.hardware}</b>, serial number <b>${deviceInfo.id}</b> running <b>${deviceInfo.version}</b>.</p>`)
        else
            pushHTML(`<p>We have detected a <b>${deviceInfo.hardware}</b>, serial number <b>${deviceInfo.id}</b> running <b>${deviceInfo.version}</b>.</p>`)

        if (deviceInfo.hardware == 'GQ GMC-800DE') {
            deviceInfo.hardware = "GQ GMC-800";
        }

        if (isGQGMC800V2(deviceInfo)) {
            await closePort();

            disableButtonsAndSelects();

            pushHTML(`<h2>Step 2: Installation</h2>

<p>To install Rad Pro on the GQ GMC-800V2, follow the <a href="https://github.com/Gissio/radpro/blob/main/docs/devices/GQ%20GMC-800/install.md#installing-on-the-gmc-800v2">GQ GMC-800V2 installation instructions</a>.</p>`);

            return;
        }

        if (!(deviceInfo.hardware in installInfos)) {
            pushError(`<p>Unfortunately, Rad Pro is not compatible with this device.</p>`, false);

            return;
        }

        const installInfo = installInfos[deviceInfo.hardware];
        if (!('env' in installInfo) || installInfo.disabled) {
            pushError(`<p>Unfortunately, the Rad Pro web installer is not compatible with this device. Visit the <a href="https://github.com/Gissio/radpro">Rad Pro website</a> for detailed update instructions.</p>`, false);

            return;
        }

        if (deviceInfo.hardware.startsWith('GQ ')) {
            pushHTML(`<p>To revert to the original firmware after installing Rad Pro, contact GQ Electronics at <a href="mailto:support@gqelectronicsllc.com">support@gqelectronicsllc.com</a>. Provide your device model and serial number, and request the latest firmware update.</p>`);
        } else if (deviceInfo.version.startsWith('Rad Pro ')) {
            const version = deviceInfo.version.slice(8)
            if (version <= "3.0.1") {
                pushError(`<p>Unfortunately, the Rad Pro web installer is not compatible with devices running Rad Pro 3.0.1 or earlier. Visit the <a href="https://github.com/Gissio/radpro">Rad Pro website</a> for detailed update instructions.</p>`, false);

                return;
            }
        }

        pushHTML(`<h2>Step 2: Configure Installation</h2>

<p id="step2InstructionsP"></p>

<p id="defaultFirmwareP"><span class="tableEntry">Language:</span>${getLanguageCodeHTML(deviceInfo.languageCode)}</p>
<p id="customFirmwareP"><span class="tableEntry">File:</span><span id="customFirmwareFileSpan"></span></p>
<p id="factoryResetP"><span class="tableEntry">Factory reset:</span><input type="checkbox" id="factoryResetInput"/></p>

<p>To start the installation, click <b>Continue</b>. During the process:</p>

<ul>
    <li><b>Do not disconnect your device.</b></li>
    <li><b>Do not close this window.</b></li>
    <li><b>Do not shut down your computer.</b></li>
</ul>

<p><button type="button" id="step2Button">Continue</button></p>`);

        document.getElementById('step2Button').addEventListener('click', step2);

        updateFirmwareDiv();
    } catch (error) {
        pushError(`The previous action was unsuccessful: <b>${error.message}</b></p><p>`);

        throw error;
    }
}

async function step2() {
    disableButtonsAndSelects();

    const installInfo = installInfos[deviceInfo.hardware];

    pushHTML(`<h2>Step 3: Flashing Firmware</h2>`);

    try {
        let firmware;
        if (customFirmware !== null) {
            firmware = customFirmware;
        } else {
            pushHTML(`<p>Downloading firmware...</p>`);

            firmware = await downloadFirmware(installInfo.env,
                document.getElementById('languageCode').value);
        }

        if (deviceInfo.software !== Software.SystemBootloader) {
            if (deviceInfo.software === Software.RadPro) {
                await startRadProDeviceBootloader();
                await openSystemBootloaderPort();
                await sleep(radProStartBootloaderTime);
                await syncSystemBootloader();
            } else if (deviceInfo.software === Software.GQ) {
                await startGQDeviceBootloader();
                await openSystemBootloaderPort();
                await sleep(gqStartBootloaderTime);
                await syncSystemBootloader();
            }
        }

        pushHTML(`<p>Erasing flash memory (<span id="eraseIndicator">0%</span>)...</p>`);

        if (deviceInfo.readoutProtected) {
            setCurrentOp('unprotectSystemBootloaderReadout');

            await unprotectSystemBootloaderReadout();

            updateIndicator('eraseIndicator', 1);
        } else {
            await eraseFirmwareMemory(installInfo, firmware,
                document.getElementById('factoryResetInput').checked,
                value => updateIndicator('eraseIndicator', value));
        }

        pushHTML(`<p>Flashing firmware (<span id="flashIndicator">0%</span>)...</p>`);

        await flashFirmware(firmware, value => updateIndicator('flashIndicator', value));

        pushHTML(`<p>Restarting device...</p>`);

        setCurrentOp('restartDevice');

        if (deviceInfo.hardware.startsWith('GQ ')) {
            await setGQDeviceBootApp();
            await triggerGQDeviceReset();
        } else {
            await runSystemBootloaderApp(0x08000000);
        }

        pushHTML(`<p>Syncing date and time...</p>`);

        await sleep(radProBootTime);

        await openAppPort();
        await detectRadProDevice();
        await syncRadProDateAndTime();

        await closePort();

        sendSuccessAnalytics();

        pushHTML(`<h2>Step 4: Configure Your Device</h2>

${installInfo.instructions}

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
        pushError(`The previous action was unsuccessful: <b>${error.message}</b></p><p>`);

        throw error;
    }
}

start();
