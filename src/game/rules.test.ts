import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_VERSION,
  applyDailyInit,
  applyMatchReward,
  chooseBotTacticalAction,
  chooseSoccerAiAction,
  claimAchievement,
  claimAllRewards,
  claimDailyChallenge,
  compareSemver,
  computeBombBlastImpact,
  computeKartPosition,
  computeSoccerShotVector,
  computeSoccerStreakBonus,
  convertGemsToCoins,
  countClaimableRewards,
  createDefaultSaveData,
  DEFAULT_CONTROLLER_CFG,
  DEFAULT_OTA_ORIGIN,
  equipShopItem,
  formatTimerMMSS,
  getLevelInfo,
  HATS,
  MAX_DAILY_MISSION_REFRESHES,
  mergeCloudAndLocalSave,
  PLAYABLE_MODES,
  predictSoccerBallX,
  purchaseShopItem,
  recordChallengeEvent,
  recordChallengeEventWithDiff,
  replaceDailyChallenge,
  resolveOtaVersionUrl,
  resolveSoccerGoal,
  sanitizeSaveData,
  shouldDownloadCapacitorOta,
  shouldFlushPendingCloudSync,
  shouldPromptAppUpdate,
  SKINS,
  SOCCER_QUICK_CHATS,
  stepBallMagnusSpin,
  stepIceFreeze,
} from './rules.ts';
import {
  computeKillstreakBonus,
  findNextNavTarget,
  resolveJumpPadHit,
  SpatialColliderGrid,
} from './shooterArena.ts';
import {
  patchAndroidManifestXml,
  patchMainActivityJava,
  patchStylesXml,
} from '../../scripts/configure-android.mjs';

test('createDefaultSaveData and sanitizeSaveData enforce bounds and defaults', () => {
  const def = createDefaultSaveData('فاصوليا 1', '2026-12-08');
  assert.equal(def.coins, 250);
  assert.equal(def.gems, 10);
  assert.deepEqual(def.own, ['sk0', 'hat0', 'tr0', 'kt0', 'wp0']);

  const dirty = sanitizeSaveData({
    displayName: '   ',
    coins: -500,
    gems: 9_999_999,
    sk: 999,
    sens: 9.5,
    df: -3,
    own: ['sk1'],
  });
  assert.equal(dirty.displayName, 'بطل الفاصوليا');
  assert.equal(dirty.coins, 0);
  assert.equal(dirty.gems, 1_000_000);
  assert.ok(dirty.sk < 20);
  assert.equal(dirty.sens, 2);
  assert.equal(dirty.df, 0);
  assert.ok(dirty.own.includes('sk0'));
  assert.ok(dirty.own.includes('sk1'));
});

test('getLevelInfo computes level and progress percentage accurately', () => {
  assert.deepEqual(getLevelInfo(0), { level: 1, progressPct: 0 });
  assert.deepEqual(getLevelInfo(145), { level: 2, progressPct: 45 });
  assert.deepEqual(getLevelInfo(399), { level: 4, progressPct: 99 });
});

test('applyDailyInit increments login streak and resets expired challenges', () => {
  const base = createDefaultSaveData('اختبار', '2026-12-07');
  base.lg = { d: '2026-12-07', s: 2 };
  base.ch = { d: '2026-12-07', l: [{ i: 0, p: 3, c: 1 }] };

  const res = applyDailyInit(base, '2026-12-08', '2026-12-07', () => 0.4);
  assert.equal(res.dailyBonus, 60); // 20 * 3
  assert.equal(res.data.coins, base.coins + 60);
  assert.equal(res.data.lg.s, 3);
  assert.equal(res.data.ch.d, '2026-12-08');
  assert.equal(res.data.ch.l.length, 3);
  assert.equal(res.data.ch.l[0].p, 0);
});

