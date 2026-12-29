// Errors

export class TimeoutError extends Error {
    constructor(message = '') {
        super(message);
        this.name = 'TimeoutError';
        if (Error.captureStackTrace) {
            Error.captureStackTrace(this, TimeoutError);
        }
    }
}

export class NACKError extends Error {
    constructor(message = '') {
        super(message);
        this.name = 'NACKError';
        if (Error.captureStackTrace) {
            Error.captureStackTrace(this, NACKError);
        }
    }
}

export class InvalidResponseError extends Error {
    constructor(message = '') {
        super(message);
        this.name = 'InvalidResponseError';
        if (Error.captureStackTrace) {
            Error.captureStackTrace(this, InvalidResponseError);
        }
    }
}

// Helpers

export async function sleep(timeMs) {
    return new Promise(resolve => setTimeout(resolve, timeMs));
}

export function getHexString(uint8Array) {
    return Array.from(uint8Array)
        .map(byte => byte.toString(16).padStart(2, '0'))
        .join(' ');
}

export function Uint8ArrayCat(array1, array2) {
    const concatenated = new Uint8Array(array1.length + array2.length);
    concatenated.set(array1);
    concatenated.set(array2, array1.length);
    return concatenated;
}

export function log(message) {
    console.log(`${(performance.now() / 1000).toFixed(4)}: ${message}`);
}
