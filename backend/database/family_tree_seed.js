const { getDatabase } = require('../src/config/database');

function seedFamilyTree(db) {
  if (!db) db = getDatabase();

  const patientId = 1;

  // 1. Ensure Parents (Arthur Vance & Clara Vance) are in people table
  let arthur = db.prepare("SELECT * FROM people WHERE patient_id = ? AND name = 'Arthur Vance'").get(patientId);
  if (!arthur) {
    const res = db.prepare(`
      INSERT INTO people (patient_id, name, relationship, description, notes, verification_status, generation, is_family, birth_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      patientId,
      'Arthur Vance',
      'Father (Deceased)',
      'Eleanor and Oliver\'s father. Master carpenter and avid gardener.',
      'Born in Salem, Oregon. Built the dining table still kept in the family.',
      'caregiver_verified',
      -1,
      1,
      '1924-04-14'
    );
    arthur = { id: res.lastInsertRowid, name: 'Arthur Vance' };
  }

  let clara = db.prepare("SELECT * FROM people WHERE patient_id = ? AND name = 'Clara Vance'").get(patientId);
  if (!clara) {
    const res = db.prepare(`
      INSERT INTO people (patient_id, name, relationship, description, notes, verification_status, generation, is_family, birth_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      patientId,
      'Clara Vance',
      'Mother (Deceased)',
      'Eleanor and Oliver\'s mother. High school literature teacher and botanist.',
      'Loved classical piano and lavender gardens. Passed recipes down to Sarah.',
      'caregiver_verified',
      -1,
      1,
      '1927-09-22'
    );
    clara = { id: res.lastInsertRowid, name: 'Clara Vance' };
  }

  // 2. Fetch existing family members
  let marcus = db.prepare("SELECT * FROM people WHERE patient_id = ? AND name = 'Marcus Vance'").get(patientId);
  let oliver = db.prepare("SELECT * FROM people WHERE patient_id = ? AND name = 'Oliver Vance'").get(patientId);
  let sarah = db.prepare("SELECT * FROM people WHERE patient_id = ? AND name = 'Sarah Jenkins'").get(patientId);
  let leo = db.prepare("SELECT * FROM people WHERE patient_id = ? AND name = 'Leo Jenkins'").get(patientId);
  let rahul = db.prepare("SELECT * FROM people WHERE patient_id = ? AND name = 'Rahul'").get(patientId);

  // Update generations & family flags on existing family members
  if (marcus) {
    db.prepare("UPDATE people SET generation = 0, is_family = 1 WHERE id = ?").run(marcus.id);
  }
  if (oliver) {
    db.prepare("UPDATE people SET generation = 0, is_family = 1 WHERE id = ?").run(oliver.id);
  }
  if (sarah) {
    db.prepare("UPDATE people SET generation = 1, is_family = 1, birth_date = '1982-08-19' WHERE id = ?").run(sarah.id);
  }
  if (leo) {
    db.prepare("UPDATE people SET generation = 2, is_family = 1, birth_date = '2017-05-14' WHERE id = ?").run(leo.id);
  }
  if (rahul) {
    db.prepare("UPDATE people SET generation = 2, is_family = 1, birth_date = '2002-11-03' WHERE id = ?").run(rahul.id);
  }

  // Re-fetch with updated records
  marcus = db.prepare("SELECT * FROM people WHERE patient_id = ? AND name = 'Marcus Vance'").get(patientId);
  oliver = db.prepare("SELECT * FROM people WHERE patient_id = ? AND name = 'Oliver Vance'").get(patientId);
  sarah = db.prepare("SELECT * FROM people WHERE patient_id = ? AND name = 'Sarah Jenkins'").get(patientId);
  leo = db.prepare("SELECT * FROM people WHERE patient_id = ? AND name = 'Leo Jenkins'").get(patientId);
  rahul = db.prepare("SELECT * FROM people WHERE patient_id = ? AND name = 'Rahul'").get(patientId);

  // 3. Populate relationships in family_relationships table
  const insertRel = db.prepare(`
    INSERT INTO family_relationships (patient_id, person_id_a, person_id_b, relationship_type, relation_label, generation_offset, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const existingRels = db.prepare('SELECT COUNT(*) as count FROM family_relationships WHERE patient_id = ?').get(patientId);
  if (existingRels.count === 0) {
    // Arthur & Clara -> Parents of Oliver
    if (arthur && oliver) {
      insertRel.run(patientId, arthur.id, oliver.id, 'parent_child', 'Father of Oliver', -1, 'Father-son relationship');
    }
    if (clara && oliver) {
      insertRel.run(patientId, clara.id, oliver.id, 'parent_child', 'Mother of Oliver', -1, 'Mother-son relationship');
    }

    // Marcus & Sarah (Father & Daughter)
    if (marcus && sarah) {
      insertRel.run(patientId, marcus.id, sarah.id, 'parent_child', 'Father of Sarah', -1, 'Marcus was Sarah\'s loving father');
    }

    // Sarah -> Mother of Leo and Rahul
    if (sarah && leo) {
      insertRel.run(patientId, sarah.id, leo.id, 'parent_child', 'Mother of Leo', -1, 'Sarah is Leo\'s mother');
    }
    if (sarah && rahul) {
      insertRel.run(patientId, sarah.id, rahul.id, 'parent_child', 'Mother of Rahul', -1, 'Sarah is Rahul\'s mother');
    }

    // Leo & Rahul (Brothers / Siblings)
    if (leo && rahul) {
      insertRel.run(patientId, leo.id, rahul.id, 'sibling', 'Brother of Rahul', 0, 'Leo and Rahul are brothers');
    }

    // Marcus & Oliver (Brothers-in-law)
    if (marcus && oliver) {
      insertRel.run(patientId, marcus.id, oliver.id, 'brother_in_law', 'Brother-in-law', 0, 'Brothers-in-law for 44 years');
    }
  }

  // 4. Ensure photographic memories exist for family members
  const photoMemories = [
    {
      title: 'Leo Chess Victory on the Porch',
      description: 'Photograph of Leo smiling after checkmating Eleanor with his white knight. Homemade apple cider was served.',
      category: 'Family',
      event_date: '2026-11-15',
      people_linked: JSON.stringify(['Leo Jenkins', 'Sarah Jenkins']),
      media_url: '/uploads/family_gathering_leo_chess.jpg',
      verification_status: 'caregiver_verified'
    },
    {
      title: 'Grandson Leo 9th Birthday Celebration',
      description: 'Family photograph with Leo blowing 9 candles on chocolate fudge cake at Sarah\'s dining room.',
      category: 'Events',
      event_date: '2026-05-14',
      people_linked: JSON.stringify(['Leo Jenkins', 'Sarah Jenkins', 'Rahul']),
      media_url: '/uploads/leo_9th_birthday.jpg',
      verification_status: 'caregiver_verified'
    },
    {
      title: 'Summer Garden Picnic with Sarah and Rahul',
      description: 'Photograph of Sarah pouring iced lemonade on the patio table with Rahul reviewing family genealogy records.',
      category: 'Family',
      event_date: '2026-07-20',
      people_linked: JSON.stringify(['Sarah Jenkins', 'Rahul']),
      media_url: '/uploads/summer_patio_picnic.jpg',
      verification_status: 'caregiver_verified'
    },
    {
      title: 'Marcus and Eleanor Lake House Portrait',
      description: 'Framed silver photograph of Marcus and Eleanor standing on the wooden pier of Lake Oswego during sunset in June 2018.',
      category: 'Events',
      event_date: '2018-06-15',
      people_linked: JSON.stringify(['Marcus Vance']),
      media_url: '/uploads/marcus_eleanor_pier.jpg',
      verification_status: 'caregiver_verified'
    }
  ];

  for (const pm of photoMemories) {
    const existing = db.prepare('SELECT id FROM memories WHERE patient_id = ? AND title = ?').get(patientId, pm.title);
    if (!existing) {
      db.prepare(`
        INSERT INTO memories (patient_id, title, description, category, event_date, source_type, source_reference, people_linked, media_url, media_type, verification_status)
        VALUES (?, ?, ?, ?, ?, 'family_record', 'Verified family photograph album', ?, ?, 'image/jpeg', ?)
      `).run(patientId, pm.title, pm.description, pm.category, pm.event_date, pm.people_linked, pm.media_url, pm.verification_status);
    }
  }

  return true;
}

module.exports = {
  seedFamilyTree
};
