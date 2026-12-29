// Rad Pro web installer
// Replaces the files in the firmware folder with those signed by sign.py
//
// Usage: npm run firmware [-- <radpro tools folder>]
//
// (C) 2026 Gissio
//
// License: MIT

import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { currentRadProVersion, installInfos, languageNameFromCode } from './src/js/devices.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const source = process.argv[2] ?? join(root, '..', 'radpro', 'tools');

const files = Object.values(installInfos)
    .filter(({ env }) => env !== undefined)
    .flatMap(({ env }) => Object.keys(languageNameFromCode).map(languageCode => {
        const name = `radpro-${env}-${languageCode}-${currentRadProVersion}.bin`;

        return { env, name, path: join(source, env, 'firmware', name) };
    }));

// Nothing is replaced unless the release is complete
const missing = files.filter(({ path }) => !existsSync(path));
if (missing.length) {
    console.error(`Nothing was replaced: ${missing.length} of ${files.length} files of version ` +
        `${currentRadProVersion} are missing, such as ${missing[0].path}`);
    process.exit(1);
}

for (const env of new Set(files.map(({ env }) => env))) {
    const folder = join(root, 'firmware', env);
    mkdirSync(folder, { recursive: true });
    for (const name of readdirSync(folder).filter(name => name.endsWith('.bin'))) {
        rmSync(join(folder, name));
    }
}

for (const { env, name, path } of files) {
    copyFileSync(path, join(root, 'firmware', env, name));
}

console.log(`Copied ${files.length} files of version ${currentRadProVersion}.`);
