// Rad Pro devices

import { setCurrentOp } from './analytics.js';
import { Software, getDefaultLanguageCode } from './devices.js';
import { receiveLine, sendText } from './serial.js';
import { InvalidResponseError, TimeoutError, sleep } from './utils.js';

const requestTimeout = 200;

async function request(command) {
    setCurrentOp(`Rad Pro request: ${command}`);

    await sendText(command + '\r\n');

    return await receiveLine(requestTimeout);
}

async function requestOK(command) {
    const response = await request(command);
    if (!response.startsWith('OK')) {
        throw new InvalidResponseError(`${command} failed.`);
    }

    return response.slice(3);
}

export async function detectRadProDevice() {
    let response;
    try {
        if (await request('') !== 'ERROR') {
            return null;
        }

        response = await request('GET deviceId');
    } catch (error) {
        if (!(error instanceof TimeoutError)) {
            throw error;
        }

        return null;
    }

    const match = response.match(/^OK ([^;]*);(Rad Pro [^;/]*)(?:\/([^;/]*))?;([^;]*)$/);
    if (match === null) {
        return null;
    }

    const [, hardware, version, languageCode = getDefaultLanguageCode(), id] = match;

    return {
        hardware,
        software: Software.RadPro,
        version,
        languageCode,
        id: id.replace(/(.{2})/g, '$1 ').trim(),
        readoutProtected: false,
    };
}

export async function startRadProBootloader() {
    await requestOK('START bootloader');
}

export async function syncRadProDateAndTime() {
    const date = new Date();

    if (await requestOK('GET devicePower') === '0') {
        await requestOK('SET devicePower 1');
    }

    await sleep(2000);

    await requestOK(`SET deviceTimeZone ${Math.floor(-date.getTimezoneOffset() / 60)}`);
    await requestOK(`SET deviceTime ${Math.floor(date.getTime() / 1000)}`);
}
