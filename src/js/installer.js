import { sendInstallAnalytics, setCurrentOp } from './analytics.js';
import { eraseSystemBootloaderMemory, writeSystemBootloaderMemory } from './bootloader.js';
import { currentRadProVersion } from './devices.js';
import { InvalidResponseError, NACKError } from './utils.js';

// Firmware flash

export async function downloadFirmware(env, languageCode) {
    setCurrentOp('downloadFirmware');

    const path = `radpro-${env}-${languageCode}-${currentRadProVersion}.bin`;

    sendInstallAnalytics(path, false);

    const baseUrl = window.location.href;
    const url = new URL(`firmware/${env}/${path}`, baseUrl);
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`Could not download ${url}: status ${response.status}`);
    }

    return await response.blob();
}

// Tries a bootloader action up to four times, unless the device stops answering
async function retry(op, action, message) {
    for (let attempt = 0; attempt < 4; attempt++) {
        setCurrentOp(`${op}, attempt ${attempt}`);

        try {
            return await action();
        } catch (error) {
            if (!(error instanceof NACKError) &&
                !(error instanceof InvalidResponseError)) {
                throw error;
            }
        }
    }

    throw new InvalidResponseError(message);
}

export async function eraseFirmwareMemory(installInfo, firmware, factoryReset, onProgress) {
    const pageSize = installInfo.flashPageSize;
    const extendedErase = installInfo.extendedErase;

    let pageNum;
    if (!factoryReset) {
        pageNum = Math.floor((firmware.size + pageSize - 1) / pageSize);
    } else {
        pageNum = Math.floor(installInfo.flashSize / pageSize);
    }

    for (let pageIndex = 0; pageIndex < pageNum; pageIndex++) {
        await retry(`eraseFirmwareMemory (page ${pageIndex})`,
            () => eraseSystemBootloaderMemory(extendedErase, [pageIndex]),
            'Failed to erase flash memory.');

        onProgress((pageIndex + 1) / pageNum);
    }
}

export async function flashFirmware(firmware, onProgress) {
    const baseAddress = 0x08000000;
    const blockSize = 0x100;
    const blockNum = Math.floor((firmware.size + blockSize - 1) / blockSize);

    for (let i = 0; i < blockNum; i++) {
        const index = ((blockNum - 1) - i) * blockSize;
        const address = baseAddress + index;

        const blockBlob = firmware.slice(index, index + blockSize);
        const blockBuffer = await blockBlob.arrayBuffer();
        const blockData = new Uint8Array(blockBuffer);

        await retry(`flashFirmware (address 0x${address.toString(16)})`,
            () => writeSystemBootloaderMemory(address, blockData),
            'Failed to write flash memory.');

        onProgress((i + 1) / blockNum);
    }
}
