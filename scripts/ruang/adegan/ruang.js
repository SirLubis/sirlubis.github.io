import * as T from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { WebGPUPathTracer, OIDNDenoiser } from 'three-gpu-pathtracer/webgpu';
import { initUNetFromURL } from 'oidn-webgpu';
import * as g from './kamera.js';

const q = new URLSearchParams(location.search);
const num = (k, d) => (q.has(k) ? +q.get(k) : d);
window.state = { samples: 0, error: null };
addEventListener('error', (e) => (state.error = e.message));
addEventListener('unhandledrejection', (e) => (state.error = String(e.reason?.stack || e.reason)));
const [U0, V0, U1, V1] = (q.get('area') || '0,0,4240,2400').split(',').map(Number);
const flat = q.get('datar')?.split(',').map(Number); const W = num('w', 1060), H = Math.round(flat ? (W * (flat[3] - flat[1])) / (flat[2] - flat[0]) : (W * (V1 - V0)) / (U1 - U0));
const light = q.get('cahaya') || 'siang';
const has = (name) => (q.get('benda') ?? 'jam,lampu,pot').split(',').includes(name);
const quick = q.has('cepat'), masking = q.has('topeng') || q.has('id');
/** Satu sumber cahaya saja, putih, supaya pengaruhnya bisa dipisah. */
const only = q.get('hanya'); let tag = 'dinding'; const IDS = ['kosong', 'dinding', 'kusen', 'meja', 'lantai', 'casing', 'speaker1', 'speaker2', 'monitor', 'leher', 'papan', 'alas', 'tetikus', 'jam', 'lampu', 'pot', 'kertas', 'kaca', 'suhu', 'kerai'];

const w0 = Math.hypot(...[0, 1, 2].map((i) => g.onDesk(1215, 1865)[i] - g.onDesk(1748, 1785)[i]));
g.setH(0.2 / w0);
const DESK = -g.h, WALL = -2.06;
const scene = new T.Scene();
const M = (o) => new T.MeshPhysicalMaterial(o);
const paint = (color, o = {}) => (masking ? new T.MeshBasicMaterial({ color: '#000' }) : M({ color, roughness: 0.9, ...o }));
const add = (geo, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.userData.tag = tag; scene.add(o); return o; };
/** Balok dari sudut ke sudut. */
const block = (x0, y0, z0, x1, y1, z1, m) => add(new T.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), m, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
const quad = (points, m) => { const geo = new T.BufferGeometry(); const [a, b, c, d] = points; geo.setAttribute('position', new T.Float32BufferAttribute([...a, ...d, ...c, ...a, ...c, ...b], 3)); geo.setAttribute('uv', new T.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 1, 0, 1, 1], 2)); geo.computeVertexNormals(); return add(geo, m); };

