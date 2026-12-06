const path = require('node:path');
const fs = require('node:fs');
const { randomBytes } = require('node:crypto');

// Environment values are separate from application logic, as in Lab 10/11.
function loadConfig(overrides = {}) {
  const root = __dirname;
  const config = {
    root,
    backend: process.env.DB_BACKEND || 'sqlite',
    sqlitePath: path.resolve(root, process.env.SQLITE_PATH || 'instance/preview.sqlite3'),
    host: process.env.DB_HOST || '127.0.0.1',
    dbPort: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || '',
    password: process.env.DB_PASSWORD || process.env.DB_PASS || '',
    name: process.env.DB_NAME || 'fureverhome',
    socket: process.env.DB_SOCKET || '',
    secret: process.env.SECRET_KEY || '',
    uploadDir: path.join(root, 'instance/uploads/pets'),
    ...overrides,
  };
  if (config.backend === 'mysql' && !config.secret) {
    throw new Error('Set SECRET_KEY in .env for MySQL');
  }
  if (!config.secret) {
    fs.mkdirSync(path.join(root, 'instance'), { recursive: true });
    const file = path.join(root, 'instance/node-session-secret');
    if (!fs.existsSync(file))
      fs.writeFileSync(file, randomBytes(32).toString('hex'), { mode: 0o600 });
    config.secret = fs.readFileSync(file, 'utf8').trim();
  }
  return config;
}
module.exports = { loadConfig };
