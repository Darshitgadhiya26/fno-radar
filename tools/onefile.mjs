// Packs the whole site into one HTML file that opens straight from a phone or computer, without a server.
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';

execSync('npx vite build', { env: { ...process.env, ONEFILE: '1' }, stdio: ['ignore', 'ignore', 'inherit'] });
const files = readdirSync('dist/assets');
const read = (test) => readFileSync('dist/assets/' + files.find((f) => test.test(f)), 'utf8');
// A closing script tag inside the code would end the page early
const safe = (s) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
const data = (f, type) => `data:${type};base64,${readFileSync(f).toString('base64')}`;
const css = read(/^index-.*\.css$/)
  .replace(/@font-face\s*{[^}]*vietnamese[^}]*}/g, '')
  .replace(/url\(["']?\.?\/?(?:assets\/)?([^"')]+\.woff2)["']?\)/g, (_, f) => `url(${data('dist/assets/' + f, 'font/woff2')})`);
const code = safe(read(/^index-.*\.js$/)).replace(/new URL\(["'`]\.?\/?([\w.-]+\.woff2)["'`],\s*import\.meta\.url\)\.href/g, (_, f) => `"${data('dist/assets/' + f, 'font/woff2')}"`);
const html = readFileSync('dist/index.html', 'utf8')
  .replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`)
  .replace(/<link rel="modulepreload"[^>]*>/g, '')
  .replace('./favicon.svg', data('public/favicon.svg', 'image/svg+xml'))
  .replace(/<script type="module"[^>]*><\/script>/, '')
  .replace('</body>', () => `<script type="text/plain" id="engine">${safe(read(/^engine-.*\.js$/))}</script><script type="module">${code}</script></body>`);
if (/src="\.\/assets|href="\.\/assets|url\(\.?\/?assets/.test(html) || !html.includes('id="engine"')) throw new Error('something was left outside the file');
writeFileSync('fno-radar.html', html);
rmSync('dist', { recursive: true });
console.log('fno-radar.html', Math.round(html.length / 1024) + ' KB');
