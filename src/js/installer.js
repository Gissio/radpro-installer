// Firmware download, check and installation

import { sendInstallAnalytics, setCurrentOp } from './analytics.js';
import { erasePage, readMemory, writeMemory } from './bootloader.js';
import { Software, currentRadProVersion, installInfos } from './devices.js';
import { currentFormat, getFormat, readSettings, readSettings30, writeSettings } from './settings.js';
import { FirmwareError, InvalidResponseError, TimeoutError, sleep } from './utils.js';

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
    const { flashSize, flashPageSize, firmwareOffset = 0 } = installInfos[hardware];
    const size = isLargeEnough ? view.getUint32(0x20, true) - flashBase - firmwareOffset : 0;
    if ((size <= 0) || (firmwareOffset + size >= flashSize) || (size % flashPageSize) ||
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

const blockSize = 0x100;
// Time after which a loader gives up on an incomplete command
const giveUpTime = 1500;

// Tries an action up to four times
async function retry(op, action, message) {
    for (let attempt = 0; attempt < 4; attempt++) {
        setCurrentOp(`${op}, attempt ${attempt}`);

        try {
            return await action(attempt);
        } catch (error) {
            if (error instanceof TimeoutError) {
                await sleep(giveUpTime);
            } else if (!(error instanceof InvalidResponseError)) {
                throw error;
            }
        }
    }

    throw new InvalidResponseError(message);
}

// Erases the start of the firmware first: from then on, a manufacturer's
// bootloader stays active after a reset
export async function eraseFirmware({ flashSize, flashPageSize, firmwareOffset = 0, extendedErase }, firmware, factoryReset, onProgress) {
    const firstPage = firmwareOffset / flashPageSize;
    const pageNum = Math.ceil((factoryReset ? flashSize - firmwareOffset : firmware.length) / flashPageSize);

    for (let page = 0; page < pageNum; page++) {
        await retry(`eraseFirmware (page ${page})`,
            () => erasePage(firstPage + page, extendedErase),
            'Failed to erase flash memory.');

        onProgress((page + 1) / pageNum);
    }
}

// Settings, dose and tube life
//
// They are in the page after the firmware. Their format changes with the version,
// and their address with the version and the language.

// Address of the settings of a firmware from 3.1 on, or null
function getSettingsAddress(data, { flashSize, flashPageSize, firmwareOffset = 0 }) {
    const view = new DataView(data.buffer, data.byteOffset);
    const address = view.getUint32(0x20, true);
    const offset = address - flashBase;

    return (offset > firmwareOffset) && (offset < flashSize) && (offset % flashPageSize === 0) &&
        (view.getUint32(0x24, true) === flashPageSize) ? address : null;
}

// Address of the settings of Rad Pro 3.0 on the Bosean FS-5000
function getSettingsAddress30(languageCode) {
    if (['ja', 'ko', 'zh_CN'].includes(languageCode)) {
        return flashBase + 0x14000;
    } else if (['bg', 'el', 'ru', 'uk', 'vi'].includes(languageCode)) {
        return flashBase + 0xf000;
    }

    return flashBase + 0xd800;
}

async function readBlocks(address, size) {
    const data = new Uint8Array(size);
    for (let offset = 0; offset < size; offset += blockSize) {
        data.set(await retry(`readSettings (address 0x${(address + offset).toString(16)})`,
            () => readMemory(address + offset, blockSize),
            'Failed to read flash memory.'), offset);
    }

    return data;
}

// Returns what the new firmware can't read by itself: settings in an older
// format or at another address. Returns null if there is nothing to convert.
export async function readOldSettings(installInfo, firmware, { software, version, languageCode }) {
    const { flashPageSize, firmwareOffset = 0 } = installInfo;

    // A file may include its own settings
    const newAddress = getSettingsAddress(firmware, installInfo);
    if (!new TextDecoder('latin1').decode(firmware).includes(currentFormat) ||
        (flashBase + firmwareOffset + firmware.length > newAddress)) {
        return null;
    }

    const installed = await readBlocks(flashBase + firmwareOffset, blockSize);
    if (software === Software.RadPro && version.startsWith('Rad Pro 3.0') &&
        new TextDecoder('latin1').decode(installed.subarray(0x20, 0x24)) === 'RADP') {
        return readSettings30(await readBlocks(getSettingsAddress30(languageCode), flashPageSize));
    }

    // After an interrupted installation there is no firmware, but the settings
    // may be where the new firmware expects them
    const address = getSettingsAddress(installed, installInfo) ?? newAddress;
    const page = await readBlocks(address, flashPageSize);
    if ((address === newAddress) && (getFormat(page) === currentFormat)) {
        return null;
    }

    return readSettings(page);
}

// Stores the settings where the new firmware expects them
export async function writeNewSettings(installInfo, firmware, state) {
    const { flashPageSize, extendedErase, writesEmptyBlocks } = installInfo;
    const address = getSettingsAddress(firmware, installInfo);
    const page = writeSettings(state, flashPageSize);

    await retry('writeNewSettings',
        async () => {
            await erasePage((address - flashBase) / flashPageSize, extendedErase);
            await writePage(address, page, writesEmptyBlocks);
        },
        'Failed to write flash memory.');
}

// Writes an erased page, and reads it back
async function writePage(address, data, writesEmptyBlocks) {
    for (let offset = data.length - blockSize; offset >= 0; offset -= blockSize) {
        const block = data.subarray(offset, offset + blockSize);
        if (writesEmptyBlocks || block.some(value => value !== 0xff)) {
            await writeMemory(address + offset, block);
        }
    }

    for (let offset = 0; offset < data.length; offset += blockSize) {
        const block = await readMemory(address + offset, blockSize);
        if (block.some((value, i) => value !== data[offset + i])) {
            throw new InvalidResponseError('Wrong flash memory.');
        }
    }
}

// Writes backwards: until the end, the first block is empty and the firmware
// can't start
export async function writeFirmware({ flashPageSize, firmwareOffset = 0, extendedErase, writesEmptyBlocks }, firmware, onProgress) {
    const firstPage = firmwareOffset / flashPageSize;
    const pageNum = Math.ceil(firmware.length / flashPageSize);

    for (let page = pageNum - 1; page >= 0; page--) {
        const offset = page * flashPageSize;
        const address = flashBase + firmwareOffset + offset;

        const data = new Uint8Array(flashPageSize).fill(0xff);
        data.set(firmware.subarray(offset, offset + flashPageSize));

        await retry(`writeFirmware (address 0x${address.toString(16)})`,
            async attempt => {
                if (attempt > 0) {
                    await erasePage(firstPage + page, extendedErase);
                }

                await writePage(address, data, writesEmptyBlocks);
            },
            'Failed to write flash memory.');

        onProgress((pageNum - page) / pageNum);
    }
}
