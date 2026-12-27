// Kamera foto meja: arah kanan, bawah, dan depan dinding di koordinat kamera.
export const R = [0.92853, -0.14169, -0.34309], D = [0.02512, 0.94616, -0.32278], N = [0.37035, 0.29109, 0.8821];
export const F = 3855, CX = 2440, CY = 1200;
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const ray = (u, v) => [(u - CX) / F, (v - CY) / F, -1];
/** Arah sinar di koordinat ruang: x kanan, y atas, z ke arah kamera. */
export const dir = (u, v) => { const r = ray(u, v); return [dot(r, R), -dot(r, D), dot(r, N)]; };
export const project = ([x, y, z]) => { const c = [0, 1, 2].map((i) => x * R[i] - y * D[i] + z * N[i]); return [CX + F * c[0] / -c[2], CY + F * c[1] / -c[2]]; };
export let h = 1; export const setH = (v) => (h = v);
export const onDesk = (u, v, y = -h) => { const d = dir(u, v), t = y / d[1]; return [d[0] * t, y, d[2] * t]; };
export const onWall = (u, v, z) => { const d = dir(u, v), t = z / d[2]; return [d[0] * t, d[1] * t, z]; };
