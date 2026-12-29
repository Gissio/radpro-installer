// Devices, languages and software

export const currentRadProVersion = '3.2';

const fs2011 = {
    folder: 'FS2011',
    firstSupportedVersion: '4.0',
    usesLoader: true,
    flashSize: 0x10000,
    flashPageSize: 0x400,
    selectTube: true,
    keys: {
        move: 'Press Up / Down',
        select: 'Press Menu/OK',
        back: 'Press Play/Pause',
        power: 'Hold Power',
        displayOff: 'Press Power',
        lock: 'Hold Play/Pause + Power',
        view: 'Press Up / Down',
        secondary: 'Press Play/Pause',
        reset: 'Hold Play/Pause',
        pulseSound: 'Hold Menu/OK',
        random: 'Press Menu/OK',
    },
};

const gc01 = {
    folder: 'FNIRSI GC-01',
    firstSupportedVersion: '4.0',
    usesLoader: true,
    usesUSB: true,
    firmwareOffset: 0x4000,
    flashPageSize: 0x400,
    keys: {
        move: 'Press Up / Down',
        select: 'Press Right',
        selectItem: 'Press OK',
        back: 'Press Left',
        power: 'Hold OK',
        displayOff: 'Press OK',
        lock: 'Hold Left + OK',
        view: 'Press Up / Down',
        secondary: 'Press Left',
        reset: 'Hold Left',
        pulseSound: 'Hold Right',
    },
};

const gmc800Keys = {
    move: 'Press Up / Down',
    select: 'Press Power',
    back: 'Press Back',
    power: 'Hold Power',
    lock: 'Hold Back + Power',
    view: 'Press Up',
    secondary: 'Press Down',
    displayOff: 'Press Back',
    reset: 'Hold Back',
    play: 'Hold Up',
    pulseSound: 'Hold Down',
    random: 'Press Power',
};

// Rad Pro 3
const gmc800Keys3 = {
    move: 'Press Up / Down',
    selectSettings: 'Press Power',
    back: 'Press Back',
    power: 'Hold Power',
    lock: 'Hold Back + Power',
    view: 'Press Up / Down',
    secondary: 'Press Back',
    resetMeasurement: 'Hold Back',
    play: 'Hold Up',
    pulseSound: 'Hold Down',
    random: 'Press Power',
};

// Devices without env can't be updated with the web installer. Disabled devices
// can't be updated yet: their loader has not been tested on a device.
//
// folder: folder of the installation instructions in docs/devices
// firstSupportedVersion: first version that can be updated (default: all)
// usesLoader: whether the device is updated with a loader (see loaders.js)
// usesUSB: whether the microcontroller is the USB device, whose port disappears
// when it restarts
// firmwareOffset: where the firmware starts, after the manufacturer's bootloader
// writesEmptyBlocks: whether erased flash memory does not read as 0xff
// keys: how to start each action of keyActions
// keys3: the same for Rad Pro 3, if it can be installed
export const installInfos = {
    'FS2011 (STM32F051C8)': { env: 'fs2011-stm32f051c8', ...fs2011 },
    'FS2011 (GD32F150C8)': { env: 'fs2011-gd32f150c8', ...fs2011 },
    'FS2011 (GD32F103C8)': { env: 'fs2011-gd32f103c8', ...fs2011 },
    'Bosean FS-600': {
        env: 'bosean-fs600',
        folder: 'Bosean FS-600, FS-1000',
        disabled: true,
        firstSupportedVersion: '4.0',
        usesLoader: true,
        flashSize: 0x20000,
        flashPageSize: 0x800,
        selectTube: true,
        keys: {
            move: 'Press Up / Down',
            select: 'Press Right',
            selectItem: 'Press OK',
            back: 'Press Back',
            power: 'Hold OK',
            lock: 'Hold Back + OK',
            view: 'Press Up / Down',
            secondary: 'Press Back',
            displayOff: 'Press OK',
            reset: 'Hold Back',
            pulseSound: 'Hold Right',
            random: 'Press Right',
        },
    },
    'Bosean FS-1000': {
        env: 'bosean-fs1000',
        folder: 'Bosean FS-600, FS-1000',
        disabled: true,
        firstSupportedVersion: '4.0',
        usesLoader: true,
        flashSize: 0x20000,
        flashPageSize: 0x800,
        selectTube: true,
        keys: {
            move: 'Press Mode / Set',
            select: 'Short Hold Set',
            back: 'Short Hold Mode',
            power: 'Long Hold Set',
            lock: 'Long Hold Mode + Set',
            view: 'Press Mode',
            secondary: 'Press Set',
            reset: 'Long Hold Mode',
            random: 'Short Hold Set',
        },
    },
    'Bosean FS-5000': {
        env: 'bosean-fs5000',
        folder: 'Bosean FS-5000',
        firstSupportedVersion: '3.0.2',
        productId: 0x435,
        uniqueIdAddress: 0x1fff7590,
        flashSize: 0x40000,
        flashPageSize: 0x800,
        extendedErase: true,
        selectTube: true,
        keys: {
            move: 'Press Up / Down',
            select: 'Short Hold Down',
            selectItem: 'Press OK',
            back: 'Short Hold Up',
            power: 'Long Hold OK',
            displayOff: 'Press OK',
            lock: 'Long Hold Up + OK',
            view: 'Press Up',
            secondary: 'Press Down',
            reset: 'Long Hold Up',
            pulseSound: 'Long Hold Up + Down',
            random: 'Press OK or Short Hold Down',
        },
        keys3: {
            move: 'Press Up / Down',
            selectSettings: 'Short Hold Down',
            selectItem: 'Press OK',
            back: 'Short Hold Up',
            power: 'Long Hold OK',
            lock: 'Long Hold Up + OK',
            view: 'Press Up / Down',
            secondary: 'Press OK',
            resetMeasurement: 'Long Hold Up',
            pulseSound: 'Long Hold Up + Down',
            random: 'Short Hold Down',
        },
    },
    'FNIRSI GC-01 (CH32F103C8)': { env: 'fnirsi-gc01_ch32f103r8', flashSize: 0x10000, ...gc01 },
    'FNIRSI GC-01 (APM32F103CB)': { env: 'fnirsi-gc01_apm32f103rb', flashSize: 0x20000, ...gc01, keys: { ...gc01.keys, random: 'Press Right' } },
    'FNIRSI GC-03': {
        env: 'fnirsi-gc03',
        folder: 'FNIRSI GC-03',
        disabled: true,
        firstSupportedVersion: '4.0',
        usesLoader: true,
        usesUSB: true,
        firmwareOffset: 0x6000,
        // Without the last page, which stores the manufacturer's tube settings
        flashSize: 0x3f000,
        flashPageSize: 0x1000,
        writesEmptyBlocks: true,
        keys: {
            move: 'Rotate the knob',
            select: 'Press OK',
            back: 'Press Back',
            power: 'Hold Power',
            displayOff: 'Press Power',
            lock: 'Hold Back + Power',
            view: 'Rotate the knob',
            secondary: 'Press Back',
            reset: 'Hold Back',
            pulseSound: 'Hold OK',
            random: 'Press OK',
        },
    },
    'GQ GMC-800': {
        env: 'gq-gmc800',
        productId: 0x414,
        uniqueIdAddress: 0x1ffff7e8,
        flashSize: 0x40000,
        flashPageSize: 0x800,
        extendedErase: false,
        keys: gmc800Keys,
        keys3: gmc800Keys3,
    },
    'GQ GMC-800V2': {
        env: 'gq-gmc800v2',
        folder: 'GQ GMC-800',
        disabled: true,
        firstSupportedVersion: '4.0',
        usesLoader: true,
        usesUSB: true,
        firmwareOffset: 0x5000,
        flashSize: 0x40000,
        flashPageSize: 0x800,
        keys: gmc800Keys,
    },
    'UNI-T UT334A': { folder: 'UNI-T UT334A' },
};

