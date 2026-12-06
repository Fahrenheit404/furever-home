const { DatabaseSync } = require('node:sqlite');
const { AsyncLocalStorage } = require('node:async_hooks');
const { readFileSync, mkdirSync } = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');

// Each request gets its own connection and transaction. SQL values stay bound.
function database(config) {
  const storage = new AsyncLocalStorage();
  const backend = config.backend;
  if (!['sqlite', 'mysql'].includes(backend)) throw new Error('DB_BACKEND must be sqlite or mysql');
  let pool;
  const openSQLite = () => {
    const connection = new DatabaseSync(config.sqlitePath);
    connection.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;');
    return connection;
  };
  if (backend === 'sqlite') {
    mkdirSync(path.dirname(config.sqlitePath), { recursive: true });
    const connection = openSQLite();
    connection.exec(readFileSync(path.join(config.root, 'sql/preview.sql'), 'utf8'));
    connection.close();
  } else {
    pool = mysql.createPool({
      host: config.host,
      port: config.dbPort,
      user: config.user,
      password: config.password,
      database: config.name,
      socketPath: config.socket || undefined,
      charset: 'utf8mb4',
      dateStrings: true,
      connectionLimit: 8,
      multipleStatements: false,
    });
  }
  async function connection() {
    const state = storage.getStore();
    if (!state) throw new Error('Database access requires a request or withConnection()');
    if (!state.connection)
      state.connection = backend === 'sqlite' ? openSQLite() : await pool.getConnection();
    return state.connection;
  }
  async function close(state) {
    if (!state.connection) return;
    try {
      if (backend === 'sqlite') {
        if (state.transaction) state.connection.exec('ROLLBACK');
        state.connection.close();
      } else {
        if (state.transaction) await state.connection.rollback();
        state.connection.release();
      }
    } catch {
      /* A disconnected client must not leak an internal error. */
    }
  }
  async function rows(sql, params = []) {
    const c = await connection();
    if (backend === 'sqlite') return c.prepare(sql).all(...params);
    const [result] = await c.execute(sql, params);
    return result;
  }
  async function one(sql, params = []) {
    return (await rows(sql, params))[0] || null;
  }
  async function write(sql, params = []) {
    const c = await connection();
    const result =
      backend === 'sqlite' ? c.prepare(sql).run(...params) : (await c.execute(sql, params))[0];
    return {
      id: Number(result.lastInsertRowid ?? result.insertId ?? 0),
      changes: Number(result.changes ?? result.affectedRows ?? 0),
    };
  }
  async function begin() {
    const state = storage.getStore();
    if (state.transaction) throw new Error('Nested transaction');
    const c = await connection();
    if (backend === 'sqlite') c.exec('BEGIN IMMEDIATE');
    else await c.beginTransaction();
    state.transaction = true;
  }
  async function commit() {
    const state = storage.getStore();
    if (!state?.transaction) return;
    const c = await connection();
    if (backend === 'sqlite') c.exec('COMMIT');
    else await c.commit();
    state.transaction = false;
  }
  async function rollback() {
    const state = storage.getStore();
    if (!state?.transaction) return;
    const c = await connection();
    if (backend === 'sqlite') c.exec('ROLLBACK');
    else await c.rollback();
    state.transaction = false;
  }
  async function execute(sql, params = []) {
    const c = await connection();
    if (backend === 'mysql') return c.execute(sql, params);
    const stmt = c.prepare(sql);
    if (stmt.columns().length) return [stmt.all(...params), []];
    const result = stmt.run(...params);
    return [{ insertId: Number(result.lastInsertRowid), affectedRows: Number(result.changes) }, []];
  }
  return {
    backend,
    execute,
    rows,
    one,
    write,
    begin,
    commit,
    rollback,
    middleware(req, res, next) {
      const state = {};
      storage.run(state, () => {
        let closed = false;
        const finish = () => {
          if (!closed) {
            closed = true;
            void close(state);
          }
        };
        res.once('finish', finish);
        res.once('close', finish);
        next();
      });
    },
    async withConnection(fn) {
      const state = {};
      return storage.run(state, async () => {
        try {
          return await fn();
        } finally {
          await close(state);
        }
      });
    },
    async shutdown() {
      if (pool) await pool.end();
    },
  };
}

module.exports = { database };

// Controllers obtain this app's shared pool/adapter, preserving isolated tests.
module.exports.getDatabase = (req) => req.app.locals.db;
