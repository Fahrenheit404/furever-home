// Request handling and SQL, following the Lab 11 controller pattern.
const { getDatabase } = require('../db');
const { field, number, fail } = require('../utils/validation');
const { page, flash, audit } = require('../utils/controllerHelpers');
const { getShelterId } = require('../utils/access');

// GET /shelters
exports.list = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    return page(res, 'shelters', 'shelters', {
      shelters: await db.rows(
        'SELECT s.*,(SELECT AVG(rating) FROM review r WHERE r.shelter_id=s.shelter_id) AS avg_rating FROM shelter s ORDER BY s.shelter_id',
      ),
      reviews: await db.rows(
        'SELECT r.*,s.name FROM review r JOIN shelter s ON s.shelter_id=r.shelter_id ORDER BY review_id DESC',
      ),
      own_shelter: req.user?.role === 'admin' ? await getShelterId(req) : null,
    });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /shelters
exports.update = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    const data = [
      field(req.body, 'name', 100),
      field(req.body, 'address'),
      field(req.body, 'contact_info', 100),
      await getShelterId(req),
    ];
    await db.begin();
    await db.write('UPDATE shelter SET name=?,address=?,contact_info=? WHERE shelter_id=?', data);
    await audit(req, 'Updated shelter information');
    await db.commit();
    flash(req, 'Shelter updated.');
    res.redirect('/shelters');
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /reviews/:sid/:action
exports.review = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    const shelterId = Number(req.params.sid),
      action = req.params.action;
    await db.begin();

    const existing = await db.one('SELECT * FROM review WHERE adopter_id=? AND shelter_id=?', [
      req.user.username,
      shelterId,
    ]);
    if (action === 'delete') {
      if (!existing) fail(404, 'Review not found.');
      await db.write('DELETE FROM review WHERE review_id=?', [existing.review_id]);
    } else if (action === 'save') {
      const adopted = await db.one(
        "SELECT a.application_id FROM adoption_application a JOIN pet p ON p.pet_id=a.pet_id WHERE a.adopter_id=? AND p.shelter_id=? AND a.status='Adopted'",
        [req.user.username, shelterId],
      );
      if (!adopted)
        fail(403, 'Reviews are available after completing an adoption at this shelter.');
      const values = [number(req.body, 'rating', 1, 5), field(req.body, 'comment', 1000)];
      if (existing)
        await db.write('UPDATE review SET rating=?,comment=? WHERE review_id=?', [
          ...values,
          existing.review_id,
        ]);
      else
        await db.write('INSERT INTO review(rating,comment,adopter_id,shelter_id) VALUES(?,?,?,?)', [
          ...values,
          req.user.username,
          shelterId,
        ]);
    } else fail(404, 'Unknown review action.');

    await audit(req, 'Updated shelter review');
    await db.commit();
    flash(req, 'Review saved.');
    res.redirect('/shelters');
  } catch (error) {
    await db.rollback();
    next(error);
  }
};
