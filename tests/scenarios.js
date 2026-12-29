// Situations of the web installer
//
// (C) 2026 Gissio
//
// License: MIT

import { existsSync, readFileSync } from 'node:fs';

import { currentRadProVersion } from '../src/js/devices.js';
import { Browser, Counter } from './simulator.js';

export const devices = {
    fs600: { hardware: 'Bosean FS-600', productId: 0x460, flashSize: 0x20000, pageSize: 0x800, extendedErase: true, bootloader: false },
    fs5000: { hardware: 'Bosean FS-5000', productId: 0x435, flashSize: 0x40000, pageSize: 0x800, extendedErase: true },
    gmc800: { hardware: 'GQ GMC-800', productId: 0x414, flashSize: 0x40000, pageSize: 0x800, extendedErase: false, resetLines: true },
};

const fs2011 = { hardware: 'FS2011 (STM32F051C8)', flashSize: 0x10000, pageSize: 0x400, usesLoader: true, software: 'radpro', version: '4.0/de' };

export const gc01 = {
    hardware: 'FNIRSI GC-01 (APM32F103CB)', flashSize: 0x20000, pageSize: 0x400, usesLoader: true, usesUSB: true,
    software: 'radpro', version: '4.0/de'
};

const radpro = { software: 'radpro', version: '3.1/de' };
const gq = { software: 'gq', hardware: 'GMC-800', version: 'Re1.10', locked: true };
const recovery = { software: 'bootloader' };

const failAt = (command, counts, how = 'nack') => (c, n) => (c === command && counts.includes(n)) ? how : null;

// Returns the published firmware of a device
export function getFirmware(env, languageCode = 'en') {
    const name = `radpro-${env}-${languageCode}-${currentRadProVersion}.bin`;

    return new Uint8Array(readFileSync(new URL(`../firmware/${env}/${name}`, import.meta.url)));
}

// Returns a firmware as built, before signing it
function getUnsigned(firmware) {
    const unsigned = firmware.slice(0, firmware.subarray(0, -4).findLastIndex(value => value !== 0xff) + 1);
    unsigned.fill(0, 0x20, 0x28);

    return unsigned;
}

function replaceText(firmware, text, newText) {
    const data = Buffer.from(firmware);
    for (let i = data.indexOf(text); i >= 0; i = data.indexOf(text)) {
        data.write(newText.padEnd(text.length), i);
    }

    return new Uint8Array(data);
}

function change(firmware, offset) {
    const changed = firmware.slice();
    changed[offset] ^= 1;

    return changed;
}

const fs5000Firmware = getFirmware('bosean-fs5000');

// Signs a firmware again, like sign.py
function sign(firmware, offset = 0) {
    const signed = Buffer.from(firmware);
    const end = signed.readUInt32LE(0x20) - 0x08000000 - offset - 4;

    let crc = 0xffffffffn;
    for (let i = 0; i < end; i += 4) {
        crc ^= BigInt(signed.readUInt32LE(i));
        for (let j = 0; j < 32; j++) {
            crc <<= 1n;
            if (crc >> 32n) {
                crc ^= 0x104c11db7n;
            }
        }
    }
    signed.writeUInt32LE(Number(crc), end);

    return new Uint8Array(signed);
}

const resize = (firmware, length, value) => Uint8Array.from({ length }, (_, i) => firmware[i] ?? value);

const notSigned = /not a signed Rad Pro firmware: it has no valid settings address and size at 0x20/;

// Returns a firmware for a device that is not published yet
export function getTestFirmware(hardware, size, pageSize, offset = 0, format = '') {
    const firmware = Buffer.from(Uint8Array.from({ length: size }, (_, i) => (i * 7 + (i >> 8)) & 0xff));
    firmware.write(`${hardware};Rad Pro 4.0/en`, 0x100);
    firmware.write(format, 0x200);
    firmware.writeUInt32LE(0x08000000 + offset + size, 0x20);
    firmware.writeUInt32LE(pageSize, 0x24);
    // Empty blocks
    firmware.fill(0xff, 0x9000, size);

    return sign(firmware, offset);
}

const fs2011Firmware = getTestFirmware('FS2011 (STM32F051C8)', 0xa800, 0x400);

