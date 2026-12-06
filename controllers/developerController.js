// Request handling and SQL, following the Lab 11 controller pattern.
const { getDatabase } = require('../db');
const { field, choice, number, validDate, credentials, fail } = require('../utils/validation');
const { page, flash, audit } = require('../utils/controllerHelpers');
const { getDeveloper } = require('../utils/access');
const bcrypt = require('bcryptjs');
const roleNames = ['user', 'admin', 'vet', 'developer'];

// GET /system
exports.overview = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    const info = await getDeveloper(req);
    await db.one('SELECT 1 AS healthy');
    page(res, 'system', 'system', {
      info,
      counts: {
        users: (await db.one('SELECT COUNT(*) AS n FROM users')).n,
        pets: (await db.one('SELECT COUNT(*) AS n FROM pet')).n,
        events: (await db.one('SELECT COUNT(*) AS n FROM audit_log')).n,
      },
    });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// GET /logs
exports.logs = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    await getDeveloper(req);
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : '',
      day = typeof req.query.date === 'string' ? req.query.date : '';
    const where = ['event LIKE ?'],
      params = ['%' + q + '%'];
    if (day) {
      validDate({ date: day }, 'date', false, true);
      where.push('DATE(created_at)=?');
      params.push(day);
    }
    const events = await db.rows(
      'SELECT * FROM audit_log WHERE ' + where.join(' AND ') + ' ORDER BY log_id DESC LIMIT 500',
      params,
    );
    if (req.query.export === 'csv') {
      const cell = (value) => {
        let text = String(value ?? '');
        if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
        return '"' + text.replaceAll('"', '""') + '"';
      };
      const lines = [
        ['ID', 'Time', 'Actor', 'Event'],
        ...events.map((e) => [e.log_id, e.created_at, e.actor, e.event]),
      ];
      return res
        .type('text/csv')
        .attachment('fureverhome-events.csv')
        .send(lines.map((row) => row.map(cell).join(',')).join('\r\n'));
    }
    page(res, 'logs', 'logs', { q, day, events });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// GET /configuration
exports.showConfiguration = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    return page(res, 'configuration', 'configuration', {
      info: await getDeveloper(req),
      config: Object.fromEntries(
        (await db.rows('SELECT * FROM system_config')).map((r) => [r.config_key, r.config_value]),
      ),
    });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /configuration
exports.updateConfiguration = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    await getDeveloper(req, true);
    const notice = field(req.body, 'site_notice'),
      accepting = choice(req.body, 'accepting_applications', ['true', 'false']);
    await db.begin();

    await db.write("UPDATE system_config SET config_value=? WHERE config_key='site_notice'", [
      notice,
    ]);
    await db.write(
      "UPDATE system_config SET config_value=? WHERE config_key='accepting_applications'",
      [accepting],
    );

    await audit(req, 'Updated application configuration');
    await db.commit();
    flash(req, 'Configuration saved.');
    res.redirect('/configuration');
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// GET /accounts
exports.accounts = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    return page(res, 'accounts', 'accounts', {
      info: await getDeveloper(req),
      users: await db.rows('SELECT username,email,role,created_at FROM users ORDER BY username'),
      shelters: await db.rows('SELECT shelter_id,name FROM shelter'),
    });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /accounts
exports.createAccount = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    await getDeveloper(req, true);
    const { username, email, password } = credentials(req.body),
      role = choice(req.body, 'role', roleNames);
    const hash = await bcrypt.hash(password, 12);
    await db.begin();

    await db.write('INSERT INTO users(username,password,email,role) VALUES(?,?,?,?)', [
      username,
      hash,
      email,
      role,
    ]);
    if (role === 'user') await db.write('INSERT INTO adopter(username) VALUES(?)', [username]);
    if (role === 'admin')
      await db.write('INSERT INTO staff(username,shelter_id,position) VALUES(?,?,?)', [
        username,
        number(req.body, 'shelter_id', 1, 65535),
        'Shelter staff',
      ]);
    if (role === 'vet')
      await db.write('INSERT INTO vet(username,shelter_id,position) VALUES(?,?,?)', [
        username,
        number(req.body, 'shelter_id', 1, 65535),
        'Veterinarian',
      ]);
    if (role === 'developer')
      await db.write('INSERT INTO developer(username,access_level) VALUES(?,?)', [
        username,
        choice(req.body, 'access_level', ['Read only', 'Full access']),
      ]);

    await audit(req, `Created ${role} account`);
    await db.commit();
    flash(req, 'Account created.');
    res.redirect('/accounts');
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /accounts/:username/delete
exports.deleteAccount = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    await getDeveloper(req, true);
    if (req.params.username === req.user.username)
      fail(400, 'You cannot delete your own developer account.');
    await db.begin();
    await db.write('DELETE FROM users WHERE username=?', [req.params.username]);
    await audit(req, 'Deleted an unlinked account');
    await db.commit();
    flash(req, 'Account deleted.');
    res.redirect('/accounts');
  } catch (error) {
    await db.rollback();
    next(error);
  }
};
