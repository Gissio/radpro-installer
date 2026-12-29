// Rad Pro web installer
// Replaces the files in the firmware folder with those signed by sign.py, and
// the loaders
//
// Usage: npm run firmware [-- <radpro tools folder>]
//
// (C) 2026 Gissio
//
// License: MIT

import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { currentRadProVersion, getPublishedEnvs, installInfos, languageNameFromCode } from './src/js/devices.js';

const root = fileURLToPath(new URL('.', import.meta.url));
const source = process.argv[2] ?? join(root, '..', 'radpro', 'tools');

const envs = getPublishedEnvs();

const files = envs.flatMap(env => Object.keys(languageNameFromCode).map(languageCode => {
    const name = `radpro-${env}-${languageCode}-${currentRadProVersion}.bin`;

    return { from: join(source, env, 'firmware', name), to: join(root, 'firmware', env, name) };
}));

for (const { env, usesLoader } of Object.values(installInfos)) {
    if (usesLoader) {
        files.push({
            from: join(source, '..', 'platform.io', '.pio', 'build', `loader-${env}`, 'firmware.bin'),
            to: join(root, 'src', 'loaders', `loader-${env}.bin`)
        });
    }
}

// Nothing is replaced unless the release is complete
const missing = files.filter(({ from }) => !existsSync(from));
if (missing.length) {
    console.error(`Nothing was replaced: ${missing.length} of ${files.length} files are missing, ` +
        `such as ${missing[0].from}`);
    process.exit(1);
}

for (const env of envs) {
    const folder = join(root, 'firmware', env);
    mkdirSync(folder, { recursive: true });
    for (const name of readdirSync(folder).filter(name => name.endsWith('.bin'))) {
        rmSync(join(folder, name));
    }
}

for (const { from, to } of files) {
    copyFileSync(from, to);
}

console.log(`Copied version ${currentRadProVersion} and the loaders: ${files.length} files.`);
