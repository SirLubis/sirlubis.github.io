/** Isi dan hitungan Pemutar Musik. Semua rekamannya domain publik (docs/kredit-musik.md). */
export interface Track {
  /** Nama berkasnya di src/music. */
  file: string;
  title: string;
  composer: string;
  seconds: number;
  /** Kerasnya dalam LUFS, dan puncak gelombangnya, diukur dari rekamannya. */
  loud: number;
  peak: number;
}

/** Europop, trance, house, disko, dan musik menu konsol: suasana tahun 2000-an. Sampulnya di lib/covers.ts. */
export const TRACKS: readonly Track[] = [
  { file: 'technomania', title: 'Technomania 101', composer: 'Fupi', seconds: 142, loud: -17.6, peak: 0.95 },
  { file: 'popcity', title: 'Pop City', composer: 'Komiku', seconds: 96, loud: -13.8, peak: 0.93 },
  { file: 'elevator', title: 'Somewhere in the Elevator', composer: 'Peachtea', seconds: 61, loud: -18, peak: 0.95 },
  { file: 'underwater', title: 'Underwater', composer: 'CleytonKauffman', seconds: 170, loud: -15.5, peak: 0.67 },
  { file: 'socks', title: 'Two Left Socks', composer: 'congusbongus', seconds: 200, loud: -15, peak: 1 },
  { file: 'oceantrance', title: 'Ocean Trance', composer: 'MintoDog', seconds: 165, loud: -9.3, peak: 0.99 },
  { file: 'deepdive', title: 'Deep Dive', composer: 'iamoneabe', seconds: 179, loud: -14.7, peak: 0.89 },
  { file: 'funkyhouse', title: 'Funky House', composer: 'Of Far Different Nature', seconds: 69, loud: -6.9, peak: 1.14 },
  { file: 'synesthesia', title: 'Synesthesia', composer: 'Zane Little Music', seconds: 156, loud: -11.3, peak: 1.03 },
  { file: 'crystal', title: 'Crystal Beach', composer: 'iamoneabe', seconds: 168, loud: -13.4, peak: 0.87 },
  { file: 'voyage', title: 'Space Voyage', composer: 'Ekilorea Sound', seconds: 200, loud: -10.4, peak: 1.01 },
  { file: 'insect', title: 'Insect Factory', composer: 'Zane Little Music', seconds: 153, loud: -18.3, peak: 1 },
  { file: 'mustard', title: 'Which Brand of Mustard Shall I Buy', composer: 'congusbongus', seconds: 130, loud: -10.8, peak: 1.01 },
  { file: 'skytrance', title: 'Sky Trance', composer: 'MintoDog', seconds: 117, loud: -9.8, peak: 1.06 },
  { file: 'cozy', title: 'Cozy Puzzle', composer: 'MintoDog', seconds: 130, loud: -12.1, peak: 0.91 },
  { file: 'disco', title: 'Funky Disco Beats', composer: 'Fupi', seconds: 133, loud: -16.1, peak: 0.88 },
  { file: 'snowfield', title: 'Snowfield of Angelmechs', composer: 'jomusic', seconds: 227, loud: -14.1, peak: 1.03 },
  { file: 'shining', title: 'You Are Shining', composer: 'Soft and Furious', seconds: 169, loud: -7.8, peak: 1.01 },
  { file: 'trancecity', title: 'Trance City', composer: 'MintoDog', seconds: 118, loud: -12.1, peak: 0.91 },
  { file: 'roller', title: 'Roller Fever', composer: 'Loyalty Freak Music', seconds: 146, loud: -13, peak: 0.97 },
  { file: 'nova', title: 'Nova Lights', composer: 'oglsdl', seconds: 188, loud: -15.2, peak: 0.89 },
  { file: 'groove', title: 'Can’t Resist the Groove', composer: 'Umplix', seconds: 96, loud: -15.2, peak: 0.98 },
  { file: 'trance', title: 'Forever Trance', composer: 'Play House', seconds: 136, loud: -8.8, peak: 1.14 },
  { file: 'liquid', title: 'Liquid Flame', composer: 'Of Far Different Nature', seconds: 221, loud: -8.3, peak: 1.1 },
  { file: 'alive', title: 'It Feels Good to Be Alive Too', composer: 'Loyalty Freak Music', seconds: 220, loud: -17.4, peak: 0.9 },
  { file: 'brazil', title: 'Lost in Brazil', composer: 'TRG Banks', seconds: 267, loud: -6.9, peak: 1.15 },
  { file: 'coexistenz', title: 'Coexistenz', composer: 'Loyalty Freak Music', seconds: 156, loud: -12.2, peak: 1.01 },
  { file: 'utopian', title: 'Utopian Future', composer: 'John Bartmann', seconds: 133, loud: -13.8, peak: 0.94 },
  { file: 'ocean', title: 'Ocean Ending', composer: 'Soft and Furious', seconds: 205, loud: -11.2, peak: 1.06 },
];

/** Sekeras ini semua lagunya, dalam LUFS. */
const EVEN = -19;

/** Pengali suaranya, supaya lagu yang keras tidak mengagetkan setelah yang pelan. Puncaknya tidak boleh melewati 1. */
export const evenly = ({ loud, peak }: Track): number => Math.min(10 ** ((EVEN - loud) / 20), 1 / peak);

export function clock(seconds: number): string {
  const whole = Number.isFinite(seconds) ? Math.floor(seconds) : 0;
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

/** Seberapa keras tiap pita nadanya, dari rendah ke tinggi. Lebarnya makin besar, seperti telinga mendengarnya. */
export function bands(spectrum: Uint8Array, count: number): Float32Array {
  const last = spectrum.length * 0.62;
  const edge = (i: number) => 2 * (last / 2) ** (i / count);
  return Float32Array.from({ length: count }, (_, i) => {
    const from = Math.floor(edge(i));
    const to = Math.max(from + 1, Math.floor(edge(i + 1)));
    let sum = 0;
    for (let at = from; at < to; at++) sum += spectrum[at] ?? 0;
    // Nada tinggi selalu lebih pelan, jadi dikuatkan sedikit.
    return Math.min(1, (sum / (to - from) / 255) * (0.82 + (0.5 * i) / count));
  });
}

/** Batangnya naik seketika mengikuti suaranya, lalu turun perlahan. */
export function fall(shown: number, heard: number, ms: number): number {
  return heard >= shown ? heard : Math.max(heard, shown - ms * 0.0016);
}
