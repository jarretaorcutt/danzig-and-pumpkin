// Silent audio. Same interface as audio/index.js.
export function createAudio() {
  const noop = () => {};
  return { unlock: noop, sfx: noop, loop: () => ({ stop: noop }), music: noop, announce: noop, setVolumes: noop, update: noop, pause: noop };
}
