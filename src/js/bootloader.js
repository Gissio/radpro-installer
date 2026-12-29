// STM32 bootloader protocol (AN3155)

import { setCurrentOp } from './analytics.js';
import { Software, getDefaultLanguageCode, installInfos } from './devices.js';
import { receiveAvailableData, receiveData, sendData } from './serial.js';
import { InvalidResponseError, TimeoutError, getHexString } from './utils.js';

const syncTimeout = 50;
const requestTimeout = 50;
const readTimeout = 100;
const writeTimeout = 200;
const erasePageTimeout = 800;
const eraseAllTimeout = 24000;

async function receiveAck(timeoutMs = requestTimeout) {
    const [value] = await receiveData(1, timeoutMs);

    if (value !== 0x79) {
        throw new InvalidResponseError((value === 0x1f) ? 'Command error.' : 'Invalid response.');
    }
}

// Sends data followed by its checksum, which is the complement for a single byte
async function send(data, timeoutMs) {
    const checksum = data.reduce((a, b) => a ^ b, (data.length === 1) ? 0xff : 0);

    await sendData([...data, checksum]);
    await receiveAck(timeoutMs);
}

async function sendCommand(command) {
    try {
        await send([command]);
    } catch (error) {
        if (!(error instanceof InvalidResponseError) &&
            !(error instanceof TimeoutError)) {
            throw error;
        }

        await syncBootloader();
        await send([command]);
    }
}

async function sendAddress(address) {
    await send([24, 16, 8, 0].map(shift => (address >> shift) & 0xff));
}

export async function syncBootloader() {
    await receiveAvailableData(syncTimeout);

    for (let i = 0; i < 3; i++) {
        await sendData([0x7f]);
        const data = await receiveAvailableData(syncTimeout);

        // Two bytes make a wrong command, which is rejected
        if ((i === 1) && (data.at(-1) === 0x1f)) {
            return;
        }
    }
}

async function getProductId() {
    await sendCommand(0x02);
    const [count] = await receiveData(1, requestTimeout);
    const data = await receiveData(count + 1, readTimeout);
    await receiveAck();

    return (data[0] << 8) | data[1];
}

async function readMemory(address, count) {
    await sendCommand(0x11);
    await sendAddress(address);
    await send([count - 1]);

    return await receiveData(count, readTimeout);
}

export async function startApp(address) {
    await sendCommand(0x21);
    await sendAddress(address);
}

export async function writeMemory(address, data) {
    await sendCommand(0x31);
    await sendAddress(address);
    await send([data.length - 1, ...data], writeTimeout);
}

export async function erasePage(page, extendedErase) {
    await sendCommand(extendedErase ? 0x44 : 0x43);
    await send(extendedErase ? [0, 0, page >> 8, page & 0xff] : [0, page], erasePageTimeout);
}

// Unlocks the flash memory, which erases it
export async function unprotectReadout() {
    setCurrentOp('unprotectReadout');

    await sendCommand(0x92);
    await receiveAck(eraseAllTimeout);

    // Wait for end of reset
    await syncBootloader();
}

export async function detectBootloaderDevice() {
    setCurrentOp('detectBootloaderDevice');

    await syncBootloader();

    let productId;
    try {
        productId = await getProductId();
    } catch (error) {
        if (!(error instanceof TimeoutError)) {
            throw error;
        }

        return null;
    }

    const hardware = Object.keys(installInfos).find(name => installInfos[name].productId === productId);
    if (hardware === undefined) {
        return null;
    }

    let id = 'unknown (device is locked)';
    let readoutProtected = true;
    try {
        id = getHexString(await readMemory(installInfos[hardware].uniqueIdAddress, 12));
        readoutProtected = false;
    } catch (error) {
        // A locked device rejects reading
        if (!(error instanceof InvalidResponseError)) {
            throw error;
        }
    }

    return {
        hardware,
        software: Software.SystemBootloader,
        version: 'recovery mode',
        languageCode: getDefaultLanguageCode(),
        id,
        readoutProtected,
    };
}
