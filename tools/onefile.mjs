// Packs the built site into one HTML file that works from any address, or straight from a phone or computer.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
const read = (f) => readFileSync('dist/' + f, 'utf8'), worker = readdirSync('dist').find((f) => /^worker-.*\.js$/.test(f)), safe = (s) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
let css = read('styles.css').replace(/@font-face\s*{[^}]*vietnamese[^}]*}/g, '').replace(/url\(["']?\.?\/?(media\/[^"')]+)["']?\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync('dist/' + f).toString('base64')})`);
const icon = 'data:image/svg+xml;base64,' + readFileSync('dist/favicon.svg').toString('base64');
const html = read('index.html').replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`).replace(/<link rel="modulepreload"[^>]*>/g, '').replace('favicon.svg', icon).replace(/<script src="main.js"[^>]*><\/script>/, () => `<script type="text/plain" id="engine">${safe(read(worker))}</script><script type="module">${safe(read('main.js'))}</script>`);
if (/src="main|href="styles|media\//.test(html) || !html.includes('id="engine"')) throw new Error('something was left outside the file');
writeFileSync('fno-radar.html', html); mkdirSync('docs', { recursive: true }); writeFileSync('docs/index.html', html); console.log('fno-radar.html', Math.round(html.length / 1024) + ' KB');
