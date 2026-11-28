const Memory = require('../models/Memory');
const Person = require('../models/Person');
const TrackedObject = require('../models/TrackedObject');
const Reminder = require('../models/Reminder');
const AssistanceEvent = require('../models/AssistanceEvent');
const PatientProfile = require('../models/PatientProfile');
const User = require('../models/User');
const { successResponse, errorResponse } = require('../utils/response');

const dashboardController = {
  async getSummary(req, res) {
    try {
      const patientId = req.targetPatientId;
      const patient = User.findById(patientId);
      const profile = PatientProfile.findByUserId(patientId);

      const memories = Memory.findAllByPatientId(patientId);
      const topMemories = memories.slice(0, 3);

      const people = Person.findAllByPatientId(patientId);
      const topPeople = people.slice(0, 3);

      const objects = TrackedObject.findAllByPatientId(patientId);
      const topObjects = objects.slice(0, 3);

      const reminders = Reminder.findAllByPatientId(patientId);

      return successResponse(res, {
        patient: {
          id: patient ? patient.id : patientId,
          name: patient ? patient.name : 'Eleanor Vance',
          email: patient ? patient.email : '',
          profile
        },
        important_memories: topMemories,
        total_memories_count: memories.length,
        recognized_people: topPeople,
        total_people_count: people.length,
        tracked_objects: topObjects,
        total_objects_count: objects.length,
        today_reminders: reminders,
        disclaimer: 'Phase 2 Live API data sourced from SQLite personal memory graph'
      });
    } catch (err) {
      console.error('getDashboardSummary error:', err);
      return errorResponse(res, 'Failed to fetch dashboard summary', 500);
    }
  },

  async getRecentActivity(req, res) {
    try {
      const patientId = req.targetPatientId;
      const recentEvents = AssistanceEvent.findAllByPatientId(patientId, 10);
      const reminders = Reminder.findAllByPatientId(patientId);

      return successResponse(res, {
        assistance_logs: recentEvents.map(e => ({
          id: e.id,
          query: e.context,
          result: e.outcome,
          difficulty_category: e.difficulty_category,
          assistance_level: e.assistance_level,
          created_at: e.created_at,
          status: e.outcome === 'resolved' ? 'Verified' : 'Logged'
        })),
        reminders_activity: reminders
      });
    } catch (err) {
      console.error('getRecentActivity error:', err);
      return errorResponse(res, 'Failed to fetch recent activity', 500);
    }
  }
};

module.exports = dashboardController;
