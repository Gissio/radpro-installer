// Situations of the web installer
//
// (C) 2026 Gissio
//
// License: MIT

import { existsSync } from 'node:fs';

import { Browser, Counter } from './simulator.js';

export const devices = {
    fs600: { hardware: 'Bosean FS-600', productId: 0x460, flashSize: 0x20000, pageSize: 0x800, extendedErase: true, bootloader: false },
    fs5000: { hardware: 'Bosean FS-5000', productId: 0x435, flashSize: 0x40000, pageSize: 0x800, extendedErase: true },
    gmc800: { hardware: 'GQ GMC-800', productId: 0x414, flashSize: 0x40000, pageSize: 0x800, extendedErase: false, resetLines: true },
};

const radpro = { software: 'radpro', version: '3.1/de' };
const gq = { software: 'gq', hardware: 'GMC-800', version: 'Re1.10', locked: true };
const recovery = { software: 'bootloader' };

const failAt = (command, counts, how = 'nack') => (c, n) => (c === command && counts.includes(n)) ? how : null;

// Not a multiple of the page size, to test the last page
export const firmware = Uint8Array.from({ length: 0xa300 }, (_, i) => (i * 7 + (i >> 8)) & 0xff);

export const scenarios = {
    'FS-5000 update': { counter: { ...devices.fs5000, ...radpro } },
    'FS-5000 reinstall': { counter: { ...devices.fs5000, ...radpro, version: '3.2/fr' } },
    'FS-5000 factory reset': { counter: { ...devices.fs5000, ...radpro }, factoryReset: true },
    'FS-5000 switched off after the update': { counter: { ...devices.fs5000, ...radpro, power: 0 } },
    'FS-5000 slow baud rate': { counter: { ...devices.fs5000, ...radpro }, slow: true },
    'FS-5000 recovery': { counter: { ...devices.fs5000, ...recovery } },
    'FS-5000 recovery, locked': { counter: { ...devices.fs5000, ...recovery, locked: true } },
    'FS-5000 custom firmware': { counter: { ...devices.fs5000, ...radpro }, custom: true },
    'FS-5000 failed erase and write, retried': {
        counter: { ...devices.fs5000, ...radpro, fail: (c, n) => failAt(0x44, [3, 4])(c, n) ?? failAt(0x31, [5, 6, 7])(c, n) }
    },
    'FS-5000 failed erase': { counter: { ...devices.fs5000, ...radpro, fail: (c, n) => failAt(0x44, [2, 3, 4, 5, 6, 7, 8, 9, 10])(c, n) } },
    'FS-5000 stops answering': { counter: { ...devices.fs5000, ...radpro, fail: (c, n) => (c === 0x31 && n > 9) ? 'silent' : null } },
    'FS-5000 too old': { counter: { ...devices.fs5000, ...radpro, version: '3.0.1' } },
    'FS-5000 missing firmware': { counter: { ...devices.fs5000, ...radpro }, missing: true },
    'FS-600 update': { counter: { ...devices.fs600, ...radpro } },
    'FS2011': { counter: { ...radpro, hardware: 'FS2011 (STM32F051C8)' } },
    'Unknown Rad Pro device': { counter: { ...radpro, hardware: 'Acme 1' } },
    'GMC-800 update': { counter: { ...devices.gmc800, ...radpro } },
    'GMC-800 installation': { counter: { ...devices.gmc800, ...gq, hardware: 'GMC-800' }, after: devices.gmc800.hardware },
    'GMC-800DE installation': { counter: { ...devices.gmc800, ...gq, hardware: 'GMC-800DE' }, after: devices.gmc800.hardware },
    'GMC-800 recovery': { counter: { ...devices.gmc800, ...recovery } },
    'GMC-800V2 with the original firmware': { counter: { ...devices.gmc800, ...gq, version: 'Re2.00' } },
    'GMC-800V2 with Rad Pro': { counter: { ...radpro, hardware: 'GQ GMC-800V2' } },
    'Another GQ counter': { counter: { ...gq, hardware: 'GMC-500+' } },
    'No answer': { counter: { software: 'dead' } },
    'Browser without Web Serial': { counter: null, serial: false },
};

// Runs a scenario; returns the browser and the counter
export async function runScenario(page, { counter: options, after, slow, factoryReset, custom, missing, serial, language, file = firmware }) {
    const counter = options && new Counter(options);
    const browser = new Browser(page, counter, { serial, language, download: path => (!missing && existsSync(new URL('../' + path, import.meta.url))) ? firmware : null });

    if (serial !== false) {
        browser.elements.slowBaudRateInput.checked = !!slow;
        await browser.click();
        if (after) {
            // Name used by Rad Pro
            counter.hardware = after;
            counter.version = '3.2/en';
        }

        if (browser.html.includes('Step 2: Configure')) {
            if (custom) {
                browser.drop('custom.bin', file);
            }
            if (factoryReset) {
                browser.elements.factoryResetInput.checked = true;
            }

            await browser.click();
        }
    }

    return { browser, counter };
}
