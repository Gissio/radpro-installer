// Errors

export class TimeoutError extends Error {
    name = 'TimeoutError';
}

export class InvalidResponseError extends Error {
    name = 'InvalidResponseError';
}

export class FirmwareError extends Error {
    name = 'FirmwareError';
}

// Helpers

export function sleep(timeMs) {
    return new Promise(resolve => setTimeout(resolve, timeMs));
}

export function getHexString(data) {
    return Array.from(data, value => value.toString(16).padStart(2, '0')).join(' ');
}

export function log(message) {
    console.log(`${(performance.now() / 1000).toFixed(4)}: ${message}`);
}
