const test = require('node:test');
const assert = require('node:assert/strict');
const { mkdtempSync, rmSync, readdirSync, existsSync } = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { once } = require('node:events');
const sharp = require('sharp');
const { createApp } = require('../server.js');
const { seed } = require('../scripts/seed.js');

test('Staff photo upload integration', async (t) => {
  const temp = mkdtempSync(path.join(os.tmpdir(), 'furever-uploads-test-'));
  const uploadDir = path.join(temp, 'photos');
  const app = createApp({
    backend: 'sqlite',
    sqlitePath: path.join(temp, 'database.sqlite3'),
    uploadDir,
    secret: 'isolated-upload-test',
  });
  const db = app.locals.db;
  await db.withConnection(() => seed(db, 4));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await db.shutdown();
    rmSync(temp, { recursive: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  let cookie = '';
  async function request(url, options = {}) {
    const res = await fetch(base + url, {
      redirect: 'manual',
      ...options,
      headers: { Cookie: cookie, ...options.headers },
    });
    for (const value of res.headers.getSetCookie()) cookie = value.split(';')[0];
    const bytes = Buffer.from(await res.arrayBuffer());
    return { status: res.status, headers: res.headers, bytes, text: bytes.toString() };
  }
  async function token() {
    const page = await request('/login');
    assert.equal(page.status, 200);
    return /name="csrf" value="([^"]+)"/.exec(page.text)[1];
  }
  async function login(username) {
    const res = await request('/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ username, password: 'DemoPaws!2026', csrf: await token() }),
    });
    assert.equal(res.status, 302);
  }
  async function multipart(url, values, file, csrf) {
    const form = new FormData();
    form.set('csrf', csrf ?? (await token()));
    for (const [key, value] of Object.entries(values)) form.set(key, value);
    if (file)
      form.set('photo', new Blob([file.bytes], { type: file.type }), file.name || 'photo.png');
    return request(url, { method: 'POST', body: form });
  }
  const rows = (sql, params = []) => db.withConnection(() => db.rows(sql, params));
  const files = () => (existsSync(uploadDir) ? readdirSync(uploadDir).sort() : []);
  const values = {
    name: 'Photo Pet',
    species: 'Cat',
    breed: 'Mixed',
    age: '2',
    gender: 'F',
    size: 'Small',
    description: 'A lovely companion.',
  };
  const png = await sharp({ create: { width: 50, height: 30, channels: 3, background: '#efa040' } })
    .png()
    .toBuffer();
  const image = { bytes: png, type: 'image/png', name: '../../unsafe-name.png' };
  let id, originalPhoto;

  await t.test('Only staff can upload, and multipart CSRF is enforced', async () => {
    await login('alex');
    assert.equal((await multipart('/staff/pets/new', values, image)).status, 403);
    assert.deepEqual(files(), []);
    await login('staff_jamie');
    assert.equal((await multipart('/staff/pets/new', values, image, 'invalid')).status, 400);
    assert.deepEqual(files(), []);
  });
  await t.test('Valid photo is decoded, saved, and served as WebP', async () => {
    const form = await request('/staff/pets/new');
    assert.match(form.text, /enctype="multipart\/form-data"/);
    assert.match(form.text, /type="file" name="photo"/);
    assert.doesNotMatch(form.text, /Photo URL/);
    assert.equal((await multipart('/staff/pets/new', values, image)).status, 302);
    const [pet] = await rows('SELECT pet_id,photo_link FROM pet WHERE name=?', [values.name]);
    id = pet.pet_id;
    originalPhoto = pet.photo_link;
    assert.match(originalPhoto, /^\/uploads\/pets\/[a-f0-9-]{36}\.webp$/);
    const served = await request(originalPhoto);
    assert.equal(served.status, 200);
    assert.match(served.headers.get('content-type'), /image\/webp/);
    assert.equal((await sharp(served.bytes).metadata()).format, 'webp');
    assert.match((await request(`/pets/${id}`)).text, new RegExp(originalPhoto));
    assert.equal(files().length, 1);
  });
  await t.test(
    'Editing without a file keeps the current photo; replacement removes the old upload',
    async () => {
      assert.equal(
        (
          await multipart(`/staff/pets/${id}/edit`, {
            ...values,
            name: 'Updated Photo Pet',
            photo_link: 'https://ignored.example/image.png',
          })
        ).status,
        302,
      );
      assert.equal(
        (await rows('SELECT photo_link FROM pet WHERE pet_id=?', [id]))[0].photo_link,
        originalPhoto,
      );
      assert.equal((await multipart(`/staff/pets/${id}/edit`, values, image)).status, 302);
      const [pet] = await rows('SELECT photo_link FROM pet WHERE pet_id=?', [id]);
      assert.notEqual(pet.photo_link, originalPhoto);
      assert.equal((await request(originalPhoto)).status, 404);
      originalPhoto = pet.photo_link;
      assert.equal(files().length, 1);
    },
  );
  await t.test('Invalid, corrupt, and oversized images leave no files or rows behind', async () => {
    const before = files();
    assert.equal(
      (await multipart('/staff/pets/new', values, { bytes: '<svg/>', type: 'image/svg+xml' }))
        .status,
      400,
    );
    assert.equal(
      (await multipart('/staff/pets/new', values, { bytes: 'not an image', type: 'image/png' }))
        .status,
      400,
    );
    assert.equal(
      (
        await multipart('/staff/pets/new', values, {
          bytes: Buffer.alloc(5 * 1024 * 1024 + 1),
          type: 'image/jpeg',
        })
      ).status,
      413,
    );
    assert.equal((await multipart('/staff/pets/new', { ...values, age: '99' }, image)).status, 400);
    assert.equal((await multipart('/staff/pets/4/edit', values, image)).status, 403);
    assert.deepEqual(files(), before);
    assert.equal((await rows('SELECT * FROM pet WHERE name=?', [values.name])).length, 1);
  });
  await t.test(
    'Database failure preserves the previous photo and removes the new file',
    async () => {
      await db.withConnection(() =>
        db.write(
          "CREATE TRIGGER photo_test_abort BEFORE UPDATE ON pet WHEN NEW.name='Fail photo' BEGIN SELECT RAISE(ABORT,'constraint failed (test)'); END",
        ),
      );
      const before = files();
      assert.equal(
        (await multipart(`/staff/pets/${id}/edit`, { ...values, name: 'Fail photo' }, image))
          .status,
        409,
      );
      assert.deepEqual(files(), before);
      assert.equal(
        (await rows('SELECT photo_link FROM pet WHERE pet_id=?', [id]))[0].photo_link,
        originalPhoto,
      );
      assert.equal((await request(originalPhoto)).status, 200);
    },
  );
  await t.test('Deleting the pet removes its managed photo', async () => {
    const res = await request(`/staff/pets/${id}/delete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ csrf: await token() }),
    });
    assert.equal(res.status, 302);
    // File removal occurs immediately after committing the deletion.
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal((await request(originalPhoto)).status, 404);
    assert.deepEqual(files(), []);
  });
});
