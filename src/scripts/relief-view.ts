import { forward, LIFT, RING, type Plane, type Ring, type Spot3 } from '../lib/plane';
import { SIDES } from '../lib/relief';
import { compile, NOISE, settled } from './shader';

export interface Camera extends Spot3 {
  yaw: number;
  pitch: number;
  roll: number;
}

export interface Land {
  near: Float32Array;
  far: Float32Array;
  photos: [near: TexImageSource, far: TexImageSource];
  /** Setengah lebar (ke timur) dan setengah tinggi (ke selatan) kedua petaknya, dalam kilometer. */
  half: [near: { x: number; z: number }, far: { x: number; z: number }];
  scale: number;
}

export interface ReliefView {
  load(land: Land): void;
  draw(width: number, height: number, camera: Camera, plane: Plane | null, rings: Ring[], next: number): void;
}

/** Matahari di foto langitnya, supaya bayangan tanahnya searah. */
const SUN = [0.375, 0.737, -0.562] as const;
/** Separuh sudut pandang tegaknya. */
export const LENS = Math.tan((52 / 2) * (Math.PI / 180));

const SKY = `
uniform sampler2D sky;
vec3 heaven(vec3 d, float blur) {
  // Kabut kelabu di kaki langitnya dilewati, dan birunya dibuat lebih jernih.
  float up = clamp(0.1 + 0.9 * asin(clamp(d.y, -1.0, 1.0)) / 1.5707963, 0.1, 0.98);
  vec3 air = textureLod(sky, vec2(fract(atan(d.x, -d.z) / 6.2831853 + 0.5), 1.0 - up), blur).rgb;
  float grey = dot(air, vec3(0.3, 0.6, 0.1));
  return clamp(mix(vec3(grey), air, 1.35) * vec3(0.98, 1.08, 1.12), 0.0, 1.0);
}
vec3 haze(vec3 d) {
  return mix(heaven(vec3(d.x, 0.05, d.z), 6.0), vec3(0.62, 0.82, 0.98), 0.6);
}`;

