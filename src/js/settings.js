// Conversion of the settings, dose and tube life of older Rad Pro versions
//
// A reader for each format returns a state, which does not depend on the format:
//
// {
//     tube: { time, pulseCount },
//     dose: { time, pulseCount },
//     settings: { name: value, ... }
// }
//
// A writer stores a state in the current format. Values whose numbers have
// changed between versions are stored by name. Settings that a version does not
// have are left out, and get their default value.
//
// To add a format: add its reader to readers, and update the writer.

const pageIdSize = 8;
const doseSize = 8;
const stateSize = 32;

const averagingModes = ['adaptiveFast', 'adaptivePrecision', '60s', '30s', '10s'];
const tubeTypes = ['J305', 'M4011', 'J321', 'HH614', 'SBM20', 'SI3BG', 'LND7317'];

// Fields: size in bits, and number of values or names of the values. Fields that
// start with _ are not used.

// Rad Pro 3.0
const fields30 = {
    _empty: [1],
    pulseSound: [1],
    pulseVibration: [1],
    pulseLED: [1],
    pulseDisplayFlash: [1],
    pulseThreshold: [4],
    doseUnits: [2, ['sievert', 'rem', 'cpm', 'cps']],
    secondaryDoseUnits: [2, ['sievert', 'rem', 'cpm', 'cps']],
    averaging: [5, 20],
    instantaneousAveraging: [3, averagingModes],
    rateWarning: [4],
    doseWarning: [4],
    rateAlarm: [4],
    doseAlarm: [4],
    alertSound: [1],
    alertVoice: [1],
    alertVibration: [1],
    alertPulseLED: [1],
    alertDisplayFlash: [1],
    // Tubes and values in a single list
    tubeSensitivity: [8],
    tubeDeadTimeCompensation: [7, 121],
    tubeHVProfile: [2],
    tubeHVFrequency: [3, 6],
    tubeHVDutyCycle: [9, 360],
    loggingMode: [3, 6],
    displayContrast: [3],
    displayTheme: [2, 3],
    displayBrightness: [2],
    displaySleep: [3, 7],
    soundPulseStyle: [2, 3],
    soundAlertStyle: [1],
    soundAlertVolume: [2],
    soundVoiceVolume: [2],
    rtcTimeZone: [5, 27],
    rtcTimeFormat: [1],
    powerBatteryType: [1],
    _dataMode: [1],
    gameStrength: [3],
};

// Rad Pro 3.1 and 3.2
const fields31 = {
    _empty: [1],
    pulseSound: [1],
    pulseVibration: [1],
    pulseLED: [1],
    pulseDisplayFlash: [1],
    pulseThreshold: [4],
    source: [4, 14],
    doseUnits: [2, ['sievert', 'rem', 'cpm', 'cps']],
    secondaryDoseUnits: [2, ['sievert', 'rem', 'cpm', 'cps']],
    instantaneousAveraging: [3, averagingModes],
    averaging: [5, 20],
    magneticFieldUnits: [1],
    rateWarning: [4],
    doseWarning: [4],
    rateAlarm: [4],
    doseAlarm: [4],
    electricFieldAlarm: [3],
    magneticFieldAlarm: [3],
    alertSound: [1],
    alertVoice: [1],
    alertVibration: [1],
    alertPulseLED: [1],
    alertDisplayFlash: [1],
    tubeType: [4, tubeTypes],
    tubeSensitivity: [8, 242],
    tubeDeadTimeCompensation: [7, 122],
    tubeHVProfile: [2],
    tubeHVFrequency: [3, 6],
    tubeHVDutyCycle: [9, 360],
    loggingMode: [3, 6],
    displayContrast: [3],
    displayTheme: [2, 3],
    displayBrightness: [2],
    displaySleep: [3, 7],
    soundPulseStyle: [2, 3],
    soundPulseVolume: [2],
    soundAlertStyle: [1],
    soundAlertVolume: [2],
    soundVoiceVolume: [2],
    rtcTimeZone: [5, 27],
    rtcTimeFormat: [1],
    powerBatteryType: [1],
    powerUSBAutoPowerOn: [1],
    _dataMode: [1],
    gameStrength: [3],
};

// Rad Pro 4.0
const fields40 = {
    _empty: [1],
    pulseSound: [1],
    pulseVibration: [1],
    pulseLED: [1],
    pulseDisplayFlash: [1],
    pulseThreshold: [4],
    source: [4, 14],
    doseUnits: [3, ['sievert', 'rem', 'roentgen', 'cpm', 'cps', 'background']],
    secondaryDoseUnits: [3, ['sievert', 'rem', 'roentgen', 'cpm', 'cps', 'background']],
    instantaneousAveraging: [3, averagingModes.slice(0, 3)],
    averaging: [5, 20],
    magneticFieldUnits: [1],
    rateWarning: [4],
    doseWarning: [4],
    rateAlarm: [4],
    doseAlarm: [4],
    electricFieldAlarm: [3],
    magneticFieldAlarm: [3],
    alertSound: [1],
    alertVoice: [1],
    alertVibration: [1],
    alertPulseLED: [1],
    alertDisplayFlash: [1],
    tubeType: [4, tubeTypes],
    _reserved: [5],
    tubeSensitivity: [8, 242],
    tubeDeadTimeCompensation: [7, 122],
    tubeHVProfile: [2],
    tubeHVFrequency: [3, 6],
    tubeHVDutyCycle: [9, 360],
    loggingMode: [3, 6],
    displayContrast: [3],
    displayTheme: [2, 3],
    displayBrightness: [2],
    displaySleep: [3, 7],
    soundPulseStyle: [2, 3],
    soundPulseVolume: [2],
    soundAlertStyle: [1],
    soundAlertVolume: [2],
    soundVoiceVolume: [2],
    rtcTimeZone: [5, 27],
    rtcTimeFormat: [1],
    powerBatteryType: [1],
    powerUSBAutoPowerOn: [1],
    _unused: [1],
    gameStrength: [3],
};

