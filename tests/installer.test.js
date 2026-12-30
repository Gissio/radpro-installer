// Tests of index.html with simulated counters
//
// (C) 2026 Gissio
//
// License: MIT

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';

import { currentRadProVersion, getPublishedEnvs, languageNameFromCode } from '../src/js/devices.js';
import { customFirmwares, devices, gc01, getFirmware, getTestFirmware, runScenario, scenarios } from './scenarios.js';

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

const run = name => runScenario(page, scenarios[name]);

const installs = [
    'FS-5000 update',
    'FS-5000 first supported version',
    'FS-5000 reinstall',
    'FS-5000 factory reset',
    'FS-5000 switched off after the update',
    'FS-5000 slow baud rate',
    'FS-5000 with the analytics blocked',
    'FS-5000 starts slowly after the update',
    'FS-5000 recovery',
    'FS-5000 recovery, locked',
    'FS-5000 custom firmware',
    'FS-5000 failed erase and write, retried',
    'FS-5000 wrong writes, retried',
    'FS2011 update',
    'FS2011 factory reset',
    'FS2011 rejected and lost data, retried',
    'FS2011 wrong writes, retried',
    'GMC-800 update',
    'GMC-800 old version',
    'GMC-800 installation',
    'GMC-800DE installation',
    'GMC-800 recovery',
];

for (const name of installs) {
    test(name, async () => {
        const { browser, counter, firmware } = await run(name);

        assert.match(browser.html, /<h2>Step 5: /);
        assert.doesNotMatch(browser.html, />Error</);
        assert.deepEqual(counter.flash.slice(0, firmware.length), firmware);
        assert.doesNotMatch(browser.html, /could not be set/);
        assert.match(browser.html, /<p class="success"><b>(Rad Pro 3\.2|Your custom firmware) has been installed\./);
        assert.ok(counter.requests.includes('SET deviceTimeZone 2'));
        assert.ok(Math.abs(counter.clockError) <= 1);
    });
}

test('An update keeps the data after the firmware', async () => {
    const { counter, firmware } = await run('FS-5000 update');

    const end = Math.ceil(firmware.length / counter.pageSize) * counter.pageSize;
    assert.ok(counter.flash.slice(end).every(value => value === 0x55));
});

test('A factory reset erases the data', async () => {
    const { counter, firmware } = await run('FS-5000 factory reset');

    assert.ok(counter.flash.slice(firmware.length).every(value => value === 0xff));
});

test('FS-5000 stays off after the update', async () => {
    const { browser, counter, firmware } = await run('FS-5000 stays off after the update');

    assert.deepEqual(counter.flash.slice(0, firmware.length), firmware);
    assert.match(browser.html, /date and time could not be set.*<h2>Step 5: /s);
    assert.doesNotMatch(browser.html, />Error</);
});

const runCustom = (custom, dropFirst) => runScenario(page,
    { counter: { ...devices.fs5000, software: 'radpro', version: '3.2/en' }, custom, dropFirst });

const isUnchanged = counter => counter.flash.every(value => value === 0x55) &&
    !counter.requests.includes('START bootloader');

for (const [name, { file, error }] of Object.entries(customFirmwares)) {
    for (const dropFirst of [false, true]) test(`Custom firmware: ${name}, dropped ${dropFirst ? 'before' : 'after'} detecting the device`, async () => {
        const { browser, counter } = await runCustom(file, dropFirst);
        // Only shown in step 2
        assert.equal(browser.elements.step1FirmwareP.style.display, 'none');
        assert.equal(browser.elements.customFirmwareP.style.display, '');
        const { step1FirmwareSpan, customFirmwareErrorDiv } = browser.elements;

        assert.equal(step1FirmwareSpan.text, 'custom.bin');

        if (!error) {
            assert.match(browser.html, /<h2>Step 5: /);
            assert.deepEqual(counter.flash.slice(0, file.length), file.slice(0, counter.flash.length));
        } else {
            assert.equal(customFirmwareErrorDiv.style.display, '');
            assert.match(customFirmwareErrorDiv.innerHTML, error);
            assert.doesNotMatch(browser.html, /Step 3: |recovery instructions/);
            assert.ok(isUnchanged(counter));
        }
    });
}