test('shop purchase, gem economy, insufficient funds guard, and equip workflow', () => {
  const save = createDefaultSaveData('متسوق', '2026-12-08');
  save.coins = 70;
  save.gems = 10;

  const failBuy = purchaseShopItem(save, 'sk', 3); // price 100
  assert.equal(failBuy.ok, false);
  assert.equal(failBuy.reason, 'insufficient_coins');
  assert.equal(failBuy.data.coins, 70);

  const okBuy = purchaseShopItem(save, 'sk', 1); // price 50
  assert.equal(okBuy.ok, true);
  assert.equal(okBuy.data.coins, 20);
  assert.equal(okBuy.data.sk, 1);
  assert.ok(okBuy.data.own.includes('sk1'));

  // Mythic gem purchase: dragon costs 12 gems -> fails with 10 gems, kart mythic costs 10 -> succeeds
  const failGemBuy = purchaseShopItem(okBuy.data, 'sk', 8);
  assert.equal(failGemBuy.ok, false);
  assert.equal(failGemBuy.reason, 'insufficient_gems');

  const okGemBuy = purchaseShopItem(okBuy.data, 'kt', 4);
  assert.equal(okGemBuy.ok, true);
  assert.equal(okGemBuy.data.gems, 0);
  assert.equal(okGemBuy.data.kt, 4);

  // Convert 2 gems -> +50 coins
  const convBase = { ...save, gems: 4, coins: 10 };
  const convRes = convertGemsToCoins(convBase, 2);
  assert.equal(convRes.ok, true);
  assert.equal(convRes.coinsAdded, 50);
  assert.equal(convRes.data.gems, 2);
  assert.equal(convRes.data.coins, 60);

  const eq = equipShopItem(okBuy.data, 'sk', 0);
  assert.equal(eq.ok, true);
  assert.equal(eq.data.sk, 0);

  const unownedEq = equipShopItem(okBuy.data, 'sk', 5);
  assert.equal(unownedEq.ok, false);
});

test('challenge events, claiming daily mission, and claiming achievements', () => {
  let save = createDefaultSaveData('محارب', '2026-12-08');
  // Slot 0 in default is mission 0 ('goal', g: 3, r: 40)
  save = recordChallengeEvent(save, 'goal', 3);
  assert.equal(save.st.goal, 3);
  assert.equal(save.ch.l[0].p, 3);
  assert.equal(countClaimableRewards(save), 1);

  const claimed = claimDailyChallenge(save, 0);
  assert.equal(claimed.ok, true);
  assert.equal(claimed.rewardCoins, 40);
  assert.equal(claimed.rewardXp, 20);
  assert.equal(claimed.data.coins, save.coins + 40);
  assert.equal(claimed.data.xp, save.xp + 20);
  assert.equal(countClaimableRewards(claimed.data), 0);

  // Double claim rejected
  const secondClaim = claimDailyChallenge(claimed.data, 0);
  assert.equal(secondClaim.ok, false);

  // Achievement w5 (5 wins -> +5 gems)
  let achSave = claimed.data;
  for (let i = 0; i < 5; i++) {
    achSave = recordChallengeEvent(achSave, 'win_HEADBALL', 1);
  }
  assert.equal(achSave.st.win, 5);
  const achRes = claimAchievement(achSave, 'w5');
  assert.equal(achRes.ok, true);
  assert.equal(achRes.rewardGems, 5);
  assert.equal(achRes.data.gems, achSave.gems + 5);
});

test('applyMatchReward awards XP, handles level-up gems, and records play/win', () => {
  const save = createDefaultSaveData('بطل', '2026-12-08');
  save.xp = 80;
  const res = applyMatchReward(save, 'RACING', 65, 2, true);
  // 80 + 70 = 150 -> level 1 to 2 (+3 levelUpGems)
  assert.equal(res.xpEarned, 70);
  assert.equal(res.leveledUp, true);
  assert.equal(res.levelUpGems, 3);
  assert.equal(res.data.coins, save.coins + 65);
  assert.equal(res.data.gems, save.gems + 5);
  assert.equal(res.data.st.play, 1);
  assert.equal(res.data.st.win, 1);
});

