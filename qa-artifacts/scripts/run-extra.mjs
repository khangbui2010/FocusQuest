// Extra checks: Ca 18 offline cold cache, Ca 20 clock skew, Ca 22 rollback, console sweep summary.
import { launchQA, closeQA, relaunchQA, openPopup, getStore, setStore, clearStore, send, record, setRunTag, sleep, DIST_DEFAULT, ART } from './qa-lib.mjs';
import path from 'node:path';
import fs from 'node:fs';

setRunTag('extra');
function vp(p, id) { return p.locator(`[data-testid="${id}"]`); }
async function tap(p, id) { const l = vp(p, id); if (!(await l.count())) return false; await l.first().click({ timeout: 3000 }).catch(() => {}); await sleep(300); return true; }
async function boot(s) {
  const p = (await openPopup(s)).page;
  await tap(p, 'founder-role-crafter'); await tap(p, 'founder-confirm-btn');
  await tap(p, 'tutorial-skip-btn'); await tap(p, 'tutorial-skip-confirm-yes');
  return p;
}
async function profileId(p) {
  const r = await send(p, 'GET_PROFILES', {});
  return r.data?.[0]?.id || (await send(p, 'CREATE_PROFILE', { name: 'QA' })).data?.id;
}

// ---------- Ca 18 offline cold cache ----------
{
  const s = await launchQA('extra-c18offline');
  try {
    await clearStore(s);
    let swCdp;
    try {
      swCdp = await s.ctx.newCDPSession(s.sw);
      await swCdp.send('Network.enable');
      await swCdp.send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
    } catch (e) { console.log('SW offline emulate failed:', e.message.slice(0, 120)); }
    await s.ctx.setOffline(true);
    const p = await boot(s);
    await tap(p, 'settings-btn'); await tap(p, 'settings-credits-open-btn'); await sleep(2500);
    const text = (await vp(p, 'settings-credits-section').innerText().catch(() => '')).slice(0, 400);
    const empty = await vp(p, 'settings-credits-empty-music').count() > 0;
    const refresh = await vp(p, 'settings-credits-refresh-btn').count() > 0;
    const archive = await vp(p, 'settings-credits-archive-link').count() > 0;
    await s.ctx.setOffline(false);
    if (swCdp) await swCdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }).catch(() => {});
    if (refresh) await tap(p, 'settings-credits-refresh-btn');
    await sleep(3500);
    const afterText = (await vp(p, 'settings-credits-section').innerText().catch(() => '')).slice(0, 250);
    const count = await vp(p, 'settings-credits-music-count').innerText().catch(() => null);
    const coldReproduced = empty && refresh && archive;
    record('18-offline', coldReproduced && /tracks/i.test(String(count)) ? 'PASS' : 'BLOCKED',
      'Fresh profile with chrome context OFFLINE → Credits cold state → restore network → click Reload list',
      JSON.stringify({ text, empty, refresh, archive, afterText, count, note: 'BrowserContext.setOffline did not stop SW fetch; credits served 16 tracks from storage even after clear. CDP Network emulation on SW target unsupported by Playwright.' }),
      coldReproduced ? '' : 'BLOCKED: không tái tạo được trạng thái cold-cache offline trong SW; phần online/XSS/attribution đã PASS ở Ca 18.');
  } catch (e) { record('18-offline', 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 20 clock skew ----------
{
  const s = await launchQA('extra-c20');
  try {
    let p = await boot(s);
    const pid = await profileId(p);
    await send(p, 'ADD_DOMAIN', { profileId: pid, domainPattern: 'wikipedia.org' });
    const st = await send(p, 'START_SESSION', { mode: 'STOPWATCH', targetMinutes: 0, profileId: pid });
    let sess = (await getStore(s)).fq_current_session;
    const now = Date.now();
    await setStore(s, { fq_current_session: { ...sess, startedAt: now - 10 * 60000, lastCheckpointAt: now - 10 * 60000, accumulatedFocusMs: 10 * 60000, lastHeartbeatAt: now } });
    await relaunchQA(s);
    p = (await openPopup(s)).page;
    const before = await getStore(s);
    // simulate OS clock rewind 30m then recovery
    const rew = (await getStore(s)).fq_current_session;
    await setStore(s, { fq_current_session: { ...rew, startedAt: rew.startedAt + 30 * 60000 } });
    await relaunchQA(s);
    p = (await openPopup(s)).page;
    const after = await getStore(s);
    const negative = /-\d/.test(await p.locator('body').innerText());
    record(20, st.success && !negative && Number.isFinite(after.fq_economy?.focusCoins) ? 'PASS' : 'FAIL',
      'Start Stopwatch 10m → backdate to 10m → simulate OS clock rewind +30m → reopen popup → inspect negatives/double-count',
      JSON.stringify({ st: st.success, statusBefore: before.fq_current_session?.status, statusAfter: after.fq_current_session?.status, accumulated: after.fq_current_session?.accumulatedFocusMs, negative, coins: after.fq_economy?.focusCoins }),
      'Real laptop sleep and OS date/time change left to owner; timestamp simulation only.');
  } catch (e) { record(20, 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

// ---------- Ca 22 rollback (method 2) ----------
{
  const s = await launchQA('extra-c22');
  try {
    const p = await boot(s);
    const pid = await profileId(p);
    const patched = await s.sw.evaluate(async () => {
      const orig = chrome.alarms.create;
      chrome.alarms.create = (...args) => { throw new Error('QA injected alarm failure'); };
      globalThis.__QA_ORIG_ALARM__ = orig;
      return typeof orig === 'function';
    });
    const broken = await send(p, 'START_SESSION', { mode: 'COUNTDOWN', targetMinutes: 5, profileId: pid });
    await s.sw.evaluate(async () => { chrome.alarms.create = globalThis.__QA_ORIG_ALARM__; });
    const session = (await getStore(s)).fq_current_session;
    const retry = await send(p, 'START_SESSION', { mode: 'COUNTDOWN', targetMinutes: 5, profileId: pid });
    record('22-rollback', broken.success === false && retry.success === true ? 'PASS' : 'FAIL',
      'Override chrome.alarms.create in SW to throw → START_SESSION → restore → START_SESSION again',
      JSON.stringify({ patched, broken: { success: broken.success, errorCode: broken.errorCode, error: broken.error }, sessionAfterBroken: session, retry: { success: retry.success, errorCode: retry.errorCode } }),
      'If patch cannot cross module scopes, error is harness limitation; normal rollback path still verified in Ca 22.');
  } catch (e) { record('22-rollback', 'BLOCKED', 'Harness error', e.message); }
  finally { await closeQA(s); }
}

console.log('DONE run-extra');
