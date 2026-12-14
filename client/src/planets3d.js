import * as THREE from "three";

const SPECS = [
  {
    name: "venus", scene: "timeline", lean: 0.05, spin: 0.04,
    place: (w, h) => ({ x: (0.3154 * w + 83) / w, y: 0.435, r: Math.max(24, Math.min(0.36 * h, 0.315 * w - 117)) })
  },
  {
    name: "saturn", scene: "timeline", lean: 0.4, spin: 0.07, rings: true,
    place: (w, h) => ({ x: (0.8555 * w - 105) / w, y: 0.2, r: Math.max(20, Math.min(0.06 * h, 0.0628 * w - 56)) })
  },
  {
    name: "pluto", scene: "period", lean: 0.12, spin: 0.05,
    place: (w, h) => ({ x: 0.73, y: 0.69, r: 0.08 * h })
  },
  {
    name: "neptune", scene: "orbit", lean: 0.49, spin: 0.06,
    place: (w, h) => ({ x: 0.17, y: 0.3, r: 0.13 * h })
  }
];

export function createPlanets(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.z = 12;

  scene.add(new THREE.AmbientLight(0x3a4478, 0.9));
  const sun = new THREE.DirectionalLight(0xfff1d6, 3);
  sun.position.set(-3, 2, 8);
  scene.add(sun);

  const loader = new THREE.TextureLoader();
  const anisotropy = renderer.capabilities.getMaxAnisotropy();

  function loadTexture(name) {
     const url = import.meta.env.BASE_URL + "textures/" + name + ".jpg";
    const texture = loader.load(url, undefined, undefined, () => {
      console.warn("Texture not found: " + url + " (file names must be lowercase)");
    });
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = anisotropy;
    return texture;
  }

  function makeRingTexture() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 4;
    const g = c.getContext("2d");
    const gradient = g.createLinearGradient(0, 0, 512, 0);
    [
      [0, "rgba(206,184,148,0)"],
      [0.06, "rgba(206,184,148,0.45)"],
      [0.28, "rgba(228,208,172,0.85)"],
      [0.5, "rgba(196,176,140,0.75)"],
      [0.6, "rgba(214,194,158,0.9)"],
      [0.63, "rgba(20,16,12,0.05)"],
      [0.67, "rgba(222,202,165,0.85)"],
      [0.9, "rgba(200,180,145,0.5)"],
      [1, "rgba(200,180,145,0)"]
    ].forEach(([offset, color]) => gradient.addColorStop(offset, color));
    g.fillStyle = gradient;
    g.fillRect(0, 0, 512, 4);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }

  function makeRings() {
    const inner = 1.25;
    const outer = 2.3;
    const geometry = new THREE.RingGeometry(inner, outer, 128, 1);
    const position = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    const v = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i);
      uv.setXY(i, (v.length() - inner) / (outer - inner), 0.5);
    }
    const ring = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ map: makeRingTexture(), transparent: true, side: THREE.DoubleSide, roughness: 1, depthWrite: false })
    );
    ring.rotation.x = Math.PI / 2;
    return ring;
  }

  const planets = SPECS.map(spec => {
    const group = new THREE.Group();
    group.rotation.x = spec.rings ? spec.lean : 0;
    const axis = new THREE.Group();
    axis.rotation.z = spec.rings ? 0.35 : spec.lean;
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(1, 96, 64),
      new THREE.MeshStandardMaterial({ map: loadTexture(spec.name), roughness: 1, metalness: 0 })
    );
    axis.add(body);
    if (spec.rings) axis.add(makeRings());
    group.add(axis);
    scene.add(group);
    return { spec, group, body };
  });

  let viewW = 1;
  let viewH = 1;
  let pxW = 1;
  let pxH = 1;
  let state = { from: "timeline", to: "timeline", e: 0, t: 0 };

  function resize() {
    const width = document.documentElement.clientWidth;
    const height = window.innerHeight;
    pxW = width;
    pxH = height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    viewH = 2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    viewW = viewH * camera.aspect;
  }

  function setScene(from, to, e, t) {
    state = { from, to, e, t };
  }

  function screenX(spec, spot, sceneName) {
    if (spec.scene === sceneName) return spot.x;
    return spot.x < 0.5 ? -0.3 : 1.3;
  }

  function render(time, reduceMotion) {
    for (const p of planets) {
      const spot = p.spec.place(pxW, pxH);
      const a = screenX(p.spec, spot, state.from);
      const b = screenX(p.spec, spot, state.to);
      const x = a + (b - a) * state.e;
      p.group.visible = x > -0.25 && x < 1.25;
      p.group.position.set((x - 0.5) * viewW, (0.5 - spot.y) * viewH, 0);
      p.group.scale.setScalar((spot.r / pxH) * viewH);
      p.body.rotation.y = (reduceMotion ? 0 : time * p.spec.spin) + state.t * 5;
    }
    renderer.render(scene, camera);
  }

  resize();
  return { render, resize, setScene };
}