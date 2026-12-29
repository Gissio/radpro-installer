import { setCurrentOp } from './analytics.js';
import { Software, getDefaultLanguageCode } from './devices.js';
import { receiveAvailableData, receiveData, sendText, setPortSignals } from './serial.js';
import { getHexString, sleep } from './utils.js';

// GQ devices

const gqResetPulseTime = 50;
const gqCommandTimeout = 200;
export const gqStartBootloaderTime = 500;

export async function setGQDeviceBootSystem() {
    await setPortSignals({ dataTerminalReady: false });
}

export async function setGQDeviceBootApp() {
    await setPortSignals({ dataTerminalReady: true });
}

export async function triggerGQDeviceReset() {
    await setPortSignals({ requestToSend: false });
    await sleep(gqResetPulseTime);
    await setPortSignals({ requestToSend: true });
}

export async function detectGQDevice() {
    setCurrentOp('detectGQDevice (GETVER)');

    let getVerData;
    for (let i = 0; i < 2; i++) {
        await sendText('<GETVER>>');
        getVerData = await receiveAvailableData(gqCommandTimeout);

        if (getVerData.length > 0) {
            break;
        }
    }

    const getVer = new TextDecoder().decode(getVerData).trim();
    const getVerTokens = getVer.split('Re');
    if (getVerTokens.length !== 2) {
        return null;
    }

    const hardware = 'GQ ' + getVerTokens[0];
    const version = 'Re' + getVerTokens[1];
    if (version === 'Re RADP') {
        return null;
    }

    const languageCode = getDefaultLanguageCode();

    setCurrentOp('detectGQDevice (GETSERIAL)');

    await sendText('<GETSERIAL>>');
    const serial = getHexString(await receiveData(7, gqCommandTimeout));

    return {
        'hardware': hardware,
        'software': Software.GQ,
        'version': version,
        'languageCode': languageCode,
        'id': serial,
        'readoutProtected': true,
    };
}

export async function startGQDeviceBootloader() {
    setCurrentOp('startGQDeviceBootloader');

    await sendText('<BOOTLOADER1>>');
}
