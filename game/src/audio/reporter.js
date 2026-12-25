// The chopper reporter's voice. His lines are made up on the spot (names, numbers, damage), so unlike the ring
// announcer's they cannot be recorded. The device's own speech voice reads them, and only a voice that lives on the
// device: nothing is ever sent anywhere. Without a decent one he is simply captions, which always show anyway.
//
// He never talks over the ring announcer: he does not start while a call is playing, and a call cuts him off.

const PITCH = 1.08, RATE = 1.14;
const ROUGH = /espeak|novelty|whisper|zarvox|trinoids|bad news|good news|bells|boing|bubbles|cellos|jester|organ|superstar|wobble|albert|fred|ralph|junior/i;
const NICE = /natural|enhanced|premium|siri|neural/i;
const NEWSMAN = /daniel|alex|aaron|tom|evan|david|mark|guy|male/i;

/**
 * @param {object} o
 * @param {() => boolean} o.live       sound is unlocked, the page is visible and the game is not paused
 * @param {() => number} o.volume      the voice slider, 0..1
 * @param {() => boolean} o.busy       the ring announcer is talking
 * @param {(seconds: number) => void} o.duck  dips the music
 */
export function createReporter({ live, volume, busy, duck }) {
  const synth = globalThis.speechSynthesis;
  let now = null, since = 0, primed = false;

  function voice() {
    let best = null, top = -1;
    for (const v of synth.getVoices()) {
      if (!v.localService || !/^en/i.test(v.lang) || ROUGH.test(v.name)) continue;
      const score = (NICE.test(v.name) ? 4 : 0) + (NEWSMAN.test(v.name) ? 2 : 0) + (/^en[-_]US/i.test(v.lang) ? 1 : 0) + (v.default ? 0.5 : 0);
      if (score > top) { top = score; best = v; }
    }
    return best;
  }

  function stop() {
    if (!now) return;
    now = null;
    synth.cancel();
  }

  return {
    /** Reads a line out and returns true, or returns false when it has to stay a caption. Null stops him. */
    say(text) {
      stop();
      if (!text || !synth || !live() || busy() || volume() <= 0.01) return false;
      const v = voice();
      if (!v) return false;
      const u = new SpeechSynthesisUtterance(text.replace(/Suck-O-Tron 9000/g, 'Suck-O-Tron nine thousand').replace(/\bMY\b/g, 'my'));
      u.voice = v;
      u.lang = v.lang;
      u.rate = RATE;
      u.pitch = PITCH;
      u.volume = Math.min(1, volume());
      u.onend = u.onerror = () => { if (now === u) now = null; };
      now = u;
      since = performance.now();
      synth.speak(u);
      duck(Math.min(6, text.length / 15));
      return true;
    },
    stop,
    /** Inside the first tap: phones only allow speech that a tap has started once. */
    prime() {
      if (primed || !synth) return;
      primed = true;
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      synth.speak(u);
    },
    /** Some devices drop a line without saying so; then `speaking` tells. */
    get talking() { return !!now && (performance.now() - since < 1200 || synth.speaking); },
  };
}