export const customFirmwares = {
    'signed': { file: fs5000Firmware },
    'another language': { file: getFirmware('bosean-fs5000', 'ja') },
    'changed and signed again': { file: sign(change(fs5000Firmware, 0x4000)) },
    'with another name': { file: sign(replaceText(fs5000Firmware, 'Bosean FS-5000;Rad Pro ', 'My FS-5000;My Pro ')) },
    'backup of the whole flash memory': { file: resize(fs5000Firmware, 0x40000, 0x55) },
    'larger than the flash memory': { file: resize(fs5000Firmware, 0x40802, 0x55) },
    'with something incomplete at the end': { file: resize(fs5000Firmware, fs5000Firmware.length + 3, 0x55) },

    'for another device': {
        file: getFirmware('gq-gmc800'),
        error: /This firmware is for the <b>GQ GMC-800<\/b>, not for the <b>Bosean FS-5000<\/b>/
    },
    'for another device, unsigned': {
        file: getUnsigned(getFirmware('bosean-fs600')),
        error: /This firmware is for the <b>Bosean FS-600<\/b>/
    },
    'for another device, with another name': {
        file: sign(replaceText(getFirmware('gq-gmc800'), ';Rad Pro ', ';My Pro ')),
        error: /This firmware is for the <b>GQ GMC-800<\/b>/
    },
    'incomplete': {
        file: fs5000Firmware.slice(0, 0x8000),
        error: /incomplete: the file has 32768 bytes, but should have at least 53248\./
    },
    'without the last byte': { file: fs5000Firmware.slice(0, -1), error: /incomplete: the file has 53247 bytes/ },
    'changed': { file: change(fs5000Firmware, 0x4000), error: /The checksum of this firmware is wrong/ },
    'with another checksum': {
        file: change(fs5000Firmware, fs5000Firmware.length - 1),
        error: /The checksum of this firmware is wrong/
    },
    'unsigned': { file: getUnsigned(fs5000Firmware), error: notSigned },
    'text': { file: new TextEncoder().encode(':020000040800F2\r\n'.repeat(1000)), error: notSigned },
    'zip': { file: resize([0x50, 0x4b, 3, 4, 20, 0, 0, 0], 50000, 0x91), error: notSigned },
    'empty memory': { file: resize([], 0x8000, 0xff), error: notSigned },
    'very small': { file: new Uint8Array(4), error: notSigned },
};

