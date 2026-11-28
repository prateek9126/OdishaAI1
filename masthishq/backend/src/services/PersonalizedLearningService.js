const AssistanceEvent = require('../models/AssistanceEvent');
const CaregiverFeedback = require('../models/CaregiverFeedback');
const PatientProfile = require('../models/PatientProfile');
const { getDatabase } = require('../config/database');

const PersonalizedLearningService = {
  /**
   * Analyzes assistance patterns to identify frequent areas of need and optimal scaffolding
   */
  getAssistancePatterns(patientId) {
    const db = getDatabase();

    // 1. Category breakdown
    const categoryRows = db.prepare(`
      SELECT difficulty_category, COUNT(*) as count
      FROM assistance_events
      WHERE patient_id = ?
      GROUP BY difficulty_category
      ORDER BY count DESC
    `).all(patientId);

    const totalEvents = categoryRows.reduce((acc, row) => acc + row.count, 0);

    const categoryBreakdown = categoryRows.map(row => ({
      category: row.difficulty_category,
      count: row.count,
      percentage: totalEvents > 0 ? Math.round((row.count / totalEvents) * 100) : 0
    }));

    // 2. Outcomes breakdown
    const outcomeRows = db.prepare(`
      SELECT outcome, COUNT(*) as count
      FROM assistance_events
      WHERE patient_id = ?
      GROUP BY outcome
    `).all(patientId);

    // 3. Level utilization
    const levelRows = db.prepare(`
      SELECT assistance_level, COUNT(*) as count
      FROM assistance_events
      WHERE patient_id = ?
      GROUP BY assistance_level
    `).all(patientId);

    // 4. Caregiver feedback
    const feedbackList = db.prepare(`
      SELECT cf.*, ae.difficulty_category, ae.context
      FROM caregiver_feedback cf
      LEFT JOIN assistance_events ae ON cf.assistance_event_id = ae.id
      WHERE cf.patient_id = ?
      ORDER BY cf.created_at DESC
      LIMIT 10
    `).all(patientId);

    // 5. Transparent pattern insights (Non-clinical)
    const insights = [];
    const topCategory = categoryBreakdown[0];

    if (topCategory) {
      if (topCategory.category === 'person_recall') {
        insights.push({
          type: 'frequent_category',
          description: 'Patient frequently requests assistance identifying family members and visiting caregivers.'
        });
      } else if (topCategory.category === 'object_location') {
        insights.push({
          type: 'frequent_category',
          description: 'Patient frequently checks the recorded location of household belongings (e.g. reading glasses, keys).'
        });
      } else if (topCategory.category === 'event_recall') {
        insights.push({
          type: 'frequent_category',
          description: 'Patient frequently seeks confirmation regarding past family events and appointments.'
        });
      }
    }

    // Recommended cognitive level based on resolution history
    let recommendedLevel = 2; // Default relational anchor
    const unresolvedCount = (outcomeRows.find(o => o.outcome === 'unresolved') || {}).count || 0;
    if (unresolvedCount > (totalEvents * 0.35)) {
      recommendedLevel = 3; // Explicit identification if hints frequently fail
      insights.push({
        type: 'scaffolding_recommendation',
        description: 'Level 3 (Explicit Identification) is recommended because subtle cues frequently leave queries unresolved.'
      });
    } else {
      insights.push({
        type: 'scaffolding_recommendation',
        description: 'Level 2 (Relational Anchors) is successfully reinforcing memory without full dependency.'
      });
    }

    const scaffolding = {
      level: recommendedLevel,
      name: recommendedLevel === 3 ? 'Level 3: Explicit Identification' : 'Level 2: Relational Anchor',
      description: recommendedLevel === 3
        ? 'Provides direct, explicit memory identification when progressive hints are insufficient.'
        : 'Provides associative memory anchors (e.g. connecting objects to usual rooms or people to family roles).'
    };

    const disclaimerText = 'Non-clinical observational patterns derived strictly from system interactions for patient convenience and caregiver oversight. Masthishq does not diagnose cognitive health or clinical deterioration.';

    return {
      total_interactions: totalEvents,
      categories: categoryBreakdown,
      category_breakdown: categoryBreakdown,
      outcomes: outcomeRows,
      level_utilization: levelRows,
      insights,
      recommended_assistance_level: recommendedLevel,
      recommended_scaffolding: scaffolding,
      caregiver_feedback: feedbackList,
      disclaimer: disclaimerText,
      clinical_disclaimer: disclaimerText
    };
  },

  /**
   * Retrieves user personalization profile
   */
  getPersonalizationProfile(patientId) {
    const profile = PatientProfile.findByUserId(patientId);
    const patterns = this.getAssistancePatterns(patientId);

    const defaultPrefs = {
      preferred_level: patterns.recommended_assistance_level || 2,
      assistance_mode: 'contextual', // 'simple' | 'contextual' | 'detailed' (Phase 8)
      preferred_response_length: 'standard', // 'short' | 'standard' | 'detailed'
      preferred_input_mode: 'text', // 'text' | 'voice'
      response_length: 'standard', // backward compatibility
      voice_speed: 'normal',       // 'slow', 'normal', 'fast'
      font_size: 'normal',
      high_contrast: false,
      enable_proactive_reminders: true,
      enable_voice_feedback: true,
      caregiver_approved_preferences: true
    };

    const currentPrefs = profile && profile.assistance_preferences ? profile.assistance_preferences : {};
    const mergedPrefs = { ...defaultPrefs, ...currentPrefs };

    return {
      patient_id: patientId,
      preferred_language: profile ? profile.preferred_language : 'en',
      preferences: mergedPrefs,
      patterns_summary: {
        total_interactions: patterns.total_interactions,
        recommended_level: patterns.recommended_assistance_level,
        top_categories: patterns.categories.slice(0, 3)
      }
    };
  },

  /**
   * Updates user personalization preferences
   */
  updatePersonalizationProfile(patientId, newPreferences) {
    const current = PatientProfile.findByUserId(patientId);
    const existingPrefs = current && current.assistance_preferences ? current.assistance_preferences : {};
    const updated = { ...existingPrefs, ...newPreferences };

    PatientProfile.update(patientId, {
      assistance_preferences: updated
    });

    return this.getPersonalizationProfile(patientId);
  }
};

module.exports = PersonalizedLearningService;