const LAND_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 grid;
uniform mat4 see;
uniform vec4 halves;
uniform float lift;
uniform sampler2D highNear, highFar;
out vec3 at;
out vec2 inner;
void main() {
  vec2 flat2 = grid * halves.zw;
  inner = flat2 / halves.xy;
  float mask = 1.0 - smoothstep(0.86, 0.985, max(abs(inner.x), abs(inner.y)));
  float high = mix(textureLod(highFar, grid * 0.5 + 0.5, 0.0).r, textureLod(highNear, inner * 0.5 + 0.5, 0.0).r, mask);
  at = vec3(flat2.x, high * lift, flat2.y);
  gl_Position = see * vec4(at, 1.0);
}`;

const LAND = `
precision highp float;
in vec3 at;
in vec2 inner;
uniform vec4 halves;
uniform float lift, scale;
uniform vec3 eye, sun;
uniform vec4 shadow;
uniform sampler2D highNear, highFar, photoNear, photoFar;
out vec4 color;
${NOISE}
${SKY}
vec3 slope(sampler2D high, vec2 uv, vec2 step2, vec2 size) {
  float w = texture(high, uv - vec2(step2.x, 0)).r, e = texture(high, uv + vec2(step2.x, 0)).r;
  float n = texture(high, uv - vec2(0, step2.y)).r, s = texture(high, uv + vec2(0, step2.y)).r;
  vec2 span = step2 * 4.0 * size;
  return normalize(vec3((w - e) * lift / span.x, 1.0, (n - s) * lift / span.y));
}
void main() {
  float mask = 1.0 - smoothstep(0.86, 0.985, max(abs(inner.x), abs(inner.y)));
  vec2 near = inner * 0.5 + 0.5, far = at.xz / halves.zw * 0.5 + 0.5;
  vec3 ground = mix(texture(photoFar, far).rgb, texture(photoNear, near).rgb, mask);
  vec3 normal = normalize(mix(slope(highFar, far, vec2(1.0 / ${SIDES[1]}.0), halves.zw), slope(highNear, near, vec2(1.0 / ${SIDES[0]}.0), halves.xy), mask));
  vec3 way = at - eye;
  float away = length(way);
  way /= away;
  // Fotonya sudah punya bayangan sendiri, jadi cahaya tambahannya lembut.
  float light = 0.74 + 0.5 * max(0.0, dot(normal, sun));
  ground = pow(ground, vec3(0.8)) * light * 1.3;
  float dull = dot(ground, vec3(0.3, 0.6, 0.1));
  ground = clamp(mix(vec3(dull), ground, 1.32), 0.0, 1.0);
  ground = mix(ground, ground * ground * (3.0 - 2.0 * ground), 0.35);
  // Butir halus di dekat mata, karena satu piksel fotonya belasan meter.
  vec2 fine = at.xz / scale;
  float grain = noise(fine * 90.0) * 0.5 + noise(fine * 230.0) * 0.3 + noise(fine * 560.0) * 0.2;
  ground *= 1.0 + (grain - 0.5) * 0.5 * exp(-away / scale * 0.55);
  float sea = (1.0 - smoothstep(1.0, 4.0, abs(at.y / lift))) * smoothstep(0.9992, 0.99995, normal.y);
  if (sea > 0.0) {
    vec3 wave = normalize(vec3((noise(at.xz * 16.0) - 0.5) * 0.05, 1.0, (noise(at.zx * 16.0 + 7.0) - 0.5) * 0.05));
    vec3 back = reflect(way, wave);
    back.y = abs(back.y);
    float skim = 0.05 + 0.75 * pow(1.0 - max(0.0, -way.y), 4.0);
    ground = mix(ground, vec3(0.03, 0.21, 0.36), 0.6 * sea);
    ground = mix(ground, mix(ground, heaven(back, 3.0), skim) + pow(max(0.0, dot(back, sun)), 220.0) * 0.6, sea);
  }
  ground *= 1.0 - shadow.w * (1.0 - smoothstep(shadow.z * 0.35, shadow.z, distance(at.xz, shadow.xy)));
  float mist = 1.0 - exp(-pow(away / (46.0 * sqrt(scale)), 1.4));
  mist = max(mist, smoothstep(0.8, 1.0, max(abs(at.x / halves.z), abs(at.z / halves.w))));
  color = vec4(mix(ground, haze(way), mist), 1.0);
}`;

const SKY_VERTEX = `#version 300 es
precision highp float;
uniform vec3 ahead, right, over;
uniform vec2 lens;
out vec3 way;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  way = ahead + right * p.x * lens.x + over * p.y * lens.y;
  gl_Position = vec4(p, 0.9999, 1.0);
}`;
const SKY_FRAGMENT = `
precision highp float;
in vec3 way;
out vec4 color;
${SKY}
void main() {
  vec3 d = normalize(way);
  color = vec4(mix(haze(d), heaven(d, 0.0), smoothstep(-0.01, 0.09, d.y)), 1.0);
}`;

const SOLID_VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec3 spot;
layout(location = 1) in vec3 facing;
layout(location = 2) in vec3 paint;
uniform mat4 see;
uniform vec3 place, east, up, south;
uniform float size;
out vec3 at, normal, base;
void main() {
  mat3 turn = mat3(east, up, south);
  at = place + turn * spot * size;
  normal = turn * facing;
  base = paint;
  gl_Position = see * vec4(at, 1.0);
}`;
const SOLID = `
precision highp float;
in vec3 at, normal, base;
uniform vec3 eye, sun, tint;
uniform float fade;
out vec4 color;
${SKY}
void main() {
  vec3 n = normalize(normal), way = normalize(at - eye);
  if (dot(n, way) > 0.0) n = -n;
  vec3 back = reflect(way, n);
  vec3 mirror = back.y > 0.0 ? heaven(back, 4.0) : vec3(0.24, 0.3, 0.3);
  float rim = 0.08 + 0.6 * pow(1.0 - max(0.0, -dot(n, way)), 3.0);
  vec3 body = base * tint * (0.5 + 0.18 * n.y + 0.62 * max(0.0, dot(n, sun)));
  vec3 lit = mix(body, mirror, rim) + pow(max(0.0, dot(back, sun)), 60.0) * 0.9;
  color = vec4(lit, 1.0) * fade;
}`;

type Vec = [number, number, number];
interface Mesh {
  spots: number[];
  order: number[];
}

