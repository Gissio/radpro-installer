// Rad Pro web installer
// Simulates a counter, its serial port and the browser, to test the page
//
// (C) 2026 Gissio
//
// License: MIT

import vm from 'node:vm';

const ACK = 0x79;
const NACK = 0x1f;

const FLASH_BASE = 0x08000000;

const xor = data => data.reduce((a, b) => a ^ b, 0);

// Simulated counter. Options:
//
// * hardware, version, serial: identification
// * software: 'radpro', 'gq', or 'bootloader' (recovery mode)
// * bootloader: false if START bootloader leads nowhere
// * productId, flashSize, pageSize, extendedErase: bootloader properties
// * initialFlash: [address, data] pairs in the flash memory (the rest is 0x55)
// * erased: what erased flash memory reads as (default: 0xffff)
// * usesLoader: whether START bootloader receives a loader
// * usesUSB: whether its port disappears when it restarts
// * resetLines: whether DTR and RTS select the bootloader and reset
// * staysOff: whether it does not start after an installation
// * bootRequests: number of requests it ignores after an installation
// * locked: whether the flash memory is protected against reading
// * fail(command, count): makes a bootloader command fail: 'nack', 'silent',
//   'lost' (loses the next byte), 'wrong' (writes a wrong value) or 'unplugged'
export class Counter {
    constructor(options) {
        this.onReconnect = () => { };
        Object.assign(this, { bootloader: true, serial: '0123456789abcdef01234567', erased: [0xff, 0xff], fail: () => null }, options);

        this.flash = new Uint8Array(this.flashSize ?? 0).fill(0x55);
        (this.initialFlash ?? []).forEach(([address, data]) => this.flash.set(data, address - FLASH_BASE));
        this.requests = [];
        this.erasedPages = [];
        this.time = 0;
        this.getTime = () => 0;
        this.commandCounts = {};
        this.signals = {};
        this.reset(this.software);
    }

    reset(mode) {
        this.mode = mode;
        this.received = [];
        this.synced = false;
        this.step = null;
    }

    startApp() {
        this.reset(this.staysOff ? 'dead' : 'radpro');
        this.reconnect();
        this.ignored = this.bootRequests ?? 0;
    }

    // Restarts its USB
    reconnect() {
        if (this.usesUSB) {
            this.onReconnect();
        }
    }

    setSignals(signals) {
        const wasReset = this.signals.requestToSend === false;
        Object.assign(this.signals, signals);

        if (this.resetLines && this.mode === 'bootloader' && wasReset && signals.requestToSend) {
            if (this.signals.dataTerminalReady) {
                this.startApp();
            } else {
                this.reset('bootloader');
            }
        }
    }

    // Returns the response to the received data
    receive(data, { parity, baudRate }) {
        const time = this.getTime();
        if (this.mode === 'loader') {
            // The loader ignores the parity, and gives up on incomplete commands
            if (baudRate !== 115200) {
                return [0xf8, 0x1f];
            }
            if (time - this.time > 1000) {
                this.received = [];
                this.step = null;
            }
        }
        this.time = time;

        const isBootloaderPort = (parity === 'even') || (this.mode === 'loader');
        const isBootloader = ['bootloader', 'loader'].includes(this.mode);
        if ((this.mode === 'dead') || (isBootloaderPort !== isBootloader) ||
            (!isBootloaderPort && baudRate !== 115200)) {
            return [];
        }

        const response = [];
        for (const byte of data) {
            if (this.losesByte) {
                this.losesByte = false;

                continue;
            }

            this.received.push(byte);
            if (['bootloader', 'loader'].includes(this.mode)) {
                response.push(...this.receiveBootloader());
            } else if (this.mode === 'receiver') {
                this.receiveLoader();
            } else {
                response.push(...new TextEncoder().encode(this.receiveApp()));
            }
        }

        return response;
    }

    receiveApp() {
        const text = String.fromCharCode(...this.received);
        const isGQ = (this.mode === 'gq');
        if (!text.endsWith(isGQ ? '>>' : '\r\n')) {
            return '';
        }

        this.received = [];
        if (this.ignored > 0) {
            this.ignored--;

            return '';
        }

        const request = text.slice(0, -2).trim();
        this.requests.push(request);

        if (isGQ) {
            const name = request.slice(request.lastIndexOf('<') + 1);
            if (name === 'GETVER') {
                return this.hardware + this.version;
            } else if (name === 'GETSERIAL') {
                return '\x01\x02\x03\x04\x05\x06\x07';
            } else if (name === 'BOOTLOADER1') {
                this.reset('bootloader');
            }

            return '';
        }

        if (request === 'GET deviceId') {
            return `OK ${this.hardware};Rad Pro ${this.version};${this.serial}\r\n`;
        } else if (request === 'GET devicePower') {
            return `OK ${this.power ?? 1}\r\n`;
        } else if (request === 'START bootloader') {
            if (this.usesLoader) {
                this.reset('receiver');

                return 'OK\r\ny';
            }

            this.reset(this.bootloader ? 'bootloader' : 'dead');

            return 'OK\r\n';
        } else if (request.startsWith('SET ')) {
            if (request.startsWith('SET deviceTime ')) {
                this.clockError = Date.parse('2026-01-02T03:04:05Z') / 1000 + this.getTime() / 1000 - request.split(' ')[2];
            }

            return 'OK\r\n';
        }

        return 'ERROR\r\n';
    }

