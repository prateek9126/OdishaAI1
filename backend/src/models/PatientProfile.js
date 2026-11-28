const { getDatabase } = require('../config/database');

const PatientProfile = {
  findByUserId(userId) {
    const db = getDatabase();
    const profile = db.prepare('SELECT * FROM patient_profiles WHERE user_id = ?').get(userId);
    if (profile && profile.assistance_preferences) {
      try {
        profile.assistance_preferences = JSON.parse(profile.assistance_preferences);
      } catch (e) {
        profile.assistance_preferences = {};
      }
    }
    return profile;
  },

  create({ userId, preferredLanguage = 'en', assistancePreferences = {}, emergencyContact = null, attendingPhysician = null, dateOfBirth = null }) {
    const db = getDatabase();
    const prefsJson = JSON.stringify(assistancePreferences);
    const result = db.prepare(`
      INSERT INTO patient_profiles (user_id, preferred_language, assistance_preferences, emergency_contact, attending_physician, date_of_birth)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(userId, preferredLanguage, prefsJson, emergencyContact, attendingPhysician, dateOfBirth);

    return this.findByUserId(userId);
  },

  update(userId, { preferredLanguage, preferred_language, assistancePreferences, assistance_preferences, emergencyContact, emergency_contact, attendingPhysician, attending_physician, dateOfBirth, date_of_birth } = {}) {
    const db = getDatabase();
    const current = this.findByUserId(userId);
    if (!current) return null;

    const newLang = preferredLanguage !== undefined ? preferredLanguage : (preferred_language !== undefined ? preferred_language : current.preferred_language);
    
    const prefsObj = assistancePreferences !== undefined ? assistancePreferences : (assistance_preferences !== undefined ? assistance_preferences : current.assistance_preferences);
    const newPrefs = prefsObj !== undefined ? (typeof prefsObj === 'string' ? prefsObj : JSON.stringify(prefsObj)) : JSON.stringify(current.assistance_preferences || {});

    const newEmergency = emergencyContact !== undefined ? emergencyContact : (emergency_contact !== undefined ? emergency_contact : current.emergency_contact);
    const newPhysician = attendingPhysician !== undefined ? attendingPhysician : (attending_physician !== undefined ? attending_physician : current.attending_physician);
    const newDob = dateOfBirth !== undefined ? dateOfBirth : (date_of_birth !== undefined ? date_of_birth : current.date_of_birth);

    db.prepare(`
      UPDATE patient_profiles
      SET preferred_language = ?, assistance_preferences = ?, emergency_contact = ?, attending_physician = ?, date_of_birth = ?
      WHERE user_id = ?
    `).run(newLang, newPrefs, newEmergency, newPhysician, newDob, userId);

    return this.findByUserId(userId);
  },

  updateByUserId(userId, data) {
    return this.update(userId, data);
  }
};

module.exports = PatientProfile;
