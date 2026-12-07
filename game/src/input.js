// Input: keyboard + mouse, in one place. The world reads a plain object
// each step ({ thrust, left, right, brake, scan, mine }) so the autopilot
// can drive the same interface the player uses.
export class Input {
  constructor(canvas, callbacks) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false, clickX: 0, clickY: 0 };
    this.wheelDelta = 0;
    this.callbacks = callbacks || {};
    this.autoTarget = null; // { x, y, label } — set by a click on the map

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
      if (e.repeat) return;
      this.keys.add(e.key.toLowerCase());
      if (e.key === 'Enter' && this.callbacks.onEnter) this.callbacks.onEnter();
      if (e.key.toLowerCase() === 'p' && this.callbacks.onPause) this.callbacks.onPause();
      if (e.key.toLowerCase() === 'r' && this.callbacks.onRestart) this.callbacks.onRestart();
      if (e.key.toLowerCase() === 'm' && this.callbacks.onMute) this.callbacks.onMute();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });
    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
    });
    canvas.addEventListener('mousedown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.down = true;
      this.mouse.clicked = true;
      this.mouse.clickX = e.clientX - r.left;
      this.mouse.clickY = e.clientY - r.top;
    });
    window.addEventListener('mouseup', () => {
      this.mouse.down = false;
    });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.wheelDelta += e.deltaY;
    }, { passive: false });
    window.addEventListener('blur', () => this.keys.clear());
  }

  // The control state for one fixed step. `autopilot` (ai.js) may fill the
  // same fields instead; main.js picks one source per step.
  read() {
    const k = this.keys;
    return {
      thrust: k.has('w') || k.has('arrowup'),
      left: k.has('a') || k.has('arrowleft'),
      right: k.has('d') || k.has('arrowright'),
      brake: k.has('s') || k.has('arrowdown'),
      scan: k.has('e'),
      mine: k.has(' ') || this.mouse.down,
    };
  }

  consumeClick() {
    if (!this.mouse.clicked) return null;
    this.mouse.clicked = false;
    return { x: this.mouse.clickX, y: this.mouse.clickY };
  }

  consumeWheel() {
    const d = this.wheelDelta;
    this.wheelDelta = 0;
    return d;
  }
}
