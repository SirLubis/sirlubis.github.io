/** Keahlian di HP: daftar baris kaca. Yang diketuk terbuka di tempatnya, dan yang lain menutup. */
export function setupSkills(list: HTMLElement): void {
  const skills = [...list.querySelectorAll<HTMLElement>('.skill')].map((section) => ({ section, row: section.querySelector<HTMLElement>('.skill-row')! }));
  const scroller = list.closest<HTMLElement>('[data-window-content]');

  for (const { section, row } of skills) {
    row.addEventListener('click', () => {
      const before = row.getBoundingClientRect().top;
      const opens = !section.hasAttribute('data-unfolded');
      for (const skill of skills) {
        const open = opens && skill.section === section;
        skill.section.toggleAttribute('data-unfolded', open);
        skill.row.setAttribute('aria-expanded', String(open));
      }
      // Baris di atasnya mungkin baru menutup. Yang diketuk tetap di bawah jarinya.
      if (scroller) scroller.scrollTop += row.getBoundingClientRect().top - before;
    });
  }
}