test('A wrong custom firmware can be replaced', async () => {
    const { browser, counter } = await runCustom(customFirmwares['for another device'].file);
    const { step2Button, customFirmwareErrorDiv } = browser.elements;
    const { file } = customFirmwares.signed;

    browser.drop('signed.bin', file);
    await new Promise(resolve => setTimeout(resolve, 10));
    assert.equal(customFirmwareErrorDiv.style.display, 'none');
    assert.ok(!step2Button.disabled);

    // Too late for another file
    const click = browser.click();
    browser.drop('late.bin', customFirmwares['for another device'].file);
    await click;

    assert.match(browser.html, /Your custom firmware has been installed/);
    assert.equal(browser.elements.customFirmwareSpan.text, 'signed.bin');
    assert.deepEqual(counter.flash.slice(0, file.length), file);
});

for (const [name, env] of [['FS2011', 'fs2011-stm32f051c8'], ['FS-600', 'bosean-fs600'], ['FNIRSI GC-01', 'fnirsi-gc01_apm32f103rb']]) {
    test(`${name}: a version that is not published is not offered`, async () => {
        const { browser, counter } = await run(`${name} without a file`);

        if (!getPublishedEnvs().includes(env)) {
            assert.ok(browser.elements.step2Button.disabled);
            assert.match(browser.elements.step2InstructionsP.text, /is not available for this device here/);
            assert.doesNotMatch(browser.html, /Step 3: |>Error</);
            assert.ok(isUnchanged(counter));
        }
    });
}

test('The controls are those of the installed version', async () => {
    const fs5000 = { hardware: 'Bosean FS-5000', size: 0xd000 };
    const old = (await runCustom(getFirmware('bosean-fs5000'))).browser.html;
    const current = (await runCustom(getTestFirmware(fs5000.hardware, fs5000.size, 0x800))).browser.html;

    if (currentRadProVersion < '4.0') {
        assert.match(old, /open settings/);
        assert.doesNotMatch(old, /app list|in any app|Turn off display/);
    }
    assert.match(current, /open the app list/);
    assert.doesNotMatch(current, /open settings/);
});

test('A damaged download is not installed', async () => {
    const { browser, counter } = await run('FS-5000 damaged download');

    assert.match(browser.html, /not downloaded correctly: its checksum is wrong/);
    assert.doesNotMatch(browser.html, /recovery instructions/);
    assert.ok(isUnchanged(counter));
});

