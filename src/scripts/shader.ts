export interface Shader {
  /** Mengisi uniform float, vec2, vec3, atau vec4. */
  set(name: string, ...values: number[]): void;
  /** `soft`: gambarnya punya bagian tembus pandang, jadi hasilnya sudah dikalikan alfanya. */
  image(name: string, source: TexImageSource, soft?: boolean): void;
  /** Uniform `sampler` memakai gambar `name`, yang sudah diisi dengan `image`. */
  show(sampler: string, name: string): void;
  /** Satu angka pecahan per kotak, misalnya tinggi air. */
  field(name: string, columns: number, rows: number, values: Float32Array): void;
  /** Mengosongkan kanvasnya, untuk bentuk yang digambar bertumpuk. */
  clear(): void;
  /** `vertices`: hanya untuk vertex shader sendiri. */
  draw(vertices?: number): void;
  /**
   * Gambar lain yang dihitung lebih dulu, lalu dibaca program ini sebagai tekstur `name`. Untuk yang berat tetapi lembut:
   * dihitung kecil, lalu dibesarkan.
   */
  layer(name: string, fragment: string): Promise<Layer | null>;
}

export interface Layer {
  /** Menghitungnya sebesar `width` kali `height` piksel. */
  draw(width: number, height: number, values: Record<string, readonly number[]>): void;
}

// Satu segitiga besar yang menutupi seluruh kanvas.
const VERTEX = `#version 300 es
void main() {
  gl_Position = vec4(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0, 0.0, 1.0);
}`;

/** Fungsi GLSL `noise(p)`: angka 0..1 yang berubah halus, untuk gerakan yang tampak alami. */
export const NOISE = `
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}`;

interface Build {
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
}

function build(canvas: HTMLCanvasElement, fragment: string, vertex: string, antialias = vertex !== VERTEX): Build | null {
  const gl = canvas.getContext('webgl2', { antialias, powerPreference: 'low-power' });
  const program = gl && compile(gl, fragment, vertex);
  return program && { gl, program };
}

/** Mulai menyiapkan programnya. Selesainya baru ditunggu saat hasilnya ditanyakan. */
export function compile(gl: WebGL2RenderingContext, fragment: string, vertex: string): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, `#version 300 es\n${fragment}`],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}

/** Menunggu programnya selesai disiapkan di latar belakang, jadi halamannya tidak macet. */
export async function settled(gl: WebGL2RenderingContext, program: WebGLProgram): Promise<void> {
  const background = gl.getExtension('KHR_parallel_shader_compile');
  while (background && !gl.isContextLost() && !gl.getProgramParameter(program, background.COMPLETION_STATUS_KHR)) {
    await new Promise((done) => setTimeout(done, 16));
  }
}

/** Mengisi uniform program itu, yang harus sedang dipakai. */
function uniforms(gl: WebGL2RenderingContext, program: WebGLProgram) {
  const places = new Map<string, WebGLUniformLocation | null>();
  const place = (name: string) => {
    if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name));
    return places.get(name) ?? null;
  };
  const set = (name: string, values: readonly number[]) => {
    const at = place(name);
    if (values.length === 1) gl.uniform1fv(at, values);
    else if (values.length === 2) gl.uniform2fv(at, values);
    else if (values.length === 3) gl.uniform3fv(at, values);
    else gl.uniform4fv(at, values);
  };
  return { place, set };
}

/**
 * Kanvas yang dihitung satu fragment shader, di seluruh bidangnya atau di bentuk buatan `vertex`.
 * `null` jika WebGL2 tidak didukung.
 */
export function createShader(canvas: HTMLCanvasElement, fragment: string, vertex = VERTEX): Shader | null {
  const built = build(canvas, fragment, vertex);
  return built && finish(canvas, built, vertex !== VERTEX);
}

/** Sama, untuk program yang besar. `smooth`: tepi bentuknya dihaluskan kartu grafis. Tidak perlu kalau gambarnya sendiri sudah memudar di tepinya. */
export async function createShaderSoon(
  canvas: HTMLCanvasElement,
  fragment: string,
  vertex = VERTEX,
  smooth = vertex !== VERTEX,
): Promise<Shader | null> {
  const built = build(canvas, fragment, vertex, smooth);
  if (!built) return null;
  await settled(built.gl, built.program);
  return finish(canvas, built, vertex !== VERTEX);
}

function finish(canvas: HTMLCanvasElement, { gl, program }: Build, shaped: boolean): Shader | null {
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  if (shaped) {
    // Bentuk sendiri bisa digambar bertumpuk, misalnya bayangan lalu bendanya.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  // Bidang yang dilihat dari samping tetap tajam.
  const slanted = shaped ? gl.getExtension('EXT_texture_filter_anisotropic') : null;

  const { place, set } = uniforms(gl, program);

  const units = new Map<string, number>();
  /** Memilih tekstur `name`, atau membuatnya jika belum ada. */
  function bind(name: string): void {
    const known = units.get(name);
    if (known !== undefined) {
      gl!.activeTexture(gl!.TEXTURE0 + known);
      return;
    }
    const unit = units.size;
    units.set(name, unit);
    gl!.activeTexture(gl!.TEXTURE0 + unit);
    gl!.bindTexture(gl!.TEXTURE_2D, gl!.createTexture());
    for (const wrap of [gl!.TEXTURE_WRAP_S, gl!.TEXTURE_WRAP_T]) {
      gl!.texParameteri(gl!.TEXTURE_2D, wrap, gl!.CLAMP_TO_EDGE);
    }
    gl!.uniform1i(place(name), unit);
  }

  return {
    set: (name, ...values) => set(name, values),

    image(name, source, soft = shaped) {
      bind(name);
      // Tepi yang tembus pandang tidak menjadi gelap saat diperkecil.
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, soft);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.generateMipmap(gl.TEXTURE_2D);
      if (slanted) gl.texParameteri(gl.TEXTURE_2D, slanted.TEXTURE_MAX_ANISOTROPY_EXT, 4);
    },

    show(sampler, name) {
      gl.uniform1i(place(sampler), units.get(name) ?? 0);
    },

    field(name, columns, rows, values) {
      bind(name);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, columns, rows, 0, gl.RED, gl.FLOAT, values);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    },

    clear: () => gl.clear(gl.COLOR_BUFFER_BIT),

    draw(vertices = 3) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, vertices);
    },

    async layer(name, source) {
      const own = compile(gl, source, VERTEX);
      if (!own) return null;
      await settled(gl, own);
      if (!gl.getProgramParameter(own, gl.LINK_STATUS)) return null;
      const target = gl.createFramebuffer();
      const other = uniforms(gl, own);
      let made = '';
      return {
        draw(width, height, values) {
          bind(name);
          gl.bindFramebuffer(gl.FRAMEBUFFER, target);
          if (made !== `${width},${height}`) {
            made = `${width},${height}`;
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gl.getParameter(gl.TEXTURE_BINDING_2D), 0);
          }
          gl.useProgram(own);
          for (const [key, value] of Object.entries(values)) other.set(key, value);
          gl.viewport(0, 0, width, height);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.useProgram(program);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        },
      };
    },
  };
}
