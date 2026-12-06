const bcrypt = require('bcryptjs');
const { createApp } = require('../server.js');

async function seed(db, cost = 12) {
  if (
    (await db.one('SELECT COUNT(*) AS n FROM users')).n ||
    (await db.one('SELECT COUNT(*) AS n FROM shelter')).n
  )
    throw new Error(
      'Demo seeding requires empty users and shelter tables. Existing data was preserved.',
    );
  // Hash before acquiring write locks; each account receives its own bcrypt salt.
  const accounts = [
    ['alex', 'user'],
    ['sam', 'user'],
    ['staff_jamie', 'admin'],
    ['dr_nida', 'vet'],
    ['dev_kai', 'developer'],
    ['dev_readonly', 'developer'],
  ];
  const hashes = await Promise.all(accounts.map(() => bcrypt.hash('DemoPaws!2026', cost)));
  await db.begin();
  try {
    const sid = (
      await db.write('INSERT INTO shelter(name,address,contact_info) VALUES(?,?,?)', [
        'Happy Tails Shelter',
        'Bangkok, Thailand',
        'hello@happytails.example',
      ])
    ).id;
    const other = (
      await db.write('INSERT INTO shelter(name,address,contact_info) VALUES(?,?,?)', [
        'Little Paws Rescue',
        'Nonthaburi, Thailand',
        'care@littlepaws.example',
      ])
    ).id;
    for (const [index, [username, role]] of accounts.entries()) {
      await db.write('INSERT INTO users(username,password,email,role) VALUES(?,?,?,?)', [
        username,
        hashes[index],
        username + '@example.com',
        role,
      ]);
      if (role === 'user')
        await db.write('INSERT INTO adopter(username,occupation,housing_type) VALUES(?,?,?)', [
          username,
          'Student',
          'House with a garden',
        ]);
      if (role === 'admin')
        await db.write('INSERT INTO staff(username,shelter_id,position) VALUES(?,?,?)', [
          username,
          sid,
          'Adoption coordinator',
        ]);
      if (role === 'vet')
        await db.write('INSERT INTO vet(username,shelter_id,position) VALUES(?,?,?)', [
          username,
          sid,
          'Veterinarian',
        ]);
      if (role === 'developer')
        await db.write('INSERT INTO developer(username,access_level) VALUES(?,?)', [
          username,
          username === 'dev_readonly' ? 'Read only' : 'Full access',
        ]);
    }
    const photos = [
      'photo-1552053831-71594a27632d',
      'photo-1573865526739-10659fec78a5',
      'photo-1585110396000-c9ffd4e4b308',
    ];
    const pets = [
      [
        'Milo',
        'Dog',
        'Golden retriever',
        2,
        'M',
        'Large',
        'A sunny little soul who loves long walks and tennis balls.',
        sid,
        photos[0],
      ],
      [
        'Luna',
        'Cat',
        'Domestic shorthair',
        1,
        'F',
        'Small',
        'Curious and gentle. Luna would love a quiet home.',
        sid,
        photos[1],
      ],
      [
        'Clover',
        'Rabbit',
        'Mixed breed',
        1,
        'F',
        'Small',
        'A gentle companion who enjoys space to explore.',
        sid,
        photos[2],
      ],
      [
        'Charlie',
        'Dog',
        'Mixed breed',
        4,
        'M',
        'Medium',
        'An easygoing walking partner, ready for a family.',
        other,
        photos[0],
      ],
    ];
    const ids = [];
    for (const [name, species, breed, age, gender, size, description, shelter, photo] of pets)
      ids.push(
        (
          await db.write(
            'INSERT INTO pet(name,species,breed,age,gender,size,description,shelter_id,photo_link) VALUES(?,?,?,?,?,?,?,?,?)',
            [
              name,
              species,
              breed,
              age,
              gender,
              size,
              description,
              shelter,
              `https://images.unsplash.com/${photo}?auto=format&fit=crop&w=900&q=85`,
            ],
          )
        ).id,
      );
    const record = (
      await db.write(
        'INSERT INTO medical_record(pet_id,record_date,diagnosis,treatment,vet_id) VALUES(?,?,?,?,?)',
        [
          ids[0],
          '2026-09-13',
          'Routine wellness check. Healthy and active.',
          'Regular exercise and balanced meals.',
          'dr_nida',
        ],
      )
    ).id;
    await db.write(
      'INSERT INTO vaccination(record_id,vaccine_name,date_given,next_due_date) VALUES(?,?,?,?)',
      [record, 'Rabies', '2026-09-13', '2027-09-13'],
    );
    await db.write('INSERT INTO adoption_application(adopter_id,pet_id,notes) VALUES(?,?,?)', [
      'sam',
      ids[0],
      'I have a fenced garden and experience with dogs.',
    ]);
    await db.write('INSERT INTO audit_log(actor,event) VALUES(?,?)', [
      'dev_kai',
      'Initialized fictional JavaScript demo data',
    ]);
    await db.commit();
  } catch (error) {
    await db.rollback();
    throw error;
  }
}

if (require.main === module) {
  (async () => {
    const app = createApp();
    try {
      await app.locals.db.withConnection(() => seed(app.locals.db));
      console.log('Demo data ready. See README-JAVASCRIPT.md for demo accounts.');
    } catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    } finally {
      await app.locals.db.shutdown();
    }
  })().catch((error) => {
    console.error('Demo setup failed.');
    process.exitCode = 1;
  });
}

module.exports = { seed };
