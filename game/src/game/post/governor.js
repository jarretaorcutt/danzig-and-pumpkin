// Dynamic resolution: watches real frame times and picks a render scale the machine can hold.
const SLOW = 21.5;       // ms per frame: below about 47 fps the picture gets smaller
const WINDOW = 500;      // ms per measurement
const ROOM = 12;         // GPU ms the next larger step may cost at most

/** GPU time of whole frames, if the browser has timer queries (0 = unknown). */
function gpuTimer(gl) {
  const ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  let query = null, waiting = false, open = false;
  const t = {
    ms: 0,
    begin() {
      if (!ext) return;
      if (waiting) {
        if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return;
        waiting = false;
        if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
          const ms = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6;
          t.ms = t.ms ? t.ms + (ms - t.ms) * 0.15 : ms;
        }
      }
      query ||= gl.createQuery();
      gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
      open = true;
    },
    end() {
      if (!open) return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      open = false;
      waiting = true;
    },
  };
  return t;
}

export function createGovernor(gl, onChange) {
  const gpu = gpuTimer(gl);
  let scales = [1], level = 0, last = 0, span = 0, frames = 0, slow = 0;
  let slowRun = 0, goodTime = 0, patience = 6000, raisedAt = -1e9, hold = 0, startLevel = 0, startAvg = 0, longRun = 0;

  const clear = () => { span = frames = slow = 0; };
  function go(next, now) {
    next = Math.max(0, Math.min(scales.length, next));
    clear();
    slowRun = goodTime = 0;
    if (next === level) return;
    raisedAt = next < level ? now : -1e9; // stepping down again means the last step up did not hold
    // the GPU average restarts from a guess for the new size
    if (gpu.ms) gpu.ms *= (scaleAt(next) / scaleAt(level)) ** 2;
    level = next;
    onChange();
  }
  const scaleAt = (l) => scales[Math.min(l, scales.length - 1)];

  function judge(now) {
    const avg = span / frames, bad = slow > frames * 0.5;
    const took = span;
    clear();
    if (hold > 0) { hold -= took; return; }
    if (bad) {
      goodTime = 0;
      if (++slowRun < 2) return;
      // a fast GPU with slow frames means a busy CPU or a capped display: fewer pixels cannot help
      if (gpu.ms > 0 && gpu.ms < 9) return;
      if (level >= scales.length) {
        // nothing left to give; if it never helped, take the quality back and leave it alone for a while
        if (startAvg && avg > startAvg * 0.93) { go(startLevel, now); hold = 90000; startAvg = 0; }
        return;
      }
      if (now - raisedAt < 6000) patience = Math.min(120000, patience * 2.5); // that step up was too much
      if (!startAvg) { startAvg = avg; startLevel = level; }
      go(level + (avg > 34 ? 2 : 1), now);
      return;
    }
    slowRun = 0;
    goodTime += took;
    if (goodTime > 4000) startAvg = 0;
    if (raisedAt > 0 && now - raisedAt > 8000) { patience = Math.max(6000, patience * 0.4); raisedAt = -1e9; } // the step up held
    if (level === 0) return;
    if (gpu.ms > 0) { // the timer allows a quick step up, until one has failed: the CPU may be what is missing
      const guess = gpu.ms * (scaleAt(level - 1) / scaleAt(level)) ** 2 * (level === scales.length ? 1.25 : 1);
      if (guess < ROOM && goodTime > (patience > 6000 ? patience : 1500)) go(level - 1, now);
      else if (guess > 14.5) goodTime = 0;
    }
    if (goodTime > patience) go(level - 1, now);
  }

  return {
    gpu,
    get scale() { return scaleAt(level); },
    /** False on the last level: AO and light shafts are off as well. */
    get extras() { return level < scales.length; },
    get level() { return level; },
    /** New canvas size or tier. `pixels` is the full-size picture; big screens may shrink further. */
    configure(pixels, startPixels) {
      scales = [1];
      let s = 1;
      while (s > 0.61 || (s > 0.36 && pixels * s * s > 1.5e6)) scales.push(s *= 0.88);
      // very large screens begin at a size every gaming GPU holds and grow from there
      level = 0;
      while (level < scales.length - 1 && pixels * scales[level] ** 2 > startPixels * 1.02) level++;
      gpu.ms = 0;
      patience = 6000; hold = 0; startAvg = 0; raisedAt = -1e9;
      clear();
      slowRun = goodTime = 0;
      last = 0;
    },
    /** Call once per drawn frame, before drawing. */
    frame(now) {
      const dt = now - last;
      last = now;
      if (dt <= 0.5 || dt > 1500) return; // several draws in one frame, hidden tab
      // one long frame is loading; a row of them is a machine below 4 fps, which needs the help most
      if (dt <= 250) longRun = 0;
      else if (++longRun < 4) return;
      span += dt; frames++;
      if (dt > SLOW) slow++;
      if (span >= WINDOW && frames >= 8) judge(now);
    },
  };
}
