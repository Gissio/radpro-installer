import { setCurrentOp } from './analytics.js';
import { Software, getDefaultLanguageCode, installInfos } from './devices.js';
import { receiveAvailableData, receiveData, sendData } from './serial.js';
import { InvalidResponseError, NACKError, TimeoutError, Uint8ArrayCat, getHexString } from './utils.js';

// Low-level system bootloader

const systemBootloaderSyncTimeout = 50;
const systemBootloaderRequestTimeout = 50;
const systemBootloaderReadMemoryTimeout = 100;
const systemBootloaderWriteMemoryTimeout = 200;
const systemBootloaderErasePageTimeout = 800;
const systemBootloaderMassErasePageTimeout = 24000;

async function ackSystemBootloader(timeoutMs = systemBootloaderRequestTimeout) {
    const data = await receiveData(1, timeoutMs);

    if (data[0] === 0x79) {
        return;
    } else if (data[0] === 0x1f) {
        throw new NACKError('Command error.')
    } else {
        throw new InvalidResponseError('Invalid response.')
    }
}

export async function syncSystemBootloader() {
    await receiveAvailableData(systemBootloaderSyncTimeout);

    await sendData(new Uint8Array([0x7f]));
    await receiveAvailableData(systemBootloaderSyncTimeout);

    await sendData(new Uint8Array([0x7f]));
    const data = await receiveAvailableData(systemBootloaderSyncTimeout);
    if (data[data.length - 1] === 0x1f)
        return;

    await sendData(new Uint8Array([0x7f]));
    await receiveAvailableData(systemBootloaderSyncTimeout);
}

async function sendSystemBootloaderUint8(value, timeoutMs = systemBootloaderRequestTimeout) {
    const checksum = value ^ 0xff;

    await sendData(new Uint8Array([value, checksum]));
    await ackSystemBootloader(timeoutMs);
}

async function sendSystemBootloaderUint16(value, timeoutMs = systemBootloaderRequestTimeout) {
    const d0 = (value >> 8) & 0xff;
    const d1 = (value >> 0) & 0xff;
    const checksum = d0 ^ d1;

    await sendData(new Uint8Array([d0, d1, checksum]));
    await ackSystemBootloader();
}

async function sendSystemBootloaderUint32(value, timeoutMs = systemBootloaderRequestTimeout) {
    const d0 = (value >> 24) & 0xff;
    const d1 = (value >> 16) & 0xff;
    const d2 = (value >> 8) & 0xff;
    const d3 = (value >> 0) & 0xff;
    const checksum = d0 ^ d1 ^ d2 ^ d3;

    await sendData(new Uint8Array([d0, d1, d2, d3, checksum]));
    await ackSystemBootloader();
}

async function sendSystemBootloaderCommand(value) {
    try {
        await sendSystemBootloaderUint8(value);

        return;
    } catch (error) {
        if (!(error instanceof InvalidResponseError) &&
            !(error instanceof NACKError) &&
            !(error instanceof TimeoutError)) {
            throw error;
        }
    }

    await syncSystemBootloader();

    await sendSystemBootloaderUint8(value);
}

async function sendSystemBootloaderUint8Buffer(buffer, timeoutMs) {
    let checksum = 0;
    let sendBuffer = new Uint8Array([buffer.length - 1]);
    sendBuffer = Uint8ArrayCat(sendBuffer, buffer);
    for (const value of sendBuffer) {
        checksum ^= value;
    }
    sendBuffer = Uint8ArrayCat(sendBuffer, new Uint8Array([checksum]));

    await sendData(sendBuffer);
    await ackSystemBootloader(timeoutMs);
}

function concatSystemBootloaderUint16(sendBuffer, value) {
    let buffer = [
        (value >> 8) & 0xff,
        (value >> 0) & 0xff,
    ];
    return Uint8ArrayCat(sendBuffer, buffer);
}

async function sendSystemBootloaderUint16Buffer(buffer, timeoutMs) {
    let checksum = 0;
    let sendBuffer = new Uint8Array();
    sendBuffer = concatSystemBootloaderUint16(sendBuffer, buffer.length - 1);
    for (const value of buffer) {
        sendBuffer = concatSystemBootloaderUint16(sendBuffer, value);
    }
    for (const value of sendBuffer) {
        checksum ^= value;
    }
    sendBuffer = Uint8ArrayCat(sendBuffer, new Uint8Array([checksum]));

    await sendData(sendBuffer);
    await ackSystemBootloader(timeoutMs);
}