// ---- Ruangan: dinding dengan lubang jendela, meja, lantai, dan ruangan di belakang kamera.
const win = [g.onWall(1690, -300, WALL), g.onWall(3130, -300, WALL), g.onWall(3105, 1500, WALL), g.onWall(1740, 1500, WALL)];
const [wx0, wx1] = [g.onWall(1700, 300, WALL)[0], g.onWall(3118, 300, WALL)[0]];
// Di foto tegak untuk HP, bagian atas jendelanya terlihat.
const [wy0, wy1] = [DESK - 0.02, num('atas', 1.1)];
const paintLine = g.onWall(1200, 600, WALL)[1];
const white = paint('#d8d5d0'), blue = paint('#6fb2cf');
for (const [x0, x1] of [[-1.6, wx0], [wx1, 3.4]]) { block(x0, paintLine, WALL - 0.12, x1, 2, WALL, white); block(x0, -1.6, WALL - 0.12, x1, paintLine, WALL, blue); }
block(wx0, -1.6, WALL - 0.12, wx1, wy0, WALL, blue);
if (wy1 < 1) {
  block(wx0 - 0.02, wy1, WALL - 0.12, wx1 + 0.02, 2, WALL, white);
  // Kusen atas, dan kerai yang tergulung. Talinya terlihat di foto, di kedua sisi jendela.
  tag = 'kerai'; const [x0, x1] = [g.onWall(1612, 0, WALL)[0], g.onWall(3420, 0, WALL)[0]]; const cloth = paint('#e4dcc6', { roughness: 0.8 }), z = WALL + 0.046;
  block(x0, wy1 - 0.06, WALL - 0.08, x1, wy1, WALL + 0.02, paint('#33333a'));
  const roll = (r, y, at, m) => { const o = add(new T.CylinderGeometry(r, r, x1 - x0 + 0.036, 48), m, (x0 + x1) / 2, y, at); o.rotation.z = Math.PI / 2; return o; };
  roll(0.024, wy1 + 0.012, z, cloth); block(x0 - 0.018, wy1 - 0.055, z + 0.0225, x1 + 0.018, wy1 + 0.012, z + 0.0235, cloth); roll(0.0065, wy1 - 0.057, z + 0.023, paint('#cfc6ae', { roughness: 0.6 }));
  block(x0 - 0.024, wy1 - 0.016, WALL, x0 - 0.019, wy1 + 0.04, z + 0.028, paint('#d9d4c8', { roughness: 0.5 }));
}
tag = 'kusen'; const frame = paint('#33333a');
const barY = g.onWall(1760, 660, WALL)[1];
block(wx0, barY - 0.035, WALL - 0.08, wx1, barY + 0.035, WALL + 0.02, frame);
block(wx0 - 0.01, wy0, WALL - 0.08, wx0 + 0.05, wy1, WALL + 0.02, frame); block(wx1 - 0.05, wy0, WALL - 0.08, wx1 + 0.01, wy1, WALL + 0.02, frame);
tag = 'meja'; const deskM = paint('#d9d2c4', { roughness: 0.55 });
block(-0.085, DESK - 0.03, WALL, 3.4, DESK, -1.155, deskM);
tag = 'lantai'; block(-1.6, -1.6, WALL, 3.4, -1.5, 2, paint('#9fb0bb')); tag = 'dinding';
if (!q.has('buka')) { block(-1.6, 1.6, WALL, 3.4, 1.7, 2, paint('#cfccc6')); block(-1.7, -1.6, WALL, -1.6, 1.7, 2, paint('#c8c5c0')); block(3.4, -1.6, WALL, 3.5, 1.7, 2, paint('#c8c5c0')); block(-1.6, -1.6, 2, 3.4, 1.7, 2.1, paint('#c0bcb6')); }

