/** Dikirim ke document setiap kali jarumnya diputar. */
export const DESK_TIME = 'desk-time';

let offset = 0;

/** Jam komputer di website ini: jam perangkat pengunjung, ditambah selisihnya selagi jarum jamnya diputar. */
export const deskNow = () => new Date(Date.now() + offset);

export function setOffset(ms: number): void {
  offset = ms;
  document.dispatchEvent(new Event(DESK_TIME));
}