/** Kisi yang rapat di tengah dan makin renggang ke tepi. `centre`: bagian tengahnya, dari seluruh lebarnya. */
function gridOf(side: number, centre: number): { spots: Float32Array; order: Uint32Array } {
  const line = Array.from({ length: side + 1 }, (_, i) => {
    const s = (i / side) * 2 - 1;
    const far = Math.max(0, Math.abs(s) - 0.74) / 0.26;
    return Math.sign(s) * (Math.min(1, Math.abs(s) / 0.74) * centre * 1.02 * (1 - far) + far * (centre * 1.02 + (1 - centre * 1.02) * far * far));
  });
  const spots = new Float32Array((side + 1) ** 2 * 2);
  const order = new Uint32Array(side * side * 6);
  let [i, k] = [0, 0];
  for (const z of line) for (const x of line) [spots[i++], spots[i++]] = [x, z];
  for (let row = 0; row < side; row++) {
    for (let column = 0; column < side; column++) {
      const a = row * (side + 1) + column;
      for (const corner of [a, a + side + 1, a + 1, a + 1, a + side + 1, a + side + 2]) order[k++] = corner;
    }
  }
  return { spots, order };
}

const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (v: Vec): Vec => {
  const long = Math.hypot(...v) || 1;
  return [v[0] / long, v[1] / long, v[2] / long];
};

/** Permukaan melengkung dari `at(u, v)`, dengan arah hadap yang halus. */
function sheet(mesh: Mesh, across: number, along: number, at: (u: number, v: number) => Vec, paint: (u: number, v: number) => Vec): void {
  const first = mesh.spots.length / 9;
  const tiny = 1e-3;
  for (let j = 0; j <= along; j++) {
    for (let i = 0; i <= across; i++) {
      const [u, v] = [i / across, j / along];
      const spot = at(u, v);
      const less = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
      const side = Math.min(1 - tiny, Math.max(tiny, v));
      const facing = unit(cross(less(at(u + tiny, side), at(u - tiny, side)), less(at(u, side + tiny), at(u, side - tiny))));
      mesh.spots.push(...spot, ...facing, ...paint(u, v));
    }
  }
  for (let j = 0; j < along; j++) {
    for (let i = 0; i < across; i++) {
      const a = first + j * (across + 1) + i;
      mesh.order.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2);
    }
  }
}

const TURN = Math.PI * 2;
/** Pesawat penumpang kecil yang menghadap utara, panjangnya dua satuan. */
function planeMesh(): Mesh {
  const mesh: Mesh = { spots: [], order: [] };
  const [white, blue, glass, grey]: Vec[] = [[0.98, 0.99, 1], [0.1, 0.5, 0.95], [0.05, 0.09, 0.16], [0.7, 0.77, 0.84]];
  const body = (v: number) => 0.155 * Math.min(1, Math.sqrt(Math.max(0, v) * 5.5)) * (v > 0.62 ? 1 - 0.86 * ((v - 0.62) / 0.38) ** 1.6 : 1);
  sheet(
    mesh, 28, 44,
    (u, v) => [Math.sin(u * TURN) * body(v), Math.cos(u * TURN) * body(v) + (v > 0.62 ? 0.09 * ((v - 0.62) / 0.38) ** 1.5 : 0), -1 + v * 2],
    (u, v) => {
      const over = Math.cos(u * TURN);
      if (v > 0.045 && v < 0.1 && over > 0.45) return glass!;
      return v > 0.8 || Math.abs(over + 0.12) < 0.1 ? blue! : white!;
    },
  );
  /** Sayap tipis dari pangkal ke ujung. Penampangnya lonjong. */
  const wing = (root: Vec, tip: Vec, wide: [number, number], thick: number, up: Vec, paint: (v: number) => Vec) =>
    sheet(
      mesh, 14, 12,
      (u, v) => {
        const chord = wide[0] + (wide[1] - wide[0]) * v;
        const [c, s] = [Math.cos(u * TURN), Math.sin(u * TURN)];
        const fat = thick * chord * s * (0.75 - 0.35 * c) * (v > 0.96 ? 0.4 : 1);
        return [0, 1, 2].map((i) => root[i]! + (tip[i]! - root[i]!) * v + (i === 2 ? chord * 0.5 * c : 0) + up[i]! * fat) as Vec;
      },
      (_, v) => paint(v),
    );
  for (const s of [1, -1]) {
    wing([0.08 * s, -0.04, 0], [1.02 * s, 0.07, 0.36], [0.46, 0.15], 0.12, [0, 1, 0], (v) => (v > 0.8 ? blue! : [0.9, 0.94, 0.98]));
    wing([0.03 * s, 0.07, 0.86], [0.4 * s, 0.1, 1.02], [0.24, 0.1], 0.12, [0, 1, 0], () => blue!);
    const pod = (v: number) => 0.066 * Math.sqrt(Math.max(0.12, Math.sin(Math.PI * (0.12 + 0.76 * v))));
    sheet(mesh, 16, 12, (u, v) => [0.4 * s + Math.sin(u * TURN) * pod(v), -0.09 + Math.cos(u * TURN) * pod(v), -0.12 + v * 0.3], (_, v) => (v < 0.12 ? glass! : grey!));
  }
  wing([0, 0.08, 0.82], [0, 0.46, 1.04], [0.3, 0.14], 0.11, [1, 0, 0], () => blue!);
  return mesh;
}

