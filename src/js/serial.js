import { Uint8ArrayCat, TimeoutError, getHexString, log, sleep } from './utils.js';

// Serial port

let port = null;
let receivedData = new Uint8Array();

export async function requestPort() {
    const filters = [
        { usbVendorId: 0x483 },  // Filter CDC USART interfaces
        { usbVendorId: 0x1a86 }, // Filter WCH USART interfaces
        { usbVendorId: 0x10c4 }, // Filter CP210x USART interfaces
    ];

    port = await navigator.serial.requestPort({ filters });
}

function isPortOpen() {
    return (port.readable !== null) || (port.writable !== null);
}

export async function openPort(baudRate, dataBits, parity, stopBits) {
    if (isPortOpen()) {
        await closePort();

        await sleep(10); // Fix CP210x issues
    }

    await port.open({
        baudRate,
        dataBits,
        parity,
        stopBits
    });
}

export async function closePort() {
    if (!isPortOpen()) {
        return;
    }

    await port.close();
}

export async function setPortSignals(signals) {
    await port.setSignals(signals);
}

export async function sendData(data) {
    log('sendData: ' + getHexString(data));

    let writer = port.writable.getWriter();
    await writer.write(data);
    writer.releaseLock();
}

export async function receiveData(numBytes, timeoutMs) {
    let reader = port.readable.getReader();

    try {
        await Promise.race([
            (async () => {
                while (receivedData.length < numBytes) {
                    const { value, done } = await reader.read();

                    if (done) {
                        throw new DOMException('The connection closed unexpectedly.', 'NetworkError');
                    }

                    log('receiveData: read: ' + getHexString(value));

                    receivedData = Uint8ArrayCat(receivedData, value);
                }
            })(),
            new Promise((resolve, reject) =>
                setTimeout(() => reject(new TimeoutError('Timeout while waiting for response.')), timeoutMs))
        ]);
    } finally {
        reader.releaseLock();
    }

    let data = receivedData.slice(0, numBytes);
    receivedData = receivedData.slice(numBytes);

    log('receiveData: ' + getHexString(data));

    return data;
}

export async function receiveAvailableData(timeoutMs) {
    try {
        await receiveData(Number.MAX_SAFE_INTEGER, timeoutMs);
    } catch (error) {
        if (!(error instanceof TimeoutError)) {
            throw error;
        }

        let data = receivedData;
        receivedData = new Uint8Array();

        log('receiveAvailableData: ' + getHexString(data));

        return data;
    }
}

export async function sendText(s) {
    await sendData(new TextEncoder().encode(s));
}

export async function sendLine(s) {
    await sendText(s + '\r\n');
}

export async function receiveLine(timeoutMs) {
    let lineData = new Uint8Array();
    let crlf = [0xd, 0xa];

    let currTime = performance.now();
    const endTime = currTime + timeoutMs;

    while (true) {
        const value = await receiveData(1, endTime - currTime);
        lineData = Uint8ArrayCat(lineData, value);

        for (let i = 0; i < lineData.length - 1; i++) {
            if (lineData[i] === crlf[0] && lineData[i + 1] === crlf[1]) {
                return new TextDecoder().decode(lineData.slice(0, i));
            }
        }

        currTime = performance.now();
    }
}