// Default values of Rad Pro 4.0 for settings that are missing or not valid, when
// they are not the first value
const defaults40 = {
    secondaryDoseUnits: 'cpm',
    tubeType: 'M4011',
    loggingMode: 2,
    displaySleep: 1,
    rtcTimeZone: 12,
};

// Calls callback(name, values, word, shift, mask) for each field. As the
// compiler does, a field that does not fit in a 32-bit word starts at the next.
function forEachField(fields, callback) {
    let position = 0;
    for (const [name, [size, values]] of Object.entries(fields)) {
        if (position % 32 + size > 32) {
            position = Math.ceil(position / 32) * 32;
        }

        callback(name, values ?? (1 << size), position >> 5, position % 32, (1 << size) - 1);

        position += size;
    }
}

const getView = data => new DataView(data.buffer, data.byteOffset, data.byteLength);

// Values that are not valid are undefined
function readState(data, fields) {
    const view = getView(data);
    const readDose = offset => ({ time: view.getUint32(offset, true), pulseCount: view.getUint32(offset + 4, true) });

    const settings = {};
    forEachField(fields, (name, values, word, shift, mask) => {
        const value = (view.getUint32(2 * doseSize + 4 * word, true) >>> shift) & mask;
        settings[name] = Array.isArray(values) ? values[value] : (value < values) ? value : undefined;
    });

    return { tube: readDose(0), dose: readDose(doseSize), settings };
}

const getSlots = page => Array.from({ length: Math.floor((page.length - pageIdSize) / stateSize) },
    (_, i) => page.subarray(i * stateSize, (i + 1) * stateSize));

// As the firmware, uses the last state whose values are all valid
const getReader = fields => page => getSlots(page)
    .map(slot => readState(slot, fields))
    .findLast(({ settings }) => settings._empty === 0 && !Object.values(settings).includes(undefined)) ?? null;

function readPage30(page) {
    // The page is in use, and states are stored until the first empty slot
    const slots = getSlots(page);
    const end = slots.findIndex(slot => slot.every(value => value === 0xff));
    const slot = slots.at((end < 0) ? -1 : end - 1);
    if (page[page.length - pageIdSize] !== 0xff || end === 0) {
        return null;
    }

    const state = readState(slot, fields30);
    const { settings } = state;
    if (settings._empty !== 0) {
        return null;
    }

    // The J613 and J614 are now the HH614. Values start after the six tubes.
    const tubes = ['J305', 'J321', 'HH614', 'HH614', 'M4011', 'SBM20'];
    const { tubeSensitivity } = settings;
    settings.tubeType = tubes[tubeSensitivity];
    settings.tubeSensitivity = Math.max(tubeSensitivity - tubes.length + 1, 0);

    return state;
}

// Formats by page ID
const readers = {
    RadPro31: getReader(fields31),
    RadPro32: getReader(fields40),
};

export const currentFormat = 'RadPro32';

// Returns the format of a page, which Rad Pro 3.0 does not store
export function getFormat(page) {
    const id = new TextDecoder('latin1').decode(page.subarray(-pageIdSize));

    return (id in readers) ? id : null;
}

// Returns the state of a page, or null if there is none
export function readSettings(page) {
    return readers[getFormat(page)]?.(page) ?? null;
}

export const readSettings30 = readPage30;

// Returns a page in the current format
export function writeSettings({ tube, dose, settings }, pageSize) {
    const page = new Uint8Array(pageSize).fill(0xff);
    page.fill(0, 0, stateSize);
    page.set(new TextEncoder().encode(currentFormat), pageSize - pageIdSize);

    const view = getView(page);
    [tube.time, tube.pulseCount, dose.time, dose.pulseCount]
        .forEach((value, i) => view.setUint32(4 * i, value, true));

    forEachField(fields40, (name, values, word, shift) => {
        if (name.startsWith('_')) {
            return;
        }

        const getNumber = value => Array.isArray(values) ? values.indexOf(value) : (value < values) ? value : -1;
        const number = [settings[name], defaults40[name]].map(getNumber).find(value => value >= 0) ?? 0;

        const offset = 2 * doseSize + 4 * word;
        view.setUint32(offset, (view.getUint32(offset, true) | (number << shift)) >>> 0, true);
    });

    return page;
}
