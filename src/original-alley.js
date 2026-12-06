import { ImportMeshAsync } from '@babylonjs/core/Loading/sceneLoader.js';
import '@babylonjs/loaders/glTF/index.js';
import alleyUrl from './assets/original-alley.glb?url';
import ballUrl from './assets/original-ball.glb?url';
import pinUrl from './assets/original-pin.glb?url';

export async function loadOriginalModels(scene) {
  const models = {};
  for (const [name, url] of Object.entries({ alley: alleyUrl, ball: ballUrl, pin: pinUrl })) {
    const { meshes } = await ImportMeshAsync(url, scene);
    models[name] = meshes[0];
  }
  return models;
}