export const keyActions = {
    'Navigation': {
        move: 'Navigate menus',
        select: 'Select / open the app list',
        selectSettings: 'Select / open settings',
        selectItem: 'Select (in menus)',
        back: 'Go back',
    },
    'System': {
        power: 'Power on/off',
        lock: 'Toggle lock mode',
    },
    'Measurement screen': {
        view: 'Change view',
        secondary: 'Switch secondary display',
        displayOff: 'Turn off display',
        reset: 'Reset measurement / dismiss alerts (in any app)',
        resetMeasurement: 'Reset measurement / dismiss alerts',
        play: 'Read the measurement aloud',
        pulseSound: 'Toggle pulse sound',
    },
    'Random generator': {
        random: 'Restart random generator',
    },
};

export const languageNameFromCode = {
    'bg': 'Bulgarian',
    'cs': 'Czech',
    'da': 'Danish',
    'de': 'German',
    'el': 'Greek',
    'en': 'English',
    'es': 'Spanish',
    'et': 'Estonian',
    'fi': 'Finnish',
    'fr': 'French',
    'hr': 'Croatian',
    'hu': 'Hungarian',
    'id': 'Indonesian',
    'it': 'Italian',
    'ja': 'Japanese',
    'ko': 'Korean',
    'lt': 'Lithuanian',
    'lv': 'Latvian',
    'nl': 'Dutch',
    'no': 'Norwegian',
    'pl': 'Polish',
    'pt': 'Portuguese',
    'ro': 'Romanian',
    'ru': 'Russian',
    'sk': 'Slovakian',
    'sl': 'Slovenian',
    'sv': 'Swedish',
    'tr': 'Turkish',
    'uk': 'Ukrainian',
    'vi': 'Vietnamese',
    'zh_CN': 'Chinese (simplified)',
};

export const Software = {
    SystemBootloader: 'System bootloader',
    Loader: 'Loader',
    RadPro: 'Rad Pro',
    GQ: 'GQ',
};

// Returns whether the firmware of a device is published in the current version
export function isPublished({ env, firstSupportedVersion = '' }) {
    return Boolean(env) && (currentRadProVersion >= firstSupportedVersion);
}

export function getPublishedEnvs() {
    return Object.values(installInfos)
        .filter(isPublished)
        .map(({ env }) => env);
}

export function getDefaultLanguageCode() {
    const languageCode = (navigator.language ?? '').slice(0, 2).toLowerCase();

    if (languageCode === 'zh') {
        return 'zh_CN';
    }

    return (languageCode in languageNameFromCode) ? languageCode : 'en';
}

// Rad Pro is installed on the GMC-800V2 through its USB drive bootloader. The
// original firmware has revision Re2.00 or higher.
export function isOriginalGMC800V2({ hardware, software, version }) {
    return (software === Software.GQ) && hardware.startsWith('GQ GMC-800') &&
        (parseFloat(version.slice(2)) >= 2);
}
