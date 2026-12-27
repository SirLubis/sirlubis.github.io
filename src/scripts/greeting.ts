/** Tambahan waktu di layar menyala kalau ada nama untuk dibaca. */
export const GREETING_MS = 1300;

/**
 * Nama yang diketik di meja sebelum komputernya menyala: lampu-lampu kotanya menulis sapaan dengan nama itu, dan
 * namanya disebut lagi di Selamat datang. Tanpa nama, tulisannya seperti biasa.
 */
export function setupGreeting(...places: HTMLElement[]): (name: string) => void {
  const usual = places.map((place) => place.textContent!);
  return (name) => {
    places.forEach((place, i) => {
      if (name) {
        const [before, after] = place.dataset.named!.split('{name}');
        // Dua potong yang masing-masing utuh, jadi barisnya hanya bisa patah di antaranya.
        const [greeting, own] = [before!.trimEnd(), name + after].map((text) => {
          const part = document.createElement('span');
          part.textContent = text;
          return part;
        });
        place.replaceChildren(greeting!, before!.slice(before!.trimEnd().length), own!);
      } else place.textContent = usual[i]!;
      place.classList.toggle('is-named', Boolean(name));
      place.style.setProperty('--letters', String([...place.textContent!].length));
    });
  };
}