// ---- Tiruan kasar benda di foto, hanya untuk menerima dan menghalangi cahaya.
const CASE_Z = -1.372;
const [cL, cR] = [g.onWall(1090, 930, CASE_Z), g.onWall(1650, 860, CASE_Z)];
const topY = g.onWall(1370, 905, CASE_Z)[1];
const back = g.onDesk(1100, 795, topY + 0.02);
state.casing = [cL, cR, topY, back].flat();
tag = 'casing'; const olive = paint('#6d6e58', { roughness: 0.5 });
const holed = has('tombol');
block(0.034, DESK, CASE_Z - 0.4, 0.233, topY + 0.015, CASE_Z - (holed ? 0.016 : 0), olive);
if (holed) {
  // Tombol daya aslinya: kecil dan bening, di bawah kedua lampu indikatornya.
  const [bx, by] = g.onWall(1633, 1592, CASE_Z);
  const face = new T.Shape([[0.034, DESK], [0.233, DESK], [0.233, topY + 0.015], [0.034, topY + 0.015]].map(([x, y]) => new T.Vector2(x, y)));
  face.holes.push(new T.Path().absarc(bx, by, 0.0135, 0, Math.PI * 2, true));
  add(new T.ShapeGeometry(face, 96), olive, 0, 0, CASE_Z);
  const press = num('tekan', 0);
  const button = new T.Group(); button.position.set(bx, by, CASE_Z); scene.add(button);
  const turn = (points, m, name) => { const o = new T.Mesh(new T.LatheGeometry(points.map(([r, z]) => new T.Vector2(r, z)), 160), m); o.rotation.x = Math.PI / 2; o.userData.tag = name; button.add(o); m.side = T.DoubleSide; return o; };
  const round = (cx, cz, r, from, to, n = 10) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return [cx + r * Math.cos(a), cz + r * Math.sin(a)]; });
  const lit = only === 'L';
  // Casingnya melandai ke dalam, lalu cincin logam tipis.
  turn([...round(0.0136, -0.0018, 0.0018, Math.PI / 2, Math.PI * 0.9), [0.0116, -0.0026], [0.0112, -0.012]], olive, 'casing');
  turn([[0.0113, -0.004], ...round(0.0107, -0.0009, 0.0007, 0, Math.PI, 14), [0.01, -0.004], [0.01, -0.012]], M({ color: '#b9bcc0', metalness: masking ? 0 : 0.9, roughness: 0.28 }), 'tetikus');
  const Z = 0.0004 - press, R0 = 0.0096;
  // Plastik susu yang diterangi dari dalam: paling terang di tepinya.
  const cap = (glow) => paint('#c4ced0', { roughness: 0.22, clearcoat: 0.6, clearcoatRoughness: 0.15, emissive: '#ffffff', emissiveIntensity: lit ? glow : 0 });
  turn([[R0, -0.0118], [R0, Z - 0.0012], ...round(R0 - 0.0012, Z - 0.0012, 0.0012, 0, Math.PI * 0.4, 6)], cap(2.4), 'tetikus');
  for (let i = 0; i < 6; i++) { const at = (k) => { const r = ((R0 - 0.0009) * (6 - k)) / 6; return [Math.max(0, r), Z - 0.0001 + 0.0006 * (1 - (r / R0) ** 2)]; }; turn([at(i), at(i + 1)], cap([1.7, 1.25, 1, 0.85, 0.75, 0.7][i]), 'tetikus'); }
  const mark = paint('#5d6a70', { roughness: 0.6, emissive: '#ffffff', emissiveIntensity: lit ? 5 : 0 });
  const arc = new T.Shape(); const [ro, ri, a0] = [0.0046, 0.0037, 0.62]; arc.absarc(0, 0, ro, Math.PI / 2 + a0, Math.PI / 2 - a0 + Math.PI * 2, false); arc.absarc(0, 0, ri, Math.PI / 2 - a0 + Math.PI * 2, Math.PI / 2 + a0, true);
  const bar = new T.Shape([[-0.00045, 0.0012], [0.00045, 0.0012], [0.00045, 0.0056], [-0.00045, 0.0056]].map(([x, y]) => new T.Vector2(x, y)));
  for (const shape of [arc, bar]) { const o = new T.Mesh(new T.ShapeGeometry(shape, 64), mark); o.position.z = Z + 0.0007; o.userData.tag = 'tetikus'; button.add(o); }
}
tag = 'speaker1'; const spk = paint('#a59d88');
const s1 = [g.onDesk(1763, 1596), g.onDesk(2075, 1572)]; const sTop = g.onWall(1870, 835, s1[0][2])[1];
block(s1[0][0] + 0.01, DESK, s1[0][2] - 0.1, s1[1][0] - 0.005, sTop, s1[0][2], spk);
tag = 'speaker2'; const s2 = [g.onDesk(3064, 1356), g.onDesk(3352, 1320)]; const s2Top = g.onWall(3260, 640, s2[1][2])[1];
block(s2[0][0] + 0.02, DESK, s2[1][2] - 0.1, s2[1][0], s2Top, s2[1][2], spk);
const MZ = num('mz', -1.56);
const mon = [[2111, 499], [3107, 432], [3153, 1284], [2200, 1399]].map(([u, v]) => g.onWall(u, v, MZ));
state.monitor = mon.flat();
tag = 'monitor'; const beige = paint('#b3a88e');
block(Math.max(mon[0][0], mon[3][0]), mon[3][1], MZ - 0.08, Math.min(mon[1][0], mon[2][0]), mon[0][1], MZ, beige);
block(mon[0][0] + 0.05, mon[3][1] + 0.04, MZ - 0.36, mon[1][0] - 0.05, mon[0][1] - 0.02, MZ - 0.08, beige);
tag = 'leher'; block((mon[0][0] + mon[1][0]) / 2 - 0.11, DESK, MZ - 0.24, (mon[0][0] + mon[1][0]) / 2 + 0.11, mon[3][1], MZ - 0.03, paint('#6f6268'));
const GLASS = [[2261.5, 594], [3028, 528], [3069, 1124], [2324, 1231]].map(([u, v]) => g.onWall(u, v, MZ + 0.002));
state.kaca = GLASS.flat();
tag = 'kaca'; quad(GLASS, masking ? paint('#000') : M({ color: '#0b1012', roughness: 0.3, emissive: only ? '#ffffff' : '#5fa8ff', emissiveIntensity: only ? (only === 'C' ? 3 : 0) : { siang: 0, senja: num('crt', 1), malam: num('crt', 1) }[light] }));
tag = 'papan'; { const kb = block(0.42, DESK, -1.48, 0.965, DESK + 0.028, -1.25, paint('#c9bfa8')); kb.rotation.y = 0.0; }
tag = 'alas'; quad([g.onDesk(3285, 1425), g.onDesk(3770, 1320), g.onDesk(4060, 1490), g.onDesk(3600, 1600)].map(([x, y, z]) => [x, y + 0.002, z]), paint('#16171d'));
tag = 'tetikus'; { const [x, y, z] = g.onDesk(3625, 1475); const m = add(new T.SphereGeometry(1, 32, 16), paint('#b9babd', { roughness: 0.4 }), x, y + 0.012, z); m.scale.set(0.034, 0.024, 0.055); m.rotation.y = 0.5; }

