// Tests of index.html with simulated counters
//
// (C) 2026 Gissio
//
// License: MIT

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

import { currentRadProVersion, installInfos, languageNameFromCode } from '../src/js/devices.js';
import { firmware, runScenario, scenarios } from './scenarios.js';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const run = name => runScenario(page, scenarios[name]);

const installs = [
    'FS-5000 update',
    'FS-5000 reinstall',
    'FS-5000 factory reset',
    'FS-5000 switched off after the update',
    'FS-5000 slow baud rate',
    'FS-5000 recovery',
    'FS-5000 recovery, locked',
    'FS-5000 custom firmware',
    'FS-5000 failed erase and write, retried',
    'GMC-800 update',
    'GMC-800 installation',
    'GMC-800DE installation',
    'GMC-800 recovery',
];

for (const name of installs) {
    test(name, async () => {
        const { browser, counter } = await run(name);

        assert.match(browser.html, /<h2>Step 5: /);
        assert.doesNotMatch(browser.html, /<h2>Error/);
        assert.deepEqual(counter.flash.slice(0, firmware.length), firmware);
        assert.ok(counter.requests.includes('SET deviceTimeZone 2'));
        assert.ok(counter.requests.includes('SET deviceTime 1767323045'));
    });
}

test('An update keeps the data after the firmware', async () => {
    const { counter } = await run('FS-5000 update');

    const end = Math.ceil(firmware.length / counter.pageSize) * counter.pageSize;
    assert.ok(counter.flash.slice(end).every(value => value === 0x55));
});

test('A factory reset erases the data', async () => {
    const { counter } = await run('FS-5000 factory reset');

    assert.ok(counter.flash.slice(firmware.length).every(value => value === 0xff));
});

test('The firmware folder has the current version', () => {
    for (const { env } of Object.values(installInfos)) {
        if (env === undefined) {
            continue;
        }

        const expected = Object.keys(languageNameFromCode)
            .map(languageCode => `radpro-${env}-${languageCode}-${currentRadProVersion}.bin`);
        const files = readdirSync(new URL(`../firmware/${env}`, import.meta.url));
        assert.deepEqual(files.sort(), expected.sort());
    }
});

test('Error reports tell where it failed', async () => {
    const getOps = async name => (await run(name)).browser.trace
        .filter(line => line.includes('/radpro/error'))
        .map(line => new URL(line.slice(6)).searchParams.get('op'));

    assert.deepEqual(await getOps('FS-5000 failed erase'), ['eraseFirmwareMemory (page 1), attempt 3']);
    assert.match((await getOps('FS-5000 stops answering'))[0], /^flashFirmware \(address 0x800[0-9a-f]+\), attempt 0$/);
});

const messages = {
    'FS-5000 failed erase': /Failed to erase flash memory/,
    'FS-5000 stops answering': /Timeout while waiting for response/,
    'FS-5000 too old': /not compatible with devices running Rad Pro 3\.0\.1 or earlier/,
    'FS-5000 missing firmware': /Could not download/,
    'FS-600 update': /web installer is not compatible with this device/,
    'FS2011': /web installer is not compatible with this device/,
    'Unknown Rad Pro device': /Rad Pro is not compatible with this device/,
    'GMC-800V2 with the original firmware': /GMC-800V2 installation instructions/,
    'GMC-800V2 with Rad Pro': /GMC-800V2 installation instructions/,
    'Another GQ counter': /Rad Pro is not compatible with this device/,
    'No answer': /We couldn't detect your device/,
    'Browser without Web Serial': /does not support/,
};

for (const [name, message] of Object.entries(messages)) {
    test(name, async () => {
        const { browser } = await run(name);

        assert.match(browser.html, message);
        assert.doesNotMatch(browser.html, /<h2>Step 5: /);
    });
}
