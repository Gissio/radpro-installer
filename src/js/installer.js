// Firmware download, check and installation

import { sendInstallAnalytics, setCurrentOp } from './analytics.js';
import { erasePage, writeMemory } from './bootloader.js';
import { currentRadProVersion, installInfos } from './devices.js';
import { FirmwareError, InvalidResponseError } from './utils.js';

export async function downloadFirmware(env, languageCode) {
    setCurrentOp('downloadFirmware');

    const path = `radpro-${env}-${languageCode}-${currentRadProVersion}.bin`;

    sendInstallAnalytics(path, false);

    const url = `firmware/${env}/${path}`;
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`Could not download ${url}: status ${response.status}`);
    }

    return new Uint8Array(await response.arrayBuffer());
}

// Firmware check
//
// sign.py stores the address of the settings, which follow the firmware, and
// the size of their page at 0x20, and a checksum in the last word of the firmware.

export const flashBase = 0x08000000;

const signLink = '<a href="https://github.com/Gissio/radpro/blob/main/docs/developers-manual.md#build">sign.py</a>';

function getCRC(view, size) {
    let crc = 0xffffffff;
    for (let i = 0; i < size; i += 4) {
        crc ^= view.getUint32(i, true);
        for (let j = 0; j < 32; j++) {
            crc = (crc << 1) ^ ((crc < 0) ? 0x04c11db7 : 0);
        }
    }

    return crc >>> 0;
}

// Throws a FirmwareError if a firmware can't be installed on a device
export function checkFirmware(firmware, hardware) {
    // The response to GET deviceId starts with the name of the device
    const text = new TextDecoder('latin1').decode(firmware);
    const names = Object.keys(installInfos).filter(name => text.includes(`${name};`));
    if (names.length && !names.includes(hardware)) {
        throw new FirmwareError(`This firmware is for the <b>${names[0]}</b>, not for the <b>${hardware}</b>.`);
    }

    const view = new DataView(firmware.buffer);
    const isLargeEnough = (firmware.length >= 0x28);
    const size = isLargeEnough ? view.getUint32(0x20, true) - flashBase : 0;
    const { flashSize, flashPageSize } = installInfos[hardware];
    if ((size <= 0) || (size >= flashSize) || (size % flashPageSize) ||
        (view.getUint32(0x24, true) !== flashPageSize)) {
        throw new FirmwareError(`This file is not a signed Rad Pro firmware: it has no valid settings address and size at 0x20. If you built it yourself, sign it with ${signLink}.`);
    }

    if (firmware.length < size) {
        throw new FirmwareError(`This firmware is incomplete: the file has ${firmware.length} bytes, but should have at least ${size}.`);
    }

    if (getCRC(view, size - 4) !== view.getUint32(size - 4, true)) {
        throw new FirmwareError(`The checksum of this firmware is wrong. If you changed the file, sign it again with ${signLink}.`);
    }
}

// Installation

// Tries a bootloader action up to four times, unless the device stops answering
async function retry(op, action, message) {
    for (let attempt = 0; attempt < 4; attempt++) {
        setCurrentOp(`${op}, attempt ${attempt}`);

        try {
            return await action();
        } catch (error) {
            if (!(error instanceof InvalidResponseError)) {
                throw error;
            }
        }
    }

    throw new InvalidResponseError(message);
}

export async function eraseFirmware({ flashSize, flashPageSize, extendedErase }, firmware, factoryReset, onProgress) {
    const pageNum = Math.ceil((factoryReset ? flashSize : firmware.length) / flashPageSize);

    for (let page = 0; page < pageNum; page++) {
        await retry(`eraseFirmware (page ${page})`,
            () => erasePage(page, extendedErase),
            'Failed to erase flash memory.');

        onProgress((page + 1) / pageNum);
    }
}

// Writes backwards: until the end, the first block is empty and the firmware
// can't start
export async function writeFirmware(firmware, onProgress) {
    const blockSize = 0x100;
    const blockNum = Math.ceil(firmware.length / blockSize);

    for (let block = blockNum - 1; block >= 0; block--) {
        const offset = block * blockSize;
        const address = flashBase + offset;

        // Some devices can't write incomplete words
        const data = new Uint8Array(blockSize).fill(0xff);
        data.set(firmware.subarray(offset, offset + blockSize));

        await retry(`writeFirmware (address 0x${address.toString(16)})`,
            () => writeMemory(address, data),
            'Failed to write flash memory.');

        onProgress((blockNum - block) / blockNum);
    }
}
