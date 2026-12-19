// Offline render of the demo trailer: stills for the submission and an MP4.
// Usage: node scripts/render.mjs [outDir] [--video] [--lang=en|ru]
// Needs puppeteer-core and a Chromium (CHROME_PATH), plus ffmpeg for --video.
import http from 'node:http';
import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const root = resolve(new URL('../public', import.meta.url).pathname);
const out = resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'renders');
const video = process.argv.includes('--video');
const lang = (process.argv.find(a => a.startsWith('--lang=')) || '--lang=en').slice(7);
const style = (process.argv.find(a => a.startsWith('--style=')) || '--style=epic').slice(8);
const tag = style === 'epic' ? lang : `${style}-${lang}`;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json' };

const server = http.createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.startsWith('/api/')) { res.writeHead(404).end(); return; }
  try {
    const f = join(root, p === '/' ? 'index.html' : p);
    if (!f.startsWith(root)) throw new Error('bad path');
    res.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }).end(await readFile(f));
  } catch { res.writeHead(404).end(); }
}).listen(0);
const port = server.address().port;

const { default: puppeteer } = await import(process.env.PUPPETEER_MODULE || 'puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
page.on('pageerror', e => console.error('page error:', e.message));
await page.setViewport({ width: 520, height: 1100 });
await page.goto(`http://127.0.0.1:${port}/?demo=1&lang=${lang}`, { waitUntil: 'networkidle0' });
const info = await page.evaluate(st => window.__prMovie.demo(null, st), style);
await mkdir(out, { recursive: true });

async function still(t, name) {
  const data = await page.evaluate(t => { window.__prMovie.frame(t); return document.getElementById('film').toDataURL('image/png'); }, t);
  await writeFile(join(out, name), Buffer.from(data.split(',')[1], 'base64'));
  console.log('still', name);
}
await still(1.8, `still-1-studio-${tag}.png`);
await still(6.9, `still-2-open-${tag}.png`);
await still(8.9, `still-3-week1-${tag}.png`);
await still(11.3, `still-4-week2-${tag}.png`);
await still(13.0, `still-5-montage-${tag}.png`);
await still(18.2, `still-6-enemy-${tag}.png`);
await still(20.6, `still-7-breakthrough-${tag}.png`);
await still(26.3, `still-8-hook-${tag}.png`);
await still(29.6, `still-9-title-${tag}.png`);
await still(35.5, `still-10-credits-${tag}.png`);
await page.evaluate(() => window.__prMovie.frame(20.6));
await page.screenshot({ path: join(out, `page-${tag}.png`) });

if (video) {
  const fps = 30;
  const frames = join(out, 'frames');
  await rm(frames, { recursive: true, force: true });
  await mkdir(frames, { recursive: true });
  const n = Math.ceil(info.duration * fps);
  for (let i = 0; i < n; i++) {
    const data = await page.evaluate(t => { window.__prMovie.frame(t); return document.getElementById('film').toDataURL('image/jpeg', 0.92); }, i / fps);
    await writeFile(join(frames, `f${String(i).padStart(5, '0')}.jpg`), Buffer.from(data.split(',')[1], 'base64'));
    if (i % 150 === 0) console.log('frame', i, '/', n);
  }
  const wav = await page.evaluate(async st => {
    const { renderScoreOffline, audioBufferToWav } = await import('/js/audio.js');
    const { cues, duration, style } = await window.__prMovie.demo(null, st);
    const buf = await renderScoreOffline(cues, duration, 48000, style);
    const blob = audioBufferToWav(buf);
    const b = new Uint8Array(await blob.arrayBuffer());
    let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return btoa(s);
  }, style);
  await writeFile(join(out, 'score.wav'), Buffer.from(wav, 'base64'));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', join(frames, 'f%05d.jpg'), '-i', join(out, 'score.wav'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart',
    join(out, `pr-the-movie-demo-${tag}.mp4`)]);
  await rm(frames, { recursive: true, force: true });
  console.log('video done');
}
await browser.close();
server.close();
