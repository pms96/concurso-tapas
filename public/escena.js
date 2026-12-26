// La barra de bar en 3D. Una sola escena con tres modos: "mesa", "tapa" y "podio".
import * as T from './vendor/three.module.min.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const mat = (color, roughness = 0.65, extra) => new T.MeshStandardMaterial({ color, roughness, ...extra });
const mesh = (geo, m, x = 0, y = 0, z = 0) => {
  const o = new T.Mesh(geo, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  return o;
};
const lathe = (pts, m, seg = 48) => mesh(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), seg), m);
const tube = (pts, r, m, seg = 40) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => V(...p))), seg, r, 10), m);
const group = (...o) => { const g = new T.Group(); g.add(...o); return g; };

function canvasTexture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
function rng(seed) {
  return () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
}

/** Deforma y tiñe los vértices para que parezca comida y no plástico. */
function organic(geo, amount, freq, a, b) {
  const p = geo.attributes.position, n = geo.attributes.normal, col = new Float32Array(p.count * 3);
  const A = new T.Color(a), B = new T.Color(b), c = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) * freq, y = p.getY(i) * freq, z = p.getZ(i) * freq;
    const k = (Math.sin(x * 1.7 + y * 2.3) * Math.sin(y * 1.9 - z * 2.1) + Math.sin(z * 2.7 + x * 1.3)) / 2;
    p.setXYZ(i, p.getX(i) + n.getX(i) * k * amount, p.getY(i) + n.getY(i) * k * amount, p.getZ(i) + n.getZ(i) * k * amount);
    c.lerpColors(A, B, k * 0.5 + 0.5).toArray(col, i * 3);
  }
  geo.setAttribute('color', new T.BufferAttribute(col, 3));
  geo.computeVertexNormals();
  return geo;
}
const blob = (geo, amount, freq, a, b, rough = 0.6) => mesh(organic(geo, amount, freq, a, b), new T.MeshStandardMaterial({ vertexColors: true, roughness: rough }));

/** Loncha ondulada con vetas de grasa. */
function slice(w, d, waves, a, b, stripe) {
  const g = new T.PlaneGeometry(w, d, 70, 14).rotateX(-Math.PI / 2), p = g.attributes.position;
  const col = new Float32Array(p.count * 3), A = new T.Color(a), B = new T.Color(b), c = new T.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), u = x / w + 0.5, v = z / d + 0.5;
    p.setXYZ(i, x * 0.92, Math.sin(u * Math.PI * waves + v) * 0.12 + Math.sin(u * Math.PI) * 0.1 - v * v * 0.05, z + Math.sin(u * 7) * 0.05);
    c.lerpColors(A, B, stripe(u, v)).toArray(col, i * 3);
  }
  g.setAttribute('color', new T.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, side: T.DoubleSide }));
}

function bread() {
  const crust = lathe([[0, 0], [0.62, 0], [0.71, 0.05], [0.73, 0.15], [0.68, 0.25]], mat('#b4642a', 0.85));
  const crumb = blob(new T.CylinderGeometry(0.685, 0.685, 0.05, 48, 1).translate(0, 0.245, 0), 0.006, 14, '#f7dfae', '#dca863', 0.95);
  const g = group(crust, crumb);
  g.scale.z = 0.8;
  return g;
}
function stick(h, y = 0) {
  return group(mesh(new T.CylinderGeometry(0.026, 0.026, h, 8), mat('#ecd09a', 0.8), 0, y + h / 2, 0),
    mesh(new T.SphereGeometry(0.05, 14, 10), mat('#ffc62e', 0.35), 0, y + h, 0));
}
function olive(y) {
  const o = mesh(new T.SphereGeometry(0.2, 28, 20).scale(1, 0.9, 1), mat('#83982b', 0.22), 0, y, 0);
  const pit = mesh(new T.SphereGeometry(0.065, 14, 10), mat('#d8342b', 0.3), 0.03, y + 0.02, 0.165);
  return group(o, pit);
}
function wedge(r, angle, h, top, side) {
  const s = new T.Shape();
  s.moveTo(0, 0);
  s.lineTo(Math.cos(Math.PI / 2 - angle / 2) * r, Math.sin(Math.PI / 2 - angle / 2) * r);
  s.absarc(0, 0, r, Math.PI / 2 - angle / 2, Math.PI / 2 + angle / 2);
  s.closePath();
  const g = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 4, curveSegments: 24 });
  g.rotateX(-Math.PI / 2).translate(0, 0.04, r * 0.55);
  return mesh(g, [top, side]);
}

