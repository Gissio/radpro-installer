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
    const url = new URL(`${env}/firmware/${path}`, baseUrl);
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error(`Could not download ${url}: status ${response.status}`);
    }

    return await response.blob();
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
        let attempt = 0;
        let maxAttempts = 3;
        while (true) {
            try {
                setCurrentOp(`eraseFirmwareMemory (page {pageIndex}, attempt {attempt})`);

                await eraseSystemBootloaderMemory(extendedErase, [pageIndex]);

                break;
            } catch (error) {
                if (!(error instanceof NACKError) &&
                    !(error instanceof InvalidResponseError)) {
                    throw error;
                }
            }

            if (attempt < maxAttempts) {
                attempt += 1;
            } else {
                throw new InvalidResponseError('Failed to erase flash memory.');
            }
        }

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

        let attempt = 0;
        let maxAttempts = 3;
        while (true) {
            try {
                setCurrentOp(`flashFirmware (page {address}, attempt {attempt})`);

                await writeSystemBootloaderMemory(address, blockData);

                break;
            } catch (error) {
                if (!(error instanceof NACKError) &&
                    !(error instanceof InvalidResponseError)) {
                    throw error;
                }
            }

            if (attempt < maxAttempts) {
                attempt += 1;
            } else {
                throw new InvalidResponseError('Failed to write flash memory.');
            }
        }

        onProgress((i + 1) / blockNum);
    }
}
