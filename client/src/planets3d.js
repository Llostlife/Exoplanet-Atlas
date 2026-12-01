import * as THREE from "three";

export function createPlanets(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.z = 12;

  scene.add(new THREE.AmbientLight(0x3a4478, 0.9));
  const sun = new THREE.DirectionalLight(0xfff1d6, 3);
  sun.position.set(-6, 3, 5);
  scene.add(sun);

  const texture = new THREE.TextureLoader().load("/textures/neptune.jpg", undefined, undefined, () => {
    console.warn("Texture not found: /textures/neptune.jpg");
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();

  const planet = new THREE.Mesh(
    new THREE.SphereGeometry(1, 96, 64),
    new THREE.MeshStandardMaterial({ map: texture, roughness: 1, metalness: 0 })
  );
  const tilt = new THREE.Group();
  tilt.rotation.z = 0.49;
  tilt.add(planet);
  scene.add(tilt);

  function resize() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const viewH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    const viewW = viewH * camera.aspect;
    const radius = viewH * 0.22;
    tilt.scale.setScalar(radius);
    tilt.position.set(viewW / 2 - radius * 0.2, -viewH * 0.05, 0);
  }

  function render(time, reduceMotion) {
    if (!reduceMotion) planet.rotation.y = time * 0.06;
    renderer.render(scene, camera);
  }

  resize();
  return { render, resize };
}