// ---- Benda baru.
const loader = new GLTFLoader();
const shown = [];
const place = (o, name) => { o.traverse((n) => (n.userData.tag = name)); scene.add(o); shown.push(o); if (masking) o.traverse((n) => { if (n.isMesh) { const old = n.material; n.material = new T.MeshBasicMaterial({ color: '#fff', alphaMap: null, map: old.alphaTest || old.transparent ? null : null, side: T.DoubleSide }); } }); return o; };
if (has('jam')) {
  const { scene: clock } = await loader.loadAsync('/model/wall_clock/wall_clock_4k.gltf');
  clock.traverse((n) => { if (/hand/.test(n.name)) n.visible = false; });
  const drop = []; clock.traverse((n) => { if (n.name.match(/_hand/)) drop.push(n); }); drop.forEach((n) => n.removeFromParent());
  const faceMap = await new T.TextureLoader().loadAsync('/tekstur/jam-bersih.jpg'); faceMap.colorSpace = T.SRGBColorSpace; faceMap.flipY = false; faceMap.anisotropy = 8;
  clock.traverse((n) => { if (!n.isMesh) return; if (/glass/.test(n.material.name)) { n.material = M({ color: '#fff', roughness: 0.03, transmission: 1, thickness: 0, thin: true, ior: 1.45, transparent: true, opacity: 0.12 }); if (q.has('tanpakaca')) n.visible = false; } else n.material.map = faceMap; });
  const [u, v] = (q.get('jam') || '1270,400').split(',').map(Number); const at = g.onWall(u, v, WALL); clock.position.set(...at); clock.scale.setScalar(num('sjam', 0.75)); place(clock, 'jam');
}
if (has('lampu')) {
  const { scene: lamp } = await loader.loadAsync('/model/desk_lamp_arm_01/desk_lamp_arm_01_2k.gltf');
  const [x, z] = (q.get('lampu') || '1.86,-1.98').split(',').map(Number);
  lamp.position.set(x, DESK, z); lamp.scale.setScalar(num('slampu', 0.75)); lamp.rotation.y = num('rlampu', 1.2);
  const on = only ? only === 'P' : light !== 'siang' || q.has('nyala');
  const lampMap = q.has('cat') ? await new T.TextureLoader().loadAsync('/tekstur/lampu-cat.jpg') : null; if (lampMap) { lampMap.colorSpace = T.SRGBColorSpace; lampMap.flipY = false; }
  lamp.traverse((n) => { if (!n.isMesh) return; if (/light/.test(n.material.name)) n.material = M({ color: '#f3efe6', roughness: 0.4, emissive: only ? '#ffffff' : '#ffb765', emissiveIntensity: on ? num('bohlam', 60) : 0 }); else if (lampMap) n.material.map = lampMap; });
  place(lamp, 'lampu');
}
if (has('pot')) {
  const name = q.get('jenis') || 'potted_plant_04';
  const { scene: pot } = await loader.loadAsync(`/model/${name}/${name}_2k.gltf`);
  const [x, z] = (q.get('pot') || '1.5,-1.74').split(',').map(Number);
  pot.position.set(x, DESK, z); pot.scale.setScalar(num('spot', 0.75)); pot.rotation.y = num('rpot', 0.4); pot.traverse((n) => { if (n.isMesh && /leaves/.test(n.material.name)) { n.material.side = T.DoubleSide; n.material.alphaTest = 0.5; } }); place(pot, 'pot');
}

