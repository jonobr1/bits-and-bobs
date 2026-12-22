import {
  Color,
  WebGLRenderer,
  Scene,
  Group,
  PerspectiveCamera,
  Fog,
  HemisphereLight,
  DirectionalLight,
  PCFShadowMap,
} from 'three';
import { Token } from './token.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const TWO_PI = Math.PI * 2;
const background = 0xbbccbb;
const tokenCount = 50;
const buildBudgetMs = 5;
const slowFrameMs = 1000 / 25;
const slowFrameLimit = 12;

function App(context, view, onReady) {
  const canvas = context.canvas;
  const renderer = new WebGLRenderer({ canvas, context });
  const scene = new Scene();
  const group = new Group();
  const camera = new PerspectiveCamera(50);
  const maxPixelRatio = view.mobile ? 1 : 1.5;

  renderer.setClearColor(background);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  camera.position.z = 10;
  scene.fog = new Fog(background, camera.position.z, camera.position.z + 4);
  scene.add(group);

  const composer = new EffectComposer(renderer);
  const fxaa = new ShaderPass(FXAAShader);
  const bokeh = new BokehPass(scene, camera, {
    focus: 5,
    aperture: 0.001,
    maxblur: 0.02,
  });

  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(fxaa);
  composer.addPass(bokeh);
  composer.addPass(new OutputPass());

  const hemiLight = new HemisphereLight(background, background, 2);
  hemiLight.color.setHSL(0.6, 1, 0.6);
  hemiLight.groundColor.setHSL(0.095, 1, 0.75);
  hemiLight.position.set(0, 50, 0);
  scene.add(hemiLight);

  const dirLight = new DirectionalLight(background, 3);
  dirLight.color.setHSL(0.1, 1, 0.95);
  dirLight.position.set(-1, 2, -0.5).multiplyScalar(15);
  scene.add(dirLight);

  dirLight.shadow.mapSize.setScalar(view.mobile ? 512 : 1024);
  dirLight.shadow.camera.left = -1;
  dirLight.shadow.camera.right = 1;
  dirLight.shadow.camera.top = 1;
  dirLight.shadow.camera.bottom = -1;
  dirLight.shadow.camera.near = 0.1;
  dirLight.shadow.camera.far = 50;
  dirLight.shadow.bias = -0.001;
  dirLight.castShadow = true;

  const geometries = new Map();
  const color = new Color();
  const baseHue = Math.random();
  let width, height, frameHeight, pixelRatio;
  let previousElapsed;
  let slowFrames = 0;
  let ready = false;

  renderer.setAnimationLoop(update);
  return function dispose() {
    renderer.setAnimationLoop(null);
    for (const token of group.children) {
      token.material.map.dispose();
      token.material.dispose();
    }
    for (const geometry of geometries.values()) geometry.dispose();
    for (const pass of composer.passes) pass.dispose();
    dirLight.shadow.dispose();
    composer.dispose();
    renderer.dispose();
  };

  function resize() {
    width = view.width;
    height = view.height;
    frameHeight = view.frameHeight;
    pixelRatio = view.pixelRatio;
    const ratio = Math.min(pixelRatio, maxPixelRatio);
    renderer.setPixelRatio(ratio);
    composer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    // Extend the view under the toolbars without magnifying the tokens.
    camera.setViewOffset(width, frameHeight, 0, view.offsetY, width, height);
    composer.setSize(width, height);
    fxaa.uniforms.resolution.value.set(1 / canvas.width, 1 / canvas.height);
    previousElapsed = undefined;
    slowFrames = 0;
  }

  function addToken() {
    const hue = Math.max(0, Math.min(baseHue + 0.5 * Math.random() - 0.25, 1));
    const lightness = 0.5 * Math.random() + 0.5;
    const top = '#' + color.setHSL(hue, 1, lightness).getHexString();
    const bottom = '#' + color.setHSL(
      hue + 0.5 * Math.random() - 0.25, 1, lightness - Math.random() * 0.25
    ).getHexString();
    const token = new Token([top, bottom], geometries);

    const maxRadius =
      camera.position.z - camera.near - token.geometry.boundingSphere.radius;
    const phi = Math.random() * TWO_PI;
    const theta = Math.random() * Math.PI;
    const radius = Math.pow(Math.random(), 0.3) * maxRadius;
    token.position.setFromSphericalCoords(radius, phi, theta);
    token.rotation.set(
      Math.random() * TWO_PI,
      Math.random() * TWO_PI,
      Math.random() * TWO_PI
    );
    group.add(token);
  }

  function update(elapsed) {
    if (width !== view.width || height !== view.height ||
        frameHeight !== view.frameHeight || pixelRatio !== view.pixelRatio) {
      resize();
    }

    // Yield between batches without running any passes on a partial scene.
    if (group.children.length < tokenCount) {
      const deadline = performance.now() + buildBudgetMs;
      do {
        addToken();
      } while (group.children.length < tokenCount && performance.now() < deadline);
      if (group.children.length < tokenCount) return;
    }

    const interval = previousElapsed === undefined ? 0 : elapsed - previousElapsed;
    previousElapsed = elapsed;

    // Count sustained slow frames, forgiving isolated stalls and tab switches.
    if (bokeh.enabled) {
      slowFrames = interval > slowFrameMs ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames >= slowFrameLimit) bokeh.enabled = false;
    }

    const decay = 1 - Math.exp(-Math.min(interval, 50) / 250);
    camera.position.y += (-view.scrollY * 0.001 - camera.position.y) * decay;
    group.rotation.y = (-0.01 * elapsed) / 1000;
    composer.render();
    if (!ready) {
      ready = true;
      onReady();
    }
  }
}

globalThis.BitsAndBobs = App;
