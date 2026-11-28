const FamilyMeeting = require('../models/FamilyMeeting');
const AuditLog = require('../models/AuditLog');

const familyMeetingsController = {
  /**
   * GET /api/family-meetings
   * Query params: timeframe ('all' | 'upcoming' | 'past'), personId, status
   */
  async getMeetings(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const { timeframe, personId, status } = req.query;

      const data = FamilyMeeting.findAllByPatientId(patientId, {
        timeframe,
        personId,
        status
      });

      return res.json({
        success: true,
        data
      });
    } catch (err) {
      console.error('Error in getMeetings:', err);
      return res.status(500).json({
        success: false,
        error: 'Failed to retrieve family meetings'
      });
    }
  },

  /**
   * GET /api/family-meetings/:id
   */
  async getMeeting(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const id = parseInt(req.params.id, 10);

      const meeting = FamilyMeeting.findById(id, patientId);
      if (!meeting) {
        return res.status(404).json({
          success: false,
          error: 'Family meeting not found'
        });
      }

      return res.json({
        success: true,
        data: meeting
      });
    } catch (err) {
      console.error('Error in getMeeting:', err);
      return res.status(500).json({
        success: false,
        error: 'Failed to retrieve family meeting'
      });
    }
  },

  /**
   * POST /api/family-meetings
   */
  async createMeeting(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const {
        title,
        description,
        purpose,
        meeting_date,
        meeting_time,
        duration_minutes,
        location,
        status,
        notes,
        participant_ids
      } = req.body;

      if (!title || !title.trim()) {
        return res.status(400).json({
          success: false,
          error: 'Meeting title is required'
        });
      }

      if (!meeting_date || !meeting_date.trim()) {
        return res.status(400).json({
          success: false,
          error: 'Meeting date is required'
        });
      }

      if (!meeting_time || !meeting_time.trim()) {
        return res.status(400).json({
          success: false,
          error: 'Meeting time is required'
        });
      }

      if (!location || !location.trim()) {
        return res.status(400).json({
          success: false,
          error: 'Meeting location is required'
        });
      }

      const meeting = FamilyMeeting.create({
        patient_id: patientId,
        title: title.trim(),
        description: description ? description.trim() : null,
        purpose: purpose ? purpose.trim() : 'Family Visit & Memory Review',
        meeting_date: meeting_date.trim(),
        meeting_time: meeting_time.trim(),
        duration_minutes: duration_minutes ? parseInt(duration_minutes, 10) : 60,
        location: location.trim(),
        created_by: req.user.id,
        status: status || 'scheduled',
        notes: notes ? notes.trim() : null,
        participant_ids: Array.isArray(participant_ids) ? participant_ids : []
      });

      AuditLog.log({
        userId: req.user.id,
        action: 'CREATE_FAMILY_MEETING',
        resourceType: 'family_meeting',
        resourceId: meeting.id
      });

      return res.status(201).json({
        success: true,
        message: 'Family meeting scheduled successfully',
        data: meeting
      });
    } catch (err) {
      console.error('Error in createMeeting:', err);
      return res.status(500).json({
        success: false,
        error: 'Failed to create family meeting'
      });
    }
  },

  /**
   * PUT /api/family-meetings/:id
   */
  async updateMeeting(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const id = parseInt(req.params.id, 10);

      const existing = FamilyMeeting.findById(id, patientId);
      if (!existing) {
        return res.status(404).json({
          success: false,
          error: 'Family meeting not found'
        });
      }

      const updated = FamilyMeeting.update(id, patientId, req.body);

      AuditLog.log({
        userId: req.user.id,
        action: 'UPDATE_FAMILY_MEETING',
        resourceType: 'family_meeting',
        resourceId: updated.id
      });

      return res.json({
        success: true,
        message: 'Family meeting updated successfully',
        data: updated
      });
    } catch (err) {
      console.error('Error in updateMeeting:', err);
      return res.status(500).json({
        success: false,
        error: 'Failed to update family meeting'
      });
    }
  },

  /**
   * DELETE /api/family-meetings/:id
   */
  async deleteMeeting(req, res) {
    try {
      const patientId = req.targetPatientId || req.user.id;
      const id = parseInt(req.params.id, 10);

      const existing = FamilyMeeting.findById(id, patientId);
      if (!existing) {
        return res.status(404).json({
          success: false,
          error: 'Family meeting not found'
        });
      }

      const deleted = FamilyMeeting.delete(id, patientId);
      if (!deleted) {
        return res.status(400).json({
          success: false,
          error: 'Failed to delete family meeting'
        });
      }

      AuditLog.log({
        userId: req.user.id,
        action: 'DELETE_FAMILY_MEETING',
        resourceType: 'family_meeting',
        resourceId: id
      });

      return res.json({
        success: true,
        message: 'Family meeting deleted successfully'
      });
    } catch (err) {
      console.error('Error in deleteMeeting:', err);
      return res.status(500).json({
        success: false,
        error: 'Failed to delete family meeting'
      });
    }
  }
};

module.exports = familyMeetingsController;
