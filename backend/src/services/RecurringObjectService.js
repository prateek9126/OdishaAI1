const TrackedObject = require('../models/TrackedObject');
const EnvironmentalScan = require('../models/EnvironmentalScan');
const { getDatabase } = require('../config/database');
const logger = require('../utils/logger');

const RecurringObjectService = {
  /**
   * Calculates the most frequently observed location for an object from object_history
   */
  calculateFrequentLocation(objectId) {
    const db = getDatabase();
    const rows = db.prepare(`
      SELECT location, COUNT(*) as count
      FROM object_history
      WHERE object_id = ?
      GROUP BY location
      ORDER BY count DESC, MAX(recorded_at) DESC
    `).all(objectId);

    const totalObservations = rows.reduce((acc, r) => acc + r.count, 0);

    if (rows.length === 0) {
      return {
        location: 'Not enough historical observations recorded',
        observation_count: 0,
        percentage: 0,
        sufficient_history: false
      };
    }

    const top = rows[0];
    return {
      location: top.location,
      observation_count: top.count,
      percentage: totalObservations > 0 ? Math.round((top.count / totalObservations) * 100) : 100,
      sufficient_history: top.count >= 2,
      all_locations_breakdown: rows
    };
  },

  /**
   * Retrieves complete 3-way location context for an object:
   * 1. Most frequently recorded location
   * 2. Last recorded location
   * 3. Current camera detection
   */
  async getObjectContext(patientId, objectId) {
    const object = TrackedObject.findById(objectId, patientId);
    if (!object) return null;

    // 1. Historical Frequent Location
    const frequentLocation = this.calculateFrequentLocation(object.id);

    // 2. Last Recorded Location
    const lastRecorded = {
      location: object.current_location,
      recorded_at: object.last_seen_at || 'Recorded in profile',
      source: 'Authoritative SQLite Record'
    };

    // 3. Current Visual Camera Detection (within past 15 minutes)
    const latestScan = EnvironmentalScan.getLatest(patientId);
    let currentDetection = {
      detected: false,
      observed_at: null,
      location: null,
      confidence: null,
      status: 'Not currently detected by live camera'
    };

    if (latestScan && latestScan.detected_belongings) {
      const matchInScan = latestScan.detected_belongings.find(b => b.object_id === object.id || b.object_name.toLowerCase().includes(object.object_name.toLowerCase()));
      if (matchInScan && matchInScan.current_detection && matchInScan.current_detection.detected) {
        currentDetection = {
          detected: true,
          observed_at: matchInScan.current_detection.observed_at,
          location: latestScan.room_hint || 'Camera View Surface',
          confidence: matchInScan.current_detection.confidence,
          status: 'Positively visible in latest camera frame'
        };
      }
    }

    // 4. Fetch detection history
    const history = TrackedObject.getHistory(object.id);

    // 5. Build strict distinction narrative
    let distinctionNarrative = '';
    if (frequentLocation.sufficient_history) {
      distinctionNarrative += `Your recorded history shows that your "${object.object_name}" is most frequently recorded at "${frequentLocation.location}" (${frequentLocation.observation_count} times, ${frequentLocation.percentage}% of observations). `;
    } else {
      distinctionNarrative += `There are currently not enough historical observations to determine a definitive habitual location for your "${object.object_name}". `;
    }

    distinctionNarrative += `Your last explicitly recorded location in the database is "${lastRecorded.location}"${lastRecorded.recorded_at ? ' (' + lastRecorded.recorded_at + ')' : ''}. `;

    if (currentDetection.detected) {
      distinctionNarrative += `In the latest camera snapshot, it was actively detected in "${currentDetection.location}" (${Math.round(currentDetection.confidence * 100)}% confidence).`;
    } else {
      distinctionNarrative += `The camera is not currently detecting this item in live view.`;
    }

    return {
      object_id: object.id,
      object_name: object.object_name,
      description: object.description,
      reminders: object.reminders,
      most_frequent_location: frequentLocation,
      last_recorded_location: lastRecorded,
      current_camera_detection: currentDetection,
      detection_history: history,
      distinction_narrative: distinctionNarrative.trim(),
      disclaimer: 'Masthishq strictly distinguishes most frequent historical location, last recorded database location, and current visual camera detection.'
    };
  },

  /**
   * Retrieves summary table of all tracked patient objects with frequent vs last location
   */
  async getAllFrequentLocations(patientId) {
    const objects = TrackedObject.findAllByPatientId(patientId);
    return objects.map(obj => {
      const frequent = this.calculateFrequentLocation(obj.id);
      return {
        id: obj.id,
        object_name: obj.object_name,
        current_location: obj.current_location,
        last_seen_at: obj.last_seen_at,
        most_frequent_location: frequent.location,
        observation_count: frequent.observation_count,
        sufficient_history: frequent.sufficient_history
      };
    });
  },

  /**
   * Caregiver location correction
   */
  async correctObjectLocation(patientId, objectId, { newLocation, notes = '' }) {
    const object = TrackedObject.findById(objectId, patientId);
    if (!object) return null;

    // Update object current location
    TrackedObject.update(objectId, patientId, {
      current_location: newLocation,
      last_seen_at: new Date().toISOString().replace('T', ' ').substring(0, 19)
    });

    // Add entry to history with source_type = 'caregiver_update'
    TrackedObject.addHistory(objectId, newLocation, 'caregiver_update');

    return this.getObjectContext(patientId, objectId);
  }
};

module.exports = RecurringObjectService;
