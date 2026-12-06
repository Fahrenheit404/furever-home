// Request handling and SQL, following the Lab 11 controller pattern.
const { getDatabase } = require('../db');
const { field, validDate, credentials } = require('../utils/validation');
const { page, flash, audit } = require('../utils/controllerHelpers');

const bcrypt = require('bcryptjs');
const { randomBytes } = require('node:crypto');
const dummyHash = bcrypt.hashSync(randomBytes(24).toString('hex'), 12);

// GET /
exports.home = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    return res.redirect('/pets');
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// GET /login
exports.showLogin = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    return page(res, 'login', 'auth', { register: false });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /login
exports.login = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    const username = field(req.body, 'username', 20);
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const user = await db.one('SELECT username,password,role FROM users WHERE username=?', [
      username,
    ]);
    const matches =
      Buffer.byteLength(password) <= 72 &&
      (await bcrypt.compare(password, user?.password || dummyHash));
    if (!user || !matches) {
      flash(req, 'Invalid username or password.', 'error');
      res.status(401);
      return page(res, 'login', 'auth', { register: false });
    }
    await new Promise((resolve, reject) =>
      req.session.regenerate((error) => (error ? reject(error) : resolve())),
    );
    req.session.username = user.username;
    req.session.csrf = randomBytes(32).toString('hex');
    res.locals.session = req.session;
    req.user = user;
    if (user.role === 'developer')
      await db.write('UPDATE developer SET last_login=CURRENT_TIMESTAMP WHERE username=?', [
        username,
      ]);
    await audit(req, 'Login successful');
    res.redirect({ admin: '/staff', vet: '/patients', developer: '/system' }[user.role] || '/pets');
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// GET /register
exports.showRegister = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    return page(res, 'register', 'auth', { register: true });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /register
exports.register = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    const { username, email, password } = credentials(req.body);
    const hash = await bcrypt.hash(password, 12);
    await db.begin();

    await db.write("INSERT INTO users(username,password,email,role) VALUES(?,?,?,'user')", [
      username,
      hash,
      email,
    ]);
    await db.write('INSERT INTO adopter(username) VALUES(?)', [username]);

    await db.commit();
    flash(req, 'Your account is ready. Please log in.');
    res.redirect('/login');
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /logout
exports.logout = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    await new Promise((resolve, reject) =>
      req.session.destroy((error) => (error ? reject(error) : resolve())),
    );
    res.clearCookie('fureverhome.node.sid');
    res.redirect('/login');
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// GET /profile
exports.showProfile = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    return page(res, 'profile', 'profile', {
      adopter: (await db.one('SELECT * FROM adopter WHERE username=?', [req.user.username])) || {},
    });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /profile
exports.updateProfile = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    const data = [
      field(req.body, 'phone', 15, true),
      validDate(req.body, 'dob', true),
      field(req.body, 'address', 255, true),
      req.user.username,
    ];
    await db.begin();

    await db.write('UPDATE users SET phone=?,dob=?,address=? WHERE username=?', data);
    if (req.user.role === 'user')
      await db.write('UPDATE adopter SET occupation=?,housing_type=? WHERE username=?', [
        field(req.body, 'occupation', 100, true),
        field(req.body, 'housing_type', 100, true),
        req.user.username,
      ]);

    await audit(req, 'Updated personal profile');
    await db.commit();
    flash(req, 'Profile updated.');
    res.redirect('/profile');
  } catch (error) {
    await db.rollback();
    next(error);
  }
};
