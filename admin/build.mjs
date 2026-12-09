#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../ticonta-api/painel');

fs.mkdirSync(outDir, { recursive: true });

const files = ['index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'sw.js'];
for (const file of files) {
  fs.copyFileSync(path.join(__dirname, file), path.join(outDir, file));
}

console.log(`[Admin:Build] ${files.length} ficheiros compilados para ticonta-api/painel/`);
