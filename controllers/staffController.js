// Request handling and SQL, following the Lab 11 controller pattern.
const { getDatabase } = require('../db');

const { page } = require('../utils/controllerHelpers');
const { getShelterId, getApplications } = require('../utils/access');

// GET /staff
exports.dashboard = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    const shelterId = await getShelterId(req);
    page(res, 'dashboard', 'dashboard', {
      shelter: await db.one('SELECT * FROM shelter WHERE shelter_id=?', [shelterId]),
      applications: (await getApplications(req)).slice(0, 5),
      counts: {
        pets: (await db.one('SELECT COUNT(*) AS n FROM pet WHERE shelter_id=?', [shelterId])).n,
        pending: (
          await db.one(
            "SELECT COUNT(*) AS n FROM adoption_application a JOIN pet p ON p.pet_id=a.pet_id WHERE p.shelter_id=? AND a.status='Pending'",
            [shelterId],
          )
        ).n,
        adopted: (
          await db.one("SELECT COUNT(*) AS n FROM pet WHERE shelter_id=? AND status='Adopted'", [
            shelterId,
          ])
        ).n,
        records: (
          await db.one(
            'SELECT COUNT(*) AS n FROM medical_record m JOIN pet p ON p.pet_id=m.pet_id WHERE p.shelter_id=?',
            [shelterId],
          )
        ).n,
      },
    });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// GET /team
exports.team = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    const shelterId = await getShelterId(req);
    page(res, 'team', 'team', {
      people: await db.rows(
        "SELECT u.username,u.email,s.position,'Shelter staff' AS job FROM staff s JOIN users u ON u.username=s.username WHERE s.shelter_id=? UNION ALL SELECT u.username,u.email,v.position,'Veterinarian' AS job FROM vet v JOIN users u ON u.username=v.username WHERE v.shelter_id=?",
        [shelterId, shelterId],
      ),
    });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};