const FOOD = {
  croqueta() {
    const one = (x, y, z, ry, rz = 0) => {
      const m = blob(new T.SphereGeometry(0.27, 56, 40).scale(1, 1.75, 1), 0.007, 37, '#d98d32', '#a8571b', 0.9);
      m.position.set(x, y, z); m.rotation.set(Math.PI / 2, 0, ry + rz); return m;
    };
    const paper = mesh(new T.CylinderGeometry(0.72, 0.72, 0.015, 24), mat('#fff6e6', 0.95), 0, 0.01, 0);
    return group(paper, one(-0.29, 0.27, 0.02, 0.12), one(0.29, 0.27, 0, -0.1), one(0, 0.67, 0, 0.75));
  },
  gilda() {
    const chili = (y, turn) => {
      const m = mat('#a9b83a', 0.3), pts = [[-0.62, y + 0.2, 0.06], [-0.34, y + 0.02, 0.04], [0, y, 0], [0.34, y + 0.03, -0.04], [0.6, y + 0.22, 0]];
      const g = group(tube(pts, 0.08, m), ...[pts[0], pts[4]].map(p => mesh(new T.SphereGeometry(0.08, 14, 10), m, ...p)));
      g.rotation.y = turn; return g;
    };
    const anchovy = tube([[-0.34, 0.6, 0.1], [-0.42, 0.68, 0.06], [0, 0.68, 0], [0.42, 0.7, -0.02], [0.44, 0.79, 0], [0, 0.8, 0], [-0.36, 0.84, 0.04]], 0.05, mat('#7d3024', 0.25), 70);
    return group(bread(), stick(1.35, 0.2), olive(0.45), anchovy, chili(0.95, 0.35), chili(1.02, -0.7), olive(1.27));
  },
  tortilla() {
    const w = wedge(1.12, 0.95, 0.34, mat('#dc9a35', 0.7), mat('#f8cd55', 0.6));
    w.position.set(0, 0.28, 0); w.rotation.y = 0.45;
    const spots = [];
    const r = rng(9);
    for (let i = 0; i < 9; i++) {
      const s = mesh(new T.SphereGeometry(0.075 + r() * 0.04, 12, 8).scale(1, 0.22, 1), mat(i % 3 ? '#b56a1f' : '#f7d886', 0.7), (r() - 0.5) * 0.42, 0.72, -0.28 + r() * 0.55);
      spots.push(s);
    }
    return group(bread(), w, ...spots, stick(0.75, 0.5));
  },
  gamba() {
    const g = bread(), sauce = mesh(new T.CylinderGeometry(0.46, 0.52, 0.05, 32), mat('#fff0c4', 0.4), 0, 0.29, 0);
    const body = new T.Group();
    for (let i = 0; i < 9; i++) {
      const a = -0.5 + i * 0.44, r = 0.235 - i * 0.014;
      const s = mesh(new T.SphereGeometry(r, 24, 16).scale(0.72, 1, 1), mat(i % 2 ? '#ffe3d2' : '#ff8354', 0.32), Math.cos(a) * 0.36, 0.38 + Math.sin(a) * 0.36, 0);
      s.rotation.z = a + Math.PI / 2; body.add(s);
    }
    for (const d of [-0.3, 0, 0.3]) {
      const t = mesh(new T.ConeGeometry(0.1, 0.34, 14).scale(1, 1, 0.35), mat('#e8431f', 0.4), -0.27, 0.12, d * 0.3);
      t.rotation.z = -2.3 + d; body.add(t);
    }
    body.position.set(0, 0.32, 0); body.rotation.y = -0.25;
    const herbs = [0, 1, 2, 3, 4].map(i => mesh(new T.SphereGeometry(0.03, 8, 6), mat('#4d8a2f'), Math.cos(i * 2.4) * 0.38, 0.33, Math.sin(i * 2.4) * 0.3));
    return group(g, sauce, body, ...herbs);
  },
  jamon() {
    const fat = (u, v) => Math.min(1, Math.max(0, (v - 0.84) * 9) + Math.max(0, Math.sin(v * 17 + u * 5) - 0.86) * 4);
    const a = slice(1.7, 0.72, 5, '#a01c2b', '#ffd9cf', fat), b = slice(1.35, 0.6, 4, '#b82637', '#ffe2d9', fat), c = slice(0.9, 0.5, 3, '#8f1626', '#ffd9cf', fat);
    a.position.y = 0.42; b.position.set(0.04, 0.6, -0.04); b.rotation.y = 0.5; c.position.set(-0.03, 0.75, 0); c.rotation.y = -0.45;
    const tomato = mesh(new T.CylinderGeometry(0.6, 0.6, 0.03, 36).scale(1, 1, 0.8), mat('#d8452a', 0.4), 0, 0.29, 0);
    return group(bread(), tomato, a, b, c, stick(0.8, 0.45));
  },
  queso() {
    const cheese = (x, ry, y) => {
      const w = wedge(0.95, 0.8, 0.17, mat('#ffeaa6', 0.55), mat('#e8c25d', 0.6));
      const rind = mesh(new T.CylinderGeometry(1, 1, 0.27, 24, 1, true, Math.PI - 0.42, 0.84).translate(0, 0.13, 0.523), mat('#4b2a18', 0.8, { side: T.DoubleSide }));
      const g = group(w, rind); g.position.set(x, y, 0); g.rotation.y = ry; return g;
    };
    const jelly = mesh(new T.BoxGeometry(0.34, 0.24, 0.34), mat('#a81a2e', 0.15, { transparent: true, opacity: 0.93 }), 0.02, 0.86, 0.02);
    jelly.rotation.y = 0.5;
    return group(bread(), cheese(-0.05, 0.35, 0.28), cheese(0.06, -0.5, 0.52), jelly, stick(0.75, 0.65));
  },
  salmon() {
    const cream = blob(new T.SphereGeometry(0.52, 36, 20).scale(1, 0.36, 0.8).translate(0, 0.36, 0), 0.03, 6, '#ffffff', '#fbeeda', 0.5);
    const fat = (u, v) => Math.max(0, Math.sin(u * 34 + v * 5) - 0.45) * 1.3;
    const a = slice(1.6, 0.66, 4, '#ff7a45', '#ffd2b3', fat), b = slice(1, 0.52, 3, '#ff6c3a', '#ffcdb0', fat);
    a.position.y = 0.55; b.position.set(0, 0.72, 0); b.rotation.y = 0.6;
    const dill = [];
    for (let i = 0; i < 8; i++) {
      const l = mesh(new T.ConeGeometry(0.018, 0.34, 6), mat('#3f8a37'), 0.05, 0.98, 0);
      l.rotation.set(Math.sin(i * 0.8) * 0.9, 0, Math.cos(i * 0.8) * 0.9); dill.push(l);
    }
    return group(bread(), cream, a, b, ...dill);
  },
  dulce() {
    const cup = new T.CylinderGeometry(0.6, 0.42, 0.5, 96, 1), p = cup.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + Math.sin(a * 24) * 0.035;
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
    }
    cup.computeVertexNormals();
    const g = group(mesh(cup, mat('#8c1730', 0.7), 0, 0.25, 0));
    for (let i = 0; i < 4; i++) {
      const t = mesh(new T.TorusGeometry(0.42 - i * 0.115, 0.17 - i * 0.012, 16, 40), mat(i % 2 ? '#ffd3da' : '#fff1ea', 0.45), 0, 0.55 + i * 0.17, 0);
      t.rotation.x = Math.PI / 2 + 0.07 * (i % 2 ? 1 : -1); g.add(t);
    }
    g.add(mesh(new T.SphereGeometry(0.33, 20, 14), mat('#fff1ea', 0.5), 0, 0.62, 0), mesh(new T.SphereGeometry(0.15, 24, 18), mat('#d5122b', 0.12), 0, 1.24, 0),
      tube([[0, 1.36, 0], [0.04, 1.52, 0], [0.14, 1.62, 0]], 0.012, mat('#5b3a1a')));
    return g;
  },
};
export const KINDS = Object.keys(FOOD);