// Termometer putih yang menempel di kusen. Garis merahnya digambar di website, menurut suhunya.
tag = 'suhu'; if (has('suhu')) {
  const [tu, tv, th] = (q.get('suhu') || '1684,262,0.19').split(',').map(Number); const tw = 0.036;
  const front = WALL + 0.02; const [tx, ty] = g.onWall(tu, tv, front); state.letaksuhu = [tx, ty];
  const size = 1024, card = Object.assign(document.createElement('canvas'), { width: size * tw / th, height: size }); const p = card.getContext('2d'); const mm = size / (th * 1000), cw = card.width;
  p.fillStyle = '#f4f3ee'; p.fillRect(0, 0, cw, size); p.fillStyle = p.strokeStyle = '#23282c'; p.textAlign = 'center'; p.textBaseline = 'middle';
  const yOf = (c) => size - (32 + ((c + 20) / 70) * 132) * mm;
  for (let c = -20; c <= 50; c++) { const long = c % 10 === 0 ? 7 : c % 5 === 0 ? 5 : 3; p.lineWidth = (c % 10 === 0 ? 0.55 : 0.3) * mm; for (const d of [-1, 1]) { p.beginPath(); p.moveTo(cw / 2 + d * 4 * mm, yOf(c)); p.lineTo(cw / 2 + d * (4 + long) * mm, yOf(c)); p.stroke(); } }
  p.font = `600 ${6.2 * mm}px Arial`; for (let c = -20; c <= 50; c += 10) { p.fillText(String(Math.abs(c)), cw / 2 + 13.6 * mm, yOf(c) - 3.6 * mm); }
  p.font = `600 ${7.4 * mm}px Arial`; p.fillText('\u00b0C', cw / 2, 9 * mm);
  const face = new T.CanvasTexture(card); face.colorSpace = T.SRGBColorSpace; face.anisotropy = 8;
  const plate = new T.Shape(); const [a, b, r] = [tw / 2, th / 2, 0.007]; plate.moveTo(-a + r, -b); plate.lineTo(a - r, -b); plate.quadraticCurveTo(a, -b, a, -b + r); plate.lineTo(a, b - r); plate.quadraticCurveTo(a, b, a - r, b); plate.lineTo(-a + r, b); plate.quadraticCurveTo(-a, b, -a, b - r); plate.lineTo(-a, -b + r); plate.quadraticCurveTo(-a, -b, -a + r, -b);
  const geo = new T.ExtrudeGeometry(plate, { depth: 0.003, bevelEnabled: true, bevelSize: 0.0008, bevelThickness: 0.0008, bevelSegments: 4, curveSegments: 12 }); add(geo, paint('#efeee8', { roughness: 0.35 }), tx, ty, front + 0.0012);
  const print = new T.ShapeGeometry(plate, 12); const uv = print.attributes.uv, pos = print.attributes.position; for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / tw + 0.5, pos.getY(i) / th + 0.5);
  add(print, masking ? paint('#000') : M({ map: face, roughness: 0.32 }), tx, ty, front + 0.0052);
  const tube = add(new T.CylinderGeometry(0.0021, 0.0021, 0.142, 24), paint('#dfe6e8', { roughness: 0.08, clearcoat: 1 }), tx, ty - b + 0.032 + 0.063, front + 0.0056); tube.userData.tag = 'suhu';
  add(new T.SphereGeometry(0.0044, 32, 20), paint('#c3161a', { roughness: 0.12, clearcoat: 1 }), tx, ty - b + 0.0225, front + 0.0062);
  for (const y of [b - 0.0035, -b + 0.0065]) { const screw = add(new T.CylinderGeometry(0.0018, 0.0018, 0.0012, 20), M({ color: '#c9c9c6', metalness: masking ? 0 : 0.8, roughness: 0.35 }), tx, ty + y, front + 0.0056); screw.rotation.x = Math.PI / 2; }
}

