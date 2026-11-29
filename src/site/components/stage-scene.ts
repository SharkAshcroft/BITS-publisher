import * as THREE from "three";

export type SceneHandle = { dispose: () => void };
type Progress = { current: number };

// Logo keyframes: [progress, x, y, z, rotX, rotY, scale, spread]
// Wide layout puts the logo opposite the active text panel; narrow layout parks it above the text.
const KEYS: number[][] = [
  [0.0, 2.6, 0.0, 0.0, 0.0, -0.45, 1.0, 1.0],
  [0.2, 2.6, 0.1, 0.0, 0.05, 0.1, 1.0, 1.0],
  [0.3, -2.8, 0.0, -1.0, 0.0, 1.0, 0.85, 2.6],
  [0.46, -2.8, 0.15, -1.0, 0.08, 1.35, 0.85, 1.0],
  [0.55, 2.9, 0.0, -2.2, 0.0, -1.1, 0.9, 2.6],
  [0.7, 2.9, 0.1, -2.2, -0.08, -0.8, 0.9, 1.0],
  [0.8, -2.9, 0.0, -3.4, 0.0, 1.5, 1.0, 2.6],
  [1.0, -1.2, 0.3, -6.0, 0.12, 2.5, 1.15, 1.0],
];

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

function sample(p: number) {
  let i = 0;
  while (i < KEYS.length - 2 && p > KEYS[i + 1][0]) i++;
  const a = KEYS[i];
  const b = KEYS[i + 1];
  const t = smooth(clamp01((p - a[0]) / (b[0] - a[0])));
  return a.slice(1).map((v, k) => v + (b[k + 1] - v) * t);
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0, "rgba(91,148,224,0.9)");
  grad.addColorStop(0.45, "rgba(50,108,186,0.28)");
  grad.addColorStop(1, "rgba(50,108,186,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStageScene(host: HTMLElement, progress: Progress, onFail: () => void): SceneHandle {
  const small = window.innerWidth < 820;
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: !small, powerPreference: "high-performance" });
  } catch {
    onFail();
    return { dispose: () => {} };
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
  renderer.setClearColor(0x000000, 0);
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;";
  host.appendChild(canvas);

  const lost = (e: Event) => {
    e.preventDefault();
    onFail();
  };
  canvas.addEventListener("webglcontextlost", lost);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
  camera.position.set(0, 0, 9);

  // ── Logo: stacked copies of the official PNG give a layered, extruded look when rotated.
  const logo = new THREE.Group();
  scene.add(logo);
  const LAYERS = small ? 5 : 8;
  const layerMats: THREE.MeshBasicMaterial[] = [];
  const layers: THREE.Mesh[] = [];
  const planeGeo = new THREE.PlaneGeometry(4.6, 4.6);
  const texture = new THREE.TextureLoader().load("/brand/bits-blue.png", () => {
    loaded = true;
  });
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  let loaded = false;
  let fade = 0;
  for (let i = 0; i < LAYERS; i++) {
    const front = i === LAYERS - 1;
    const mat = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity: 0, depthWrite: false });
    layerMats.push(mat);
    const mesh = new THREE.Mesh(planeGeo, mat);
    layers.push(mesh);
    mesh.userData.base = (i - (LAYERS - 1)) * 0.09;
    mesh.userData.alpha = front ? 1 : 0.1 + (i / LAYERS) * 0.2;
    logo.add(mesh);
  }

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  glow.scale.set(11, 11, 1);
  glow.position.z = -1;
  scene.add(glow);

  // ── Node network: echoes the circuit nodes in the mane. Disperses on scroll and re-forms as a ring.
  const N = small ? 64 : 120;
  const base = new Float32Array(N * 3);
  const ring = new Float32Array(N * 3);
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const r = 5.2 + Math.random() * 3.6;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    base[i * 3] = r * Math.sin(ph) * Math.cos(th);
    base[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th) * 0.7;
    base[i * 3 + 2] = r * Math.cos(ph) - 2;
    const a = (i / N) * Math.PI * 2;
    ring[i * 3] = Math.cos(a) * 6.2;
    ring[i * 3 + 1] = Math.sin(a) * 3.4;
    ring[i * 3 + 2] = -4 + Math.sin(a * 3) * 0.6;
  }
  pos.set(base);
  const pointsGeo = new THREE.BufferGeometry();
  pointsGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const pointsMat = new THREE.PointsMaterial({ color: 0xcfe0fa, size: small ? 0.11 : 0.09, transparent: true, opacity: 0, depthWrite: false });
  const points = new THREE.Points(pointsGeo, pointsMat);

  const edges: number[] = [];
  for (let i = 0; i < N; i++) {
    const d: [number, number][] = [];
    for (let j = 0; j < N; j++) {
      if (j === i) continue;
      const dx = base[i * 3] - base[j * 3], dy = base[i * 3 + 1] - base[j * 3 + 1], dz = base[i * 3 + 2] - base[j * 3 + 2];
      d.push([dx * dx + dy * dy + dz * dz, j]);
    }
    d.sort((x, y) => x[0] - y[0]);
    edges.push(i, d[0][1], i, d[1][1]);
  }
  const linePos = new Float32Array(edges.length * 3);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute("position", new THREE.BufferAttribute(linePos, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: 0x5b94e0, transparent: true, opacity: 0, depthWrite: false });
  const lines = new THREE.LineSegments(lineGeo, lineMat);

  const network = new THREE.Group();
  network.add(points, lines);
  scene.add(network);

  // ── Sizing, pointer parallax, visibility
  let narrow = small;
  const resize = () => {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    narrow = w < 820;
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  const fine = window.matchMedia("(pointer: fine)").matches;
  const onPointer = (e: PointerEvent) => {
    pointer.tx = (e.clientX / window.innerWidth - 0.5) * 2;
    pointer.ty = (e.clientY / window.innerHeight - 0.5) * 2;
  };
  if (fine) window.addEventListener("pointermove", onPointer, { passive: true });

  let visible = true;
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  });
  io.observe(host);

  let raf = 0;
  let smoothP = progress.current;
  const clock = new THREE.Clock();

  const tick = () => {
    raf = requestAnimationFrame(tick);
    if (!visible || document.hidden) return;
    const time = clock.getElapsedTime();
    smoothP += (progress.current - smoothP) * 0.14;
    const p = smoothP;
    if (loaded && fade < 1) fade = Math.min(1, fade + 0.035);

    const [x, y, z, rx, ry, sc, spread] = sample(p);
    const nx = narrow ? x * 0.12 : x;
    const ny = narrow ? y + 1.55 : y;
    const s = narrow ? sc * 0.55 : sc;
    pointer.x += (pointer.tx - pointer.x) * 0.06;
    pointer.y += (pointer.ty - pointer.y) * 0.06;

    logo.position.set(nx, ny + Math.sin(time * 0.8) * 0.06, z);
    logo.rotation.set(rx + pointer.y * 0.08, ry + pointer.x * 0.18 + Math.sin(time * 0.35) * 0.05, 0);
    logo.scale.setScalar(s);
    layers.forEach((m, i) => {
      m.position.z = (m.userData.base as number) * spread;
      layerMats[i].opacity = (m.userData.alpha as number) * fade * (p > 0.9 ? 1 - (p - 0.9) * 3 : 1);
    });
    glow.material.opacity = 0.55 * fade;
    glow.position.set(nx, ny, z - 1.2);

    // Network: spreads outward through the middle, re-forms as a ring at the end.
    const morph = smooth(clamp01((p - 0.78) / 0.2));
    const swell = 1 + Math.sin(clamp01(p) * Math.PI) * 0.45;
    for (let i = 0; i < N * 3; i += 3) {
      pos[i] = (base[i] * swell) * (1 - morph) + ring[i] * morph;
      pos[i + 1] = (base[i + 1] * swell) * (1 - morph) + ring[i + 1] * morph;
      pos[i + 2] = (base[i + 2] * swell) * (1 - morph) + ring[i + 2] * morph;
    }
    pointsGeo.attributes.position.needsUpdate = true;
    for (let e = 0; e < edges.length; e++) {
      const n = edges[e] * 3;
      linePos[e * 3] = pos[n];
      linePos[e * 3 + 1] = pos[n + 1];
      linePos[e * 3 + 2] = pos[n + 2];
    }
    lineGeo.attributes.position.needsUpdate = true;
    network.rotation.y = p * 1.4 + time * 0.03;
    network.rotation.x = Math.sin(time * 0.2) * 0.05;
    pointsMat.opacity = 0.85 * fade;
    lineMat.opacity = (0.16 + 0.12 * Math.sin(p * Math.PI)) * fade;

    camera.position.z = 9 - Math.sin(clamp01(p) * Math.PI) * 1.2;
    camera.position.x = pointer.x * 0.25;
    camera.position.y = -pointer.y * 0.15;
    camera.lookAt(0, 0, -1);
    renderer.render(scene, camera);
  };
  tick();

  return {
    dispose: () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      window.removeEventListener("pointermove", onPointer);
      canvas.removeEventListener("webglcontextlost", lost);
      planeGeo.dispose();
      layerMats.forEach((m) => m.dispose());
      texture.dispose();
      (glow.material.map as THREE.Texture | null)?.dispose();
      glow.material.dispose();
      pointsGeo.dispose();
      pointsMat.dispose();
      lineGeo.dispose();
      lineMat.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
