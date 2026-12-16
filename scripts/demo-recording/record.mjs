// Records the three-minute demo (docs/delivery/demo-script.md) on an Android phone
// connected by USB, or rehearses it in desktop Chrome against demo mode (--dry).
// See README.md. Public or fake data only.
import { execFile, execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const EN = JSON.parse(readFileSync(join(here, '../../apps/pwa/src/strings/en.json'), 'utf8'));
const T = (key, vars = {}) => {
  if (!(key in EN)) throw new Error(`No UI string "${key}". The app changed; update record.mjs.`);
  return EN[key].replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
};

const { values: args } = parseArgs({
  options: {
    xray: { type: 'string' },
    dark: { type: 'string' },
    url: { type: 'string', default: 'https://triagelens-korantengnator.vercel.app/' },
    out: { type: 'string', default: join(here, 'out') },
    dry: { type: 'boolean', default: false },
    yes: { type: 'boolean', default: false },
    size: { type: 'string' },
    auto: { type: 'boolean', default: false },
  },
});

const SAY = 'This is a made up test. The person has had a cough for three weeks, with night sweats. Temperature thirty eight point one.';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const run = promisify(execFile);
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8' }).trim();
const sh = (cmd) => adb('shell', cmd);

let page;
let browser;
let recorder = null;
const scenes = [];

// ---------- page helpers ----------

/** A visible dot where the script taps, so viewers can follow. */
async function ripple(el) {
  await el.evaluate((n) => {
    const r = n.getBoundingClientRect();
    const d = document.createElement('div');
    d.style.cssText = `position:fixed;z-index:2147483647;pointer-events:none;width:44px;height:44px;border-radius:50%;background:rgba(36,70,184,.4);border:2px solid #fff;left:${r.left + r.width / 2 - 22}px;top:${r.top + r.height / 2 - 22}px`;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 600);
  });
  await sleep(350);
}

/** First visible element matching `selector` whose text or aria-label contains `text`. */
async function find(selector, text = '', { timeout = 20000, optional = false } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    const handle = await page.evaluateHandle(
      (sel, wanted) => {
        const clean = (v) => (v ?? '').replace(/\s+/g, ' ').trim();
        const shown = [...document.querySelectorAll(sel)].filter((n) => n.getClientRects().length > 0 && !n.disabled);
        // An exact label wins, so "Refer" never picks "Refer now".
        return shown.find((n) => clean(n.getAttribute('aria-label')) === wanted || clean(n.textContent) === wanted)
          ?? shown.find((n) => `${clean(n.getAttribute('aria-label'))} ${clean(n.textContent)}`.includes(wanted)) ?? null;
      },
      selector, text,
    );
    const el = handle.asElement();
    if (el) return el;
    if (Date.now() > end) {
      if (optional) return null;
      throw new Error(`Not on screen: ${selector} "${text}"`);
    }
    await sleep(250);
  }
}

const CLICKABLE = 'a,button,label,summary,[role=radio],[role=button]';