tag = 'kertas'; if (has('kertas')) {
  const [x, y, pw, ph] = (q.get('kertas') || '340,300,590,760').split(',').map(Number);
  const corner = g.onWall(x, y, WALL + 0.001); const depth = -(corner[0] * g.R[2] - corner[1] * g.D[2] + corner[2] * g.N[2]); const px = depth / g.F;
  const [w, h] = [pw * px, ph * px]; state.kertas = [w, h, px];
  const geo = new T.PlaneGeometry(w, h, 90, 110); const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / w + 0.5, v = 0.5 - p.getY(i) / h;
    const curl = Math.max(0, v - 0.45) / 0.55, side = Math.abs(u - 0.42) * 2;
    p.setZ(i, 0.0045 + 0.012 * curl ** 2.2 * (0.35 + 0.65 * side ** 1.6) + 0.0016 * Math.sin(u * 5.2 + 0.6) * Math.sin(v * 3.6 + 0.4) + 0.0035 * Math.max(0, u - 0.86) * 7 * (1 - v) * Math.max(0, v - 0.05));
  }
  geo.computeVertexNormals();
  const sheet = new T.Mesh(geo, masking ? new T.MeshBasicMaterial({ color: '#fff', side: T.DoubleSide }) : paint('#e9e7e2', { side: T.DoubleSide, roughness: 0.75 }));
  sheet.position.set(corner[0] + w / 2, corner[1] - h / 2, WALL); sheet.userData.tag = 'kertas'; scene.add(sheet); state.letak = [corner[0], corner[1], w, h, px];
  if (!q.has('tanpaselotip')) for (const [u, v, turn] of [[0.02, 0.012, 0.62], [0.975, 0.016, -0.55]]) {
    const tape = new T.Mesh(new T.PlaneGeometry(0.062, 0.021, 12, 2), masking ? new T.MeshBasicMaterial({ color: '#6b6b6b' }) : M({ color: '#f2ead2', roughness: 0.28, transparent: true, opacity: 0.42, side: T.DoubleSide }));
    tape.position.set(corner[0] + u * w, corner[1] - v * h, WALL + 0.0068); tape.rotation.z = turn; tape.userData.tag = 'kertas'; scene.add(tape);
  }
}

// ---- Cahaya. Jendela: bidang bercahaya di belakang dinding.
tag = 'kosong'; const E = only ? ['#ffffff', only === 'W' ? 7 : 0] : { siang: ['#eaf4ff', 7], senja: ['#ff9a4d', 1.6], malam: ['#3a5c9e', 0.10] }[light];
if (!masking && !q.has('gelap')) {
  add(new T.PlaneGeometry(wx1 - wx0 + 0.6, wy1 - wy0 + 0.4), M({ color: '#000', emissive: E[0], emissiveIntensity: num('luar', E[1]), side: T.DoubleSide }), (wx0 + wx1) / 2, (wy0 + wy1) / 2, WALL - 0.3);
  // Cahaya ruangan dari belakang kamera, lunak.
  const A = only ? ['#ffffff', only === 'F' ? 1.5 : 0] : { siang: ['#fff6ea', 1.5], senja: ['#c98a5e', 0.28], malam: ['#ff9d4f', 0.05] }[light];
  const fill = add(new T.PlaneGeometry(3, 1.6), M({ color: '#000', emissive: A[0], emissiveIntensity: num('isi', A[1]), side: T.DoubleSide }), 0.9, 1.0, 1.4); fill.lookAt(0.6, -0.4, -2);
  if (only ? only === 'H' : light !== 'siang' && !q.has('tanpahangat')) {
    // Lampu hangat di luar gambar, kiri atas: menyinari poster dan jam.
    const warm = add(new T.SphereGeometry(0.05, 24, 12), M({ color: '#000', emissive: only ? '#ffffff' : '#ff9a45', emissiveIntensity: num('hangat', only ? 26 : light === 'malam' ? 26 : 14) }), ...(q.get('dihangat') || '-0.55,0.25,-1.35').split(',').map(Number));
  }
}
scene.background = new T.Color(masking ? '#000' : '#000');

