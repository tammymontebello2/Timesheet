// Supabase browser client and cloud-backed replacements for the local data API.
// This file contains only the Supabase publishable key; never put a secret/service-role key here.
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
  let currentUser = null;
  let checkedAccessFor = null;
  let migrationPromise = null;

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
        email: String(data.get('email')).trim(), password: String(data.get('password') || '')
      });
      if (error) { showLogin(errorText(error)); return; }
      currentUser = (await client.auth.getUser()).data.user;
      try {
        await verifyMembership();
        await bootApp();
      } catch (membershipError) { showLogin(errorText(membershipError)); }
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

  async function verifyMembership() {
    if (!currentUser) throw new Error('Please sign in with one of the invited accounts.');
    if (checkedAccessFor === currentUser.id) return;
    const { data, error } = await client.from('timesheet_access')
      .select('user_id').eq('user_id', currentUser.id).maybeSingle();
    if (error) throw new Error(`Could not check the approved-user list. Run supabase-setup.sql in the Supabase SQL Editor. Details: ${errorText(error)}`);
    if (!data) throw new Error('This signed-in account is not on the timesheet access list. Check the two emails added when running supabase-setup.sql.');
    checkedAccessFor = currentUser.id;
    addSignOutButton();
  }

  function addSignOutButton() {
    let button = document.querySelector('#timesheet-signout');
    if (!button) {
      button = document.createElement('button');
      button.id = 'timesheet-signout';
      button.type = 'button';
      button.className = 'quiet-button';
      button.textContent = 'Sign out';
      document.querySelector('.topbar')?.append(button);
      button.addEventListener('click', async () => {
        await client.auth.signOut();
        currentUser = null;
        checkedAccessFor = null;
        showLogin();
      });
    }
  }

  async function ensureSession() {
    if (!currentUser) {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      currentUser = data.session?.user || null;
    }
    if (!currentUser) {
      showLogin();
      await new Promise(resolve => {
        const subscription = client.auth.onAuthStateChange((_event, session) => {
          if (session?.user) {
            currentUser = session.user;
            subscription.data.subscription.unsubscribe();
            resolve();
          }
        });
      });
    }
    await verifyMembership();
  }

  async function ensureMigrated() {
    if (migrationPromise) return migrationPromise;
    migrationPromise = (async () => {
      await ensureSession();
      const [{ data: remoteWeeks, error: weeksError }, { data: remoteSettings, error: settingsError }] = await Promise.all([
        client.from('timesheet_weeks').select('start_date').limit(1),
        client.from('timesheet_settings').select('id').eq('id', 1).maybeSingle()
      ]);
      if (weeksError) throw weeksError;
      if (settingsError) throw settingsError;
      if ((remoteWeeks?.length || 0) > 0 || remoteSettings) return;

      const localWeeks = await local.getAllWeeks();
      if (!localWeeks?.length) return;
      const localSettings = await local.getSettings();
      const settingsResult = await client.from('timesheet_settings').upsert({
        id: 1, settings: localSettings, updated_at: new Date().toISOString(), updated_by: currentUser.id
      });
      if (settingsResult.error) throw settingsResult.error;
      const payload = localWeeks.map(week => ({
        start_date: week.startDate, week_data: week, updated_at: week.updatedAt || new Date().toISOString(), updated_by: currentUser.id
      }));
      const weeksResult = await client.from('timesheet_weeks').upsert(payload, { onConflict: 'start_date' });
      if (weeksResult.error) throw weeksResult.error;
      window.timesheetMigrationComplete = true;
    })().catch(error => {
      migrationPromise = null;
      throw error;
    });
    return migrationPromise;
  }

  window.getSettings = async function () {
    await ensureMigrated();
    const { data, error } = await client.from('timesheet_settings').select('settings').eq('id', 1).maybeSingle();
    if (error) throw error;
    return data?.settings || await local.getSettings();
  };

  window.saveSettings = async function (settings) {
    await ensureMigrated();
    const { error } = await client.from('timesheet_settings').upsert({
      id: 1, settings, updated_at: new Date().toISOString(), updated_by: currentUser.id
    });
    if (error) throw error;
    await local.saveSettings(settings);
  };

  window.getWeek = async function (startDate) {
    await ensureMigrated();
    const { data, error } = await client.from('timesheet_weeks').select('week_data').eq('start_date', startDate).maybeSingle();
    if (error) throw error;
    return data?.week_data || null;
  };

  window.saveWeek = async function (week) {
    await ensureMigrated();
    const { error } = await client.from('timesheet_weeks').upsert({
      start_date: week.startDate, week_data: week, updated_at: week.updatedAt || new Date().toISOString(), updated_by: currentUser.id
    }, { onConflict: 'start_date' });
    if (error) throw error;
    await local.saveWeek(week);
  };

  window.getAllWeeks = async function () {
    await ensureMigrated();
    const { data, error } = await client.from('timesheet_weeks').select('week_data').order('start_date', { ascending: true });
    if (error) throw error;
    return (data || []).map(row => row.week_data);
  };

  // Keep prior cloud weeks for payslip comparisons; the app's local rollover
  // currently calls deleteWeek for older entries as part of its local cleanup.
  window.deleteWeek = async function (startDate) {
    await ensureSession();
    await local.deleteWeek(startDate);
  };

  async function bootApp() {
    try {
      await ensureSession();
      if (window.timesheetMigrationComplete) {
        window.timesheetMigrationComplete = false;
        window.alert('This device’s saved weeks have been uploaded to the shared timesheet.');
      }
      if (typeof window.boot === 'function') await window.boot();
    } catch (error) {
      showLogin(errorText(error));
    }
  }

  // app.js normally boots immediately after it loads. Defer that call until the
  // authenticated shared-data layer has initialized, then start the app once.
  const originalBoot = window.boot;
  window.boot = bootApp;
  window.addEventListener('load', () => {
    if (typeof originalBoot === 'function') bootApp();
  }, { once: true });
})();
