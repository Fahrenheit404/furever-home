const { getDatabase } = require('../db');
function page(res, endpoint, template, data = {}) {
  res.locals.request.endpoint = endpoint;
  res.render(template + '.html', data);
}
function flash(req, message, kind = 'success') {
  (req.session.messages ||= []).push([kind, message]);
}
async function audit(req, event) {
  const db = getDatabase(req);
  await db.write('INSERT INTO audit_log(actor,event) VALUES(?,?)', [
    req.user?.username || null,
    event,
  ]);
}
module.exports = { page, flash, audit };
