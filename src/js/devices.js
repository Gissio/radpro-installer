// Devices, languages and software

export const currentRadProVersion = '3.2';

// Devices without env can't be updated with the web installer. Disabled devices
// can't be updated yet: their system bootloader can't use the serial port.
//
// keys: how to start each action of keyActions
export const installInfos = {
    'FS2011 (STM32F051C8)': {},
    'FS2011 (GD32F150C8)': {},
    'FS2011 (GD32F103C8)': {},
    'Bosean FS-600': {
        env: 'bosean-fs600',
        disabled: true,
        productId: 0x460,
        uniqueIdAddress: 0x1fff7590,
        flashSize: 0x20000,
        flashPageSize: 0x800,
        extendedErase: true,
        selectTube: true,
        keys: {
            move: 'Press Up / Down',
            select: 'Press Right',
            back: 'Press Back',
            power: 'Hold OK',
            lock: 'Hold Back + OK',
            secondary: 'Press Back',
            reset: 'Hold Back',
            play: 'Hold Right',
            pulseSound: 'Press OK',
            random: 'Press Right',
        },
    },
    'Bosean FS-1000': {
        env: 'bosean-fs1000',
        disabled: true,
        productId: 0x460,
        uniqueIdAddress: 0x1fff7590,
        flashSize: 0x20000,
        flashPageSize: 0x800,
        extendedErase: true,
        selectTube: true,
        keys: {
            move: 'Press Mode / Set',
            select: 'Short Hold Set',
            back: 'Short Hold Mode',
            power: 'Long Hold Set',
            lock: 'Long Hold Mode + Set',
            secondary: 'Press Mode',
            reset: 'Long Hold Mode',
            random: 'Short Hold Set',
        },
    },
    'Bosean FS-5000': {
        env: 'bosean-fs5000',
        productId: 0x435,
        uniqueIdAddress: 0x1fff7590,
        flashSize: 0x40000,
        flashPageSize: 0x800,
        extendedErase: true,
        selectTube: true,
        keys: {
            move: 'Press Up / Down',
            select: 'Short Hold Down',
            back: 'Short Hold Up',
            power: 'Long Hold OK',
            lock: 'Long Hold Up + OK',
            secondary: 'Short Hold Up',
            reset: 'Long Hold Up',
            pulseSound: 'Long Hold Up + Down',
            random: 'Short Hold Down',
        },
    },
    'FNIRSI GC-01 (CH32F103C8)': {},
    'FNIRSI GC-01 (APM32F103CB)': {},
    'FNIRSI GC-03': {},
    'GQ GMC-800': {
        env: 'gq-gmc800',
        productId: 0x414,
        uniqueIdAddress: 0x1ffff7e8,
        flashSize: 0x40000,
        flashPageSize: 0x800,
        extendedErase: false,
        keys: {
            move: 'Press Up / Down',
            select: 'Press Power',
            back: 'Press Back',
            power: 'Hold Power',
            lock: 'Hold Back + Power',
            secondary: 'Press Back',
            reset: 'Hold Back',
            play: 'Hold Up',
            pulseSound: 'Hold Down',
            random: 'Press Power',
        },
    },
    'GQ GMC-800V2': {},
    'UNI-T UT334A': {},
};

export const keyActions = {
    'Navigation': {
        move: 'Change measurement mode / navigate menus',
        select: 'Select / open settings',
        back: 'Go back',
    },
    'System': {
        power: 'Power on/off',
        lock: 'Toggle lock mode',
    },
    'Measurement View': {
        secondary: 'Switch secondary display',
        reset: 'Reset measurement / dismiss alerts',
        play: 'Voice play current measurement',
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
    RadPro: 'Rad Pro',
    GQ: 'GQ',
};

export function getDefaultLanguageCode() {
    const languageCode = (navigator.language ?? '').slice(0, 2).toLowerCase();

    if (languageCode === 'zh') {
        return 'zh_CN';
    }

    return (languageCode in languageNameFromCode) ? languageCode : 'en';
}

// The GMC-800V2 cannot be flashed through the serial port: it is installed
// through its USB drive bootloader. Detect it from the Rad Pro device ID,
// or from the stock firmware revision (Re2.00 or higher).
export function isGQGMC800V2({ hardware, software, version }) {
    return (hardware === 'GQ GMC-800V2') ||
        ((software === Software.GQ) && hardware.startsWith('GQ GMC-800') &&
            (parseFloat(version.slice(2)) >= 2));
}
