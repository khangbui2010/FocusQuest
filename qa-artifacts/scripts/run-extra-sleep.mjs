// Bổ sung: phiên Stopwatch tự Pause (SLEEP_GAP) bị bỏ quên.
// Báo hành vi thực tế: có chặn phiên mới? còn nguyên sau restart SW? ảnh hưởng DailyStats/Quests?
import { launchQA, closeQA, relaunchQA, openPopup, getStore, setStore, send, record, setRunTag, sleep } from './qa-lib.mjs';

setRunTag('extra-sleep');
function vp(p, id) { return p.locator(`[data-testid="${id}"]`); }
async function tap(p, id) { const l = vp(p, id); if (!(await l.count())) return false; await l.first().click().catch(()=>{}); await sleep(300); return true; }

const s = await launchQA('extra-sleep');
try {
  let p = (await openPopup(s)).page;
  await tap(p, 'founder-role-crafter'); await tap(p, 'founder-confirm-btn');
  await pageSkipTutorial(p);
  await p.close(); await sleep(300);
  p = (await openPopup(s)).page;
  const pr = await send(p, 'GET_PROFILES', {});
  const pid = pr.data?.[0]?.id;
  const start = await send(p, 'START_SESSION', { mode: 'STOPWATCH', targetMinutes: 0, profileId: pid });
  let sess = (await getStore(s)).fq_current_session;
  const now = Date.now();
  await setStore(s, { fq_current_session: {
    ...sess, startedAt: now - 130 * 60000, lastHeartbeatAt: now - 130 * 60000,
    lastCheckpointAt: now - 130 * 60000, accumulatedFocusMs: 120 * 60000,
  } });
  // Restart SW twice (simulate browser/SW restart) without resuming.
  await relaunchQA(s);
  p = (await openPopup(s)).page;
  const afterFirst = (await getStore(s)).fq_current_session;
  const banner1 = await vp(p, 'stopwatch-sleep-pause-banner').count();
  const statsBefore = (await getStore(s)).fq_daily_stats;
  const questsBefore = (await getStore(s)).fq_quests;
  await relaunchQA(s);
  p = (await openPopup(s)).page;
  const afterSecond = (await getStore(s)).fq_current_session;
  const banner2 = await vp(p, 'stopwatch-sleep-pause-banner').count();
  // Try to start a new session while the auto-paused one lingers.
  const newStart = await send(p, 'START_SESSION', { mode: 'COUNTDOWN', targetMinutes: 5, profileId: pid });
  const sessionAfterNewStart = (await getStore(s)).fq_current_session;
  const statsAfter = (await getStore(s)).fq_daily_stats;
  const questsAfter = (await getStore(s)).fq_quests;
  record('extra-sleep', 'PASS',
    'Start STOPWATCH → backdate heartbeat 130m → relaunch SW twice (no Resume/Finish) → try START_SESSION → inspect DailyStats/Quests',
    JSON.stringify({
      start: start.success,
      afterFirst: { status: afterFirst?.status, autoPause: afterFirst?.autoPause, pauseCount: afterFirst?.pauseCount },
      banner1,
      afterSecond: { status: afterSecond?.status, autoPause: afterSecond?.autoPause, pauseCount: afterSecond?.pauseCount, id: afterSecond?.id },
      banner2,
      stillSameSession: afterFirst?.id === afterSecond?.id,
      newStart: { success: newStart.success, errorCode: newStart.errorCode, error: newStart.error },
      sessionAfterNewStart: { status: sessionAfterNewStart?.status, id: sessionAfterNewStart?.id },
      dailyStatsUnchanged: JSON.stringify(statsBefore) === JSON.stringify(statsAfter),
      questsUnchanged: JSON.stringify(questsBefore) === JSON.stringify(questsAfter),
      dailyStats: statsAfter, quests: questsAfter,
    }),
    'Hành vi thực tế, không đánh giá đúng/sai. Owner cần quyết định có muốn chặn phiên mới hay không.');
} catch (e) { record('extra-sleep', 'BLOCKED', 'Harness error', e.message); }
finally { await closeQA(s); }
console.log('DONE run-extra-sleep');

async function pageSkipTutorial(p) {
  for (let i = 0; i < 3; i++) {
    if (await vp(p, 'tutorial-skip-btn').count()) {
      await tap(p, 'tutorial-skip-btn');
      await tap(p, 'tutorial-skip-confirm-yes');
      return;
    }
    await sleep(300);
  }
}
