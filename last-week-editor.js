// Adds editable Last Week entries with an optional persistent read-only finalised state.
// This loads after app-summary.js and wraps its renderer, so the Summary screen stays unchanged.
(function () {
  'use strict';

  const renderSummaryWithBreakdown = window.renderSummary;

  function lastWeekDayEditor(day, index, week, locked) {
    const date = dateLabel(Payroll.dayDate(week.startDate, index));
    const show = value => value == null || value === '' ? '—' : esc(value);
    if (locked) {
      return `<section class="card"><h3>${DAY_NAMES[index]} <span class="hint">${date}</span></h3>
        <div class="money-row"><span>Start – finish</span><b>${show(day.start)} – ${show(day.finish)}</b></div>
        <div class="money-row"><span>Unpaid break</span><b>${Number(day.breakMinutes) || 0} min</b></div>
        <div class="money-row"><span>Jobs / bins</span><b>${Number(day.jobs) || 0}</b></div>
        <div class="money-row"><span>Training allowance</span><b>${Payroll.formatHours(Number(day.trainingHours) || 0)}</b></div>
        <div class="money-row"><span>Meal allowance</span><b>${esc(day.mealOverride || 'auto')}</b></div>
      </section>`;
    }

    return `<section class="card last-week-day" data-last-week-day="${index}">
      <h3>${DAY_NAMES[index]} <span class="hint">${date}</span></h3>
      <div class="entry-grid">
        <label class="field"><span>Start</span><input type="time" data-last-week-field="start" value="${show(day.start)}"></label>
        <label class="field"><span>Finish</span><input type="time" data-last-week-field="finish" value="${show(day.finish)}"></label>
        <label class="field"><span>Unpaid break (min)</span><input type="number" min="0" step="1" inputmode="numeric" data-last-week-field="breakMinutes" value="${Number(day.breakMinutes) || 0}"></label>
        <label class="field"><span>Jobs / bins</span><input type="number" min="0" step="1" inputmode="numeric" data-last-week-field="jobs" value="${Number(day.jobs) || 0}"></label>
        <label class="field"><span>Training allowance (hours)</span><input type="number" min="0" step="0.25" inputmode="decimal" data-last-week-field="trainingHours" value="${Number(day.trainingHours) || 0}"></label>
        <label class="field"><span>Meal allowance</span><select data-last-week-field="mealOverride">
          <option value="auto" ${day.mealOverride !== 'yes' && day.mealOverride !== 'no' ? 'selected' : ''}>Automatic</option>
          <option value="yes" ${day.mealOverride === 'yes' ? 'selected' : ''}>Yes</option>
          <option value="no" ${day.mealOverride === 'no' ? 'selected' : ''}>No</option>
        </select></label>
      </div>
    </section>`;
  }

  function lastWeekEditor(week) {
    const locked = Boolean(week.finalizedAt);
    const days = Array.from({ length: 6 }, (_, index) => week.days?.[index] || Payroll.emptyDay());
    const allowanceFields = locked
      ? `<div class="money-row"><span>Phone allowance</span><b>${Payroll.formatMoney(Number(week.phoneAllowance) || 0)}</b></div>
         <div class="money-row"><span>Other allowance</span><b>${Payroll.formatMoney(Number(week.otherAllowance) || 0)}</b></div>`
      : `<div class="form-grid">
          <label class="field"><span>Phone allowance paid this week</span><input type="number" min="0" step="0.01" inputmode="decimal" data-last-week-allowance="phoneAllowance" value="${esc(week.phoneAllowance ?? '')}"></label>
          <label class="field"><span>Other allowance paid this week</span><input type="number" min="0" step="0.01" inputmode="decimal" data-last-week-allowance="otherAllowance" value="${esc(week.otherAllowance ?? '')}"></label>
        </div>`;
    const buttonLabel = locked ? 'Reopen editing' : 'Mark Last Week as final (read-only)';
    return `<section class="card"><h3>Last Week entries</h3>
      <p class="hint">${locked ? 'This week is finalised and read-only.' : 'Entries are editable until you mark this week as final.'}</p>
      <button type="button" class="primary-button" data-last-week-toggle>${buttonLabel}</button>
    </section>
    ${days.map((day, index) => lastWeekDayEditor(day, index, week, locked)).join('')}
    ${card('Weekly allowances', `${allowanceFields}${locked ? '' : '<p class="hint">Allowances are included only when entered for this week.</p>'}`)}`;
  }

  window.renderSummary = async function renderSummary(week, title) {
    await renderSummaryWithBreakdown(week, title);
    if (title !== 'Last Week' || !week) return;

    app.insertAdjacentHTML('beforeend', lastWeekEditor(week));
    app.querySelectorAll('[data-last-week-field]').forEach(input => {
      const updateLastWeekTime = async event => {
        const element = event.currentTarget;
        const index = Number(element.closest('[data-last-week-day]').dataset.lastWeekDay);
        const key = element.dataset.lastWeekField;
        let value = element.value;
        if (['breakMinutes', 'jobs', 'trainingHours'].includes(key)) value = value === '' ? 0 : Number(value);
        lastWeek.days[index] ||= Payroll.emptyDay();
        lastWeek.days[index][key] = value;
        lastWeek.updatedAt = new Date().toISOString();
        await saveWeek(lastWeek);
        showToast('Saved to shared timesheet');
        if (event.type === 'change') await window.renderSummary(lastWeek, 'Last Week');
      };
      if (input.type === 'time') {
        let renderTimer;
        input.addEventListener('input', event => {
          updateLastWeekTime(event);
          window.clearTimeout(renderTimer);
          renderTimer = window.setTimeout(() => window.renderSummary(lastWeek, 'Last Week'), 200);
        });
        input.addEventListener('change', event => {
          window.clearTimeout(renderTimer);
          updateLastWeekTime(event);
        });
      } else {
        input.addEventListener('change', updateLastWeekTime);
      }
    });
    app.querySelectorAll('[data-last-week-allowance]').forEach(input => {
      input.addEventListener('change', async event => {
        const element = event.currentTarget;
        const value = element.value === '' ? null : Number(element.value);
        lastWeek[element.dataset.lastWeekAllowance] = Number.isFinite(value) && value >= 0 ? value : null;
        lastWeek.updatedAt = new Date().toISOString();
        await saveWeek(lastWeek);
        await window.renderSummary(lastWeek, 'Last Week');
      });
    });
    app.querySelector('[data-last-week-toggle]')?.addEventListener('click', async () => {
      if (lastWeek.finalizedAt) {
        if (!window.confirm('Reopen Last Week for editing?')) return;
        delete lastWeek.finalizedAt;
      } else {
        if (!window.confirm('Mark Last Week as final and make it read-only?')) return;
        lastWeek.finalizedAt = new Date().toISOString();
      }
      lastWeek.updatedAt = new Date().toISOString();
      await saveWeek(lastWeek);
      await window.renderSummary(lastWeek, 'Last Week');
    });
  };
})();
