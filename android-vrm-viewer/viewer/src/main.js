import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { VRMLoaderPlugin } from '@pixiv/three-vrm';
import './style.css';

const stage = document.getElementById('stage');
const scene = new THREE.Scene();
scene.background = new THREE.Color('#090b12');
const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);
camera.position.set(0, 1.35, 3.2);
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: false,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
stage.insertBefore(renderer.domElement, stage.firstChild);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.15, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 0.7;
controls.maxDistance = 8;
controls.maxPolarAngle = Math.PI * 0.92;
controls.update();

const ambient = new THREE.AmbientLight(0xffffff, 1.45);
scene.add(ambient);
const key = new THREE.DirectionalLight(0xffffff, 2.2);
key.position.set(3, 5, 4);
scene.add(key);
const fill = new THREE.DirectionalLight(0xb8c8ff, 0.8);
fill.position.set(-4, 2, -3);
scene.add(fill);
const rim = new THREE.DirectionalLight(0xffffff, 1.1);
rim.position.set(0, 4, -5);
scene.add(rim);

const loader = new GLTFLoader();
loader.register(parser => new VRMLoaderPlugin(parser));
const clock = new THREE.Clock();
let currentVrm = null;
let autoRotate = false;
let currentName = '';

function resize() {
  const width = Math.max(stage.clientWidth, 1);
  const height = Math.max(stage.clientHeight, 1);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
new ResizeObserver(resize).observe(stage);
resize();

function frame() {
  requestAnimationFrame(frame);
  const delta = Math.min(clock.getDelta(), 0.05);
  if (currentVrm) currentVrm.update(delta);
  controls.autoRotate = autoRotate;
  controls.autoRotateSpeed = 1.2;
  controls.update();
  renderer.render(scene, camera);
}
frame();

function setLoading(value) {
  document.getElementById('loading').classList.toggle('hidden', !value);
}
function showError(message) {
  const element = document.getElementById('error');
  element.textContent = message;
  element.classList.remove('hidden');
}
function clearError() {
  document.getElementById('error').classList.add('hidden');
}
function disposeCurrent() {
  if (!currentVrm) return;
  scene.remove(currentVrm.scene);
  currentVrm.scene.traverse(object => {
    if (object.geometry) object.geometry.dispose();
    if (object.material) {
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach(material => {
        for (const value of Object.values(material)) {
          if (value?.isTexture) value.dispose();
        }
        material.dispose();
      });
    }
  });
  currentVrm = null;
}
function focusModel(vrm) {
  const bounds = new THREE.Box3().setFromObject(vrm.scene);
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  const height = Math.max(size.y, 1.2);
  controls.target.set(center.x, center.y + height * 0.03, center.z);
  camera.position.set(
    center.x,
    center.y + height * 0.12,
    center.z + Math.max(height * 1.75, 2.2)
  );
  controls.minDistance = Math.max(height * 0.25, 0.45);
  controls.maxDistance = Math.max(height * 5, 5);
  controls.update();
}

window.loadVrmFromBase64 = async (base64) => {
  clearError();
  setLoading(true);
  try {
    const binary = Uint8Array.from(atob(base64), character => character.charCodeAt(0));
    const gltf = await loader.parseAsync(binary.buffer, '');
    const vrm = gltf.userData.vrm;
    if (!vrm) throw new Error('This file does not contain a valid VRM model.');

    disposeCurrent();
    currentVrm = vrm;
    currentVrm.scene.rotation.y = Math.PI;
    scene.add(currentVrm.scene);
    focusModel(currentVrm);

    document.getElementById('emptyState').classList.add('hidden');
    document.getElementById('modelName').textContent = currentName || 'VRM Avatar';
    document.getElementById('modelMeta').textContent =
      `VRM ${vrm.meta?.metaVersion || 'model'} · ${Math.round(binary.byteLength / 1024)} KB`;
    document.getElementById('status').textContent = 'MODEL LOADED';
    document.getElementById('gestureHint').classList.remove('hidden');
  } catch (error) {
    console.error(error);
    showError(`Could not load this model: ${error.message || 'Unsupported or damaged VRM file'}`);
  } finally {
    setLoading(false);
  }
};

document.getElementById('openBtn').addEventListener('click', () => window.Native?.openModelPicker());
document.getElementById('emptyOpen').addEventListener('click', () => window.Native?.openModelPicker());
document.getElementById('resetBtn').addEventListener('click', () => {
  if (currentVrm) focusModel(currentVrm);
  autoRotate = false;
  document.getElementById('autoBtn').classList.remove('selected');
});
document.getElementById('autoBtn').addEventListener('click', event => {
  autoRotate = !autoRotate;
  event.currentTarget.classList.toggle('selected', autoRotate);
});

document.getElementById('backgrounds').addEventListener('click', event => {
  const button = event.target.closest('[data-color]');
  if (!button) return;
  scene.background.set(button.dataset.color);
  document.querySelectorAll('.swatch').forEach(element => {
    element.classList.toggle('active', element === button);
  });
});

document.querySelectorAll('[data-light]').forEach(button => {
  button.addEventListener('click', () => {
    const mode = button.dataset.light;
    ambient.intensity = mode === 'soft' ? 1.45 : mode === 'studio' ? 0.8 : 2.2;
    key.intensity = mode === 'soft' ? 2.2 : mode === 'studio' ? 3.1 : 1.5;
    fill.intensity = mode === 'soft' ? 0.8 : mode === 'studio' ? 1.4 : 0.45;
    rim.intensity = mode === 'bright' ? 0.5 : 1.1;
    document.querySelectorAll('[data-light]').forEach(element => {
      element.classList.toggle('selected', element === button);
    });
  });
});

document.getElementById('zoom').addEventListener('input', event => {
  const distance = Number(event.target.value);
  const direction = camera.position.clone().sub(controls.target).normalize();
  camera.position.copy(controls.target).add(direction.multiplyScalar(distance));
  controls.update();
});
window.setSelectedModelName = name => {
  currentName = name || 'VRM Avatar';
};
