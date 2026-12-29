// Loaders: programs that update the firmware from RAM, on devices whose system
// bootloader can't use the serial port. They are built from stm32_loader.c of
// Rad Pro, and speak the protocol of the system bootloader.

import fs2011_stm32f051c8 from '../loaders/loader-fs2011-stm32f051c8.bin';
import fs2011_gd32f150c8 from '../loaders/loader-fs2011-gd32f150c8.bin';
import fs2011_gd32f103c8 from '../loaders/loader-fs2011-gd32f103c8.bin';
import bosean_fs600 from '../loaders/loader-bosean-fs600.bin';
import bosean_fs1000 from '../loaders/loader-bosean-fs1000.bin';

import { setCurrentOp } from './analytics.js';
import { getId, syncBootloader } from './bootloader.js';
import { Software, getDefaultLanguageCode, installInfos } from './devices.js';
import { startRadProBootloader } from './radpro.js';
import { openPort, receiveData, sendData } from './serial.js';
import { InvalidResponseError, TimeoutError, sleep } from './utils.js';

const loaders = {
    'FS2011 (STM32F051C8)': fs2011_stm32f051c8,
    'FS2011 (GD32F150C8)': fs2011_gd32f150c8,
    'FS2011 (GD32F103C8)': fs2011_gd32f103c8,
    'Bosean FS-600': bosean_fs600,
    'Bosean FS-1000': bosean_fs1000,
};

const readyTimeout = 3000;
// Time after which a loader gives up on an incomplete command
const giveUpTime = 1500;

function getBytes(value) {
    return [24, 16, 8, 0].map(shift => (value >>> shift) & 0xff);
}

function getChecksum(data) {
    return data.reduceRight((checksum, value) =>
        (((checksum >>> 1) | (checksum << 31)) + value) >>> 0, 0);
}

// Returns the name of the device
async function connectLoader() {
    await openPort(115200, 'even');
    await syncBootloader();

    return String.fromCharCode(...await getId());
}

// Detects a loader left running by an interrupted installation
export async function detectLoaderDevice() {
    setCurrentOp('detectLoaderDevice');

    await sleep(giveUpTime);

    let hardware;
    try {
        hardware = await connectLoader();
    } catch (error) {
        if (!(error instanceof InvalidResponseError) &&
            !(error instanceof TimeoutError)) {
            throw error;
        }

        return null;
    }

    if (!(hardware in installInfos)) {
        return null;
    }

    return {
        hardware,
        software: Software.Loader,
        version: 'recovery mode',
        languageCode: getDefaultLanguageCode(),
        id: 'unknown',
        readoutProtected: false,
    };
}

// Sends the loader of a device running Rad Pro, and starts it (see comm.md)
export async function startLoader(hardware) {
    const loader = loaders[hardware];

    await startRadProBootloader();

    setCurrentOp('startLoader');

    while ((await receiveData(1, readyTimeout))[0] !== 0x79);

    await sendData([...getBytes(loader.length), ...getBytes(getChecksum(loader)), ...loader]);

    // Let the serial adapter send its buffer before changing the parity
    await sleep(200);

    if (await connectLoader() !== hardware) {
        throw new InvalidResponseError('Wrong loader.');
    }
}
