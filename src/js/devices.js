// Devices, languages and software

export const currentRadProVersion = '3.2';

export const installInfos = {
    'FS2011 (STM32F051C8)': {
    },
    'FS2011 (GD32F150C8)': {
    },
    'FS2011 (GD32F103C8)': {
    },
    'Bosean FS-600': {
        productId: 0x460,
        bootloaderAddress: 0x1fff0000,
        uniqueIdAddress: 0x1fff7590,
        flashSize: 0x20000,
        flashPageSize: 0x800,
        extendedErase: true,
        env: 'bosean-fs600',
        instructions: `<p>Here are the essential controls</p>

<b>Navigation</b>
<ul>
<li><b>Press Up / Down:</b> Change measurement mode / navigate menus</li>
<li><b>Press Right:</b> Select / open settings</li>
<li><b>Press Back:</b> Go back</li>
</ul>
<b>System</b>
<ul>
<li><b>Hold OK:</b> Power on/off</li>
<li><b>Hold Back + OK:</b> Toggle lock mode</li>
</ul>
<b>Measurement View</b>
<ul>
<li><b>Press Back:</b> Switch secondary display</li>
<li><b>Hold Back:</b> Reset measurement / dismiss alerts</li>
<li><b>Hold Right:</b> Voice play current measurement</li>
<li><b>Press OK:</b> Toggle pulse sound</li>
</ul>
<b>Random generator</b>
<ul>
<li><b>Press Right:</b> Restart random generator</li>
</ul>

<p>After installation:</p>

<ul>
<li>Open <b>Settings &gt; Geiger tube &gt; Tube type</b>.</li>
<li>Select the option matching your Geiger-Müller tube.</li>
</ul>`,
    },
    'Bosean FS-1000': {
        productId: 0x460,
        bootloaderAddress: 0x1fff0000,
        uniqueIdAddress: 0x1fff7590,
        flashSize: 0x20000,
        flashPageSize: 0x800,
        extendedErase: true,
        env: 'bosean-fs1000',
        instructions: `<p>Use the following controls to operate your device:</p>

<p><b>Navigation</b></p>
<ul>
<li><b>Press Mode / Set:</b> Change measurement mode / navigate menus</li>
<li><b>Short Hold Set:</b> Select / open settings</li>
<li><b>Short Hold Mode:</b> Go back</li>
</ul>
<p><b>System</b></p>
<ul>
<li><b>Long Hold Set:</b> Power on/off</li>
<li><b>Long Hold Mode + Set:</b> Toggle lock mode</li>
</ul>
<p><b>Measurement View</b></p>
<ul>
<li><b>Press Mode:</b> Switch secondary display</li>
<li><b>Long Hold Mode:</b> Reset measurement / dismiss alerts</li>
</ul>
<p><b>Random generator</b></p>
<ul>
<li><b>Short Hold Set:</b> Restart random generator</li>
</ul>

<ul>
<li><b>Power on/off:</b> Press and long hold the Set/Power key.</li>
<li><b>Switch measurement mode:</b> Press the Mode key.</li>
<li><b>Switch secondary measurement view:</b> Press the Set/Power key.</li>
<li><b>Reset measurement/dismiss alert:</b> Press and long hold the Mode key..</li>
<li><b>Access settings:</b> Press and short hold the Set/Power key.</li>
<li><b>Navigate options:</b> Use the Mode or Set/Power key.</li>
<li><b>Select option:</b> Press and short hold the Set/Power key.</li>
<li><b>Go back:</b> Press and short hold the Mode key.</li>
<li><b>Toggle lock mode:</b> Press and long hold both the Set/Power and Mode keys.</li>
</ul>

<p>After installation:</p>

<ul>
<li>Open <b>Settings &gt; Geiger tube &gt; Tube type</b>.</li>
<li>Select the option matching your Geiger-Müller tube.</li>
</ul>`,
    },
    'Bosean FS-5000': {
        productId: 0x435,
        bootloaderAddress: 0x1fff0000,
        uniqueIdAddress: 0x1fff7590,
        flashSize: 0x40000,
        flashPageSize: 0x800,
        extendedErase: true,
        env: 'bosean-fs5000',
        instructions: `<p>Here are the essential controls</p>

<p><b>Navigation</b></p>
<ul>
<li><b>Press Up / Down:</b> Change measurement mode / navigate menus</li>
<li><b>Short Hold Down:</b> Select / open settings</li>
<li><b>Short Hold Up:</b> Go back</li>
</ul>
<p><b>System</b></p>
<ul>
<li><b>Long Hold OK:</b> Power on/off</li>
<li><b>Long Hold Up + OK:</b> Toggle lock mode</li>
</ul>
<p><b>Measurement View</b></p>
<ul>
<li><b>Short Hold Up:</b> Switch secondary display</li>
<li><b>Long Hold Up:</b> Reset measurement / dismiss alerts</li>
<li><b>Long Hold Up + Down:</b> Toggle pulse sound</li>
</ul>
<p><b>Random generator</b></p>
<ul>
<li><b>Short Hold Down:</b> Restart random generator</li>
</ul>

<p>After installation:</p>

<ul>
<li>Open <b>Settings &gt; Geiger tube &gt; Tube type</b>.</li>
<li>Select the option matching your Geiger-Müller tube.</li>
</ul>`,
    },
    'FNIRSI GC-01 (CH32F103C8)': {
    },
    'FNIRSI GC-01 (APM32F103CB)': {
    },
    'FNIRSI GC-03': {
    },
    'GQ GMC-800': {
        productId: 0x414,
        bootloaderAddress: 0x1ffff000,
        uniqueIdAddress: 0x1ffff7e8,
        flashSize: 0x40000,
        flashPageSize: 0x800,
        extendedErase: false,
        env: 'gq-gmc800',
        instructions: `<p>Use the following controls to operate your device:</p>

<p><b>Navigation</b></p>
<ul>
<li><b>Press Up / Down:</b> Change measurement mode / navigate menus</li>
<li><b>Press Power:</b> Select / open settings</li>
<li><b>Press Back:</b> Go back</li>
</ul>
<p><b>System</b></p>
<ul>
<li><b>Hold Power:</b> Power on/off</li>
<li><b>Hold Back + Power:</b> Toggle lock mode</li>
</ul>
<p><b>Measurement View</b></p>
<ul>
<li><b>Press Back:</b> Switch secondary display</li>
<li><b>Hold Back:</b> Reset measurement / dismiss alerts</li>
<li><b>Hold Up:</b> Voice play current measurement</li>
<li><b>Hold Down:</b> Toggle pulse sound</li>
</ul>
<p><b>Random generator</b></p>
<ul>
<li><b>Press Power:</b> Restart random generator</li>
</ul>`,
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
}

export const Software = {
    SystemBootloader: 'System bootloader',
    RadPro: 'Rad Pro',
    GQ: 'GQ',
};

export function getDefaultLanguageCode() {
    if (navigator.language !== null) {
        let languageCode = navigator.language.slice(0, 2);
        languageCode = languageCode.toLowerCase();

        if (languageCode === 'zh') {
            languageCode = 'zh_CN';
        }

        if (!(languageCode in languageNameFromCode)) {
            languageCode = 'en';
        }

        return languageCode;
    } else {
        return 'en';
    }
}

// The GMC-800V2 cannot be flashed through the serial port: it is installed
// through its USB drive bootloader. Detect it from the Rad Pro device ID,
// or from the stock firmware revision (Re2.00 or higher).
export function isGQGMC800V2(deviceInfo) {
    if (deviceInfo.hardware === 'GQ GMC-800V2') {
        return true;
    }

    if ((deviceInfo.software === Software.GQ) &&
        deviceInfo.hardware.startsWith('GQ GMC-800')) {
        const revision = parseFloat(deviceInfo.version.replace(/^Re\s*/, ''));

        return revision >= 2;
    }

    return false;
}