function plate() {
  return group(lathe([[0, 0.03], [0.55, 0.03], [0.62, 0.0], [0.7, 0.03], [1, 0.12], [1.02, 0.145], [0.99, 0.15], [0.72, 0.075], [0, 0.065]], mat('#fff4e4', 0.22), 64),
    (() => { const r = mesh(new T.TorusGeometry(0.93, 0.012, 8, 72), mat('#96142b', 0.4), 0, 0.137, 0); r.rotation.x = Math.PI / 2; return r; })());
}

function banner(text) {
  const tex = canvasTexture(512, 200, (g, w, h) => {
    const font = s => `400 ${s}px "Lilita One", system-ui, sans-serif`;
    let size = 78, lines;
    const wrap = () => {
      g.font = font(size);
      const out = [''];
      for (const word of text.split(' ')) {
        const next = (out.at(-1) + ' ' + word).trim();
        if (g.measureText(next).width > 420 && out.at(-1)) out.push(word); else out[out.length - 1] = next;
      }
      return out;
    };
    while ((lines = wrap()).length > 2 || lines.some(l => g.measureText(l).width > 430)) { size -= 4; if (size < 30) break; }
    g.fillStyle = '#ffc62e';
    g.beginPath(); g.moveTo(8, 14); g.lineTo(504, 14); g.lineTo(478, h / 2); g.lineTo(504, h - 14); g.lineTo(8, h - 14); g.lineTo(34, h / 2); g.closePath(); g.fill();
    g.fillStyle = '#2b0d14'; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.slice(0, 2).forEach((l, i, a) => g.fillText(l, w / 2, h / 2 + 4 + (i - (a.length - 1) / 2) * size * 1.02, 440));
  });
  const s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthTest: true, toneMapped: false }));
  s.scale.set(1.75, 0.68, 1);
  s.position.y = 1.95;
  return s;
}

