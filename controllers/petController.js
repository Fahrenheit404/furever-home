// Request handling and SQL, following the Lab 11 controller pattern.
const { getDatabase } = require('../db');
const { field, choice, number } = require('../utils/validation');
const { page, flash, audit } = require('../utils/controllerHelpers');
const { getShelterId, findPet } = require('../utils/access');

// GET /pets
exports.list = async (req, res, next) => {
  const db = getDatabase(req);
  
  try {
    const filters = Object.fromEntries(
      ['q', 'species', 'location', 'age', 'size'].map((k) => [
        k,
        typeof req.query[k] === 'string' ? req.query[k].trim().slice(0, 100) : '',
      ]),
    );
    const where = ["p.status='Available'"],
      params = [];
    if (filters.q) {
      where.push('(p.name LIKE ? OR p.breed LIKE ?)');
      params.push('%' + filters.q + '%', '%' + filters.q + '%');
    }
    if (filters.species) {
      where.push('p.species=?');
      params.push(filters.species);
    }
    if (filters.size) {
      where.push('p.size=?');
      params.push(filters.size);
    }
    if (filters.location) {
      where.push('s.address LIKE ?');
      params.push('%' + filters.location + '%');
    }
    if (filters.age === 'young') where.push('p.age<2');
    if (filters.age === 'adult') where.push('p.age BETWEEN 2 AND 7');
    if (filters.age === 'senior') where.push('p.age>7');
    const [pets] = await db.execute(
      'SELECT p.*,s.name AS shelter_name,s.address FROM pet p JOIN shelter s ON s.shelter_id=p.shelter_id WHERE ' +
        where.join(' AND ') +
        ' ORDER BY p.pet_id',
      params,
    );
    page(res, 'pets', 'pets', { pets, filters });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// GET /pets/:petId
exports.detail = async (req, res, next) => {
  const db = getDatabase(req);
  
  try {
    return page(res, 'pet_detail', 'pet_detail', {
      pet: await findPet(req, req.params.petId),
      records: await db.rows(
        'SELECT * FROM medical_record WHERE pet_id=? ORDER BY record_date DESC,record_id DESC',
        [Number(req.params.petId)],
      ),
      vaccines: await db.rows(
        'SELECT v.* FROM vaccination v JOIN medical_record m ON m.record_id=v.record_id WHERE m.pet_id=? ORDER BY date_given DESC',
        [Number(req.params.petId)],
      ),
    });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// GET /staff/pets
exports.manage = async (req, res, next) => {
  const db = getDatabase(req);
  
  try {
    return page(res, 'manage_pets', 'manage_pets', {
      pets: await db.rows('SELECT * FROM pet WHERE shelter_id=? ORDER BY pet_id DESC', [
        await getShelterId(req),
      ]),
    });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// GET /staff/pets/new
exports.showForm = async (req, res, next) => {
  const db = getDatabase(req);
  
  try {
    return page(res, 'edit_pet', 'pet_form', {
      pet: req.params.id ? await findPet(req, req.params.id, true) : {},
    });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /staff/pets/new
exports.save = async (req, res, next) => {
  const db = getDatabase(req);
  const uploads = req.app.locals.uploads;
  try {
    const id = req.params.id ? Number(req.params.id) : null;
    const existing = id ? await findPet(req, id, true) : null;
    const values = [
      field(req.body, 'name', 50),
      choice(req.body, 'species', ['Dog', 'Cat', 'Rabbit', 'Other']),
      field(req.body, 'breed', 50, true),
      number(req.body, 'age', 0, 30),
      choice(req.body, 'gender', ['M', 'F']),
      choice(req.body, 'size', ['Small', 'Medium', 'Large']),
      field(req.body, 'description', 500, true),
    ];
    const shelterId = await getShelterId(req);
    const newPhoto = await uploads.store(req.file);
    const photo = newPhoto || existing?.photo_link || null;
    try {
      await db.begin();

      if (id)
        await db.write(
          'UPDATE pet SET name=?,species=?,breed=?,age=?,gender=?,size=?,description=?,photo_link=? WHERE pet_id=? AND shelter_id=?',
          [...values, photo, id, shelterId],
        );
      else
        await db.write(
          'INSERT INTO pet(name,species,breed,age,gender,size,description,photo_link,shelter_id) VALUES(?,?,?,?,?,?,?,?,?)',
          [...values, photo, shelterId],
        );

      await audit(req, 'Saved pet listing');
      await db.commit();
      flash(req, 'Pet listing saved.');
      res.redirect('/staff/pets');
    } catch (error) {
      await uploads.remove(newPhoto);
      throw error;
    }
    if (newPhoto) await uploads.remove(existing?.photo_link);
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /staff/pets/:id/delete
exports.remove = async (req, res, next) => {
  const db = getDatabase(req);
  const uploads = req.app.locals.uploads;
  try {
    const existing = await findPet(req, req.params.id, true);
    const shelterId = await getShelterId(req);
    await db.begin();
    await db.write('DELETE FROM pet WHERE pet_id=? AND shelter_id=?', [
      Number(req.params.id),
      shelterId,
    ]);
    await audit(req, 'Deleted pet listing');
    await db.commit();
    flash(req, 'Pet listing deleted.');
    res.redirect('/staff/pets');
    await uploads.remove(existing.photo_link);
  } catch (error) {
    await db.rollback();
    next(error);
  }
};
