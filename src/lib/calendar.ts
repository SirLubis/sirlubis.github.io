/** Kalender kecil di bilah tugas. */

/** Hari pertama seminggu menurut bahasanya. 0: Minggu, 1: Senin. */
export function firstDay(lang: string): 0 | 1 {
  return ['en', 'ja', 'pt', 'hi'].includes(lang.slice(0, 2)) ? 0 : 1;
}

/** Enam minggu yang memuat bulan itu, termasuk hari-hari di bulan sebelah. `month` 0 sampai 11. */
export function monthGrid(year: number, month: number, first: 0 | 1): Date[][] {
  const lead = (new Date(year, month, 1).getDay() - first + 7) % 7;
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => new Date(year, month, 1 - lead + week * 7 + day)),
  );
}

/** Berapa jam `zone` lebih dulu daripada `other`. */
export function zoneGap(now: Date, zone: string, other: string): number {
  const at = (timeZone: string) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric',
    }).formatToParts(now);
    const [year, month, day, hour, minute] = ['year', 'month', 'day', 'hour', 'minute'].map((type) =>
      Number(parts.find((part) => part.type === type)!.value),
    );
    return Date.UTC(year!, month! - 1, day, hour, minute);
  };
  return (at(zone) - at(other)) / 3_600_000;
}