function backdrop() {
  return canvasTexture(1536, 768, (g, w, h) => {
    const r = rng(77);
    const bg = g.createRadialGradient(w / 2, h * 0.5, 40, w / 2, h * 0.55, w * 0.6);
    bg.addColorStop(0, '#8d2434'); bg.addColorStop(0.5, '#4c1020'); bg.addColorStop(1, '#1b0a10');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    const glass = ['#d9862c', '#3f6d3a', '#5d938c', '#c9a24a', '#294f57', '#b8472a', '#e6c98d'];
    for (const y of [330, 560]) {
      for (let x = 30; x < w - 30;) {
        const bw = 26 + r() * 26, bh = 96 + r() * 70, c = glass[Math.floor(r() * glass.length)];
        g.globalAlpha = 0.75; g.fillStyle = c;
        g.beginPath(); g.roundRect(x, y - bh * 0.66, bw, bh * 0.66, 7); g.fill();
        g.beginPath(); g.moveTo(x + 3, y - bh * 0.62); g.quadraticCurveTo(x + bw * 0.38, y - bh * 0.76, x + bw * 0.38, y - bh); g.lineTo(x + bw * 0.62, y - bh); g.quadraticCurveTo(x + bw * 0.62, y - bh * 0.76, x + bw - 3, y - bh * 0.62); g.fill();
        g.globalAlpha = 0.35; g.fillStyle = '#fff3d6'; g.fillRect(x + 5, y - bh * 0.58, 4, bh * 0.45);
        g.globalAlpha = 0.6; g.fillStyle = '#f4e3c0'; g.fillRect(x + 2, y - bh * 0.4, bw - 4, bh * 0.18);
        x += bw + 6 + r() * 20;
      }
      g.globalAlpha = 1; g.fillStyle = '#c47a34'; g.fillRect(0, y, w, 5); g.fillStyle = '#4a2413'; g.fillRect(0, y + 5, w, 15);
    }
    for (let i = 0; i < 26; i++) {
      const x = (i + 0.5) * w / 26, y = 70 + Math.sin(i * 0.75) * 26 + 24, l = g.createRadialGradient(x, y, 1, x, y, 34);
      l.addColorStop(0, '#fff2c4'); l.addColorStop(0.2, 'rgba(255,190,80,.75)'); l.addColorStop(1, 'rgba(255,150,50,0)');
      g.fillStyle = l; g.fillRect(x - 36, y - 36, 72, 72);
    }
  });
}
const wood = () => canvasTexture(1024, 512, (g, w, h) => {
  const r = rng(5);
  g.fillStyle = '#8a4a24'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) { g.fillStyle = ['#91502a', '#7f4220', '#995730', '#86461f'][i]; g.fillRect(0, i * h / 4, w, h / 4 - 3); }
  for (let i = 0; i < 260; i++) {
    const y = r() * h, a = r() * 5;
    g.strokeStyle = r() > 0.5 ? 'rgba(50,20,8,.22)' : 'rgba(240,170,100,.13)'; g.lineWidth = 0.6 + r() * 1.8;
    g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + a, w * 0.6, y - a, w, y + a / 2); g.stroke();
  }
  g.fillStyle = 'rgba(30,10,4,.7)'; for (let i = 1; i < 4; i++) g.fillRect(0, i * h / 4 - 3, w, 3);
});

