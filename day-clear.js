// Add a per-day reset action without interfering with the native time picker.
(function () {
  'use strict';
  const app = document.querySelector('#app');
  function addClearButtons() {
    app.querySelectorAll('.day-card').forEach(card => {
      if (card.querySelector('.clear-day-button')) return;
      const heading = card.querySelector('.day-title');
      const dayIndex = card.querySelector('[data-day]')?.dataset.day;
      if (!heading || dayIndex === undefined) return;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'clear-day-button';
      button.textContent = 'Clear day';
      button.setAttribute('aria-label', `Clear all entries for ${heading.querySelector('strong')?.textContent || 'this day'}`);
      button.dataset.clearDay = dayIndex;
      heading.append(button);
    });
  }
  new MutationObserver(addClearButtons).observe(app, { childList: true, subtree: true });
  addClearButtons();
  app.addEventListener('click', async event => {
    const button = event.target.closest('[data-clear-day]');
    if (!button) return;
    const index = Number(button.dataset.clearDay);
    const name = button.closest('.day-card')?.querySelector('.day-title strong')?.textContent || 'this day';
    if (!window.confirm(`Clear all entries for ${name}? This cannot be undone.`)) return;
    const week = await getWeek(Payroll.getWeekStart());
    if (!week || !week.days?.[index]) return;
    week.days[index] = Payroll.emptyDay();
    week.updatedAt = new Date().toISOString();
    await saveWeek(week);
    window.location.reload();
  });
})();
