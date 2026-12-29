// GQ devices

import { setCurrentOp } from './analytics.js';
import { Software, getDefaultLanguageCode } from './devices.js';
import { receiveAvailableData, receiveData, sendText, setPortSignals } from './serial.js';
import { getHexString, sleep } from './utils.js';

const resetPulseTime = 50;
const requestTimeout = 200;

// Resets the device through the serial port lines, starting either the
// bootloader or the firmware. Has no effect on other devices.
export async function resetGQDevice(startBootloader) {
    await setPortSignals({ dataTerminalReady: !startBootloader });

    await setPortSignals({ requestToSend: false });
    await sleep(resetPulseTime);
    await setPortSignals({ requestToSend: true });
}

export async function detectGQDevice() {
    setCurrentOp('detectGQDevice');

    let response = [];
    for (let i = 0; (i < 2) && !response.length; i++) {
        await sendText('<GETVER>>');
        response = await receiveAvailableData(requestTimeout);
    }

    const [name, revision, ...rest] = String.fromCharCode(...response).trim().split('Re');
    // RADP: Rad Pro
    if ((revision === undefined) || rest.length || (revision === ' RADP')) {
        return null;
    }

    await sendText('<GETSERIAL>>');
    const id = getHexString(await receiveData(7, requestTimeout));

    return {
        hardware: 'GQ ' + name,
        software: Software.GQ,
        version: 'Re' + revision,
        languageCode: getDefaultLanguageCode(),
        id,
        readoutProtected: true,
    };
}

export async function startGQBootloader() {
    setCurrentOp('startGQBootloader');

    await sendText('<BOOTLOADER1>>');
}