export function createStage(canvas, { auto = true } = {}) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const scene = new T.Scene();
  scene.background = new T.Color('#1b0a10');
  const camera = new T.PerspectiveCamera(30, 1, 0.1, 80);

  const wall = new T.Mesh(new T.PlaneGeometry(30, 15), new T.MeshBasicMaterial({ map: backdrop(), toneMapped: false }));
  wall.position.set(0, 3.2, -9);
  const bar = mesh(new T.BoxGeometry(34, 0.5, 13), mat('#d8b7a6', 0.42, { map: wood() }), 0, -0.25, 0);
  bar.castShadow = false;
  const edge = mesh(new T.CylinderGeometry(0.27, 0.27, 34, 20), mat('#b07a35', 0.3, { metalness: 0.5 }), 0, -0.24, 6.5);
  edge.rotation.z = Math.PI / 2;
  const hemi = new T.HemisphereLight('#ffe2c0', '#5a1f28', 1.25);
  const key = new T.SpotLight('#ffdfb0', 420, 40, 0.55, 0.65, 2);
  key.position.set(-3.5, 10.5, 8);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.bias = -0.0006; key.shadow.normalBias = 0.03;
  key.shadow.camera.near = 3; key.shadow.camera.far = 24;
  const rim = new T.DirectionalLight('#ff8f6b', 1.5);
  rim.position.set(4, 5, -6);
  scene.add(wall, bar, edge, hemi, key, key.target, rim);

  // Podio: tres tambores que salen de la barra.
  const steps = [[0, 1.25, '#e0a51c', '1'], [-2.15, 0.85, '#c9ccd2', '2'], [2.15, 0.55, '#c4743a', '3']].map(([x, h, c, n]) => {
    const side = canvasTexture(1024, 256, (g, w, hh) => {
      g.fillStyle = '#8c1730'; g.fillRect(0, 0, w, hh); g.fillStyle = c; g.fillRect(0, 0, w, 26); g.fillRect(0, hh - 14, w, 14);
      g.font = '400 170px "Lilita One", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.setTransform(h * 0.62 + 0.18, 0, 0, 1, w / 2, hh / 2 + 14); g.fillText(n, 0, 0);
    });
    const m = mesh(new T.CylinderGeometry(1, 1, h, 64, 1).rotateY(Math.PI), [mat('#ffffff', 0.5, { map: side }), mat(c, 0.3, { metalness: 0.4 }), mat(c)], x, -h, 0.4);
    m.visible = false;
    scene.add(m);
    return { m, x, h };
  });

  const N = 170;
  const confetti = new T.InstancedMesh(new T.PlaneGeometry(0.13, 0.2), new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }), N);
  const bits = Array.from({ length: N }, () => ({ p: V(0, 0, 0), v: V(0, 0, 0), r: Math.random() * 6 }));
  const tint = new T.Color();
  bits.forEach((_, i) => confetti.setColorAt(i, tint.set(['#ffc62e', '#ff5a4a', '#fff1ee', '#83b02b', '#ff9aa8'][i % 5])));
  confetti.visible = false; confetti.frustumCulled = false;
  scene.add(confetti);

  const items = new Map();
  let S = { mode: 'mesa', tapas: [], podium: [], shown: 0, top: 0, focus: null };
  let time = 0, party = 0, yaw = 0, yawGoal = 0, w = 1, h = 1;
  const eye = V(0, 5, 12), look = V(0, 0.6, 0), eyeGoal = V(0, 5, 12), lookGoal = V(0, 0.6, 0), m4 = new T.Matrix4(), e = new T.Euler(), qn = new T.Quaternion(), one = V(1, 1, 1);

  function free(o) {
    scene.remove(o.root);
    o.root.traverse(x => { x.geometry?.dispose(); for (const m of [].concat(x.material || [])) { m.map?.dispose(); m.dispose(); } });
  }
  function make(t) {
    const root = new T.Group(), spin = group(plate());
    if (t.kind) { const f = FOOD[t.kind](); f.position.y = 0.065; spin.add(f); }
    root.add(spin);
    const label = t.name ? banner(t.name) : null;
    if (label) root.add(label);
    root.scale.setScalar(calm ? 1 : 0.001);
    scene.add(root);
    return { root, spin, label, key: t.kind + '|' + t.name, pos: V(0, calm ? 0 : 5, 0), goal: V(0, 0, 0), vy: 0, size: 1, fresh: true, turn: Math.random() * 0.6 - 0.3 };
  }

  function layout() {
    const list = S.tapas, n = list.length, aspect = w / h, mode = S.mode;
    const fit = (W, H, up, center) => {
      const v = T.MathUtils.degToRad(camera.fov / 2), d = Math.max(W / 2 / (Math.tan(v) * aspect), H / 2 / Math.tan(v));
      lookGoal.copy(center);
      eyeGoal.set(0, Math.sin(up) * d, Math.cos(up) * d).add(center);
    };
    for (const o of items.values()) { o.size = 0; o.showLabel = mode !== 'tapa'; }
    if (mode === 'tapa') {
      const o = items.get(S.focus);
      if (o) { o.goal.set(0, 0, 0); o.size = 1.35; }
      fit(3.5, 3.9, 0.34, V(0, 1.12, 0));
    } else if (mode === 'podio') {
      const placed = new Map();
      S.podium.forEach((ids, i) => {
        const s = steps[S.top - S.shown + i];
        ids.forEach((id, j) => placed.set(id, V(s.x + (j - (ids.length - 1) / 2) * 1.1, s.h, 0.4 + (ids.length > 1 ? (j % 2) * 0.5 : 0))));
      });
      const rest = list.filter(t => !placed.has(t.id));
      for (const [id, p] of placed) { const o = items.get(id); if (o) { o.goal.copy(p); o.size = p.x === 0 ? 1 : 0.86; } }
      rest.forEach((t, i) => { const o = items.get(t.id); o.goal.set((i - (rest.length - 1) / 2) * Math.min(1.7, 7 / rest.length), 0, -2.6 - (i % 2) * 0.9); o.size = 0.62; o.showLabel = false; });
      fit(6.7, 4.5, 0.2, V(0, 1.45, 0));
    } else {
      const cols = n <= 3 ? Math.max(n, 1) : Math.min(Math.ceil(n / 2), aspect > 1.4 ? 5 : n > 9 ? 4 : 3), rows = Math.ceil(n / cols) || 1;
      list.forEach((t, i) => {
        const r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols);
        items.get(t.id).goal.set((i % cols - (inRow - 1) / 2) * 2.25, 0, (r - (rows - 1) / 2) * 3.15);
        items.get(t.id).size = 1;
      });
      fit(Math.max(cols * 2.25 + 0.5, 5), 3.2 + (rows - 1) * 2.05, 0.38 + Math.min(rows, 4) * 0.07, V(0, 0.55, 0.45));
    }
    steps.forEach((s, i) => { s.on = mode === 'podio' && i < S.top; });
  }

  function set(next) {
    const won = next.mode === 'podio' && next.top > 0 && next.shown === next.top && !(S.mode === 'podio' && S.shown === S.top && S.top);
    const wasEmpty = !items.size;
    S = { ...S, podium: [], shown: 0, top: 0, focus: null, ...next };
    const keep = new Set();
    let drop = 0;
    for (const t of S.tapas) {
      keep.add(t.id);
      const old = items.get(t.id);
      if (old && old.key === t.kind + '|' + t.name) continue;
      if (old) free(old);
      const o = make(t);
      if (old) { o.pos.copy(old.pos); o.root.scale.copy(old.root.scale); o.fresh = false; }
      else if (wasEmpty) o.wait = 0.15 + 0.13 * drop++;
      items.set(t.id, o);
    }
    for (const [id, o] of items) if (!keep.has(id)) { free(o); items.delete(id); }
    layout();
    for (const o of items.values()) if (o.fresh) { o.pos.x = o.goal.x; o.pos.z = o.goal.z; if (calm) o.pos.y = o.goal.y; o.fresh = false; }
    if (won && !calm) {
      party = 9;
      bits.forEach((b, i) => { const a = i * 2.4, s = 1 + Math.random() * 2.6; b.p.set(0, 2.6, 0.4); b.v.set(Math.cos(a) * s, 5 + Math.random() * 4, Math.sin(a) * s * 0.7 + 0.6); });
      confetti.visible = true;
    }
  }

  function tick(dt) {
    time += dt;
    const show = S.mode === 'podio', hunting = show && S.shown < S.top, k = calm ? 99 : 5;
    for (const o of items.values()) {
      if (o.wait > 0) { o.wait -= dt; continue; }
      o.pos.x = damp(o.pos.x, o.goal.x, k, dt); o.pos.z = damp(o.pos.z, o.goal.z, k, dt);
      if (calm) o.pos.y = o.goal.y;
      else if (o.pos.y > o.goal.y + 0.002 || o.vy) { // cae y rebota
        o.vy -= 22 * dt; o.pos.y += o.vy * dt;
        if (o.pos.y < o.goal.y) { if (o.goal.y - o.pos.y > 0.3) { o.pos.y = damp(o.pos.y, o.goal.y + 0.05, 9, dt); o.vy = 0; } else { o.pos.y = o.goal.y; o.vy = o.vy < -1.2 ? -o.vy * 0.32 : 0; } }
      } else if (o.pos.y < o.goal.y - 0.002) o.pos.y = damp(o.pos.y, o.goal.y + 0.05, 4, dt);
      o.root.position.copy(o.pos);
      const s = damp(o.root.scale.x, Math.max(o.size, 0.001), calm ? 99 : 8, dt);
      o.root.scale.setScalar(s); o.root.visible = s > 0.02;
      const winner = show && S.shown === S.top && o.goal.y === steps[0].h;
      if (!calm && (S.mode === 'tapa' || winner)) o.turn += dt * 0.7;
      o.spin.rotation.y = o.turn + (S.mode === 'mesa' && !calm ? Math.sin(time * 0.6 + o.goal.x) * 0.12 : 0);
      if (o.label) {
        o.label.visible = o.showLabel;
        // En la mesa, el banderín va delante del plato para no tapar la comida.
        o.label.position.set(0, show ? 2.05 : 0.38, show ? 0 : 1.22);
      }
    }
    for (const s of steps) {
      s.m.position.y = damp(s.m.position.y, s.on ? s.h / 2 : -s.h, calm ? 99 : 4, dt);
      s.m.visible = s.m.position.y > -s.h / 2;
    }
    // Luces: en el podio se apaga el bar y un foco busca a la siguiente.
    const dark = show ? (hunting ? 0.3 : 0.5) : 1;
    hemi.intensity = damp(hemi.intensity, 1.25 * dark, 3, dt); rim.intensity = damp(rim.intensity, 1.5 * dark, 3, dt);
    wall.material.color.setScalar(damp(wall.material.color.r, show ? (hunting ? 0.32 : 0.65) : 1, 3, dt));
    key.angle = damp(key.angle, hunting ? 0.17 : show ? 0.4 : 0.55, 3, dt);
    key.intensity = damp(key.intensity, hunting ? 900 : 480, 3, dt);
    const tx = hunting && !calm ? Math.sin(time * 1.25) * 3 : 0, tz = hunting && !calm ? -1.2 + Math.sin(time * 0.83) * 1.4 : 0;
    key.target.position.x = damp(key.target.position.x, tx, 4, dt); key.target.position.z = damp(key.target.position.z, tz, 4, dt);
    if (party > 0) {
      party -= dt; if (party <= 0) confetti.visible = false;
      bits.forEach((b, i) => {
        b.v.y -= 5.2 * dt; b.v.multiplyScalar(1 - 0.75 * dt); b.p.addScaledVector(b.v, dt);
        if (b.p.y < 0.02) { b.p.y = 0.02; b.v.set(0, 0, 0); e.set(Math.PI / 2, 0, b.r); } else { b.r += dt * 5; e.set(b.r, b.r * 0.7, i); }
        confetti.setMatrixAt(i, m4.compose(b.p, qn.setFromEuler(e), one));
      });
      confetti.instanceMatrix.needsUpdate = true;
    }
    if (!dragging) yawGoal = damp(yawGoal, 0, 0.8, dt);
    yaw = damp(yaw, yawGoal + (calm ? 0 : Math.sin(time * 0.25) * 0.05), 8, dt);
    for (const a of ['x', 'y', 'z']) { eye[a] = damp(eye[a], eyeGoal[a], calm ? 99 : 3.2, dt); look[a] = damp(look[a], lookGoal[a], calm ? 99 : 3.2, dt); }
    camera.position.copy(eye).sub(look).applyAxisAngle(V(0, 1, 0), yaw).add(look);
    camera.lookAt(look);
  }
  const render = () => renderer.render(scene, camera);

  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    w = r.width; h = r.height;
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    layout();
    if (!auto) return;
    render();
  }
  let dragging = false, px = 0;
  canvas.addEventListener('pointerdown', ev => { dragging = true; px = ev.clientX; });
  addEventListener('pointermove', ev => { if (dragging) { yawGoal = Math.max(-0.7, Math.min(0.7, yawGoal - (ev.clientX - px) * 0.006)); px = ev.clientX; } });
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { dragging = false; });

  resize();
  if (auto) {
    let visible = true, last = 0;
    const ro = new ResizeObserver(resize); ro.observe(canvas);
    const io = new IntersectionObserver(x => { visible = x.at(-1).isIntersecting; }); io.observe(canvas);
    renderer.setAnimationLoop(now => {
      if (!visible || now - last < 24) return; // unos 30-40 fps: suficiente y cuida la batería
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      tick(dt); render();
    });
  }
  return { set, tick, render };
}
