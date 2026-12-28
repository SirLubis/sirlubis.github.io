// Membuat gambar pratinjau tautan (public/images/pratinjau.png) dan ikon tab.
//
//   npm run build
//   node scripts/pratinjau.mjs
//
// Jalankan lagi kalau nama, tampilan jendela, atau gambar karya unggulannya berubah.
import { statSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { withDesktop } from './desktop.mjs';

const OUT = 'public/images/pratinjau.png';

// Jendela Karya Unggulan yang asli, tetapi panel dan rinciannya diganti nama yang besar,
// karena pratinjau tautan biasanya tampil kecil.
const STYLE = `
  .icons, .bubbles, .notes, .desk-notes, [data-notes], .player-tabs [type='search'], .player-tabs .search-box, .sidebar, .commands, .nav-pane, .cover-titles, .cover-details { display: none !important; }
  .window { inset: 2.25rem 5.5rem auto !important; width: auto !important; height: 31.5rem !important; }
  .window-body { display: flex !important; flex-direction: column; }
  .player-tabs { flex: none; order: -1; }
  .window-content { flex: 1; width: 100%; }
  .covers { --titles: 0rem !important; --mirror: 10.5rem !important; --cover-top: 7.5rem !important; }
  .owner { position: absolute; inset: 1.5rem 0 auto; margin: 0; color: #fff; font-size: 3.75rem; font-weight: 300; line-height: 1.2; text-align: center; text-shadow: 0 0.125rem 0.75rem #04264a; }
`;

await withDesktop({ viewport: { width: 1200, height: 630 } }, async (page) => {
  await page.addStyleTag({ content: STYLE });
  await page.evaluate(() => {
    const owner = document.createElement('p');
    owner.className = 'owner';
    owner.textContent = document.querySelector('.account-name').textContent;
    document.querySelector('.covers').append(owner);
  });
  await page.waitForTimeout(1000);
  await sharp(await page.screenshot())
    .png({ palette: true, quality: 90, compressionLevel: 9 })
    .toFile(OUT);
});

const mark = (size) => sharp('src/images/foto/start.webp').resize(size, size).png().toBuffer();
// Ikut diunduh di layar pertama, jadi dipadatkan.
writeFileSync('public/favicon.png', await sharp(await mark(96)).png({ palette: true, quality: 90, effort: 10 }).toBuffer());
const sizes = [16, 32, 48];
const images = await Promise.all(sizes.map(mark));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let at = head.length;
images.forEach((image, i) => {
  const entry = 6 + 16 * i;
  head[entry] = head[entry + 1] = sizes[i];
  head.writeUInt16LE(1, entry + 4);
  head.writeUInt16LE(32, entry + 6);
  head.writeUInt32LE(image.length, entry + 8);
  head.writeUInt32LE(at, entry + 12);
  at += image.length;
});
writeFileSync('public/favicon.ico', Buffer.concat([head, ...images]));
console.log(`pratinjau ${Math.round(statSync(OUT).size / 1024)} KB, favicon ${at} B`);