    // Receives a loader: size, checksum and program
    receiveLoader() {
        const data = Buffer.from(this.received);
        if (data.length < 8 || data.length < 8 + data.readUInt32BE(0)) {
            return;
        }

        // As in stm32_bootloader.c
        let checksum = data.readUInt32BE(4);
        for (const value of data.subarray(8)) {
            checksum = (checksum - value) >>> 0;
            checksum = ((checksum << 1) | (checksum >>> 31)) >>> 0;
        }

        this.loader = data.subarray(8);
        if (checksum) {
            this.startApp();
        } else {
            this.reset('loader');
            this.reconnect();
        }
    }

    receiveBootloader() {
        if (this.mode === 'loader' && this.step === null && this.received[0] === 0x7f) {
            this.received = [];

            return [ACK];
        }

        if (!this.synced && this.mode === 'bootloader') {
            this.synced = (this.received.pop() === 0x7f);

            return this.synced ? [ACK] : [];
        }

        if (this.step === null) {
            if (this.received.length < 2) {
                return [];
            }

            const [command, complement] = this.received;
            this.received = [];
            if ((command ^ complement) !== 0xff || !this.isSupported(command)) {
                return [NACK];
            }

            const count = this.commandCounts[command] = (this.commandCounts[command] ?? 0) + 1;
            const failure = this.fail(command, count);
            if (failure === 'unplugged') {
                throw new DOMException('The device has been lost.', 'NetworkError');
            } else if (failure === 'lost') {
                this.losesByte = true;
            } else if (failure === 'wrong') {
                this.writesWrong = true;
            } else if (failure !== null) {
                return (failure === 'nack') ? [NACK] : [];
            }

            return this.startCommand(command);
        }

        return this.step();
    }

    isSupported(command) {
        if (this.mode === 'loader') {
            return [0x00, 0x02, 0x11, 0x21, 0x31, 0x43].includes(command);
        }

        return [0x00, 0x01, 0x02, 0x11, 0x21, 0x31, this.extendedErase ? 0x44 : 0x43, 0x92].includes(command);
    }

    // Waits for count bytes ending with their checksum
    expect(getCount, callback) {
        this.step = () => {
            const count = getCount(this.received);
            if (count === null || this.received.length < count) {
                return [];
            }

            const data = this.received;
            this.received = [];
            this.step = null;

            return callback(data);
        };
    }

    expectAddress(callback) {
        this.expect(() => 5, data => {
            const address = ((data[0] << 24) | (data[1] << 16) | (data[2] << 8) | data[3]) >>> 0;

            return xor(data) ? [NACK] : callback(address);
        });
    }

    startCommand(command) {
        switch (command) {
            case 0x02:
                if (this.mode === 'loader') {
                    return [ACK, this.hardware.length - 1, ...Buffer.from(this.hardware), ACK];
                }

                return [ACK, 1, this.productId >> 8, this.productId & 0xff, ACK];

            case 0x11:
                if (this.locked) {
                    return [NACK];
                }

                this.expectAddress(address => {
                    this.expect(() => 2, ([count]) => {
                        const offset = address - FLASH_BASE;
                        if (this.mode === 'loader' && (offset < 0 || offset + count >= this.flash.length)) {
                            return [NACK];
                        }

                        const data = Array.from({ length: count + 1 },
                            (_, i) => this.flash[offset + i] ?? (i + 1));

                        return [ACK, ...data];
                    });

                    return [ACK];
                });

                return [ACK];

            case 0x21:
                this.expectAddress(() => {
                    this.startApp();

                    return [ACK];
                });

                return [ACK];

            case 0x31:
                this.expectAddress(address => {
                    this.expect(data => data[0] + 3, data => {
                        if (xor(data)) {
                            return [NACK];
                        }

                        if (this.writesWrong) {
                            this.writesWrong = false;
                            data[5] ^= 0x10;
                        }

                        data.slice(1, -1).forEach((value, i) => {
                            const offset = address - FLASH_BASE + i;
                            if (this.flash[offset] !== this.erased[offset % 2]) {
                                throw new Error(`Write to 0x${offset.toString(16)}, which is not erased`);
                            }
                            this.flash[offset] = value;
                        });

                        return [ACK];
                    });

                    return [ACK];
                });

                return [ACK];

            case 0x43:
                this.expect(data => data[0] + 3, data => this.erase(data, data.slice(1, -1)));

                return [ACK];

            case 0x44:
                this.expect(data => (data.length < 2) ? null : 2 * ((data[0] << 8) + data[1]) + 5, data => {
                    const pages = [];
                    for (let i = 2; i < data.length - 1; i += 2) {
                        pages.push((data[i] << 8) | data[i + 1]);
                    }

                    return this.erase(data, pages);
                });

                return [ACK];

            case 0x92:
                this.flash.fill(0xff);
                this.locked = false;
                this.reset('bootloader');

                return [ACK, ACK];
        }

        return [NACK];
    }

