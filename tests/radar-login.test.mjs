import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const discovery = readFileSync('pelak-discovery-entry.js', 'utf8');
const radar = readFileSync('radar.html', 'utf8');
const resume = discovery.slice(discovery.indexOf('function resumeRadarLogin('), discovery.indexOf('function init()'));
const prefill = radar.slice(radar.indexOf('const el=id'), radar.indexOf('function norm('));

test('Radar login returns to the same domain and restores the draft only after authentication', async () => {
  for (const origin of ['https://pelakauto.ir', 'https://pelakauto.com']) {
    let notify, view;
    const destinations = [];
    const env = {
      URL, URLSearchParams, setTimeout: fn => fn(),
      location: { origin, replace: url => destinations.push(url) },
      window: { pelakNavigate: value => { view = value; } },
      db: { auth: {
        onAuthStateChange: fn => { notify = fn; },
        getSession: async () => ({ data: { session: null } }),
      } },
    };
    const params = new URLSearchParams({
      make: 'مزدا', model: 'CX-5', city: 'رشت', budget: '8000',
      newAlert: '1', dropAlert: '1', deviceAlert: '0', redirect: 'https://example.com',
    });
    vm.runInNewContext(resume + '\nresumeRadarLogin(params);', { ...env, params });
    assert.equal(view, 'auth');
    notify('INITIAL_SESSION', null);
    await Promise.resolve();
    assert.deepEqual(destinations, []);
    notify('SIGNED_IN', { user: { id: 'test-user' } });
    notify('TOKEN_REFRESHED', { user: { id: 'test-user' } });
    assert.equal(destinations.length, 1);

    const destination = new URL(destinations[0]);
    assert.equal(destination.origin, origin);
    assert.equal(destination.pathname, '/radar.html');
    assert.equal(destination.searchParams.get('src'), 'login-return');
    assert.equal(destination.searchParams.has('redirect'), false);

    const fields = new Map();
    const document = { getElementById(id) {
      if (!fields.has(id)) fields.set(id, {});
      return fields.get(id);
    } };
    vm.runInNewContext(prefill, { URLSearchParams, document, location: destination });
    for (const key of ['make', 'model', 'city', 'budget']) {
      assert.equal(fields.get(key).value, params.get(key));
    }
    assert.equal(fields.get('newAlert').checked, true);
    assert.equal(fields.get('dropAlert').checked, true);
    assert.equal(fields.get('deviceAlert').checked, false);
  }
});