async function tap(text, selector = CLICKABLE, opts) {
  const el = await find(selector, text, opts);
  if (!el) return false;
  await el.evaluate((n) => n.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  await sleep(500);
  await ripple(el);
  await el.evaluate((n) => n.click());
  await sleep(700);
  return true;
}

const waitText = (text, timeout = 60000) => find('h1,h2,h3,p,span,button,dt,dd,[role=status],[role=alert]', text, { timeout });

async function show(text) {
  const el = await waitText(text);
  await el.evaluate((n) => n.scrollIntoView({ block: 'center', behavior: 'smooth' }));
  await sleep(900);
}

async function go(hash) {
  await page.evaluate((h) => { location.hash = h; }, hash);
  await sleep(900);
}

/** Hands the file to the app's upload input. The system file picker is not shown. */
async function upload(path) {
  const data = readFileSync(path).toString('base64');
  const type = /\.png$/i.test(path) ? 'image/png' : 'image/jpeg';
  await tap(T('upload'), 'button');
  await page.evaluate((b64, name, mime) => {
    const input = document.querySelector('input[type=file]:not([capture])');
    if (!input) throw new Error('No upload input');
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], name, { type: mime }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, data, basename(path), type);
}

/** Demo mode only: choose what the stand-in model returns next. */
const demoOutcome = (label) => (args.dry ? tap(label, '.demo-chip') : null);

async function chooseAge() {
  await go('#/scan');
  await find('[role=radio]', '35-44', { timeout: 90000 });
}

// ---------- recording ----------

async function setAirplane(on) {
  if (args.dry) {
    await page.setOfflineMode(on);
  } else {
    sh(`cmd connectivity airplane-mode ${on ? 'enable' : 'disable'}`);
  }
  const end = Date.now() + 40000;
  while ((await page.evaluate(() => navigator.onLine)) === on) {
    if (Date.now() > end) {
      throw new Error(on ? 'Airplane mode is on but the phone is still online. Turn Wi-Fi off by hand and rerun.' : 'The phone did not come back online.');
    }
    await sleep(500);
  }
}

async function scene(n, seconds, caption, body) {
  console.log(`Scene ${n}: ${caption}`);
  const remote = `/sdcard/tl-scene-${n}.mp4`;
  if (!args.dry) {
    const size = args.size ? ['--size', args.size] : [];
    recorder = spawn('adb', ['shell', 'screenrecord', '--bit-rate', '12000000', ...size, remote], { stdio: 'inherit' });
    await sleep(1200);
  }
  const start = Date.now();
  await body();
  const left = seconds * 1000 - (Date.now() - start);
  if (left > 0) await sleep(left);
  const duration = (Date.now() - start) / 1000;
  if (args.dry) {
    await page.screenshot({ path: join(args.out, `scene-${String(n).padStart(2, '0')}.png`) });
  } else {
    await stopRecording();
    await run('adb', ['pull', remote, join(args.out, `scene-${String(n).padStart(2, '0')}.mp4`)]);
    sh(`rm ${remote}`);
  }
  scenes.push({ n, caption, duration });
}

async function stopRecording() {
  if (!recorder) return;
  const done = new Promise((r) => recorder.once('exit', r));
  try { sh('pkill -INT screenrecord'); } catch { /* already stopped */ }
  await Promise.race([done, sleep(8000)]);
  recorder = null;
  await sleep(800);
}

async function speak() {
  console.log(`\n>>> SPEAKING (made-up sentence): ${SAY}\n`);
  if (args.dry) return;
  if (process.platform === 'darwin') await run('say', ['-r', '165', SAY]);
  else await sleep(9000); // Micheal reads the sentence aloud.
}

// ---------- Micheal's turns ----------

/** Tells Micheal what to do: printed, and spoken on a Mac (screenrecord has no sound). */
async function cue(text) {
  console.log(`\x07\n>>> YOUR TURN: ${text}\n`);
  if (!args.dry && process.platform === 'darwin') await run('say', [text]);
}

/** He takes the photo with the app's own shutter. Up to three tries, then the saved file is used. */
async function photograph() {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await cue('Point the phone at the X-ray and take the photo.');
    if (args.dry) await tap(T('take_photo'), 'button'); // stands in for Micheal in a rehearsal
    const outcome = await waitFor([T('symptoms_title'), T('retake_no_result')], 150000);
    if (outcome === 0 && (await answerSymptoms()) === 'refer_now') return;
    await cue(attempt < 3 ? 'That photo did not read Refer now. Try again.' : 'Using the saved image instead.');
    await tap(outcome === 0 ? T('next_person') : T('cancel'), 'button', { optional: true, timeout: 3000 });
    await chooseAge();
    await tap('35-44', '[role=radio]');
  }
  await upload(args.xray);
  await find('h1,h2', T('symptoms_title'), { timeout: 60000 });
  if ((await answerSymptoms()) !== 'refer_now') throw new Error('The saved X-ray did not read "Refer now". Pick another public image for --xray.');
}

/** Index of the first of these texts to appear. */
async function waitFor(texts, timeout) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    for (const [i, text] of texts.entries()) {
      if (await find('h1,h2,p', text, { optional: true, timeout: 0 })) return i;
    }
    await sleep(400);
  }
  throw new Error(`Waited too long for: ${texts.join(' or ')}`);
}

async function answerSymptoms() {
  await sleep(1500);
  const ticked = await page.evaluate(() => document.querySelector('[role=checkbox][aria-checked=true]') !== null);
  if (!ticked) await tap(T('symptom_cough'), 'label');
  await tap(T('symptoms_show'), 'button');
  const field = await find('[data-zone-field]', '', { timeout: 30000 });
  return field.evaluate((n) => n.dataset.zoneField);
}

/** He speaks, then taps Finish himself. */
async function dictate() {
  console.log(`\x07>>> Read now, then tap Finish:\n    "${SAY}"\n`);
  if (args.dry) return; // no microphone in a rehearsal
  await find('button', T('dx_finish_consult'), { timeout: 150000 })
    .catch(() => { throw new Error('Finish was not tapped, or no words were heard. Allow the microphone for the site and rerun.'); });
}

// ---------- setup ----------