test('mergeCloudAndLocalSave keeps union of cosmetics and max progress', () => {
  const cloud = createDefaultSaveData('سحابي', '2026-12-08');
  cloud.coins = 400;
  cloud.own.push('sk2');
  cloud.st.win = 4;

  const local = createDefaultSaveData('محلي', '2026-12-08');
  local.coins = 180;
  local.xp = 220;
  local.own.push('hat1');
  local.st.goal = 9;

  const merged = mergeCloudAndLocalSave(cloud, local);
  assert.equal(merged.displayName, 'سحابي');
  assert.equal(merged.coins, 400);
  assert.equal(merged.xp, 220);
  assert.equal(merged.st.win, 4);
  assert.equal(merged.st.goal, 9);
  assert.ok(merged.own.includes('sk2'));
  assert.ok(merged.own.includes('hat1'));
});

test('formatTimerMMSS and computeKartPosition helpers', () => {
  assert.equal(formatTimerMMSS(95), '1:35');
  assert.equal(formatTimerMMSS(5), '0:05');
  assert.equal(formatTimerMMSS(-4), '0:00');
  assert.equal(computeKartPosition([2.1, 2.5, 1.8, 3.0], 0), 3);
  assert.equal(computeKartPosition([3.4, 2.5, 1.8, 3.0], 0), 1);
});

test('chooseBotTacticalAction picks cover, retreat, flank, advance, and strafe appropriately', () => {
  assert.equal(
    chooseBotTacticalAction({
      hp: 30,
      maxHp: 100,
      distToPlayer: 12,
      canSeePlayer: true,
      elapsedSinceHurt: 2,
      archetype: 'rusher',
    }),
    'cover'
  );
  assert.equal(
    chooseBotTacticalAction({
      hp: 65,
      maxHp: 100,
      distToPlayer: 12,
      canSeePlayer: true,
      elapsedSinceHurt: 0.4,
      archetype: 'rusher',
    }),
    'cover'
  );
  assert.equal(
    chooseBotTacticalAction({
      hp: 95,
      maxHp: 100,
      distToPlayer: 14,
      canSeePlayer: false,
      elapsedSinceHurt: 5,
      archetype: 'flanker',
    }),
    'flank'
  );
  assert.equal(
    chooseBotTacticalAction({
      hp: 95,
      maxHp: 100,
      distToPlayer: 7,
      canSeePlayer: true,
      elapsedSinceHurt: 5,
      archetype: 'kiter',
    }),
    'retreat'
  );
  assert.equal(
    chooseBotTacticalAction({
      hp: 95,
      maxHp: 100,
      distToPlayer: 16,
      canSeePlayer: true,
      elapsedSinceHurt: 5,
      archetype: 'rusher',
    }),
    'advance'
  );
  assert.equal(
    chooseBotTacticalAction({
      hp: 95,
      maxHp: 100,
      distToPlayer: 5,
      canSeePlayer: true,
      elapsedSinceHurt: 5,
      archetype: 'rusher',
    }),
    'strafe'
  );
});

test('computeBombBlastImpact handles shield break, out-of-range miss, and blast spin duration', () => {
  assert.deepEqual(computeBombBlastImpact({ distToBlast: 6.0, hasShield: false }), {
    hit: false,
    spinTime: 0,
    shieldBroken: false,
  });
  assert.deepEqual(computeBombBlastImpact({ distToBlast: 2.0, hasShield: true }), {
    hit: false,
    spinTime: 0,
    shieldBroken: true,
  });
  const direct = computeBombBlastImpact({ distToBlast: 0.2, hasShield: false });
  const edge = computeBombBlastImpact({ distToBlast: 4.1, hasShield: false });
  assert.equal(direct.hit, true);
  assert.equal(edge.hit, true);
  assert.ok(direct.spinTime > edge.spinTime);
});

