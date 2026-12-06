const { getDatabase } = require('../db');
const { fail } = require('./validation');
async function getShelterId(req) {
  const db = getDatabase(req);
  let row;
  if (req.user.role === 'admin')
    row = await db.one('SELECT shelter_id FROM staff WHERE username=?', [req.user.username]);
  if (req.user.role === 'vet')
    row = await db.one('SELECT shelter_id FROM vet WHERE username=?', [req.user.username]);
  if (!row) fail(403, 'Your account has no assigned shelter.');
  return row.shelter_id;
}
async function findPet(req, id, scoped = false) {
  const db = getDatabase(req);
  const item = await db.one(
    'SELECT p.*,s.name AS shelter_name,s.address,s.contact_info FROM pet p JOIN shelter s ON s.shelter_id=p.shelter_id WHERE pet_id=?',
    [Number(id)],
  );
  if (!item) fail(404, 'Pet not found.');
  if (scoped && item.shelter_id !== (await getShelterId(req)))
    fail(403, 'This pet belongs to another shelter.');
  return item;
}
async function getDeveloper(req, full = false) {
  const db = getDatabase(req);
  const info = await db.one('SELECT * FROM developer WHERE username=?', [req.user.username]);
  if (!info || (full && info.access_level !== 'Full access'))
    fail(403, 'Full developer access is required for this action.');
  return info;
}
async function getApplications(req) {
  const db = getDatabase(req);
  const sql =
    'SELECT a.*,p.name,p.photo_link,p.species FROM adoption_application a JOIN pet p ON p.pet_id=a.pet_id WHERE ';
  return req.user.role === 'user'
    ? db.rows(sql + 'a.adopter_id=? ORDER BY a.application_id DESC', [req.user.username])
    : db.rows(sql + 'p.shelter_id=? ORDER BY a.application_id DESC', [await getShelterId(req)]);
}
module.exports = { getShelterId, findPet, getDeveloper, getApplications };
