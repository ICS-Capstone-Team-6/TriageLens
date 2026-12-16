// Joins the scene clips from record.mjs into out/demo.mp4: a title slide, the scenes with
// the data statement underneath, and a limits slide (demo-script.md must-haves). Adds
// voiceover clips from voice/NN.(m4a|mp3|wav) when they exist.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(process.argv[2] ?? join(here, 'out'));
const scenes = JSON.parse(readFileSync(join(out, 'scenes.json'), 'utf8'));

const NOT_FIT = 'TriageLens is not fit to screen patients. It is for demonstration with public or fake data only.';
const DATA = 'The demo uses public, de-identified chest X-ray images only (Shenzhen Hospital and RSNA Pneumonia sets). No real patient data is shown.';
const LIMITS = [
  'TB was scored once on three outside sets (US and India): few TB films were called Low risk, but many normal films were not either.',
  'Pneumonia has had no outside test. No Ghanaian images were used.',
  'TB calibration missed its target. Phone-photo accuracy is not measured.',
  'The quality check has no learned image-type gate. The live TB score still follows image shape (aspect ratio alone AUROC 0.697 on validation).',
  'The symptom list is not confirmed by a clinician. Eye screening is not delivered.',
  'Demonstration only.',
];

const W = 1080;
const H = 2340; // phone video area
const STRIP = 180;
const pad = (n) => String(n).padStart(2, '0');
const ffmpeg = (a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { stdio: 'inherit' });

const chrome = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
const page = await browser.newPage();
async function card(name, height, body) {
  await page.setViewport({ width: W, height });
  await page.setContent(`<body style="margin:0;width:${W}px;height:${height}px;box-sizing:border-box;background:#111114;color:#fff;font-family:system-ui,sans-serif;display:flex;flex-direction:column;justify-content:center;padding:${height === STRIP ? '12px 40px' : '90px'};overflow:hidden">${body}</body>`);
  const path = join(out, `${name}.png`);
  await page.screenshot({ path });
  return path;
}
const p = (text, size) => `<p style="font-size:${size}px;line-height:1.35;margin:0 0 40px">${text}</p>`;
const title = await card('title', H + STRIP, p('<b>TriageLens</b>', 96) + p(NOT_FIT, 56) + p(DATA, 44));
const limits = await card('limits', H + STRIP, p('<b>Limits</b>', 80) + LIMITS.map((l) => p(l, 42)).join('') + p(NOT_FIT, 46));
const strip = await card('strip', STRIP, `<div style="font-size:30px;line-height:1.3">${DATA}</div>`);
await browser.close();

const ENC = ['-r', '30', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '48000', '-ac', '2'];
const SILENCE = ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo'];
const parts = [];

function slide(png, seconds, name) {
  const file = join(out, `part-${name}.mp4`);
  ffmpeg(['-loop', '1', '-i', png, ...SILENCE, '-t', String(seconds), ...ENC, file]);
  parts.push(file);
}

slide(title, 4, '00');
let total = 12;
for (const s of scenes) {
  const clip = join(out, `scene-${pad(s.n)}.mp4`);
  const voice = ['m4a', 'mp3', 'wav'].map((e) => join(here, 'voice', `${pad(s.n)}.${e}`)).find(existsSync);
  const file = join(out, `part-${pad(s.n)}.mp4`);
  // screenrecord writes frames only when the screen changes, so hold the last frame.
  ffmpeg([
    '-i', clip, '-i', strip, ...(voice ? ['-i', voice] : SILENCE),
    '-filter_complex',
    `[0:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:0:black,fps=30,tpad=stop_mode=clone:stop_duration=${Math.ceil(s.duration)},pad=${W}:${H + STRIP}[v0];[v0][1:v]overlay=0:${H}[v];[2:a]apad[a]`,
    '-map', '[v]', '-map', '[a]', '-t', s.duration.toFixed(2), ...ENC, file,
  ]);
  parts.push(file);
  total += s.duration;
}
slide(limits, 8, '99');

const list = join(out, 'parts.txt');
writeFileSync(list, parts.map((f) => `file '${f.replaceAll('\\', '/')}'`).join('\n'));
ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', join(out, 'demo.mp4')]);
console.log(`${join(out, 'demo.mp4')} is ${Math.round(total)} seconds long.`);
if (total >= 180) console.warn('Over three minutes. The demo script says to drop dictation first, then the map.');
