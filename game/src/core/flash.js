// Comfort limit for hit flashes. Some specials land twelve blows a second; flashing for each would strobe.

/**
 * Says whether a blow may flash: at most three in any one second, never two closer than 0.2 s.
 * An ordinary three-hit combo keeps all of its flashes. Times are in seconds, from any clock that only runs forward.
 */
export function flashLimiter() {
  const last = [-9, -9, -9]; // when the last three flashes began, oldest first
  return {
    /** `always` lets a big blow through and still counts it. */
    allow(now, always = false) {
      if (!always && (now - last[0] < 1 || now - last[2] < 0.2)) return false;
      last[0] = last[1]; last[1] = last[2]; last[2] = now;
      return true;
    },
    reset() { last.fill(-9); },
  };
}
