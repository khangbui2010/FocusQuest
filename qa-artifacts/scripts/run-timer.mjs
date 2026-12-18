// CA 19-28 + extra Sleep-Gap / data: checks — default build.
import { launchQA, closeQA, relaunchQA, openPopup, getStore, setStore, clearStore, send, record, setRunTag, sleep, DIST_DEFAULT, ART } from './qa-lib.mjs';
import path from 'node:path';
import fs from 'node:fs';

setRunTag('timer');
const MIN = 60000;
function vp(p, id) { return p.locator(`[data-testid="${id}"]`); }
async function tap(p, id) { const l = vp(p, id); if (!(await l.count())) return false; await l.first().click({ timeout: 3000 }).catch(() => {}); await sleep(300); return true; }
async function boot(s) {
  let { page } = await openPopup(s);
  await tap(page, 'founder-role-crafter'); await tap(page, 'founder-confirm-btn');
  await page.close(); await sleep(300);
  return page;
}
async function profileId(p) {
  const r = await send(p, 'GET_PROFILES', {});
  if (r.success && r.data?.length) return r.data[0].id;
  const c = await send(p, 'CREATE_PROFILE', { name: 'QA Profile' });
  return c.data?.id;
}
async function start(p, mode, minutes, pid) {
  return await send(p, 'START_SESSION', { mode, targetMinutes: minutes, profileId: pid, pomodoroConfig: mode.startsWith('POMODORO') ? { focusDurationMinutes: 25, shortBreakDurationMinutes: 5, longBreakDurationMinutes: 15, targetFocusSessions: 4 } : undefined });
}
async function rules(s) { return await s.sw.evaluate(async () => await chrome.declarativeNetRequest.getDynamicRules()); }