    erase(data, pages) {
        if (xor(data)) {
            return [NACK];
        }

        this.erasedPages.push(...pages);
        for (const page of pages) {
            for (let i = page * this.pageSize; i < (page + 1) * this.pageSize; i++) {
                this.flash[i] = this.erased[i % 2];
            }
        }

        return [ACK];
    }
}

// Simulated serial port. Records what the page does in the trace.
class Port {
    readable = null;
    writable = null;

    constructor(counter, trace) {
        this.counter = counter;
        this.trace = trace;
    }

    getInfo() {
        return { usbVendorId: 0x483, usbProductId: 0x5740 };
    }

    // The device was disconnected
    lose() {
        this.isLost = true;
        this.controller?.error(new DOMException('The device has been lost.', 'NetworkError'));
    }

    async open(options) {
        if (this.isLost) {
            throw new DOMException('Failed to open serial port.', 'NetworkError');
        }

        if (this.readable) {
            throw new DOMException('The port is already open.', 'InvalidStateError');
        }

        this.trace.push('open ' + JSON.stringify(options));

        this.readable = new ReadableStream({ start: controller => { this.controller = controller; } });
        this.writable = new WritableStream({
            write: data => {
                this.trace.push('send ' + Buffer.from(data).toString('hex'));

                const response = this.counter.receive(data, options);
                if (response.length && !this.isLost) {
                    this.controller.enqueue(new Uint8Array(response));
                }
            }
        });
    }

    async close() {
        if (this.readable.locked || this.writable.locked) {
            throw new TypeError('Cannot close a locked port.');
        }

        this.trace.push('close');

        this.readable = null;
        this.writable = null;
    }

    async setSignals(signals) {
        this.trace.push('signals ' + JSON.stringify(signals));

        this.counter.setSignals(signals);
    }
}

// Simulated clock: jumps to the next timer when there is nothing else to do
class Clock {
    now = 0;
    timers = [];
    stopped = false;

    setTimeout(callback, timeMs = 0) {
        const timer = { callback, time: this.now + timeMs };
        this.timers.push(timer);
        this.timers.sort((a, b) => a.time - b.time);

        return timer;
    }

    clearTimeout(timer) {
        this.timers = this.timers.filter(value => value !== timer);
    }

    async runUntil(condition, limitMs) {
        const end = this.now + limitMs;
        while (!condition()) {
            for (let i = 0; i < 4; i++) {
                await new Promise(resolve => setImmediate(resolve));
            }

            if (condition()) {
                break;
            }

            const timer = this.timers.shift();
            if (timer) {
                if (timer.time > end) {
                    throw new Error('The page takes too long');
                }

                this.now = timer.time;
                timer.callback();
            }
        }
    }
}

// Date of the simulated clock, which starts at a fixed time
const getDateClass = clock => class extends Date {
    constructor() {
        super(Date.parse('2026-01-02T03:04:05Z') + clock.now);
    }

    getTimezoneOffset() {
        return -120;
    }
};

class Element {
    style = {};
    listeners = {};
    checked = false;
    disabled = false;
    text = '';

    constructor(tag, trace, id) {
        this.tag = tag;
        this.trace = trace;
        this.id = id;
    }

    set innerText(value) {
        this.text = value;
        this.trace.push(`text ${this.id}: ${value}`);
    }

    addEventListener(name, listener) {
        (this.listeners[name] ??= []).push(listener);
    }

    dispatch(name, event = {}) {
        return (this.listeners[name] ?? []).map(listener => listener({ preventDefault() { }, ...event }));
    }
}

// Simulated browser, which runs the script of a page
export class Browser {
    trace = [];
    html = '';
    elements = {};
    all = [];
    clock = new Clock();
    window = new Element('window', this.trace, 'window');