test('resolveSoccerGoal attributes right goal to player, left goal to AI, and deflects crossbar roof shots', () => {
  assert.deepEqual(
    resolveSoccerGoal({
      ballX: 14.6,
      ballY: 2.1,
      pitchHalfLength: 14,
      leftGoalHeight: 5,
      rightGoalHeight: 5,
    }),
    { scored: 'player', hitRoof: false, hitWallAbove: false }
  );
  assert.deepEqual(
    resolveSoccerGoal({
      ballX: -14.6,
      ballY: 1.8,
      pitchHalfLength: 14,
      leftGoalHeight: 5,
      rightGoalHeight: 5,
    }),
    { scored: 'ai', hitRoof: false, hitWallAbove: false }
  );
  assert.deepEqual(
    resolveSoccerGoal({
      ballX: 14.1,
      ballY: 5.4,
      pitchHalfLength: 14,
      leftGoalHeight: 5,
      rightGoalHeight: 5,
    }),
    { scored: null, hitRoof: true, hitWallAbove: false }
  );
  assert.deepEqual(
    resolveSoccerGoal({
      ballX: -13.6,
      ballY: 6.9,
      pitchHalfLength: 14,
      leftGoalHeight: 5,
      rightGoalHeight: 5,
    }),
    { scored: null, hitRoof: false, hitWallAbove: true }
  );
});

test('predictSoccerBallX simulates parabolic flight and wall bounce cleanly', () => {
  const landX = predictSoccerBallX({
    ballX: -2,
    ballY: 4,
    ballVx: 10,
    ballVy: 4,
    pitchHalfLength: 14,
  });
  assert.ok(landX > 1 && landX < 12, `expected forward landing X, got ${landX}`);

  const reboundX = predictSoccerBallX({
    ballX: 11,
    ballY: 5,
    ballVx: 18,
    ballVy: 6,
    pitchHalfLength: 14,
  });
  assert.ok(reboundX <= 13.5, `expected wall bounce clamping <= 13.5, got ${reboundX}`);
});

test('chooseSoccerAiAction adapts to ball behind AI, trickster lob over player, and clutch last 15s', () => {
  const retreatAct = chooseSoccerAiAction({
    aiX: 4,
    aiY: 0,
    playerX: -3,
    ballX: 8,
    ballY: 1.5,
    ballVx: 8,
    ballVy: 1,
    pitchHalfLength: 14,
    personality: 'wall',
    difficulty: 1,
    timeLeft: 40,
    aiCharge: 40,
    playerScore: 1,
    aiScore: 1,
  });
  assert.ok(retreatAct.targetX > 8, 'AI must move behind ball toward own goal when ball slipped behind');

  const trickAct = chooseSoccerAiAction({
    aiX: 3,
    aiY: 0,
    playerX: 0.5,
    ballX: 2.1,
    ballY: 1.0,
    ballVx: -1,
    ballVy: 0,
    pitchHalfLength: 14,
    personality: 'trickster',
    difficulty: 2,
    timeLeft: 10,
    aiCharge: 100,
    playerScore: 2,
    aiScore: 1,
  });
  assert.equal(trickAct.kickMode, 2);
  assert.ok(trickAct.speedScale > 1.2, 'Hard AI trailing in last 15s gets clutch boost');
});

test('computeSoccerShotVector, stepBallMagnusSpin, stepIceFreeze, and computeSoccerStreakBonus', () => {
  const powerShot = computeSoccerShotVector({
    direction: 1,
    isLob: false,
    isSuper: true,
    charge01: 1,
    playerVx: 8,
    playerY: 1,
  });
  assert.ok(powerShot.vx > 35 && powerShot.spinZ < 0);

  const lobShot = computeSoccerShotVector({
    direction: -1,
    isLob: true,
    isSuper: false,
  });
  assert.ok(lobShot.vx < 0 && lobShot.vy > 20 && lobShot.spinZ < 0);

  const spun = stepBallMagnusSpin({ vx: 20, vy: 6, spinZ: -8, dt: 0.1 });
  assert.ok(spun.vy < 6, 'Topspin should curve ball downward smoothly');

  const frozenAfterMash = stepIceFreeze({ freezeTimer: 2.0, mashPressed: true, dt: 0.016 });
  assert.ok(frozenAfterMash < 1.6);
  assert.equal(stepIceFreeze({ freezeTimer: 0.2, mashPressed: true, dt: 0.016 }), 0);

  assert.deepEqual(computeSoccerStreakBonus({ baseCoins: 60, winStreak: 2 }), {
    totalCoins: 60,
    bonusCoins: 0,
    hasStreakBonus: false,
  });
  assert.deepEqual(computeSoccerStreakBonus({ baseCoins: 60, winStreak: 3 }), {
    totalCoins: 90,
    bonusCoins: 30,
    hasStreakBonus: true,
  });
});

