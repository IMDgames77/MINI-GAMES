import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAiAvoidanceSteer,
  computeAiTargetSpeed,
  computeTrackElevation,
  computeTrackSlopePitch,
} from './trackMath.ts';
import { SnapshotBuffer } from './soccerNet.ts';

test('computeTrackElevation produces continuous periodic multi-elevation bridges and tunnels', () => {
  const y0 = computeTrackElevation(0, 0);
  const yEnd = computeTrackElevation(Math.PI * 2, 0);
  assert.ok(Math.abs(y0 - yEnd) < 1e-5, 'elevation must seamlessly wrap around t=0..2π');

  const yBridge = computeTrackElevation(0.95, 0);
  const yTunnel = computeTrackElevation(2.85, 0);
  assert.ok(yBridge > 7.0, `sky bridge must elevate smoothly > 7m, got ${yBridge}`);
  assert.ok(yTunnel < -0.5, `tunnel dip must drop cleanly below ground, got ${yTunnel}`);

  const pitchUp = computeTrackSlopePitch(1.8, 3.0);
  const pitchDown = computeTrackSlopePitch(-1.8, 3.0);
  assert.ok(pitchUp > 0.3 && pitchDown < -0.3);
});

test('AI racing helpers brake before tight corners and steer around obstacles ahead', () => {
  const straightSpeed = computeAiTargetSpeed(0.05, 50, 0);
  const cornerSpeed = computeAiTargetSpeed(0.95, 50, 0);
  const turboSpeed = computeAiTargetSpeed(0.1, 50, 1.5);
  assert.ok(straightSpeed > cornerSpeed, 'AI must decelerate in tight corners');
  assert.ok(turboSpeed > straightSpeed, 'boost must increase AI target speed');

  const steerRight = computeAiAvoidanceSteer(0, [{ laneOffset: 0.2, halfWidth: 1.5, distAlong: 10 }], 5.4);
  assert.ok(steerRight < -0.2 || steerRight > 0.2, `AI must steer clear of hazard in lane, got ${steerRight}`);
});

test('SnapshotBuffer interpolates smooth online state at renderDelayMs and caps dead-reckoning', () => {
  const buf = new SnapshotBuffer<{ t: number; bx: number; by: number }>(8);
  buf.push({ t: 1000, bx: 0, by: 1 });
  buf.push({ t: 1020, bx: 2, by: 3 });
  buf.push({ t: 1040, bx: 4, by: 5 });

  // Target render time = 1052 - 42 = 1010 -> halfway between 1000 and 1020
  const mid = buf.sample(1052, 42, 0.09);
  assert.ok(mid);
  assert.equal(mid.prev.t, 1000);
  assert.equal(mid.next.t, 1020);
  assert.ok(Math.abs(mid.alpha - 0.5) < 1e-6);
  assert.equal(mid.extrapSec, 0);

  // Far future sample caps extrapSec at 0.09s
  const future = buf.sample(1400, 42, 0.09);
  assert.ok(future);
  assert.equal(future.next.t, 1040);
  assert.equal(future.extrapSec, 0.09);
});