// ---- Kamera yang sama dengan foto.
const cam = new T.PerspectiveCamera((2 * Math.atan(1200 / g.F) * 180) / Math.PI, 4880 / 2400, 0.05, 50);
const m = new T.Matrix4().set(g.R[0], -g.R[1], g.R[2], 0, -g.D[0], g.D[1], -g.D[2], 0, g.N[0], -g.N[1], g.N[2], 0, 0, 0, 0, 1);
cam.quaternion.setFromRotationMatrix(m);
const s = W / (U1 - U0); cam.setViewOffset(4880 * s, 2400 * s, U0 * s, V0 * s, W, H); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
if (q.has('datar')) {
  // x0,y0,x1,y1 dalam meter di dinding.
  const [a, b, c, d] = q.get('datar').split(',').map(Number); const far = 3.2; const half = (d - b) / 2;
  cam.clearViewOffset(); cam.fov = (2 * Math.atan(half / far) * 180) / Math.PI; cam.aspect = (c - a) / (d - b); cam.position.set((a + c) / 2, (b + d) / 2, WALL + far); cam.quaternion.identity(); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
}
const test = new T.Vector3(...g.onDesk(1748, 1785)).project(cam); state.uji = [((test.x + 1) / 2) * (U1 - U0) + U0, ((1 - test.y) / 2) * (V1 - V0) + V0];

const renderer = new T.WebGPURenderer({ antialias: !q.has('id') }); await renderer.init(); renderer.setSize(W, H, false); renderer.toneMapping = T.LinearToneMapping; renderer.toneMappingExposure = num('exp', 1); document.body.append(renderer.domElement);
if (q.has('id')) {
  state.nama = IDS; renderer.toneMapping = T.NoToneMapping;
  const flatM = IDS.map((_, i) => { const c = new T.Color().setRGB((i * 14) / 255, ((i * 5) % 18) * 14 / 255, ((i * 7) % 18) * 14 / 255, T.SRGBColorSpace); return new T.MeshBasicMaterial({ color: c, side: T.DoubleSide }); });
  scene.traverse((n) => { if (n.isMesh) { const old = n.material; if (/glass/.test(old.name)) n.visible = false; const m = flatM[IDS.indexOf(n.userData.tag ?? 'kosong')].clone(); if (old.alphaTest) { m.map = old.map; m.alphaTest = 0.5; } n.material = m; } });
}
if (quick || masking) {
  if (!masking) scene.add(new T.HemisphereLight('#fff', '#888', 2.2));
  renderer.setAnimationLoop(() => { renderer.render(scene, cam); state.samples++; if (state.samples > 5) state.done = true; });
} else {
  const pt = new WebGPUPathTracer(renderer); pt.maxBounces = num('pantul', 7); pt.filterGlossyFactor = 0.4; pt.maxSamples = num('s', 100);
  if (!q.has('mentah')) pt.setDenoiser(new OIDNDenoiser({ initUNetFromURL, auxWeightsUrl: '/bahan/rt_hdr_alb_nrm.tza' }));
  pt.addEventListener('progress', (e) => { state.stage = e.stage; state.progress = e.progress; if (e.samples) state.detail = e.samples; });
  pt.addEventListener('complete', () => (state.done = true));
  await pt.setScene(scene, cam);
  const loop = () => { if (state.stop) return; pt.renderSample(); state.samples = state.detail?.average ?? 0; requestAnimationFrame(loop); }; loop();
}
