const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const bcrypt = require('bcryptjs');
const { createApp } = require('../server.js');
const { seed } = require('../scripts/seed.js');

test('JavaScript end-to-end application workflows', async (t) => {
  const temp = mkdtempSync(path.join(os.tmpdir(), 'furever-js-test-'));
  const app = createApp({
    backend: 'sqlite',
    sqlitePath: path.join(temp, 'test.sqlite3'),
    secret: 'test-only-secret',
  });
  const db = app.locals.db;
  await db.withConnection(() => seed(db, 4));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.shutdown();
    rmSync(temp, { recursive: true });
  });
  let cookie = '';
  async function request(url, options = {}) {
    const response = await fetch(base + url, {
      redirect: 'manual',
      ...options,
      headers: { Cookie: cookie, ...options.headers },
    });
    for (const value of response.headers.getSetCookie()) cookie = value.split(';')[0];
    const text = await response.text();
    return { status: response.status, text, headers: response.headers };
  }
  async function post(url, values = {}) {
    const page = await request('/pets');
    assert.equal(page.status, 200, page.text);
    const token = /name="csrf" value="([^"]+)"/.exec(page.text)?.[1];
    // Anonymous browse has no POST form. Read the login form if needed.
    const csrf = token || /name="csrf" value="([^"]+)"/.exec((await request('/login')).text)?.[1];
    return request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...values, csrf }),
    });
  }
  const login = async (username) =>
    assert.equal((await post('/login', { username, password: 'DemoPaws!2026' })).status, 302);
  const query = (sql, params = []) => db.withConnection(() => db.rows(sql, params));

  await t.test('Public browsing, filters, injection input, CSRF', async () => {
    assert.equal((await request('/login')).status, 200);
    assert.equal((await request('/register')).status, 200);
    const page = await request('/pets?species=Cat');
    assert.equal(page.status, 200);
    assert.match(page.text, /Meet Luna/);
    assert.doesNotMatch(page.text, /Meet Milo/);
    assert.equal((await request('/pets/1')).status, 200);
    assert.equal((await request('/shelters')).status, 200);
    assert.match(
      (await request('/pets?q=' + encodeURIComponent("' OR 1=1 --"))).text,
      /0 companions/,
    );
    assert.equal(
      (await post('/login', { username: "' OR 1=1 --", password: 'notavalidpassword' })).status,
      401,
    );
    assert.equal(
      (
        await request('/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: 'username=bad&csrf=invalid',
        })
      ).status,
      400,
    );
  });
  await t.test('All role workspaces render and restricted routes are forbidden', async () => {
    for (const [username, paths] of [
      ['alex', ['/profile', '/applications']],
      [
        'staff_jamie',
        [
          '/staff',
          '/staff/pets',
          '/staff/pets/new',
          '/staff/pets/1/edit',
          '/applications',
          '/shelters',
          '/team',
        ],
      ],
      ['dr_nida', ['/patients', '/medical', '/medical/new/1', '/medical/1/edit']],
      ['dev_kai', ['/system', '/logs', '/configuration', '/accounts']],
    ]) {
      await login(username);
      for (const url of paths)
        assert.equal((await request(url)).status, 200, `${username}: ${url}`);
    }
    await login('alex');
    for (const url of ['/staff', '/medical', '/system', '/accounts'])
      assert.equal((await request(url)).status, 403);
    assert.equal((await post('/staff/pets/1/delete')).status, 403);
  });
  await t.test('Pet CRUD, validation and shelter boundaries', async () => {
    await login('staff_jamie');
    const values = {
      name: 'Pepper',
      species: 'Cat',
      breed: 'Mixed',
      age: '2',
      gender: 'F',
      size: 'Small',
      description: 'Playful',
      photo_link: '',
    };
    assert.equal((await post('/staff/pets/new', values)).status, 302);
    const [{ pet_id: id }] = await query("SELECT pet_id FROM pet WHERE name='Pepper'");
    assert.equal(
      (await post(`/staff/pets/${id}/edit`, { ...values, name: 'Peppercorn' })).status,
      302,
    );
    assert.equal((await post(`/staff/pets/${id}/delete`)).status, 302);
    assert.equal((await query('SELECT * FROM pet WHERE pet_id=?', [id])).length, 0);
    assert.equal((await post('/staff/pets/4/edit', values)).status, 403);
    assert.equal((await post('/staff/pets/new', { ...values, age: '99' })).status, 400);
    assert.equal((await post('/staff/pets/1/delete')).status, 409);
  });
  await t.test('Medical and vaccination CRUD with rollback and ownership checks', async () => {
    await login('dr_nida');
    const values = {
      record_date: '2026-01-01',
      diagnosis: 'Wellness',
      treatment: 'No concerns',
      vaccine_name: 'Rabies',
      next_due_date: '2027-01-01',
    };
    assert.equal((await post('/medical/new/2', values)).status, 302);
    const [{ record_id: id }] = await query('SELECT record_id FROM medical_record WHERE pet_id=2');
    assert.equal(
      (await post(`/medical/${id}/edit`, { ...values, treatment: 'Updated care' })).status,
      302,
    );
    assert.equal(
      (await post(`/medical/${id}/edit`, { ...values, next_due_date: '2025-01-01' })).status,
      400,
    );
    assert.equal(
      (await query('SELECT next_due_date FROM vaccination WHERE record_id=?', [id]))[0]
        .next_due_date,
      '2027-01-01',
    );
    assert.equal((await post('/medical/new/4', values)).status, 403);
    assert.equal((await post(`/medical/${id}/delete`)).status, 302);
    assert.equal((await query('SELECT * FROM vaccination WHERE record_id=?', [id])).length, 0);
  });
  await t.test(
    'Application CRUD, reservation, competing rejection, completion and trigger',
    async () => {
      await login('alex');
      assert.equal(
        (await post('/applications', { pet_id: '1', notes: 'A caring home' })).status,
        302,
      );
      const [{ application_id: id }] = await query(
        "SELECT application_id FROM adoption_application WHERE adopter_id='alex'",
      );
      assert.equal(
        (await post(`/applications/${id}/edit`, { notes: 'Updated introduction' })).status,
        302,
      );
      assert.equal((await post('/applications', { pet_id: '1', notes: 'duplicate' })).status, 409);
      assert.equal((await post('/applications/1/edit', { notes: 'Not mine' })).status, 404);
      assert.equal(
        (await post('/applications', { pet_id: '2', notes: 'A home for Luna' })).status,
        302,
      );
      const [{ application_id: withdraw }] = await query(
        "SELECT application_id FROM adoption_application WHERE adopter_id='alex' AND pet_id=2",
      );
      assert.equal((await post(`/applications/${withdraw}/delete`)).status, 302);
      await login('staff_jamie');
      assert.equal((await post(`/applications/${id}/approve`)).status, 302);
      assert.equal((await query('SELECT status FROM pet WHERE pet_id=1'))[0].status, 'Pending');
      assert.equal(
        (await query('SELECT status FROM adoption_application WHERE application_id=1'))[0].status,
        'Rejected',
      );
      assert.equal((await post('/applications/1/approve')).status, 409);
      assert.equal((await post(`/applications/${id}/complete`)).status, 302);
      assert.equal((await query('SELECT status FROM pet WHERE pet_id=1'))[0].status, 'Adopted');
      assert.equal(
        (await query('SELECT * FROM audit_log WHERE event LIKE ?', ['Application #%'])).length,
        3,
      );
      await login('alex');
      assert.equal(
        (await post('/reviews/1/save', { rating: '5', comment: 'Wonderful care' })).status,
        302,
      );
      assert.equal(
        (await post('/reviews/1/save', { rating: '4', comment: 'Updated review' })).status,
        302,
      );
      assert.equal((await request('/shelters')).status, 200);
      assert.equal((await post('/reviews/1/delete')).status, 302);
    },
  );
  await t.test(
    'Developer privilege restrictions, settings, CSV, account provisioning',
    async () => {
      await login('dev_readonly');
      assert.equal((await request('/logs?export=csv')).status, 200);
      assert.equal(
        (await post('/configuration', { site_notice: 'Changed', accepting_applications: 'false' }))
          .status,
        403,
      );
      assert.equal((await post('/accounts', { username: 'bad' })).status, 403);
      assert.equal((await post('/accounts/alex/delete')).status, 403);
      await login('dev_kai');
      assert.equal(
        (
          await post('/configuration', {
            site_notice: 'Applications paused',
            accepting_applications: 'false',
          })
        ).status,
        302,
      );
      assert.match((await request('/pets')).text, /Applications paused/);
      const values = {
        username: 'new_vet',
        email: 'new@example.com',
        password: 'StrongPass!123',
        role: 'vet',
        shelter_id: '2',
        access_level: 'Read only',
      };
      assert.equal((await post('/accounts', values)).status, 302);
      assert.equal(
        (await query("SELECT shelter_id FROM vet WHERE username='new_vet'"))[0].shelter_id,
        2,
      );
      assert.equal((await post('/accounts/new_vet/delete')).status, 302);
      assert.equal((await post('/accounts/dev_kai/delete')).status, 400);
      await login('alex');
      assert.equal(
        (await post('/applications', { pet_id: '3', notes: 'A lovely home' })).status,
        400,
      );
    },
  );
  await t.test('Registration ignores supplied role and stores bcrypt', async () => {
    assert.equal(
      (
        await post('/register', {
          username: 'new_user',
          email: 'newuser@example.com',
          password: 'StrongPass!123',
          role: 'developer',
        })
      ).status,
      302,
    );
    const [user] = await query("SELECT * FROM users WHERE username='new_user'");
    assert.equal(user.role, 'user');
    assert.equal(await bcrypt.compare('StrongPass!123', user.password), true);
    assert.equal(
      (
        await post('/register', {
          username: 'new_user',
          email: 'other@example.com',
          password: 'StrongPass!123',
        })
      ).status,
      409,
    );
  });
});
