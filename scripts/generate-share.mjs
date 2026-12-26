import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { apps } from '../src/data/projects.js';

const sdk = process.env.SDKROOT || '/Library/Developer/CommandLineTools/SDKs/MacOSX.sdk';
const flags = existsSync(sdk) ? ['-sdk', sdk] : [];
execFileSync('swift', [...flags, 'scripts/share-card.swift', ...apps.map(({ id }) => id)], { stdio: 'inherit' });
const jpeg = await readFile('public/assets/portfolio-share.jpg');
const version = createHash('sha256').update(jpeg).digest('hex').slice(0, 8);
const html = await readFile('index.html', 'utf8');
await writeFile('index.html', html.replace(/portfolio-share\.jpg\?v=\w+/, 'portfolio-share.jpg?v=' + version));
console.log('Rendered the share card for ' + apps.length + ' apps, version ' + version + '.');
