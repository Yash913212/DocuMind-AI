import test from 'node:test';
import assert from 'node:assert/strict';
import { approachNote, bookScrollPose, readingIndex, dockTransform, pageCascade } from '../src/components/cinematic/bookScrollMotion.js';

test('intro reaches the dock without distorting the camera on desktop or mobile', () => {
  for (const [w,h,slot] of [
    [1440,900,{ left:800, top:110, width:640, height:790 }],
    [390,844,{ left:0, top:553, width:390, height:370 }],
  ]) {
    assert.equal(dockTransform(w,h,slot,0).aspect, w / h);
    const end = dockTransform(w,h,slot,1);
    assert.equal(end.aspect, slot.width / slot.height);
    assert.equal(end.transform, `translate3d(${slot.left}px,${slot.top}px,0) scale(${slot.width/w},${slot.height/h})`);
    assert.deepEqual(dockTransform(w,h,slot,1.1), end);
    assert.ok(Math.abs(end.aspect - dockTransform(w,h,slot,.999).aspect) < .00001);
  }
});

test('note easing follows elapsed time, reverses cleanly and returns to idle', () => {
  const run = (hz, frames) => Array.from({length: frames}).reduce(value => approachNote(value, 1, 1000 / hz), 0);
  const mid = run(60, 6);
  assert.ok(Math.abs(mid - run(120, 12)) < 1e-8);
  const reversed = approachNote(mid, 0, 16);
  assert.ok(reversed > 0 && reversed < mid);
  assert.equal(run(60, 32), 1);
});

test('reading marker follows jumps, reverse scroll and equal offsets with bounded reads', () => {
  const positions = [30, 80, 80, 200, 300];
  for (const [line, expected] of [[5, -1], [300, 4], [80, 2], [79, 0], [290, 3], [0, -1]]) {
    assert.equal(readingIndex(positions.length, line, i => positions[i]), expected);
  }
  let reads = 0;
  assert.equal(readingIndex(500, 301, i => { reads++; return i; }), 301);
  assert.ok(reads <= 9);
  assert.equal(readingIndex(0, 0, () => assert.fail()), -1);
});

const chapters = ['anatomy', 'editions', 'evidence', 'reading-room', 'insight', 'workflow', 'shelf'];

test('chapter handoffs preserve the preceding resting angle without a camera jump', () => {
  let from = 'hero';
  for (const chapter of chapters) {
    const end = bookScrollPose(from, 1);
    const start = bookScrollPose(chapter, 0, { from });
    assert.equal(start.pitch, end.pitch);
    assert.equal(start.yaw, end.yaw);
    for (const field of ['flight', 'roll', 'fan', 'zoom']) {
      assert.equal(Math.abs(start[field]), 0);
      assert.equal(Math.abs(bookScrollPose(chapter, 1, { from })[field]), 0);
    }
    from = chapter;
  }
});

test('forward and reversed scroll positions produce identical bounded poses', () => {
  for (const chapter of chapters) {
    const forward = Array.from({ length: 101 }, (_, i) => bookScrollPose(chapter, i / 100));
    const reverse = Array.from({ length: 101 }, (_, i) => bookScrollPose(chapter, 1 - i / 100));
    forward.forEach((pose, i) => {
      for (const field of Object.keys(pose)) {
        assert.ok(Number.isFinite(pose[field]));
        assert.ok(Math.abs(pose[field] - reverse[100 - i][field]) < 1e-12);
      }
      assert.ok(pose.visibility >= 0 && pose.visibility <= 1);
      assert.ok(Math.abs(pose.yaw) < 1);
    });
  }
});

test('mobile attenuates the motion and still mode eliminates all decorative movement', () => {
  for (const chapter of chapters) {
    const desktop = bookScrollPose(chapter, .5);
    const mobile = bookScrollPose(chapter, .5, { compact: true });
    assert.ok(Math.abs(mobile.roll) < Math.abs(desktop.roll));
    for (const phase of [0, .25, .5, .75, 1]) {
      const pose = bookScrollPose(chapter, phase, { still: true });
      for (const field of Object.keys(pose).filter(key => key !== 'progress' && key !== 'visibility')) assert.equal(Math.abs(pose[field]), 0);
    }
  }
});

test('page waves are staggered and return flat at both ends of the transition', () => {
  for (let index = 0; index < 4; index++) {
    assert.equal(pageCascade(0, index, 1), 0);
    assert.equal(pageCascade(1, index, 1), 0);
    assert.equal(pageCascade(.5, index, 0), 0);
  }
  assert.notEqual(pageCascade(.25, 0, 1), pageCascade(.25, 3, 1));
});

test('the spread disappears only at the column switch and stays visible when paused', () => {
  for (const chapter of chapters) {
    assert.equal(bookScrollPose(chapter, .5).visibility, 0);
    assert.equal(bookScrollPose(chapter, .5).flight, 1);
    assert.equal(bookScrollPose(chapter, .5, { still: true }).visibility, 1);
    for (const phase of [0, .35, .65, 1]) assert.equal(bookScrollPose(chapter, phase).visibility, 1);
    assert.ok(bookScrollPose(chapter, .499).visibility < .001);
    assert.ok(bookScrollPose(chapter, .501).visibility < .001);
  }
});