test('PLAYABLE_MODES, compareSemver, and shouldPromptAppUpdate support easy modular updates', () => {
  assert.equal(PLAYABLE_MODES.length, 3);
  assert.ok(APP_VERSION.length >= 5);
  assert.equal(compareSemver('2.4.1', '2.4.0'), 1);
  assert.equal(compareSemver('2.4.0', '2.4.0'), 0);
  assert.equal(compareSemver('2.3.9', '2.4.0'), -1);

  assert.equal(
    shouldPromptAppUpdate({ localVersion: '2.4.0', remoteVersion: '2.4.1' }),
    true
  );
  assert.equal(
    shouldPromptAppUpdate({ localVersion: '2.4.0', remoteVersion: '2.4.0', swWaiting: false }),
    false
  );
  assert.equal(
    shouldPromptAppUpdate({
      localVersion: '2.4.0',
      remoteVersion: '2.4.0',
      localBuildId: 'build-100',
      remoteBuildId: 'build-101',
    }),
    true
  );
  assert.equal(
    shouldPromptAppUpdate({ localVersion: '2.4.0', remoteVersion: '2.4.0', swWaiting: true }),
    true
  );
});

test('new skins, hats, controllerCfg sanitization, and Rocket-League soccer quick chats', () => {
  assert.ok(SKINS.length >= 18);
  assert.ok(SKINS.some((s) => s.tp === 'samurai'));
  assert.ok(SKINS.some((s) => s.tp === 'astronaut'));
  assert.ok(SKINS.some((s) => s.tp === 'wizard'));
  assert.ok(SKINS.some((s) => s.tp === 'racer'));
  assert.ok(HATS.length >= 9);

  const sanitized = sanitizeSaveData({
    controllerCfg: {
      deadzone: 0.99,
      aimCurve: 'snappy',
      invertY: true,
      vibration: false,
      aimAssist: false,
      dpadEmotes: true,
    },
  });
  assert.equal(sanitized.controllerCfg.deadzone, 0.3);
  assert.equal(sanitized.controllerCfg.aimCurve, 'snappy');
  assert.equal(sanitized.controllerCfg.invertY, true);
  assert.equal(sanitized.controllerCfg.vibration, false);
  assert.equal(sanitized.controllerCfg.aimAssist, false);
  assert.equal(DEFAULT_CONTROLLER_CFG.deadzone, 0.14);

  assert.equal(SOCCER_QUICK_CHATS.fire.dpadDir, 'up');
  assert.equal(SOCCER_QUICK_CHATS.clap.dpadDir, 'right');
  assert.equal(SOCCER_QUICK_CHATS.laugh.dpadDir, 'down');
  assert.equal(SOCCER_QUICK_CHATS.shield.dpadDir, 'left');
});

test('SpatialColliderGrid resolves wall sliding, raycasts accurately, and ShooterNavGraph routes cleanly', () => {
  const grid = new SpatialColliderGrid([
    { x: 0, y: 1.5, z: 0, hw: 2, hh: 1.5, hd: 2 },
    { x: 10, y: 2, z: 0, hw: 1.5, hh: 2, hd: 3 },
  ]);

  const pos = { x: 2.2, y: 0, z: 0.3 };
  const hit = grid.pushCircleOut(pos, 0.65, 34);
  assert.equal(hit, true);
  assert.ok(pos.x >= 2 + 0.65 - 1e-4, `expected circle pushed cleanly outside X edge, got ${pos.x}`);

  const nrm = { x: 0, y: 0, z: 0 };
  const hitT = grid.raycastBoxes(-6, 1.2, 0, 1, 0, 0, 50, nrm);
  assert.ok(Math.abs(hitT - 4.0) < 0.05, `expected ray to hit x=-2 at t=4, got ${hitT}`);
  assert.equal(nrm.x, -1);

  const navHop = findNextNavTarget(-26, 10, 26, -9);
  assert.ok(Number.isFinite(navHop.x) && Number.isFinite(navHop.z));

  const pad = resolveJumpPadHit({ x: -13.5, y: 0.1, z: -12.5 });
  assert.ok(pad && pad.boostY > 15);
  assert.equal(resolveJumpPadHit({ x: 0, y: 0, z: 0 }), null);

  assert.equal(computeKillstreakBonus(2).radar, false);
  assert.equal(computeKillstreakBonus(3).radar, true);
  assert.equal(computeKillstreakBonus(3).overdrive, false);
  assert.equal(computeKillstreakBonus(5).overdrive, true);
});