test('The firmware folder has the current version', () => {
    for (const env of getPublishedEnvs()) {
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

    assert.deepEqual(await getOps('FS-5000 failed erase'), ['eraseFirmware (page 1), attempt 3']);
    assert.match((await getOps('FS-5000 stops answering'))[0], /^writeFirmware \(address 0x800[0-9a-f]+\), attempt 3$/);
});

test('An update keeps the data of the FS2011', async () => {
    const { counter, firmware } = await run('FS2011 update');

    assert.ok(counter.flash.slice(firmware.length).every(value => value === 0x55));
});

// Before erasing, after erasing, while writing and while writing the first page
for (const [command, count] of [[0x43, 1], [0x43, 20], [0x31, 1], [0x31, 80], [0x31, 143]]) {
    test(`FS2011 unplugged at command 0x${command.toString(16)} number ${count}`, async () => {
        const scenario = scenarios['FS2011 update'];
        const fail = (c, n) => (c === command && n === count) ? 'unplugged' : null;
        const { browser, counter } = await runScenario(page, { ...scenario, counter: { ...scenario.counter, fail } });
        assert.match(browser.html, />Error<.*recovery instructions/s);

        // The loader keeps running: installing again works
        const mode = counter.mode;
        assert.equal(mode, 'loader');
        const again = await runScenario(page, { runningCounter: counter, custom: scenario.custom });
        assert.match(again.browser.html, /running <b>recovery mode<\/b>.*<h2>Step 5: /s);
        assert.deepEqual(counter.flash.slice(0, scenario.custom.length), scenario.custom);
        assert.ok(counter.flash.slice(scenario.custom.length).every(value => value === 0x55));
        assert.equal(counter.mode, 'radpro');
    });
}

test('A slower connection', async () => {
    const getSpeeds = browser => browser.trace.filter(line => line.startsWith('open') && line.includes('even'))
        .map(line => JSON.parse(line.slice(5)).baudRate);

    const fast = await run('No answer');
    assert.match(fast.browser.html, /<a href="\?slow">/);
    assert.equal(getSpeeds(fast.browser)[0], 57600);

    const slow = await runScenario(page, { ...scenarios['No answer'], slow: true });
    assert.doesNotMatch(slow.browser.html, /<a href="\?slow">/);
    assert.equal(getSpeeds(slow.browser)[0], 19200);

    const slowUpdate = await run('FS-5000 slow baud rate');
    assert.deepEqual(getSpeeds(slowUpdate.browser), [19200, 19200]);

    // Loaders use a fixed speed
    assert.doesNotMatch((await run('FS2011 always writes wrong')).browser.html, /<a href="\?slow">/);
});

for (const [hardware, env] of [['Bosean FS-600', 'bosean-fs600'], ['Bosean FS-1000', 'bosean-fs1000']]) {
    test(`${hardware} update`, async () => {
        const custom = getTestFirmware(hardware, 0xa000, 0x800);
        const { browser, counter } = await runScenario(page, {
            counter: { ...scenarios['FS2011 update'].counter, hardware, flashSize: 0x20000, pageSize: 0x800 }, custom
        });

        assert.match(browser.html, /<h2>Step 5: /);
        assert.doesNotMatch(browser.html, />Error</);
        assert.deepEqual(counter.flash.slice(0, custom.length), custom);
        assert.ok(counter.flash.slice(custom.length).every(value => value === 0x55));
        assert.deepEqual(new Uint8Array(counter.loader),
            new Uint8Array(readFileSync(new URL(`../src/loaders/loader-${env}.bin`, import.meta.url))));
    });
}

test('Each FS2011 gets its own loader', async () => {
    for (const mcu of ['STM32F051C8', 'GD32F150C8', 'GD32F103C8']) {
        const hardware = `FS2011 (${mcu})`;
        const { browser, counter } = await runScenario(page, {
            counter: { ...scenarios['FS2011 update'].counter, hardware },
            custom: getTestFirmware(hardware, 0xa800, 0x400)
        });

        assert.match(browser.html, /<h2>Step 5: /);
        assert.deepEqual(new Uint8Array(counter.loader),
            new Uint8Array(readFileSync(new URL(`../src/loaders/loader-fs2011-${mcu.toLowerCase()}.bin`, import.meta.url))));
        assert.ok(counter.loader.includes(hardware));
    }
});

for (const [hardware, env, flashSize, size, offset, pageSize, erased] of [
    ['FNIRSI GC-01 (CH32F103C8)', 'fnirsi-gc01_ch32f103r8', 0x10000, 0xa000, 0x4000, 0x400, [0xff, 0xff]],
    ['FNIRSI GC-01 (APM32F103CB)', 'fnirsi-gc01_apm32f103rb', 0x20000, 0xe000, 0x4000, 0x400, [0xff, 0xff]],
    ['FNIRSI GC-03', 'fnirsi-gc03', 0x40000, 0xe000, 0x6000, 0x1000, [0x39, 0xe3]],
    ['GQ GMC-800V2', 'gq-gmc800v2', 0x40000, 0xe000, 0x5000, 0x800, [0xff, 0xff]]
]) {
    for (const factoryReset of [false, true]) {
        test(`${hardware} ${factoryReset ? 'factory reset' : 'update'}`, async () => {
            const custom = getTestFirmware(hardware, size, pageSize, offset);
            const { browser, counter } = await runScenario(page, {
                counter: { ...gc01, hardware, flashSize, pageSize, erased }, custom, factoryReset
            });

            assert.match(browser.html, /<h2>Step 5: /);
            assert.doesNotMatch(browser.html, />Error</);
            assert.equal(counter.mode, 'radpro');
            // The CH32F103 has no random generator
            assert.equal(browser.html.includes('Random generator'), !hardware.includes('CH32'));
            assert.ok(counter.requests.some(request => request.startsWith('SET deviceTime ')));
            assert.deepEqual(new Uint8Array(counter.loader),
                new Uint8Array(readFileSync(new URL(`../src/loaders/loader-${env}.bin`, import.meta.url))));

            // Keeps the manufacturer's bootloader, and tube settings of the GC-03
            const end = offset + size;
            const dataEnd = (hardware === 'FNIRSI GC-03') ? 0x3f000 : flashSize;
            assert.ok(counter.flash.slice(0, offset).every(value => value === 0x55));
            assert.deepEqual(counter.flash.slice(offset, end), custom);
            assert.ok(counter.flash.slice(end, dataEnd).every((value, i) => value === (factoryReset ? erased[i % 2] : 0x55)));
            assert.ok(counter.flash.slice(dataEnd).every(value => value === 0x55));
        });
    }
}

// The manufacturer's bootloader stays active without the start of the firmware
for (const [command, count] of [[0x43, 2], [0x43, 20], [0x31, 1], [0x31, 80], [0x31, 143]]) {
    test(`FNIRSI GC-01 unplugged at command 0x${command.toString(16)} number ${count}`, async () => {
        const fail = (c, n) => (c === command && n === count) ? 'unplugged' : null;
        const { browser, counter } = await runScenario(page, {
            counter: { ...gc01, fail }, custom: getTestFirmware(gc01.hardware, 0xe000, 0x400, 0x4000)
        });

        assert.match(browser.html, />Error<.*recovery instructions/s);
        assert.ok(counter.flash.slice(0x4000, 0x4008).every(value => value === 0xff));
    });
}

test('FNIRSI GC-01 that does not reconnect', async () => {
    const { browser, counter } = await runScenario(page, {
        counter: { ...gc01, losesPermission: true }, custom: getTestFirmware(gc01.hardware, 0xe000, 0x400, 0x4000)
    });

    assert.match(browser.html, />Error</);
    assert.ok(counter.flash.every(value => value === 0x55));
});

// Conversion of the settings: the same state, as compiled with the settings.h of
// each version, after another one

const states = {
    '3.0.2': '8033e101c005d90120bf020020bf02000a3a62080691cc080030340529050000',
    '3.2': '8033e101c005d90120bf020020bf02000aa0110d6400c4005f460060680a4859',
    '4.0': '8033e101c005d90120bf020020bf02000a2044346400c4005f460060680a4851',
};

function getSettingsPage(version) {
    const page = Buffer.alloc(0x800, 0xff);
    const state = Buffer.from(states[version], 'hex');
    if (version !== '4.0') {
        page.set(state);
        page[0] ^= 1;
        page.set(state, state.length);
        page.write((version === '3.2') ? 'RadPro31' : '', 0x7f8);
    } else {
        page.set(state);
        page.write('RadPro32', 0x7f8);
    }

    return new Uint8Array(page);
}

function getHeader(version, address) {
    const header = Buffer.alloc(8);
    if (version === '3.0.2') {
        header.write('RADP');
        header.writeUInt32LE(0x20002bbc, 4);
    } else {
        header.writeUInt32LE(address);
        header.writeUInt32LE(0x800, 4);
    }

    return [0x08000020, new Uint8Array(header)];
}

const getFirmware40 = (hardware, size) => getTestFirmware(hardware, size, 0x800, 0, 'RadPro32');

const convert = (device, version, languageCode, address, size, options = {}) => runScenario(page, {
    counter: {
        ...devices[device], software: 'radpro', version: `${version}/${languageCode}`,
        initialFlash: [getHeader(version, address), [address, getSettingsPage(version)]], ...options.counter
    },
    custom: getFirmware40(devices[device].hardware, size), ...options.scenario
});

const getPage = (counter, address) => counter.flash.slice(address - 0x08000000, address - 0x08000000 + 0x800);

for (const [device, version, languageCode, address, size] of [
    ['fs5000', '3.0.2', 'en', 0x0800d800, 0xd000],
    ['fs5000', '3.0.2', 'ru', 0x0800f000, 0xe000],
    ['fs5000', '3.0.2', 'ja', 0x08014000, 0x14000],
    ['fs5000', '3.2', 'en', 0x0800d000, 0xd000],
    ['gmc800', '3.2', 'en', 0x0800d000, 0xd000],
    ['gmc800', '3.2', 'ja', 0x08014000, 0x14000],
    // Another language
    ['fs5000', '3.2', 'en', 0x0800d000, 0x14000],
    ['gmc800', '3.2', 'ja', 0x08014000, 0xd000],
    ['gmc800', '4.0', 'ja', 0x08014000, 0xd000],
]) {
    test(`Converts the settings: ${device} ${version}/${languageCode}, to 0x${size.toString(16)}`, async () => {
        const { browser, counter, firmware } = await convert(device, version, languageCode, address, size);

        assert.match(browser.html, /<h2>Step 5: /);
        assert.deepEqual(counter.flash.slice(0, size), firmware);
        assert.deepEqual(getPage(counter, 0x08000000 + size), getSettingsPage('4.0'));

        // The data log is not touched
        const end = Math.max(size, address - 0x08000000) + 0x800;
        assert.ok(counter.flash.slice(end).every(value => value === 0x55));
    });
}

test('Settings of the same version are not touched', async () => {
    const { counter } = await convert('gmc800', '4.0', 'en', 0x0800d000, 0xd000);

    assert.deepEqual(getPage(counter, 0x0800d000), getSettingsPage('4.0'));
    assert.ok(!counter.erasedPages.includes(0xd000 / 0x800));
});

test('Settings are not converted for an older firmware', async () => {
    const { counter } = await convert('gmc800', '3.2', 'en', 0x0800d000, 0xd000,
        { scenario: { custom: getTestFirmware('GQ GMC-800', 0xd000, 0x800) } });

    assert.deepEqual(getPage(counter, 0x0800d000), getSettingsPage('3.2'));
});

test('A factory reset does not keep the settings', async () => {
    const { counter } = await convert('gmc800', '3.2', 'en', 0x0800d000, 0xd000, { scenario: { factoryReset: true } });

    assert.ok(getPage(counter, 0x0800d000).every(value => value === 0xff));
});

test('Settings that can not be recognized are not touched', async () => {
    // Without a page ID, and without valid states
    for (const data of [new Uint8Array(0x800).fill(0x33), new Uint8Array(0x800).fill(0xff, 0, 0x7f8)]) {
        const { counter } = await convert('gmc800', '3.2', 'en', 0x0800d000, 0xd000,
            { counter: { initialFlash: [getHeader('3.2', 0x0800d000), [0x0800d000, data]] } });

        assert.deepEqual(getPage(counter, 0x0800d000), data);
    }
});

test('A file with its own settings keeps them', async () => {
    const custom = new Uint8Array(0x14000).fill(0x66);
    custom.set(getFirmware40('GQ GMC-800', 0xd000));
    const { counter } = await convert('gmc800', '3.2', 'en', 0x0800d000, 0xd000, { scenario: { custom } });

    assert.deepEqual(counter.flash.slice(0, custom.length), custom);
});

// While erasing, after erasing the settings, while writing and at the end
for (const [command, count] of [[0x43, 2], [0x43, 20], [0x31, 3], [0x31, 40], [0x31, 145]]) {
    test(`Settings after an interruption at command 0x${command.toString(16)} number ${count}`, async () => {
        const fail = (c, n) => (c === command && n === count) ? 'unplugged' : null;
        const { browser, counter, firmware } = await convert('gmc800', '3.2', 'en', 0x0800d000, 0xd000, { counter: { fail } });
        assert.match(browser.html, />Error</);

        const again = await runScenario(page, { runningCounter: counter, custom: firmware });
        assert.match(again.browser.html, /<h2>Step 5: /);
        assert.deepEqual(counter.flash.slice(0, firmware.length), firmware);
        assert.deepEqual(getPage(counter, 0x0800d000), getSettingsPage('4.0'));
    });
}

test('Settings with failures, retried', async () => {
    const fail = (c, n) => (c === 0x11 && n === 4) || (c === 0x43 && n === 27) ? 'nack' : (c === 0x31 && n === 2) ? 'wrong' : null;
    const { counter } = await convert('gmc800', '3.2', 'en', 0x0800d000, 0xd000, { counter: { fail } });

    assert.deepEqual(getPage(counter, 0x0800d000), getSettingsPage('4.0'));
});

const messages = {
    'FNIRSI GC-01 too old': /starting with Rad Pro 4\.0\. .*devices\/FNIRSI%20GC-01\/install\.md/,
    'FS-5000 failed erase': /Failed to erase flash memory/,
    'FS-5000 stops answering': /Failed to write flash memory/,
    'FS2011 always writes wrong': /Failed to write flash memory/,
    'FS2011 too old': /starting with Rad Pro 4\.0\. .*devices\/FS2011\/install\.md/,
    'FS-5000 too old': /starting with Rad Pro 3\.0\.2\. .*devices\/Bosean%20FS-5000\/install\.md/,
    'FS-5000 missing firmware': /Could not download/,
    'FS-600 too old': /starting with Rad Pro 4\.0\. .*devices\/Bosean%20FS-600%2C%20FS-1000\/install\.md/,
    'FNIRSI GC-03 too old': /starting with Rad Pro 4\.0\. .*devices\/FNIRSI%20GC-03\/install\.md/,
    'UT334A update': /can't update this device yet\. .*devices\/UNI-T%20UT334A\/install\.md/,
    'Unknown Rad Pro device': /Rad Pro is not compatible with this device/,
    'GMC-800V2 with the original firmware': /GMC-800V2 installation instructions/,
    'GMC-800V2 too old': /starting with Rad Pro 4\.0\. .*devices\/GQ%20GMC-800\/install\.md/,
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
