// Supabase browser client and cloud-backed replacements for the local data API.
// Only the publishable key belongs in browser code. Never add a secret/service-role key.
(function () {
  'use strict';

  const SUPABASE_URL = 'https://wtauafquweczxndeuyqo.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_5Svj-Uh2Wjgow3bEGLadbQ_29Xuu0j2';
  const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  window.timesheetSupabase = client;

  const appElement = document.querySelector('#app');
  const local = {
    getSettings: window.getSettings,
    saveSettings: window.saveSettings,
    getWeek: window.getWeek,
    saveWeek: window.saveWeek,
    getAllWeeks: window.getAllWeeks,
    deleteWeek: window.deleteWeek
  };
  const weekSaveQueues = new Map();
  let currentUser = null;
  let checkedAccessFor = null;
  let migrationPromise = null;
  let sessionPromise = null;

  function errorText(error) {
    return String(error?.message || error || 'Unknown Supabase error');
  }

  function showLogin(message = '') {
    appElement.innerHTML = `<section class="card" style="max-width:480px;margin:12vh auto">
      <h2>Sign in to Timesheet</h2>
      <p class="hint">Your timesheet is private. Sign in with an invited account to view and update the shared entries.</p>
      ${message ? `<p class="notice warning" role="alert">${message}</p>` : ''}
      <form id="cloud-login" class="form-grid">
        <label class="field"><span>Email address</span><input name="email" type="email" autocomplete="username" required></label>
        <label class="field"><span>Password</span><input name="password" type="password" autocomplete="current-password"></label>
        <button class="primary-button" type="submit">Sign in with password</button>
        <button class="quiet-button" type="button" id="email-link">Email me a sign-in link</button>
      </form>
      <p class="hint" id="login-status" role="status"></p>
    </section>`;
    const form = document.querySelector('#cloud-login');
    const status = document.querySelector('#login-status');
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const data = new FormData(form);
      status.textContent = 'Signing in…';
      const { error } = await client.auth.signInWithPassword({
        email: String(data.get('email')).trim(),
        password: String(data.get('password') || '')
      });
      if (error) showLogin(errorText(error));
      else status.textContent = 'Signed in; loading shared timesheet…';
    });
    document.querySelector('#email-link').addEventListener('click', async () => {
      const email = String(new FormData(form).get('email') || '').trim();
      if (!email) { status.textContent = 'Enter your invited email address first.'; return; }
      status.textContent = 'Sending sign-in link…';
      const { error } = await client.auth.signInWithOtp({
        email,
        options: { shouldCreateUser: false, emailRedirectTo: `${location.origin}${location.pathname}` }
      });
      status.textContent = error ? errorText(error) : 'Check that email for a sign-in link.';
    });
  }

  function addSignOutButton() {
    if (document.querySelector('#timesheet-signout')) return;
    const button = document.createElement('button');
    button.id = 'timesheet-signout';
    button.type = 'button';
    button.className = 'quiet-button';
    button.textContent = 'Sign out';
    document.querySelector('.topbar')?.append(button);
    button.addEventListener('click', async () => {
      await client.auth.signOut();
      currentUser = null;
      checkedAccessFor = null;
      sessionPromise = null;
      showLogin();
    });
  }

  async function verifyMembership() {
    if (!currentUser) throw new Error('Please sign in with one of the invited accounts.');
    if (checkedAccessFor === currentUser.id) return;
    const { data, error } = await client.from('timesheet_access')
      .select('user_id').eq('user_id', currentUser.id).maybeSingle();
    if (error) throw new Error(`Could not check the approved-user list. Confirm supabase-setup.sql ran successfully. Details: ${errorText(error)}`);
    if (!data) throw new Error('This signed-in account is not on the timesheet access list. Check the email addresses used in the setup SQL.');
    checkedAccessFor = currentUser.id;
    addSignOutButton();
  }

  async function ensureSession() {
    if (sessionPromise) return sessionPromise;
    sessionPromise = (async () => {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      currentUser = data.session?.user || null;
      if (!currentUser) {
        showLogin();
        await new Promise(resolve => {
          const { data: listener } = client.auth.onAuthStateChange((event, session) => {
            if (event === 'SIGNED_IN' && session?.user) {
              currentUser = session.user;
              listener.subscription.unsubscribe();
              resolve();
            }
          });
        });
      }
      await verifyMembership();
    })().catch(error => { sessionPromise = null; throw error; });
    return sessionPromise;
  }

  function hasSavedEntries(week) {
    if (!week) return false;
    if (Number(week.phoneAllowance) > 0 || Number(week.otherAllowance) > 0) return true;
    return (week.days || []).some(day => Boolean(
      day.start || day.finish || Number(day.jobs) > 0 || Number(day.trainingHours) > 0 ||
      Number(day.breakMinutes) > 0 || day.mealOverride === 'yes' || day.mealOverride === 'no'
    ));
  }

  async function ensureMigrated() {
    if (migrationPromise) return migrationPromise;
    migrationPromise = (async () => {
      await ensureSession();
      const [weeksResult, settingsResult] = await Promise.all([
        client.from('timesheet_weeks').select('start_date,week_data'),
        client.from('timesheet_settings').select('id').eq('id', 1).maybeSingle()
      ]);
      if (weeksResult.error) throw weeksResult.error;
      if (settingsResult.error) throw settingsResult.error;
      const localWeeks = await local.getAllWeeks();
      const remoteByDate = new Map((weeksResult.data || []).map(row => [row.start_date, row.week_data]));
      const toUpload = (localWeeks || []).filter(week => {
        const remoteWeek = remoteByDate.get(week.startDate);
        return !remoteWeek || (!hasSavedEntries(remoteWeek) && hasSavedEntries(week));
      });
      if (!settingsResult.data) {
        const localSettings = await local.getSettings();
        const result = await client.from('timesheet_settings').upsert({
          id: 1, settings: localSettings, updated_at: new Date().toISOString(), updated_by: currentUser.id
        });
        if (result.error) throw result.error;
      }
      if (toUpload.length) {
        const result = await client.from('timesheet_weeks').upsert(toUpload.map(week => ({
          start_date: week.startDate, week_data: week,
          updated_at: week.updatedAt || new Date().toISOString(), updated_by: currentUser.id
        })), { onConflict: 'start_date' });
        if (result.error) throw result.error;
        const uploaded = toUpload.filter(hasSavedEntries).length;
        if (uploaded) window.alert(`Uploaded ${uploaded} week${uploaded === 1 ? '' : 's'} of saved entries from this device to the shared timesheet.`);
      }
    })().catch(error => { migrationPromise = null; throw error; });
    return migrationPromise;
  }

  window.getSettings = async function () {
    await ensureMigrated();
    const [{ data, error }, localSettings] = await Promise.all([
      client.from('timesheet_settings').select('settings').eq('id', 1).maybeSingle(),
      local.getSettings()
    ]);
    if (error) throw error;
    const defaults = window.DEFAULT_SETTINGS || {};
    const settings = { ...defaults, ...localSettings, ...(data?.settings || {}) };
    // Recover missing legacy/cloud fields without overwriting configured values.
    for (const key of ['normalRate', 'timeHalfRate', 'doubleRate', 'bonusRate', 'trainingAllowanceRate', 'mealAllowanceAmount']) {
      if (settings[key] === null || settings[key] === undefined || settings[key] === '') {
        settings[key] = localSettings[key] ?? defaults[key];
      }
    }
    return settings;
  };

  window.saveSettings = async function (settings) {
    await ensureMigrated();
    await local.saveSettings(settings);
    const { error } = await client.from('timesheet_settings').upsert({
      id: 1, settings, updated_at: new Date().toISOString(), updated_by: currentUser.id
    });
    if (error) throw error;
  };

  window.getWeek = async function (startDate) {
    await ensureMigrated();
    const { data, error } = await client.from('timesheet_weeks').select('week_data').eq('start_date', startDate).maybeSingle();
    if (error) throw error;
    return data?.week_data || null;
  };

  window.saveWeek = async function (week) {
    await ensureMigrated();
    // Save locally immediately, then serialize cloud writes per week. This avoids
    // two rapid edits racing and an older whole-week snapshot replacing a newer one.
    await local.saveWeek(week);
    const snapshot = JSON.parse(JSON.stringify(week));
    const key = week.startDate;
    const previous = weekSaveQueues.get(key) || Promise.resolve();
    const pending = previous.catch(() => {}).then(async () => {
      const { error } = await client.from('timesheet_weeks').upsert({
        start_date: snapshot.startDate, week_data: snapshot,
        updated_at: snapshot.updatedAt || new Date().toISOString(), updated_by: currentUser.id
      }, { onConflict: 'start_date' });
      if (error) throw error;
    });
    weekSaveQueues.set(key, pending);
    try { await pending; }
    finally { if (weekSaveQueues.get(key) === pending) weekSaveQueues.delete(key); }
  };

  window.getAllWeeks = async function () {
    await ensureMigrated();
    const { data, error } = await client.from('timesheet_weeks').select('week_data').order('start_date', { ascending: true });
    if (error) throw error;
    return (data || []).map(row => row.week_data);
  };

  // Keep old cloud weeks for payslip comparisons; local rollover may prune its cache.
  window.deleteWeek = async function (startDate) {
    await ensureSession();
    await local.deleteWeek(startDate);
  };
})();