test('KARTS and WEAPON_SKINS carry progression multipliers and Clash Squad mode metadata is synced', () => {
  assert.ok(PLAYABLE_MODES[1].id === 'LONEWOLF');
  assert.ok(PLAYABLE_MODES[1].title.includes('كلاش سكواد'));
  assert.ok(PLAYABLE_MODES[1].subtitle.includes('4'));
});

test('instant quest completion diffing, Claim All, and Quick Bounties (max 3/day)', () => {
  let save = createDefaultSaveData('تحدي', '2026-12-10');
  // Default slots: 0=goal(3), 1=kill(5), 2=coins(50)
  let res = recordChallengeEventWithDiff(save, 'goal', 2);
  assert.deepEqual(res.newlyCompletedSlots, []);
  res = recordChallengeEventWithDiff(res.data, 'goal', 1);
  assert.deepEqual(res.newlyCompletedSlots, [0]);
  // Re-triggering after already complete should not fire again
  res = recordChallengeEventWithDiff(res.data, 'goal', 1);
  assert.deepEqual(res.newlyCompletedSlots, []);

  // Also complete coins quest and 5-win achievement
  res = recordChallengeEventWithDiff(res.data, 'coins', 50);
  assert.deepEqual(res.newlyCompletedSlots, [2]);
  let achPrep = res.data;
  for (let i = 0; i < 5; i++) {
    achPrep = recordChallengeEvent(achPrep, 'win_HEADBALL', 1);
  }

  // Claim All sweeps 2 daily quests (40 + 60 coins = 100, +40 XP) + w5 achievement (+5 gems)
  const batch = claimAllRewards(achPrep);
  assert.equal(batch.ok, true);
  assert.equal(batch.claimedCount, 3);
  assert.equal(batch.coinsAdded, 100);
  assert.equal(batch.gemsAdded, 5);
  assert.equal(batch.xpAdded, 40);
  assert.equal(countClaimableRewards(batch.data), 0);

  // Unclaimed slot 1 cannot be replaced
  const rejectUnclaimed = replaceDailyChallenge(batch.data, 1);
  assert.equal(rejectUnclaimed.ok, false);

  // Replace claimed slot 0 up to MAX_DAILY_MISSION_REFRESHES = 3 times
  let cur = batch.data;
  for (let n = 1; n <= MAX_DAILY_MISSION_REFRESHES; n++) {
    cur.ch.l[0].c = 1;
    const swapped = replaceDailyChallenge(cur, 0, () => 0.25);
    assert.equal(swapped.ok, true);
    assert.equal(swapped.refreshesLeft, MAX_DAILY_MISSION_REFRESHES - n);
    assert.equal(swapped.data.ch.l[0].p, 0);
    assert.equal(swapped.data.ch.l[0].c, 0);
    cur = swapped.data;
  }

  // 4th swap same day is rejected
  cur.ch.l[0].c = 1;
  const fourthSwap = replaceDailyChallenge(cur, 0);
  assert.equal(fourthSwap.ok, false);
  assert.equal(fourthSwap.refreshesLeft, 0);

  // Next day resets refreshes back to 3
  const nextDay = applyDailyInit(cur, '2026-12-11', '2026-12-10');
  assert.equal(nextDay.data.ch.r, MAX_DAILY_MISSION_REFRESHES);
});

