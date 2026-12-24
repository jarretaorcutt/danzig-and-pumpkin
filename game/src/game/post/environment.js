// Soft image-based light: the sky dome of the current city (or a studio room) turned into scene.environment.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function createEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const holder = new THREE.Scene();
  let room = null, sky = null, skyMesh = null;

  function studio() {
    if (!room) {
      const s = new RoomEnvironment();
      room = pmrem.fromScene(s, 0.04);
      s.dispose?.();
    }
    return room.texture;
  }

  function capture(mesh) {
    sky?.dispose();
    const previous = renderer.getRenderTarget();
    // draw the dome from the holder without taking it out of the city; a light blur calms stars and sun disc
    holder.children[0] = mesh;
    sky = pmrem.fromScene(holder, 0.05, 1, 4000, { size: 128 });
    holder.children.length = 0;
    renderer.setRenderTarget(previous);
    skyMesh = mesh;
  }

  return {
    /** Cheap when nothing changed. There is always some environment, so materials never recompile between scenes. */
    apply(scene) {
      const look = scene.userData.look, mesh = look?.envSky;
      if (mesh) {
        if (mesh !== skyMesh) capture(mesh);
        scene.environment = sky.texture;
        scene.environmentIntensity = look.envIntensity ?? 0.5;
      } else {
        scene.environment = studio();
        scene.environmentIntensity = look?.envIntensity ?? 0.22;
      }
    },
    dispose() {
      room?.dispose();
      sky?.dispose();
      pmrem.dispose();
      room = sky = skyMesh = null;
    },
  };
}