async function receiveSystemBootloaderBuffer() {
    const countData = await receiveData(1, systemBootloaderRequestTimeout);
    const buffer = await receiveData(countData[0] + 1, systemBootloaderReadMemoryTimeout);
    await ackSystemBootloader();

    return buffer;
}

// Mid-level system bootloader

async function getSystemBootloaderAvailableCommands() {
    await sendSystemBootloaderCommand(0x00);
    const data = await receiveSystemBootloaderBuffer()
    return data.slice(2);
}

async function getSystemBootloaderProductId() {
    await sendSystemBootloaderCommand(0x02);
    const productIdData = await receiveSystemBootloaderBuffer();
    return (productIdData[0] << 8) | (productIdData[1] << 0);
}

async function readSystemBootloaderMemory(address, count) {
    await sendSystemBootloaderCommand(0x11);
    await sendSystemBootloaderUint32(address);
    await sendSystemBootloaderUint8(count - 1);
    return await receiveData(count, systemBootloaderReadMemoryTimeout);
}

export async function runSystemBootloaderApp(address) {
    await sendSystemBootloaderCommand(0x21);
    await sendSystemBootloaderUint32(address);
}

export async function writeSystemBootloaderMemory(address, buffer) {
    await sendSystemBootloaderCommand(0x31);
    await sendSystemBootloaderUint32(address);
    await sendSystemBootloaderUint8Buffer(buffer, systemBootloaderWriteMemoryTimeout);
}

export async function eraseSystemBootloaderMemory(extendedErase, pages = null) {
    if (!extendedErase) {
        if (pages === null) {
            const timeoutMs = systemBootloaderMassErasePageTimeout;

            await sendSystemBootloaderCommand(0x43);
            await sendSystemBootloaderUint8(0xff, timeoutMs);
        } else {
            const timeoutMs = pages.length * systemBootloaderErasePageTimeout;

            await sendSystemBootloaderCommand(0x43);
            await sendSystemBootloaderUint8Buffer(pages, timeoutMs);
        }
    } else {
        if (pages === null) {
            const timeoutMs = systemBootloaderMassErasePageTimeout;

            await sendSystemBootloaderCommand(0x44);
            await sendSystemBootloaderUint16(0xffff, timeoutMs);
        } else {
            const timeoutMs = pages.length * systemBootloaderErasePageTimeout;

            await sendSystemBootloaderCommand(0x44);
            await sendSystemBootloaderUint16Buffer(pages, timeoutMs);
        }
    }
}

export async function unprotectSystemBootloaderReadout() {
    await sendSystemBootloaderCommand(0x92);
    await ackSystemBootloader(systemBootloaderMassErasePageTimeout);

    // Wait for end of reset
    await syncSystemBootloader();
}

// High-level system bootloader

export async function detectSystemBootloaderDevice() {
    setCurrentOp('detectSystemBootloaderDevice (syncSystemBootloader)');

    await syncSystemBootloader();

    setCurrentOp('detectSystemBootloaderDevice (getSystemBootloaderProductId)');

    let productId;
    try {
        productId = await getSystemBootloaderProductId();
    } catch (error) {
        if (!(error instanceof TimeoutError)) {
            throw error;
        }

        return null;
    }

    const hardware = Object.keys(installInfos).find(hardware =>
        installInfos[hardware].productId === productId);

    if (hardware === undefined)
        return null;

    const installInfo = installInfos[hardware];

    setCurrentOp('detectSystemBootloaderDevice (readUniqueId)');

    let uniqueId;
    let readoutProtected;
    try {
        const uniqueIdData = await readSystemBootloaderMemory(installInfo.uniqueIdAddress, 12);
        uniqueId = getHexString(uniqueIdData);
        readoutProtected = false;
    } catch (error) {
        // A locked device rejects reading
        if (!(error instanceof NACKError) &&
            !(error instanceof InvalidResponseError)) {
            throw error;
        }

        uniqueId = 'unknown (device is locked)';
        readoutProtected = true;
    }

    const languageCode = getDefaultLanguageCode();

    return {
        'hardware': hardware,
        'software': Software.SystemBootloader,
        'version': 'recovery mode',
        'languageCode': languageCode,
        'id': uniqueId,
        'readoutProtected': readoutProtected,
    };
}
