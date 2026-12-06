// Request handling and SQL, following the Lab 11 controller pattern.
const { getDatabase } = require('../db');
const { field, validDate, fail } = require('../utils/validation');
const { page, flash, audit } = require('../utils/controllerHelpers');
const { getShelterId, findPet } = require('../utils/access');
async function getMedicalContext(req) {
  const db = getDatabase(req);
  let record = {},
    petId = req.params.petId;
  if (req.params.id) {
    record = await db.one(
      'SELECT m.*,v.vaccine_name,v.next_due_date FROM medical_record m LEFT JOIN vaccination v ON v.record_id=m.record_id WHERE m.record_id=?',
      [Number(req.params.id)],
    );
    if (!record) fail(404, 'Medical record not found.');
    if (record.vet_id !== req.user.username) fail(403, 'Only the author can modify this record.');
    petId = record.pet_id;
  }
  return { record, pet: await findPet(req, petId, true) };
}

// GET /patients
exports.patients = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    const q = typeof req.query.q === 'string' ? req.query.q.slice(0, 100) : '';
    page(res, 'patients', 'patients', {
      q,
      pets: await db.rows('SELECT * FROM pet WHERE shelter_id=? AND name LIKE ? ORDER BY name', [
        await getShelterId(req),
        '%' + q + '%',
      ]),
    });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// GET /medical
exports.list = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    return page(res, 'medical', 'medical', {
      records: await db.rows(
        'SELECT m.*,p.name,v.vaccine_name,v.next_due_date FROM medical_record m JOIN pet p ON p.pet_id=m.pet_id LEFT JOIN vaccination v ON v.record_id=m.record_id WHERE p.shelter_id=? ORDER BY m.record_date DESC,m.record_id DESC',
        [await getShelterId(req)],
      ),
    });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// GET /medical/new/:petId
exports.showForm = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    return page(res, 'edit_medical', 'medical_form', await getMedicalContext(req));
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /medical/new/:petId
exports.save = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    const context = await getMedicalContext(req);
    const day = validDate(req.body, 'record_date'),
      diagnosis = field(req.body, 'diagnosis'),
      treatment = field(req.body, 'treatment', 255, true);
    const vaccine = field(req.body, 'vaccine_name', 50, true),
      due = validDate(req.body, 'next_due_date', true, true);
    if (due && (!vaccine || due < day))
      fail(400, 'Enter a vaccine name and a due date on or after the visit.');
    await db.begin();

    let id = context.record.record_id;
    if (id) {
      await db.write(
        'UPDATE medical_record SET record_date=?,diagnosis=?,treatment=? WHERE record_id=? AND vet_id=?',
        [day, diagnosis, treatment, id, req.user.username],
      );
      await db.write('DELETE FROM vaccination WHERE record_id=?', [id]);
    } else
      id = (
        await db.write(
          'INSERT INTO medical_record(record_date,diagnosis,treatment,pet_id,vet_id) VALUES(?,?,?,?,?)',
          [day, diagnosis, treatment, context.pet.pet_id, req.user.username],
        )
      ).id;
    if (vaccine)
      await db.write(
        'INSERT INTO vaccination(record_id,vaccine_name,date_given,next_due_date) VALUES(?,?,?,?)',
        [id, vaccine, day, due],
      );

    await audit(req, 'Saved medical record');
    await db.commit();
    flash(req, 'Medical record saved.');
    res.redirect('/medical');
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /medical/:id/delete
exports.remove = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    await getMedicalContext(req);
    await db.begin();
    await db.write('DELETE FROM medical_record WHERE record_id=? AND vet_id=?', [
      Number(req.params.id),
      req.user.username,
    ]);
    await audit(req, 'Deleted medical record');
    await db.commit();
    flash(req, 'Medical record deleted.');
    res.redirect('/medical');
  } catch (error) {
    await db.rollback();
    next(error);
  }
};
