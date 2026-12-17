// Sukuria paruoštą programėlę aplanke dist/
import { build } from 'esbuild';
import { cpSync, rmSync, readFileSync, writeFileSync } from 'fs';
rmSync('dist', { recursive: true, force: true });
cpSync('public', 'dist', { recursive: true });
await build({ entryPoints: ['src/app.js'], bundle: true, minify: true, format: 'esm', target: ['safari15', 'chrome100'], outfile: 'dist/app.js', splitting: false });
const sw = readFileSync('dist/sw.js', 'utf8').replace('__VERSION__', Date.now().toString(36));
writeFileSync('dist/sw.js', sw);
console.log('OK: dist/ paruoštas');
