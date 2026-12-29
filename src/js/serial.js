// Serial port

import { TimeoutError, getHexString, log, sleep } from './utils.js';

const filters = [
    { usbVendorId: 0x483 },  // CDC
    { usbVendorId: 0x1a86 }, // WCH
    { usbVendorId: 0x10c4 }, // CP210x
];

let port = null;
let receivedData = [];

export async function requestPort() {
    port = await navigator.serial.requestPort({ filters });
}

// Waits until the port of the device comes back, after it restarts its USB. Must
// be called before the restart.
export function waitForPort(timeoutMs) {
    const { usbVendorId, usbProductId } = port.getInfo();

    return new Promise((resolve, reject) => {
        const onConnect = async ({ target }) => {
            const info = target.getInfo();
            if (info.usbVendorId !== usbVendorId || info.usbProductId !== usbProductId) {
                return;
            }

            end();

            // The previous port is lost
            await port.close().catch(() => { });
            port = target;

            resolve();
        };
        const end = () => {
            clearTimeout(timer);
            navigator.serial.removeEventListener('connect', onConnect);
        };
        const timer = setTimeout(() => {
            end();
            reject(new TimeoutError('The device did not reconnect.'));
        }, timeoutMs);

        navigator.serial.addEventListener('connect', onConnect);
    });
}

export async function openPort(baudRate, parity) {
    if (port.readable || port.writable) {
        await port.close();

        await sleep(10); // Fix CP210x issues
    }

    // What was received at another speed
    receivedData = [];

    await port.open({ baudRate, dataBits: 8, parity, stopBits: 1 });
}

export async function closePort() {
    if (port.readable || port.writable) {
        await port.close();
    }
}

export async function setPortSignals(signals) {
    await port.setSignals(signals);
}

export async function sendData(data) {
    log('sendData: ' + getHexString(data));

    const writer = port.writable.getWriter();
    try {
        await writer.write(Uint8Array.from(data));
    } finally {
        writer.releaseLock();
    }
}

export async function receiveData(count, timeoutMs) {
    const reader = port.readable.getReader();

    const receive = async () => {
        while (receivedData.length < count) {
            const { value, done } = await reader.read();
            if (done) {
                throw new DOMException('The connection closed unexpectedly.', 'NetworkError');
            }

            log('receiveData: ' + getHexString(value));

            receivedData.push(...value);
        }
    };
    const timeout = new Promise((_, reject) =>
        setTimeout(() => reject(new TimeoutError('Timeout while waiting for response.')), timeoutMs));

    try {
        await Promise.race([receive(), timeout]);
    } finally {
        reader.releaseLock();
    }

    return receivedData.splice(0, count);
}

// Receives until the timeout
export async function receiveAvailableData(timeoutMs) {
    try {
        await receiveData(Infinity, timeoutMs);
    } catch (error) {
        if (!(error instanceof TimeoutError)) {
            throw error;
        }
    }

    return receivedData.splice(0);
}

export async function sendText(text) {
    await sendData(new TextEncoder().encode(text));
}

export async function receiveLine(timeoutMs) {
    const endTime = performance.now() + timeoutMs;

    let line = '';
    while (!line.endsWith('\r\n')) {
        line += String.fromCharCode(...await receiveData(1, endTime - performance.now()));
    }

    return line.slice(0, -2);
}