    // download(path) returns the content of a firmware, or null
    constructor(page, counter, { download = () => null, serial = true, language = 'en-US', analytics = true, search = '' } = {}) {
        this.addElement('div', 'dropZone');
        this.addElement('div', 'container').insertAdjacentHTML = (position, html) => this.addHTML(html);

        if (counter) {
            counter.getTime = () => this.clock.now;
        }

        const document = {
            body: { scrollHeight: 0 },
            getElementById: id => this.elements[id] ?? null,
            getElementsByTagName: tag => this.all.filter(element => element.tag === tag),
            querySelectorAll: tags => this.all.filter(element => tags.split(', ').includes(element.tag)),
        };
        const navigator = { language };
        if (serial) {
            const connection = new Element('serial', this.trace, 'serial');
            let port = null;
            if (counter) {
                counter.onReconnect = () => {
                    // The last response arrives before the port disappears
                    this.clock.setTimeout(() => port.lose(), 50);
                    this.clock.setTimeout(() => {
                        if (counter.losesPermission) {
                            return;
                        }
                        port = new Port(counter, this.trace);
                        connection.dispatch('connect', { target: port });
                    }, 600);
                };
            }

            navigator.serial = {
                addEventListener: (name, listener) => connection.addEventListener(name, listener),
                removeEventListener: (name, listener) => {
                    connection.listeners[name] = connection.listeners[name].filter(value => value !== listener);
                },
                requestPort: async () => {
                    if (counter === null) {
                        throw new DOMException('No port selected by the user.', 'NotFoundError');
                    }

                    port = new Port(counter, this.trace);

                    return port;
                }
            };
        }

        this.context = vm.createContext({
            DataView, Date: getDateClass(this.clock), DOMException, TextDecoder, TextEncoder, URL, URLSearchParams, Uint8Array,
            console: { log() { } },
            document,
            navigator,
            location: { href: 'http://localhost/' + search, search },
            performance: { now: () => this.clock.now },
            setTimeout: (callback, timeMs) => this.clock.setTimeout(callback, timeMs),
            clearTimeout: timer => this.clock.clearTimeout(timer),
            scrollTo() { },
            addEventListener: (name, listener) => this.window.addEventListener(name, listener),
            fetch: async url => this.fetch(new URL(url, 'http://localhost/'), download, analytics),
        });
        this.context.window = this.context;

        const script = page.match(/<script>\r?\n([^]*)<\/script>/)[1];
        vm.runInContext(script, this.context);
    }

    addElement(tag, id) {
        const element = new Element(tag, this.trace, id);
        this.all.push(element);
        if (id) {
            this.elements[id] = element;
        }

        return element;
    }

    addHTML(html) {
        for (const [tag, name] of html.matchAll(/<(\w+)[^>]*>/g)) {
            const element = this.addElement(name, tag.match(/ id="(\w+)"/)?.[1]);
            element.onclick = tag.match(/ onclick="([^"]+)"/)?.[1];
        }

        const language = html.match(/<option value="(\w+)" selected>/);
        if (language) {
            this.elements.languageCode.value = language[1];
        }

        // Neither the white space nor how buttons are connected matters
        const text = html.replace(/ (onclick|id)="step\d\w*(\(\);)?"/g, '').replace(/\s+/g, ' ').trim();
        this.html += text + '\n';
        this.trace.push('html ' + text);
    }

    async fetch(url, download, analytics) {
        // Stacks depend on the names of the files
        url.searchParams.delete('stack');
        this.trace.push('fetch ' + url);

        if (!analytics && url.hostname !== 'localhost') {
            throw new TypeError('Failed to fetch');
        }

        const content = (url.hostname === 'localhost') ? download(url.pathname.slice(1)) : '';

        return { ok: content !== null, status: content !== null ? 200 : 404, arrayBuffer: async () => Uint8Array.from(content).buffer };
    }

    drop(name, content) {
        const file = new File([content], name);
        this.elements.dropZone.dispatch('drop', { dataTransfer: { files: [file] } });
    }

    // Clicks on the last button, and waits for the page to finish
    async click() {
        const start = this.html.length;
        const button = this.all.filter(element => element.tag === 'button').at(-1);
        if (button.disabled) {
            throw new Error('The button is disabled');
        }

        const results = button.onclick ?
            [vm.runInContext(button.onclick, this.context)] : button.dispatch('click');
        for (const result of results) {
            // The page reports errors by not handling them
            result.catch(reason => this.window.dispatch('unhandledrejection', { reason }));
        }

        const isDone = () => /(>Error<|<h2>Step 2: |<h2>Step 5: )/.test(this.html.slice(start));
        await this.clock.runUntil(isDone, 300000);
        // What comes after the last text
        for (let i = 0; i < 20; i++) {
            await new Promise(resolve => setImmediate(resolve));
        }
    }
}