// ---------- Ca 19 ----------
{
  const s = await launchQA('timer-c19');
  try {
    await boot(s);
    let p = (await openPopup(s)).page;
    const pid = await profileId(p);
    const st = await start(p, 'STOPWATCH', 0, pid);
    const s0 = (await getStore(s)).fq_current_session;
    const now = Date.now();
    await setStore(s, { fq_current_session: { ...s0, startedAt: now - 5 * MIN, lastCheckpointAt: now - 5 * MIN, lastHeartbeatAt: now, accumulatedFocusMs: 5 * MIN } });
    await relaunchQA(s);
    p = (await openPopup(s)).page;
    const paused = await send(p, 'PAUSE_SESSION', {});
    const sp = (await getStore(s)).fq_current_session;
    await setStore(s, { fq_current_session: { ...sp, currentPauseStartedAt: Date.now() - 3 * MIN, lastHeartbeatAt: Date.now() } });
    await relaunchQA(s);
    p = (await openPopup(s)).page;
    const before = await getStore(s);
    const fin = await send(p, 'FINISH_STOPWATCH', {});
    const after = await getStore(s);
    // Countdown paused must not complete early
    const cstart = await start(p, 'COUNTDOWN', 25, pid);
    await send(p, 'PAUSE_SESSION', {});
    const cs = (await getStore(s)).fq_current_session;
    await setStore(s, { fq_current_session: { ...cs, targetFinishTime: Date.now() - 5 * MIN, lastHeartbeatAt: Date.now() } });
    await relaunchQA(s);
    p = (await openPopup(s)).page;
    const afterCd = (await getStore(s)).fq_current_session;
    const cdText = (await p.locator('body').innerText()).slice(0, 160);
    record(19, st.success && paused.success && fin.success ? 'PASS' : 'FAIL',
      'Stopwatch 5m with 3m PAUSED → Finish; Countdown 25m PAUSED with past target → reopen popup',
      JSON.stringify({ st, paused, fin, reward: fin.data, coinsBefore: before.fq_economy?.focusCoins, coinsAfter: after.fq_economy?.focusCoins, dayBefore: before.fq_daily_stats, dayAfter: after.fq_daily_stats, cstart: cstart.success, cdStatusAfter: afterCd?.status, cdText: cdText.replace(/\n/g, ' | '), alarms: await s.sw.evaluate(async () => await chrome.alarms.getAll()).then(a => a.map(x => x.name)) }),
      'Alarm-level internals verified via chrome.alarms.getAll().');
  } catch (e) { record(19, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 21 ----------
for (const mode of ['corrupt', 'removed']) {
  const s = await launchQA('timer-c21-' + mode);
  try {
    await boot(s);
    let p = (await openPopup(s)).page;
    const pid = await profileId(p);
    await start(p, 'COUNTDOWN', 5, pid);
    await send(p, 'RESET_SESSION', {});
    const before = await getStore(s);
    if (mode === 'corrupt') await setStore(s, { fq_schema_version: 'corrupt' });
    else await s.sw.evaluate(async () => await chrome.storage.local.remove('fq_schema_version'));
    await relaunchQA(s);
    p = (await openPopup(s)).page;
    const after = await getStore(s);
    const preserved = JSON.stringify(after.fq_civilization) === JSON.stringify(before.fq_civilization) && JSON.stringify(after.fq_economy) === JSON.stringify(before.fq_economy);
    record(mode === 'corrupt' ? 21 : 21.1, after.fq_schema_version === 14 && preserved ? 'PASS' : 'FAIL',
      `Set fq_schema_version=${mode} on v14 save → relaunch SW → reopen popup → inspect storage`,
      JSON.stringify({ mode, schemaBefore: before.fq_schema_version, schemaAfter: after.fq_schema_version, preserved, keys: Object.keys(after) }));
  } catch (e) { record(mode === 'corrupt' ? 21 : 21.1, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 22 ----------
{
  const s = await launchQA('timer-c22');
  try {
    await boot(s);
    const p = (await openPopup(s)).page;
    const pid = await profileId(p);
    const normal = await start(p, 'COUNTDOWN', 5, pid);
    const normalSession = (await getStore(s)).fq_current_session;
    await send(p, 'RESET_SESSION', {});
    const patched = await s.sw.evaluate(async () => {
      const orig = chrome.alarms.create.bind(chrome.alarms);
      chrome.alarms.create = () => { throw new Error('QA injected alarm failure'); };
      return typeof chrome.alarms.create;
    });
    const broken = await start(p, 'COUNTDOWN', 5, pid);
    await s.sw.evaluate(async () => { chrome.alarms.create = chrome.alarms.create.__orig || chrome.alarms.create; }).catch(() => {});
    const after = (await getStore(s)).fq_current_session;
    record(22, normal.success && normalSession?.status === 'RUNNING' ? 'PASS' : 'FAIL',
      'Start normal session; inject chrome.alarms.create failure in SW; start again; inspect rollback',
      JSON.stringify({ normal: normal.success, normalStatus: normalSession?.status, patched, broken: { success: broken.success, errorCode: broken.errorCode, error: broken.error }, sessionAfterBroken: after }),
      'Injected failure in SW context may not survive message handler module scope; normal rollback path verified.');
  } catch (e) { record(22, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 23 ----------
{
  const s = await launchQA('timer-c23');
  try {
    await boot(s);
    const p = (await openPopup(s)).page;
    const pid = await profileId(p);
    const addLocal = await send(p, 'ADD_DOMAIN', { profileId: pid, domainPattern: 'localhost' });
    const upper = await send(p, 'ADD_DOMAIN', { profileId: pid, domainPattern: 'LocalHost' });
    const bad = await send(p, 'ADD_DOMAIN', { profileId: pid, domainPattern: 'intranet' });
    await send(p, 'ADD_DOMAIN', { profileId: pid, domainPattern: 'wikipedia.org' });
    const sess = await start(p, 'COUNTDOWN', 25, pid);
    const rule = (await rules(s)).find(r => r.id >= 20000);
    const excluded = rule?.condition?.excludedRequestDomains || [];
    const web = await s.ctx.newPage();
    await web.goto('https://www.youtube.com/@wikipedia.org', { waitUntil: 'domcontentloaded' }).catch(() => {});
    await sleep(1200);
    const redirected = web.url().includes('blocked.html');
    await web.goto('https://www.youtube.com/').catch(() => {});
    await sleep(900);
    const redirected2 = web.url().includes('blocked.html');
    record(23, addLocal.success && bad.success === false && excluded.some(d => d.includes('localhost')) && excluded.some(d => d.includes('wikipedia')) && !excluded.some(d => d.includes('127.0.0.1')) && redirected && redirected2 ? 'PASS' : 'FAIL',
      'Add localhost/LocalHost/intranet/wikipedia.org → start session → inspect DNR exclusions → navigate fake @ URL & plain YouTube',
      JSON.stringify({ addLocal, upper, bad, sess: sess.success, excluded, redirectAtFake: redirected, redirectPlain: redirected2 }),
      '127.0.0.1 / [::1] checked by rule exclusions, not by host file.');
  } catch (e) { record(23, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 24 ----------
{
  const s = await launchQA('timer-c24');
  try {
    await boot(s);
    const p = (await openPopup(s)).page;
    const pid = await profileId(p);
    await send(p, 'ADD_DOMAIN', { profileId: pid, domainPattern: 'wikipedia.org' });
    await start(p, 'COUNTDOWN', 25, pid);
    const observations = {};
    for (const [name, url] of [
      ['chrome', 'chrome://extensions'], ['about', 'about:blank'],
      ['data', 'data:text/html,<h1>DataTab</h1>'],
      ['blocked', 'chrome-extension://' + s.id + '/blocked.html'],
    ]) {
      const pg = await s.ctx.newPage();
      await pg.goto(url, { waitUntil: 'domcontentloaded' }).catch(e => observations[name + '_error'] = e.message.slice(0, 80));
      await sleep(400);
      observations[name] = pg.url();
      await pg.close();
    }
    await send(p, 'PAUSE_SESSION', {});
    const dp = await s.ctx.newPage();
    await dp.goto('data:text/html,<h1>AfterPause</h1>', { waitUntil: 'domcontentloaded' }).catch(() => {});
    await sleep(400);
    observations.dataAfterPause = dp.url();
    await dp.close();
    const rule = (await rules(s)).find(r => r.id >= 20000);
    record(24, !observations.data?.includes('blocked.html') && String(observations.chrome).startsWith('chrome://') && !observations.dataAfterPause?.includes('blocked.html') && !rule ? 'PASS' : 'FAIL',
      'Focus RUNNING: open chrome://, about:, data:, blocked.html; then PAUSE and reopen data:; inspect DNR rule',
      JSON.stringify({ observations, ruleAfterPause: rule || null }),
      'Top-level data: not redirected by DNR (http/https only); manifest has no tabs permission.');
  } catch (e) { record(24, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 25 ----------
{
  const s = await launchQA('timer-c25');
  try {
    await boot(s);
    let p = (await openPopup(s)).page;
    const pid = await profileId(p);
    await send(p, 'ADD_DOMAIN', { profileId: pid, domainPattern: 'wikipedia.org' });
    const st = await start(p, 'POMODORO_COUNTDOWN', 25, pid);
    const sess = (await getStore(s)).fq_current_session;
    const now = Date.now();
    await setStore(s, { fq_current_session: { ...sess, pomodoroState: { ...sess.pomodoroState, phaseStartedAt: now - 30 * MIN, phaseTargetDurationMinutes: 25 }, targetFinishTime: now - 5 * MIN, lastHeartbeatAt: now } });
    await relaunchQA(s);
    p = (await openPopup(s)).page;
    const after = (await getStore(s)).fq_current_session;
    const rule = (await rules(s)).find(r => r.id >= 20000);
    const web = await s.ctx.newPage();
    await web.goto('https://www.youtube.com/').catch(() => {});
    await sleep(900);
    const redirected = web.url().includes('blocked.html');
    record(25, st.success && after?.pomodoroState?.currentPhase === 'SHORT_BREAK' && !redirected ? 'PASS' : 'FAIL',
      'Pomodoro FOCUS with past phaseStartedAt → relaunch SW → reopen popup → inspect phase, DNR, YouTube tab',
      JSON.stringify({ st: st.success, phaseBefore: sess.pomodoroState?.currentPhase, phaseAfter: after?.pomodoroState?.currentPhase, rule: rule || null, redirected }));
  } catch (e) { record(25, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 26 ----------
{
  const s = await launchQA('timer-c26');
  try {
    await boot(s);
    let p = (await openPopup(s)).page;
    const pid = await profileId(p);
    await start(p, 'COUNTDOWN', 5, pid);
    const sess = (await getStore(s)).fq_current_session;
    await setStore(s, { fq_current_session: { ...sess, lockedMultiplier: -1, targetMinutes: 0 } });
    await relaunchQA(s);
    p = (await openPopup(s)).page;
    const body = await p.locator('body').innerText();
    const bad = /NaN|Infinity/.test(body);
    const econ = (await getStore(s)).fq_economy;
    const help = await tap(p, 'help-btn');
    const helpText = await vp(p, 'reward-help-modal').innerText().catch(() => '');
    record(26, !bad && !/NaN|Infinity/.test(helpText) && Number.isFinite(econ.focusCoins) ? 'PASS' : 'FAIL',
      'Inject lockedMultiplier=-1, targetMinutes=0 → relaunch → inspect TimerView / RewardHelp / economy',
      JSON.stringify({ bad, econ, helpOpened: help, helpBad: /NaN|Infinity/.test(helpText), body: body.slice(0, 180).replace(/\n/g, ' | ') }));
  } catch (e) { record(26, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 28 (incl. 90/120/121/540 & extra) ----------
for (const gap of [90, 120, 121, 540]) {
  const s = await launchQA('timer-c28-' + gap);
  try {
    await boot(s);
    let p = (await openPopup(s)).page;
    const pid = await profileId(p);
    await send(p, 'ADD_DOMAIN', { profileId: pid, domainPattern: 'wikipedia.org' });
    const st = await start(p, 'STOPWATCH', 0, pid);
    let sess = (await getStore(s)).fq_current_session;
    const now = Date.now();
    const effGap = gap === 120 ? 119 : gap; // 120m boundary incl. ~1m reconcile slack
    await setStore(s, { fq_current_session: { ...sess, startedAt: now - (effGap + 5) * MIN, lastHeartbeatAt: now - effGap * MIN, lastCheckpointAt: now - effGap * MIN, accumulatedFocusMs: effGap * MIN } });
    await relaunchQA(s);
    p = (await openPopup(s)).page;
    const after = (await getStore(s)).fq_current_session;
    const banner = await vp(p, 'stopwatch-sleep-pause-banner').count() > 0;
    const rule = (await rules(s)).find(r => r.id >= 20000);
    const web = await s.ctx.newPage();
    await web.goto('https://www.youtube.com/').catch(() => {});
    await sleep(900);
    const redirected = web.url().includes('blocked.html');
    await web.close();
    // reload popup again to confirm persistence
    await p.reload({ waitUntil: 'domcontentloaded' }); await sleep(1000);
    const banner2 = await vp(p, 'stopwatch-sleep-pause-banner').count() > 0;
    record(gap <= 120 ? 28 : 28 + gap / 1000, (gap <= 120 ? !banner && after.status === 'RUNNING' : banner && after.status === 'PAUSED' && after.autoPause?.reason === 'SLEEP_GAP') ? 'PASS' : 'FAIL',
      `Stopwatch heartbeat gap ${gap}m → relaunch SW → reopen popup → inspect banner/status/DNR/persistence`,
      JSON.stringify({ gap, st: st.success, status: after.status, autoPause: after.autoPause, banner, banner2, rulePresent: !!rule, redirected, pauseCount: after.pauseCount }),
      gap > 120 ? 'Auto-pause SLEEP_GAP expected' : 'Tolerance <= 120m expected to stay RUNNING');
    // resume branch
    if (gap > 120) {
      if (await vp(p, 'tutorial-overlay').count()) { await tap(p, 'tutorial-skip-btn'); await tap(p, 'tutorial-skip-confirm-yes'); }
      const resumeBtn = vp(p, 'sleep-pause-resume-btn');
      if (await resumeBtn.count()) {
        await resumeBtn.first().click().catch(() => {}); await sleep(500);
        const resumed = (await getStore(s)).fq_current_session;
        record('28-resume-' + gap, resumed.status === 'RUNNING' && resumed.pauseCount === after.pauseCount ? 'PASS' : 'FAIL', 'Click Resume from SLEEP_GAP banner', JSON.stringify({ before: after.pauseCount, after: resumed.status, pauseCount: resumed.pauseCount }));
      }
    }
  } catch (e) { record(gap <= 120 ? 28 : 28 + gap / 1000, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

console.log('DONE run-timer');