async function connect() {
  if (args.dry) {
    const chrome = process.env.CHROME_PATH ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    // A stand-in camera and microphone, so the photo step can be rehearsed.
    browser = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
    page = await browser.newPage();
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    const url = new URL(args.url);
    url.searchParams.set('demo', '');
    await page.goto(url.href, { waitUntil: 'networkidle2' });
    return;
  }
  const devices = adb('devices').split('\n').slice(1).filter((l) => /\tdevice$/.test(l));
  if (devices.length !== 1) throw new Error(`Need exactly one authorised phone, found ${devices.length}. Check "adb devices".`);
  sh(`am start -a android.intent.action.VIEW -d '${args.url}' com.android.chrome`);
  await sleep(4000);
  adb('forward', 'tcp:9222', 'localabstract:chrome_devtools_remote');
  browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const host = new URL(args.url).host;
  for (const p of await browser.pages()) {
    if (p.url().includes(host) && (await p.evaluate(() => document.visibilityState)) === 'visible') page = p;
  }
  if (!page) throw new Error(`No visible tab on ${host}. Open the site in Chrome on the phone and rerun.`);
}

async function confirm() {
  if (args.dry || args.yes) return;
  console.log(`
This records on the LIVE site. Each run adds to the live backend: screenings,
one referral to a made-up TEST facility, one clinician review and Monitoring counts.
It also switches the phone's airplane mode on and off.
`);
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question('Type "record" to continue: ');
  rl.close();
  if (answer.trim() !== 'record') throw new Error('Stopped. Nothing was recorded.');
}

// ---------- the script ----------

