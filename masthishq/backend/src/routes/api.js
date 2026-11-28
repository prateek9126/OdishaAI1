const express = require('express');
const authRoutes = require('./authRoutes');
const peopleRoutes = require('./peopleRoutes');
const memoriesRoutes = require('./memoriesRoutes');
const objectsRoutes = require('./objectsRoutes');
const remindersRoutes = require('./remindersRoutes');
const assistanceRoutes = require('./assistanceRoutes');
const caregiverRoutes = require('./caregiverRoutes');
const dashboardRoutes = require('./dashboardRoutes');
const settingsRoutes = require('./settingsRoutes');
const aiRoutes = require('./aiRoutes');
const dailyAssistanceRoutes = require('./dailyAssistanceRoutes');
const routinesRoutes = require('./routinesRoutes');
const smartRemindersRoutes = require('./smartRemindersRoutes');
const personalizationRoutes = require('./personalizationRoutes');
const familyNetworkRoutes = require('./familyNetworkRoutes');
const memoryJournalRoutes = require('./memoryJournalRoutes');
const notificationsRoutes = require('./notificationsRoutes');

// Phase 7 Routes
const predictiveRoutes = require('./predictiveRoutes');
const environmentRoutes = require('./environmentRoutes');
const memoryConnectionsRoutes = require('./memoryConnectionsRoutes');
const intelligentTimelineRoutes = require('./intelligentTimelineRoutes');
const objectContextRoutes = require('./objectContextRoutes');
const conversationRoutes = require('./conversationRoutes');
const uncertaintyRoutes = require('./uncertaintyRoutes');
const memorySearchRoutes = require('./memorySearchRoutes');

// Phase 9: Family Memory Tree & Family Meetings
const familyTreeRoutes = require('./familyTreeRoutes');
const familyMeetingsRoutes = require('./familyMeetingsRoutes');

// Voice-Based Object Location Memory System
const voiceObjectLocationRoutes = require('./voiceObjectLocationRoutes');
const voiceMemoryRoutes = require('./voiceMemoryRoutes');

const router = express.Router();

// Health Check (Phase 9 Production Release & Launch)
router.get('/health', (req, res) => {
  const db = require('../config/database').getDatabase();
  let dbStatus = 'connected';
  let totalMemories = 0;
  let totalUsers = 0;
  try {
    const memCount = db.prepare('SELECT COUNT(*) as count FROM memories').get();
    const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get();
    totalMemories = memCount ? memCount.count : 0;
    totalUsers = userCount ? userCount.count : 0;
  } catch (e) {
    dbStatus = 'degraded';
  }

  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    service: 'Masthishq Cognitive Assistance Platform (Phase 9 Production Release & Launch)',
    version: '9.0.0',
    environment: process.env.NODE_ENV || 'production',
    uptime_seconds: Math.floor(process.uptime()),
    database: {
      status: dbStatus,
      tables: 25,
      records: {
        memories: totalMemories,
        users: totalUsers
      }
    },
    system: {
      memory_usage_mb: Math.round(process.memoryUsage().rss / 1024 / 1024),
      node_version: process.version,
      platform: process.platform
    }
  });
});

router.use('/auth', authRoutes);
router.use('/ai', aiRoutes);
router.use('/people', peopleRoutes);
router.use('/memories', memoriesRoutes);
// Voice-Based Object Location Memory System (must precede /objects to prevent /:id wildcard collision)
router.use('/objects/voice', voiceObjectLocationRoutes);
router.use('/voice-object-location', voiceObjectLocationRoutes);
router.use('/voice-memory', voiceMemoryRoutes);
router.use('/objects', objectsRoutes);
router.use('/reminders', remindersRoutes);
router.use('/assistance', assistanceRoutes);
router.use('/caregiver', caregiverRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/settings', settingsRoutes);

// Phase 6 Routes
router.use('/daily-assistance', dailyAssistanceRoutes);
router.use('/routines', routinesRoutes);
router.use('/smart-reminders', smartRemindersRoutes);
router.use('/personalization', personalizationRoutes);
router.use('/family-network', familyNetworkRoutes);
router.use('/memory-journal', memoryJournalRoutes);
router.use('/notifications', notificationsRoutes);

// Phase 7 Routes
router.use('/predictive', predictiveRoutes);
router.use('/environment', environmentRoutes);
router.use('/memory-connections', memoryConnectionsRoutes);
router.use('/intelligent-timeline', intelligentTimelineRoutes);
router.use('/object-context', objectContextRoutes);
router.use('/conversation', conversationRoutes);
router.use('/uncertainty', uncertaintyRoutes);
router.use('/memory-search', memorySearchRoutes);

// Phase 9: Family Memory Tree & Family Meetings
router.use('/family-tree', familyTreeRoutes);
router.use('/family-meetings', familyMeetingsRoutes);

module.exports = router;
