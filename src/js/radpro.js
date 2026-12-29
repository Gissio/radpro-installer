import { setCurrentOp } from './analytics.js';
import { Software, getDefaultLanguageCode } from './devices.js';
import { receiveLine, sendLine } from './serial.js';
import { InvalidResponseError, TimeoutError, sleep } from './utils.js';

// Rad Pro devices

const radProCommandTimeout = 200;
export const radProStartBootloaderTime = 400;
export const radProBootTime = 1000;

export async function detectRadProDevice() {
    setCurrentOp('detectRadProDevice (sync)');

    try {
        await sendLine('');
        const response = await receiveLine(radProCommandTimeout);

        if (response !== 'ERROR') {
            return null;
        }
    } catch (error) {
        if (!(error instanceof TimeoutError)) {
            throw error;
        }

        return null;
    }

    setCurrentOp('detectRadProDevice (GET deviceId)');

    await sendLine('GET deviceId');
    const response = await receiveLine(radProCommandTimeout);

    if (!response.startsWith('OK ')) {
        return null;
    }

    const deviceId = response.slice(3);
    const deviceIdTokens = deviceId.split(';');
    if (deviceIdTokens.length !== 3) {
        return null;
    }

    const softwareTokens = deviceIdTokens[1].split('/');
    if (!softwareTokens[0].startsWith('Rad Pro ')) {
        return null;
    }

    const hardware = deviceIdTokens[0];
    const version = softwareTokens[0].slice(8);
    const languageCode = (softwareTokens.length > 1) ? softwareTokens[1] : getDefaultLanguageCode();
    const id = deviceIdTokens[2].replace(/(.{2})/g, '$1 ').trim();

    return {
        'hardware': hardware,
        'software': Software.RadPro,
        'version': 'Rad Pro ' + version,
        'languageCode': languageCode,
        'id': id,
        'readoutProtected': false,
    };
}

export async function startRadProDeviceBootloader() {
    setCurrentOp('startRadProDeviceBootloader');

    await sendLine('START bootloader');
    const response = await receiveLine(radProCommandTimeout);

    if (response !== 'OK') {
        throw new InvalidResponseError('Failed to start bootloader.');
    }
}

export async function syncRadProDateAndTime() {
    const date = new Date();
    const deviceTime = Math.floor(date.getTime() / 1000);
    const deviceTimeZone = Math.floor(-date.getTimezoneOffset() / 60);

    // Enable power
    setCurrentOp('syncRadProDateAndTime (GET devicePower)');
    await sendLine('GET devicePower');
    const response = await receiveLine(radProCommandTimeout);

    if (!response.startsWith('OK'))
        throw new Error('Could not get device power state.');

    if (response === 'OK 0') {
        setCurrentOp('syncRadProDateAndTime (SET devicePower 1)');
        await sendLine(`SET devicePower 1`);
        const response = await receiveLine(radProCommandTimeout);
        if (!response.startsWith('OK'))
            throw new Error(`Could not enable device power.`);
    }

    await sleep(2000);

    // Set time zone
    setCurrentOp('syncRadProDateAndTime (SET deviceTimeZone)');
    await sendLine(`SET deviceTimeZone ${deviceTimeZone}`);
    if (await receiveLine(radProCommandTimeout) !== 'OK')
        throw new Error(`Could not set time zone.`);

    // Set time
    setCurrentOp('syncRadProDateAndTime (SET deviceTime)');
    await sendLine(`SET deviceTime ${deviceTime}`);
    if (await receiveLine(radProCommandTimeout) !== 'OK')
        throw new Error(`Could not set time.`);
}