export const scenarios = {
    'FS-5000 update': { counter: { ...devices.fs5000, ...radpro } },
    'FS-5000 reinstall': { counter: { ...devices.fs5000, ...radpro, version: '3.2/fr' } },
    'FS-5000 factory reset': { counter: { ...devices.fs5000, ...radpro }, factoryReset: true },
    'FS-5000 switched off after the update': { counter: { ...devices.fs5000, ...radpro, power: 0 } },
    'FS-5000 slow baud rate': { counter: { ...devices.fs5000, ...radpro }, slow: true },
    'FS-5000 recovery': { counter: { ...devices.fs5000, ...recovery } },
    'FS-5000 recovery, locked': { counter: { ...devices.fs5000, ...recovery, locked: true } },
    'FS-5000 custom firmware': { counter: { ...devices.fs5000, ...radpro }, custom: customFirmwares.signed.file },
    'FS-5000 failed erase and write, retried': {
        counter: { ...devices.fs5000, ...radpro, fail: (c, n) => failAt(0x44, [3, 4])(c, n) ?? failAt(0x31, [5, 6, 7])(c, n) }
    },
    'FS-5000 wrong writes, retried': { counter: { ...devices.fs5000, ...radpro, fail: failAt(0x31, [5, 100], 'wrong') } },
    'FS-5000 failed erase': { counter: { ...devices.fs5000, ...radpro, fail: (c, n) => failAt(0x44, [2, 3, 4, 5, 6, 7, 8, 9, 10])(c, n) } },
    'FS-5000 stops answering': { counter: { ...devices.fs5000, ...radpro, fail: (c, n) => (c === 0x31 && n > 9) ? 'silent' : null } },
    'FS-5000 too old': { counter: { ...devices.fs5000, ...radpro, version: '3.0.1' } },
    'FS-5000 with the analytics blocked': { counter: { ...devices.fs5000, ...radpro }, analytics: false },
    'FS-5000 damaged download': { counter: { ...devices.fs5000, ...radpro }, damaged: true },
    'FS-5000 stays off after the update': { counter: { ...devices.fs5000, ...radpro, staysOff: true } },
    'FS-5000 starts slowly after the update': { counter: { ...devices.fs5000, ...radpro, bootRequests: 3 } },
    'FS-5000 missing firmware': { counter: { ...devices.fs5000, ...radpro }, missing: true },
    'FS-600 too old': { counter: { ...devices.fs600, ...radpro, version: '3.2/en' } },
    'FS-600 update': { counter: { ...devices.fs600, ...radpro, version: '4.0/en' } },
    'FS-5000 first supported version': { counter: { ...devices.fs5000, ...radpro, version: '3.0.2/en' } },
    'GMC-800 old version': { counter: { ...devices.gmc800, ...radpro, version: '3.0/en' } },
    'FS2011 update': { counter: fs2011, custom: fs2011Firmware },
    'FS2011 factory reset': { counter: fs2011, custom: fs2011Firmware, factoryReset: true },
    'FS2011 rejected and lost data, retried': {
        counter: {
            ...fs2011, fail: (c, n) => failAt(0x43, [3])(c, n) ?? failAt(0x31, [5])(c, n) ??
                failAt(0x31, [9], 'lost')(c, n) ?? failAt(0x43, [12], 'lost')(c, n) ?? failAt(0x11, [7], 'lost')(c, n)
        }, custom: fs2011Firmware
    },
    'FS2011 wrong writes, retried': { counter: { ...fs2011, fail: failAt(0x31, [4, 20, 41], 'wrong') }, custom: fs2011Firmware },
    'FS2011 always writes wrong': { counter: { ...fs2011, fail: (c, n) => c === 0x31 ? 'wrong' : null }, custom: fs2011Firmware },
    'FS2011 without a file': { counter: { ...fs2011, version: '4.0beta1/en' } },
    'FS2011 too old': { counter: { ...fs2011, version: '3.2/en' } },
    'FNIRSI GC-01 without a file': { counter: { ...gc01, version: '4.0beta1/en' } },
    'FNIRSI GC-01 too old': { counter: { ...gc01, version: '3.1.1/en' } },
    'FNIRSI GC-03 update': { counter: { ...gc01, hardware: 'FNIRSI GC-03' } },
    'FNIRSI GC-03 too old': { counter: { ...radpro, hardware: 'FNIRSI GC-03' } },
    'UT334A update': { counter: { ...radpro, version: '4.0/en', hardware: 'UNI-T UT334A' } },
    'Unknown Rad Pro device': { counter: { ...radpro, hardware: 'Acme 1' } },
    'GMC-800 update': { counter: { ...devices.gmc800, ...radpro } },
    'GMC-800 installation': { counter: { ...devices.gmc800, ...gq, hardware: 'GMC-800' }, after: devices.gmc800.hardware },
    'GMC-800DE installation': { counter: { ...devices.gmc800, ...gq, hardware: 'GMC-800DE' }, after: devices.gmc800.hardware },
    'GMC-800 recovery': { counter: { ...devices.gmc800, ...recovery } },
    'GMC-800V2 with the original firmware': { counter: { ...devices.gmc800, ...gq, version: 'Re2.00' } },
    'GMC-800V2 update': { counter: { ...gc01, hardware: 'GQ GMC-800V2' } },
    'GMC-800V2 too old': { counter: { ...radpro, hardware: 'GQ GMC-800V2' } },
    'Another GQ counter': { counter: { ...gq, hardware: 'GMC-500+' } },
    'No answer': { counter: { software: 'dead' } },
    'Browser without Web Serial': { counter: null, serial: false },
};

// Runs a scenario; returns the browser, the counter and the firmware
export async function runScenario(page, { counter: options, runningCounter, after, slow, factoryReset, custom, dropFirst, missing, damaged, serial, language, analytics }) {
    const counter = runningCounter ?? (options && new Counter(options));
    let firmware = custom;

    const download = path => {
        const url = new URL('../' + path, import.meta.url);
        if (missing || !existsSync(url)) {
            return null;
        }

        firmware = new Uint8Array(readFileSync(url));

        return damaged ? change(firmware, 0x4000) : firmware;
    };
    const browser = new Browser(page, counter, { serial, language, analytics, download, search: slow ? '?slow' : '' });

    if (serial !== false) {
        if (dropFirst) {
            browser.drop('custom.bin', custom);
        }

        await browser.click();
        if (after) {
            // Name used by Rad Pro
            counter.hardware = after;
            counter.version = '3.2/en';
        }

        if (browser.html.includes('Step 2: Configure')) {
            if (custom && !dropFirst) {
                browser.drop('custom.bin', custom);
            }
            // Checking the file takes a moment
            await new Promise(resolve => setTimeout(resolve, 10));
            if (factoryReset) {
                browser.elements.factoryResetInput.checked = true;
            }

            if (!browser.elements.step2Button.disabled) {
                await browser.click();
            }
        }
    }

    return { browser, counter, firmware };
}
