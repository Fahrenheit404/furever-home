// Request handling and SQL, following the Lab 11 controller pattern.
const { getDatabase } = require('../db');
const { field, number, fail } = require('../utils/validation');
const { page, flash, audit } = require('../utils/controllerHelpers');
const { getShelterId, getApplications } = require('../utils/access');

// GET /applications
exports.list = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    return page(res, 'applications', 'applications', { applications: await getApplications(req) });
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /applications
exports.create = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    const config = await db.one(
      "SELECT config_value FROM system_config WHERE config_key='accepting_applications'",
    );
    if (config?.config_value !== 'true') fail(400, 'Applications are temporarily paused.');
    const petId = number(req.body, 'pet_id', 1, 16777215),
      notes = field(req.body, 'notes', 1000);
    await db.begin();

    const p = await db.one(
      'SELECT status FROM pet WHERE pet_id=?' + (db.backend === 'mysql' ? ' FOR UPDATE' : ''),
      [petId],
    );
    if (!p || p.status !== 'Available') fail(409, 'This pet is no longer available.');
    await db.write('INSERT INTO adoption_application(adopter_id,pet_id,notes) VALUES(?,?,?)', [
      req.user.username,
      petId,
      notes,
    ]);

    await audit(req, 'Submitted adoption application');
    await db.commit();
    flash(req, 'Application submitted. Follow its progress here.');
    res.redirect('/applications');
  } catch (error) {
    await db.rollback();
    next(error);
  }
};

// POST /applications/:id/:action
exports.update = async (req, res, next) => {
  const db = getDatabase(req);
  try {
    const id = Number(req.params.id),
      action = req.params.action;
    await db.begin();

    if (req.user.role === 'user') {
      const item = await db.one(
        'SELECT * FROM adoption_application WHERE application_id=? AND adopter_id=?',
        [id, req.user.username],
      );
      if (!item) fail(404, 'Application not found.');
      if (item.status !== 'Pending' || !['edit', 'delete'].includes(action))
        fail(403, 'Only your own pending application can be edited or withdrawn.');
      const result =
        action === 'edit'
          ? await db.write(
              "UPDATE adoption_application SET notes=? WHERE application_id=? AND adopter_id=? AND status='Pending'",
              [field(req.body, 'notes', 1000), id, req.user.username],
            )
          : await db.write(
              "DELETE FROM adoption_application WHERE application_id=? AND adopter_id=? AND status='Pending'",
              [id, req.user.username],
            );
      if (!result.changes) fail(409, 'This application changed. Reload and try again.');
      await audit(req, `${action} application #${id}`);
    } else {
      const status = { approve: 'Approved', reject: 'Rejected', complete: 'Adopted' }[action];
      if (!status) fail(404, 'Unknown review action.');
      if (db.backend === 'mysql') {
        await db.execute('CALL review_application(?,?,?)', [id, req.user.username, status]);
      } else {
        const item = await db.one(
          'SELECT a.*,p.shelter_id,p.status AS pet_status FROM adoption_application a JOIN pet p ON p.pet_id=a.pet_id WHERE application_id=?',
          [id],
        );
        if (!item) fail(404, 'Application not found.');
        if (item.shelter_id !== (await getShelterId(req)))
          fail(403, 'This application belongs to another shelter.');
        if (!(
          (item.status === 'Pending' && ['Approved', 'Rejected'].includes(status)) ||
          (item.status === 'Approved' && status === 'Adopted')
        ))
          fail(409, 'This application has already been reviewed.');
        if (status === 'Approved' && item.pet_status !== 'Available')
          fail(409, 'This pet has already been reserved.');
        await db.write(
          'UPDATE adoption_application SET status=?,staff_id=? WHERE application_id=?',
          [status, req.user.username, id],
        );
        if (['Approved', 'Adopted'].includes(status))
          await db.write('UPDATE pet SET status=? WHERE pet_id=?', [
            status === 'Approved' ? 'Pending' : 'Adopted',
            item.pet_id,
          ]);
        if (status === 'Approved')
          await db.write(
            "UPDATE adoption_application SET status='Rejected',staff_id=? WHERE pet_id=? AND application_id<>? AND status='Pending'",
            [req.user.username, item.pet_id, id],
          );
      }
    }

    await db.commit();
    flash(req, 'Application updated.');
    res.redirect('/applications');
  } catch (error) {
    await db.rollback();
    next(error);
  }
};