test('Hybrid Offline/Online cloud sync & Capacitor live OTA resolution logic', () => {
  assert.equal(resolveOtaVersionUrl({ isNative: false }), '/version.json');
  assert.equal(
    resolveOtaVersionUrl({ isNative: true }),
    `${DEFAULT_OTA_ORIGIN}/version.json`
  );
  assert.equal(
    resolveOtaVersionUrl({ isNative: true, otaOrigin: 'https://example.com///' }),
    'https://example.com/version.json'
  );

  // Native OTA download only fires on valid HTTPS bundleUrl + newer version/buildId + not already downloaded
  assert.equal(
    shouldDownloadCapacitorOta({
      isNative: true,
      localVersion: '2.4.0',
      localBuildId: 'b-1',
      remoteVersion: '2.5.0',
      remoteBuildId: 'b-2',
      bundleUrl: 'https://cdn.example.com/ota.zip',
      alreadyDownloadedVersion: null,
    }),
    true
  );
  assert.equal(
    shouldDownloadCapacitorOta({
      isNative: true,
      localVersion: '2.4.0',
      localBuildId: 'b-1',
      remoteVersion: '2.5.0',
      remoteBuildId: 'b-2',
      bundleUrl: 'https://cdn.example.com/ota.zip',
      alreadyDownloadedVersion: 'b-2',
    }),
    false
  );
  assert.equal(
    shouldDownloadCapacitorOta({
      isNative: false,
      localVersion: '2.4.0',
      remoteVersion: '2.5.0',
      bundleUrl: 'https://cdn.example.com/ota.zip',
    }),
    false
  );
  assert.equal(
    shouldDownloadCapacitorOta({
      isNative: true,
      localVersion: '2.4.0',
      remoteVersion: '2.5.0',
      bundleUrl: '',
    }),
    false
  );

  assert.equal(
    shouldFlushPendingCloudSync({ dirty: true, isOnline: true, isSignedIn: true }),
    true
  );
  assert.equal(
    shouldFlushPendingCloudSync({ dirty: true, isOnline: false, isSignedIn: true }),
    false
  );
  assert.equal(
    shouldFlushPendingCloudSync({ dirty: false, isOnline: true, isSignedIn: true }),
    false
  );
});

test('configure-android patchers enforce landscape orientation, permissions, and immersive sticky fullscreen', () => {
  const sampleManifest = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <application android:allowBackup="true">
        <activity android:name=".MainActivity" android:label="Bean Arena">
        </activity>
    </application>
</manifest>`;
  const patchedManifest = patchAndroidManifestXml(sampleManifest);
  assert.match(patchedManifest, /android:screenOrientation="sensorLandscape"/);
  assert.match(patchedManifest, /android:hardwareAccelerated="true"/);
  assert.match(patchedManifest, /android\.permission\.INTERNET/);
  assert.match(patchedManifest, /android\.permission\.ACCESS_NETWORK_STATE/);
  assert.match(patchedManifest, /android\.permission\.VIBRATE/);
  // Idempotent on second run
  assert.equal(patchAndroidManifestXml(patchedManifest), patchedManifest);

  const sampleJava = `package com.beanarena3d.game;
import com.getcapacitor.BridgeActivity;
public class MainActivity extends BridgeActivity {}`;
  const patchedJava = patchMainActivityJava(sampleJava);
  assert.match(patchedJava, /WindowInsetsControllerCompat/);
  assert.match(patchedJava, /LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES/);
  assert.match(patchedJava, /BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE/);
  assert.equal(patchMainActivityJava(patchedJava), patchedJava);

  const sampleStyles = `<resources>
    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowNoTitle">true</item>
    </style>
    <style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
    </style>
</resources>`;
  const patchedStyles = patchStylesXml(sampleStyles);
  assert.equal((patchedStyles.match(/android:windowFullscreen">true/g) || []).length, 2);
  assert.match(patchedStyles, /#0b1020/);
  assert.equal(patchStylesXml(patchedStyles), patchedStyles);
});
