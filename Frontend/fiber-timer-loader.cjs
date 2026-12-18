// Fiber 9 builds a deprecated THREE.Clock internally before Canvas.onCreated.
// Adapt just that constructor until Fiber uses Timer directly. Keep Fiber's
// writable elapsedTime for manual frame advancement and start/stop semantics.
function createFrameClock(timer) {
  return {
    autoStart: true,
    running: false,
    elapsedTime: 0,
    oldTime: 0,
    start() {
      timer.reset();
      this.oldTime = performance.now();
      this.elapsedTime = 0;
      this.running = true;
    },
    stop() {
      this.getDelta();
      this.autoStart = false;
      this.running = false;
    },
    getDelta() {
      if (!this.running) {
        if (this.autoStart) this.start();
        return 0;
      }
      this.oldTime = performance.now();
      timer.update(this.oldTime);
      const delta = timer.getDelta();
      this.elapsedTime += delta;
      return delta;
    },
    getElapsedTime() {
      this.getDelta();
      return this.elapsedTime;
    },
  };
}

module.exports = function adaptFiberClock(source) {
  return source.replace(/clock: new (THREE(?:__namespace)?)\.Clock\(\)/g,
    (_, namespace) => `clock: (${createFrameClock})(new ${namespace}.Timer())`);
};
module.exports.createFrameClock = createFrameClock;