async function demo() {
  let code = null;
  await go('#/');
  await find('a', T('start_scan'), { timeout: 30000 }).catch(() => { throw new Error('No "Start screening" button. Sign in on the phone first.'); });

  await scene(1, 10, 'This is TriageLens, running live on an Android phone, with public X-rays only. It will not screen children under 15.', async () => {
    await sleep(1500);
    await tap(T('start_scan'), 'a');
    await chooseAge();
    await tap(T('age_under_15'), '[role=radio]');
    await show(T('under15_title'));
    await sleep(2000);
    await tap('35-44', '[role=radio]');
  });

  await scene(2, 24, 'It checks image quality, then the model runs on the phone. Symptoms can only make the advice more cautious. A clinician decides.', async () => {
    await demoOutcome('Refer now');
    if (args.auto) {
      await upload(args.xray);
      await find('h1,h2', T('symptoms_title'), { timeout: 60000 });
      if ((await answerSymptoms()) !== 'refer_now') throw new Error('The X-ray did not read "Refer now". Pick another public image for --xray.');
    } else {
      await photograph();
    }
    code = (await page.evaluate(() => document.body.innerText.match(/TL-[0-9A-Z]{4,}/)?.[0])) ?? null;
    await sleep(3000);
    await show(T('result_by_condition'));
  });

  await scene(3, 28, 'I can refer straight away to a nearby facility with the right services. These facility details are made up, and the app says so. The person gets a code.', async () => {
    await tap(T('refer'), 'button');
    // Safety: only ever send to a facility the app marks as made up.
    const card = await find('label.opt', 'TEST ', { optional: true, timeout: 15000 }) ?? await find('label.opt', 'FAKE ', { timeout: 5000 });
    const name = await card.$eval('.opt-name', (n) => n.textContent.trim());
    if (!/^(TEST|FAKE) /.test(name)) throw new Error(`"${name}" is not a made-up facility. Nothing was sent.`);
    await card.evaluate((n) => n.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    await sleep(800);
    await ripple(card);
    await card.$eval('input', (n) => n.click());
    await sleep(2000);
    await tap(T('image_consent_label', { name }), 'label', { optional: true, timeout: 4000 });
    await tap(T('refer_send', { name }), 'button');
    await show(T('slip_title'));
    await sleep(4000);
    await tap(T('done_new'), 'button');
  });

  await scene(4, 18, 'A clinician looks at the film and records what they would do. The result of the app is never changed.', async () => {
    await go('#/cases');
    await tap(code ?? 'TL-', 'li button');
    const radio = await find('input[name=review-zone][value=refer_now]', '', { optional: true, timeout: 8000 });
    // Demo mode has no reviewer account, so a rehearsal stops at the open case.
    if (!radio && args.dry) return console.log('  (review step skipped: demo mode has no reviewer)');
    if (!radio) throw new Error('No review form. Sign in with an account that can review (clinician or reviewer).');
    await radio.evaluate((n) => n.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    await sleep(900);
    await radio.evaluate((n) => n.click());
    await sleep(1200);
    await tap(T('review_save'), 'button');
    await sleep(2500);
  });

  await scene(5, 18, 'The worker can dictate notes, with the consent of the person. Online, the speech goes to Google.', async () => {
    await go('#/consult');
    await tap(T('dx_consent'), 'label');
    await tap(T('dx_engine_web'), 'button', { optional: true, timeout: 3000 });
    if (!args.auto) await cue('Get ready to read the sentence on the laptop. Tap Finish on the phone when you are done.');
    await tap(T('dx_start'), 'button');
    await sleep(1500);
    if (args.auto) {
      await speak();
      await sleep(3000);
      await tap(T('dx_finish'), 'button.dx-finish', { optional: args.dry, timeout: 8000 })
        .catch(() => { throw new Error('No words were heard. Allow the microphone for the site on the phone, turn the laptop volume up and rerun.'); });
    } else {
      // Spoken instruction first, so the phone does not transcribe it.
      await dictate();
    }
    await sleep(2500);
  });
  // Leave the consult between scenes and clear the made-up notes.
  if (await tap(T('dx_finish_consult'), 'button', { optional: true, timeout: 3000 })) {
    await tap(T('dx_leave_yes'), 'button', { optional: true, timeout: 3000 });
  }
  await go('#/');
  await tap(T('dx_leave_yes'), 'button', { optional: true, timeout: 2000 });

  await scene(6, 18, 'Now with no internet, screening still works.', async () => {
    await setAirplane(true);
    await sleep(1500);
    await chooseAge();
    await tap('35-44', '[role=radio]');
    await demoOutcome('Refer now');
    await upload(args.xray);
    await find('h1,h2', T('symptoms_title'), { timeout: 60000 });
    // After a retake the ticks can be carried over; otherwise "Not asked" is offered.
    if (!(await tap(T('symptoms_not_asked'), 'button', { optional: true, timeout: 2000 }))) await tap(T('symptoms_show'), 'button');
    await find('[data-zone-field]', '', { timeout: 30000 });
    await sleep(4000);
  });

  // A result stays open until it is closed, so close it before moving on.
  await tap(T('next_person'), 'button', { optional: true, timeout: 3000 });

  await scene(7, 9, 'So does the facility map.', async () => {
    await go('#/');
    await go('#/map');
    await tap(T('map_show_list'), 'button', { optional: true, timeout: 3000 });
    const row = await find('ul.res button', '', { timeout: 20000 });
    await row.evaluate((n) => n.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    await sleep(600);
    await ripple(row);
    await row.evaluate((n) => n.click());
    await sleep(800);
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' }));
  });

  await scene(8, 7, 'This is what the team watches. Note the number of failed quality checks.', async () => {
    await setAirplane(false);
    await go('#/monitor');
    await show(T('mon_kpi_unreadable'));
  });

  await scene(9, 12, 'Now a failure on purpose. The image is too dark, so there is no result, only a request to retake it.', async () => {
    await go('#/');
    await chooseAge();
    await tap('35-44', '[role=radio]');
    await demoOutcome('Quality fails');
    await upload(args.dark);
    await find('h1,h2', T('retake_title_too_dark'), { timeout: 60000 });
    await sleep(4000);
  });

  await scene(10, 9, 'Monitoring has reacted to the failed check. Past 30% of images, it warns the team.', async () => {
    await tap(T('cancel'), 'button', { optional: true, timeout: 3000 });
    await go('#/');
    await go('#/monitor');
    await show(T('mon_kpi_unreadable'));
  });

  await scene(11, 5, 'There is larger text and other accessibility options. This is a research prototype, not for patient use.', async () => {
    await go('#/settings');
  });
}

async function main() {
  for (const [flag, path] of [['--xray', args.xray], ['--dark', args.dark]]) {
    if (!path || !existsSync(path)) throw new Error(`${flag} needs an existing image file.`);
  }
  mkdirSync(args.out, { recursive: true });
  await confirm();
  await connect();
  if (!args.dry) {
    sh('settings put system show_touches 0');
    sh('cmd notification set_dnd on');
    sh('svc power stayon usb');
  }
  try {
    await demo();
  } catch (error) {
    if (page) await page.screenshot({ path: join(args.out, 'failure.png') }).catch(() => {});
    console.error(`\nSee ${join(args.out, 'failure.png')}`);
    throw error;
  } finally {
    await stopRecording();
    if (!args.dry) {
      sh('cmd connectivity airplane-mode disable');
      sh('cmd notification set_dnd off');
      sh('svc power stayon false');
      adb('forward', '--remove', 'tcp:9222');
      await browser?.disconnect();
    } else {
      await browser?.close();
    }
  }
  writeFileSync(join(args.out, 'scenes.json'), JSON.stringify(scenes, null, 2));
  console.log(args.dry ? `Rehearsal passed. Screenshots in ${args.out}` : `Recorded. Next: node stitch.mjs`);
}

main().catch((error) => { console.error(error.message); process.exit(1); });