/** Cincin tegak yang dilewati ke arah utara. */
function ringMesh(): Mesh {
  const mesh: Mesh = { spots: [], order: [] };
  sheet(
    mesh, 14, 64,
    (u, v) => {
      const far = 1.07 + Math.cos(u * TURN) * 0.075;
      return [Math.sin(v * TURN) * far, Math.cos(v * TURN) * far, Math.sin(u * TURN) * 0.075];
    },
    () => [1, 1, 1],
  );
  return mesh;
}

/** Pemandangan 3D dari foto satelit dan data ketinggian. `null` jika WebGL2 tidak didukung. */
export async function createReliefView(canvas: HTMLCanvasElement, sky: TexImageSource, fine: boolean): Promise<ReliefView | null> {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const programs = [compile(gl, LAND, LAND_VERTEX), compile(gl, SKY_FRAGMENT, SKY_VERTEX), compile(gl, SOLID, SOLID_VERTEX)];
  for (const program of programs) {
    if (!program) return null;
    await settled(gl, program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  }
  const [ground, heaven, solid] = programs as [WebGLProgram, WebGLProgram, WebGLProgram];

  const TEXTURES = ['sky', 'highNear', 'highFar', 'photoNear', 'photoFar'];
  const textures = TEXTURES.map(() => gl.createTexture());
  const slanted = gl.getExtension('EXT_texture_filter_anisotropic');
  const bind = (name: string) => {
    const unit = TEXTURES.indexOf(name);
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, textures[unit]!);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, name === 'sky' ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  };
  const photo = (name: string, source: TexImageSource) => {
    bind(name);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);
    if (slanted && name !== 'sky') gl.texParameteri(gl.TEXTURE_2D, slanted.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  };
  const heights = (name: string, side: number, values: Float32Array) => {
    bind(name);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, side, side, 0, gl.RED, gl.FLOAT, values);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  };
  photo('sky', sky);

  const known = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  let current = ground;
  const spot = (name: string) => {
    const places = known.get(current) ?? new Map<string, WebGLUniformLocation | null>();
    known.set(current, places);
    if (!places.has(name)) places.set(name, gl.getUniformLocation(current, name));
    return places.get(name)!;
  };
  const use = (program: WebGLProgram) => {
    current = program;
    gl.useProgram(program);
    TEXTURES.forEach((name, unit) => gl.uniform1i(spot(name), unit));
  };

  const shape = (spots: Float32Array, order: Uint32Array, parts: number[]) => {
    const array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, spots, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    const stride = parts.reduce((a, b) => a + b, 0) * 4;
    let from = 0;
    parts.forEach((count, i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, count, gl.FLOAT, false, stride, from);
      from += count * 4;
    });
    return { array, count: order.length };
  };
  const solidShape = ({ spots, order }: Mesh) => shape(new Float32Array(spots), new Uint32Array(order), [3, 3, 3]);
  const [craft, hoop] = [solidShape(planeMesh()), solidShape(ringMesh())];
  let land: Land | null = null;
  let field: ReturnType<typeof shape> | null = null;

  return {
    load(next) {
      land = next;
      heights('highNear', SIDES[0], next.near);
      heights('highFar', SIDES[1], next.far);
      photo('photoNear', next.photos[0]);
      photo('photoFar', next.photos[1]);
      if (field) gl.deleteVertexArray(field.array);
      const { spots, order } = gridOf(fine ? 400 : 300, next.half[0].x / next.half[1].x);
      field = shape(spots, order, [2]);
    },

    draw(width, height, camera, plane, rings, next) {
      if (!land || !field) return;
      if (canvas.width !== width || canvas.height !== height) [canvas.width, canvas.height] = [width, height];
      gl.viewport(0, 0, width, height);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.depthFunc(gl.LEQUAL);
      const ahead = forward(camera);
      const a: Vec = [ahead.x, ahead.y, ahead.z];
      const flat: Vec = [Math.cos(camera.yaw), 0, Math.sin(camera.yaw)];
      const top = cross(flat, a);
      const [c, s] = [Math.cos(camera.roll), Math.sin(camera.roll)];
      const right = flat.map((value, i) => value * c - top[i]! * s) as Vec;
      const over = flat.map((value, i) => value * s + top[i]! * c) as Vec;
      const eye: Vec = [camera.x, camera.y, camera.z];
      const lens: [number, number] = [(LENS * width) / height, LENS];
      const [close, distant] = [0.03 * land.scale, 260];
      const dot = (v: Vec) => -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]);
      const [m, n] = [(distant + close) / (distant - close), (2 * distant * close) / (distant - close)];
      const see = new Float32Array([
        right[0] / lens[0], over[0] / lens[1], a[0] * m, a[0],
        right[1] / lens[0], over[1] / lens[1], a[1] * m, a[1],
        right[2] / lens[0], over[2] / lens[1], a[2] * m, a[2],
        dot(right) / lens[0], dot(over) / lens[1], dot(a) * m - n, dot(a),
      ]);

      use(ground);
      const { half, scale } = land;
      gl.uniformMatrix4fv(spot('see'), false, see);
      gl.uniform4f(spot('halves'), half[0].x, half[0].z, half[1].x, half[1].z);
      gl.uniform1f(spot('lift'), LIFT / 1000);
      gl.uniform1f(spot('scale'), scale);
      gl.uniform3fv(spot('eye'), eye);
      gl.uniform3fv(spot('sun'), SUN);
      gl.uniform4f(spot('shadow'), plane?.x ?? 0, plane?.z ?? 0, 0.13 * scale, plane ? 0.42 : 0);
      gl.bindVertexArray(field.array);
      gl.drawElements(gl.TRIANGLES, field.count, gl.UNSIGNED_INT, 0);

      use(solid);
      gl.uniformMatrix4fv(spot('see'), false, see);
      gl.uniform3fv(spot('eye'), eye);
      gl.uniform3fv(spot('sun'), SUN);
      gl.uniform1f(spot('fade'), 1);
      const put = (at: Spot3, { yaw, pitch, roll }: { yaw: number; pitch: number; roll: number }, size: number, tint: Vec, { array, count }: typeof craft) => {
        const nose = forward({ yaw, pitch });
        const front: Vec = [nose.x, nose.y, nose.z];
        const level: Vec = [Math.cos(yaw), 0, Math.sin(yaw)];
        const lid = cross(level, front);
        const [cr, sr] = [Math.cos(roll), Math.sin(roll)];
        gl.uniform3f(spot('place'), at.x, at.y, at.z);
        gl.uniform3fv(spot('east'), level.map((value, i) => value * cr - lid[i]! * sr));
        gl.uniform3fv(spot('up'), level.map((value, i) => value * sr + lid[i]! * cr));
        gl.uniform3fv(spot('south'), front.map((value) => -value));
        gl.uniform1f(spot('size'), size);
        gl.uniform3fv(spot('tint'), tint);
        gl.bindVertexArray(array);
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0);
      };
      rings.forEach((ring, i) => {
        if (i >= next) put(ring, { yaw: ring.yaw, pitch: 0, roll: 0 }, RING * scale, i === next ? [1.25, 0.78, 0.12] : [0.35, 0.72, 1.05], hoop);
      });
      if (plane) put(plane, { yaw: plane.yaw, pitch: plane.pitch, roll: plane.bank }, 0.1 * scale, [1, 1, 1], craft);

      use(heaven);
      gl.uniform3fv(spot('ahead'), a);
      gl.uniform3fv(spot('right'), right);
      gl.uniform3fv(spot('over'), over);
      gl.uniform2f(spot('lens'), lens[0], lens[1]);
      gl.bindVertexArray(null);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
