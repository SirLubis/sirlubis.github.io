// Dua alat untuk merapikan foto, dipakai meja.mjs. Topeng berisi satu angka per piksel.

/**
 * Mengisi piksel yang belum diketahui dengan warna sekitarnya, tanpa garis sambungan. Warna yang
 * diketahui dirata-ratakan ke gambar yang makin kecil, lalu disebarkan kembali ke gambar yang besar.
 * `pixels`: tiga angka per piksel. Hasilnya sebesar `pixels`.
 */
export function fill(pixels, width, height, known) {
  const total = width * height;
  let level = { w: width, h: height, color: new Float32Array(total * 3), weight: new Float32Array(total) };
  for (let i = 0; i < total; i++) {
    if (!known[i]) continue;
    level.weight[i] = 1;
    for (let c = 0; c < 3; c++) level.color[i * 3 + c] = pixels[i * 3 + c];
  }

  const levels = [level];
  while (level.w > 4 && level.h > 4) {
    level = half(level);
    levels.push(level);
  }

  const last = levels.at(-1);
  let current = last.color.slice();
  const mean = [0, 0, 0];
  let sum = 0;
  for (let i = 0; i < last.weight.length; i++) {
    sum += last.weight[i];
    for (let c = 0; c < 3; c++) mean[c] += last.color[i * 3 + c];
  }
  for (let i = 0; i < last.weight.length; i++) {
    for (let c = 0; c < 3; c++) current[i * 3 + c] += (mean[c] / sum) * (1 - last.weight[i]);
  }
  for (let i = levels.length - 2; i >= 0; i--) current = double(levels[i], levels[i + 1], current);
  return current;
}

function half({ w, h, color, weight }) {
  const [nw, nh] = [(w + 1) >> 1, (h + 1) >> 1];
  const next = { w: nw, h: nh, color: new Float32Array(nw * nh * 3), weight: new Float32Array(nw * nh) };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [from, to] = [y * w + x, (y >> 1) * nw + (x >> 1)];
      next.weight[to] += weight[from];
      for (let c = 0; c < 3; c++) next.color[to * 3 + c] += color[from * 3 + c];
    }
  }
  for (let i = 0; i < next.weight.length; i++) {
    if (next.weight[i] === 0) continue;
    const share = Math.min(1, next.weight[i]);
    for (let c = 0; c < 3; c++) next.color[i * 3 + c] *= share / next.weight[i];
    next.weight[i] = share;
  }
  return next;
}

/** Warna `level`, dengan bagian yang kosong diambil dari gambar yang lebih kecil. */
function double(level, small, current) {
  const out = new Float32Array(level.w * level.h * 3);
  for (let y = 0; y < level.h; y++) {
    const fy = Math.max(0, Math.min(small.h - 1, y / 2 - 0.25));
    const [y0, v] = [Math.floor(fy), fy % 1];
    const y1 = Math.min(small.h - 1, y0 + 1);
    for (let x = 0; x < level.w; x++) {
      const fx = Math.max(0, Math.min(small.w - 1, x / 2 - 0.25));
      const [x0, u] = [Math.floor(fx), fx % 1];
      const x1 = Math.min(small.w - 1, x0 + 1);
      const i = y * level.w + x;
      const at = (sx, sy, c) => current[(sy * small.w + sx) * 3 + c];
      for (let c = 0; c < 3; c++) {
        const top = at(x0, y0, c) * (1 - u) + at(x1, y0, c) * u;
        const bottom = at(x0, y1, c) * (1 - u) + at(x1, y1, c) * u;
        out[i * 3 + c] = level.color[i * 3 + c] + (top * (1 - v) + bottom * v) * (1 - level.weight[i]);
      }
    }
  }
  return out;
}

/** Mengecilkan daerah bernilai 1 sejauh `radius` piksel dari tepinya. Tepi gambar tidak dihitung. */
export function erode(mask, width, height, radius) {
  const rows = pass(mask, width, height, radius, (line, at) => line * width + at);
  return pass(rows, height, width, radius, (line, at) => at * width + line);
}

function pass(mask, length, lines, radius, index) {
  const out = new Uint8Array(mask.length);
  for (let line = 0; line < lines; line++) {
    let run = 0;
    for (let at = 0; at < length + radius; at++) {
      run = at >= length || mask[index(line, at)] ? run + 1 : 0;
      const center = at - radius;
      if (center >= 0 && run >= Math.min(2 * radius + 1, at + 1)) out[index(line, center)] = 1;
    }
  }
  return out;
}
