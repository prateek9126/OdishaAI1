const Person = require('../models/Person');
const TrackedObject = require('../models/TrackedObject');
const Memory = require('../models/Memory');
const Reminder = require('../models/Reminder');
const PatientProfile = require('../models/PatientProfile');
const CognitiveProfilingService = require('./CognitiveProfilingService');

const AdaptiveAssistanceService = {
  /**
   * Generates progressive assistance based on verified database entities
   */
  async processQuery({ patientId, queryText, requestedLevel = null }) {
    const q = (queryText || '').toLowerCase().trim();
    const profile = PatientProfile.findByUserId(patientId);
    const prefs = profile && profile.assistance_preferences ? profile.assistance_preferences : {};
    const level = requestedLevel || prefs.preferred_level || 3;

    let difficultyCategory = 'general_orientation';
    let responseText = '';
    let entityData = null;
    let confidence = 'verified';

    const isHindi = /[\u0900-\u097F]/.test(queryText) || (profile?.preferred_language === 'hi' && !/^[a-zA-Z0-9\s?,.'!]+$/.test(queryText));
    const isOdia = /[\u0B00-\u0B7F]/.test(queryText) || (profile?.preferred_language === 'or' && !/^[a-zA-Z0-9\s?,.'!]+$/.test(queryText));

    // 1. Person Inquiries
    if (
      q.includes('who') || q.includes('person') || q.includes('face') || q.includes('daughter') ||
      q.includes('sarah') || q.includes('leo') || q.includes('rahul') || q.includes('doctor') ||
      q.includes('कौन') || q.includes('किए') || q.includes('କିଏ') || q.includes('राहुल') ||
      q.includes('ରାହୁଲ') || q.includes('सारा') || q.includes('ସାରା') || q.includes('ଲୋକ')
    ) {
      difficultyCategory = 'person_recall';
      const people = Person.findAllByPatientId(patientId);

      let matched = null;
      if (q.includes('rahul') || q.includes('राहुल') || q.includes('ରାହୁଲ')) matched = people.find(p => p.name.toLowerCase().includes('rahul'));
      else if (q.includes('sarah') || q.includes('सारा') || q.includes('ସାରା')) matched = people.find(p => p.name.toLowerCase().includes('sarah'));
      else if (q.includes('leo') || q.includes('grandson')) matched = people.find(p => p.name.toLowerCase().includes('leo'));
      else if (q.includes('doctor') || q.includes('hayes') || q.includes('physician') || q.includes('डॉक्टर') || q.includes('ଡାକ୍ତର')) matched = people.find(p => p.name.toLowerCase().includes('hayes'));
      else if (q.includes('maya') || q.includes('therapist')) matched = people.find(p => p.name.toLowerCase().includes('maya'));
      else matched = people.find(p => p.name === 'Sarah Jenkins') || people.find(p => p.relationship.toLowerCase().includes('caregiver')) || people[0];

      if (matched) {
        entityData = { type: 'person', record: matched };

        if (isHindi) {
          if (level === 1) responseText = 'यह व्यक्ति आपके परिचित प्रतीत होते हैं।';
          else if (level === 2) responseText = `यह व्यक्ति आपके ${matched.relationship.toLowerCase().includes('daughter') || matched.relationship.toLowerCase().includes('grandson') ? 'परिवार' : 'देखभाल दल'} के सदस्य हैं।`;
          else responseText = `यह ${matched.name} हैं, जो आपके ${matched.relationship} हैं।`;
        } else if (isOdia) {
          if (level === 1) responseText = 'ଏହି ବ୍ୟକ୍ତି ଆପଣଙ୍କର ପରିଚିତ ଲାଗୁଛନ୍ତି।';
          else if (level === 2) responseText = `ଏହି ବ୍ୟକ୍ତି ଆପଣଙ୍କ ${matched.relationship.toLowerCase().includes('daughter') || matched.relationship.toLowerCase().includes('grandson') ? 'ପରିବାର' : 'ଦେଖାଶୁଣା ଦଳ'}ର ସଦସ୍ୟ।`;
          else responseText = `ଏହା ହେଉଛନ୍ତି ${matched.name}, ଆପଣଙ୍କର ${matched.relationship}।`;
        } else {
          if (level === 1) {
            responseText = 'This person looks familiar to you.';
          } else if (level === 2) {
            responseText = `This person is someone in your ${matched.relationship.toLowerCase().includes('daughter') || matched.relationship.toLowerCase().includes('grandson') ? 'family' : 'care team'}.`;
          } else {
            responseText = `This is ${matched.name}, your ${matched.relationship}. ${matched.last_interaction ? 'Last interaction: ' + matched.last_interaction + '.' : ''}`;
          }
        }
      } else {
        confidence = 'uncertain';
        responseText = isHindi 
          ? 'इस व्यक्ति के बारे में सत्यापित जानकारी नहीं मिली। कृपया अपने देखभालकर्ता से संपर्क करें।'
          : (isOdia ? 'ଏହି ବ୍ୟକ୍ତିଙ୍କ ବିଷୟରେ ସତ୍ୟାପିତ ତଥ୍ୟ ମିଳିଲା ନାହିଁ। ଦୟାକରି ତତ୍ତ୍ୱାବଧାରକଙ୍କ ସହ କଥା ହୁଅନ୍ତୁ।' : 'Reliable information is currently unverified for this individual. Please consult your caregiver for clarification.');
      }
    }
    // 2. Object Location Inquiries
    else if (
      q.includes('where') || q.includes('glass') || q.includes('key') || q.includes('pill') ||
      q.includes('bag') || q.includes('wallet') || q.includes('belonging') ||
      q.includes('कहाँ') || q.includes('कहा') || q.includes('चश्मा') || q.includes('चाबी') ||
      q.includes('ଦବା') || q.includes('दवा') || q.includes('କେଉଁଠି') || q.includes('ଚଷମା') || q.includes('ଚାବି')
    ) {
      difficultyCategory = 'object_location';
      const objects = TrackedObject.findAllByPatientId(patientId);

      let matched = null;
      if (q.includes('glass') || q.includes('चश्मा') || q.includes('ଚଷମା')) matched = objects.find(o => o.object_name.toLowerCase().includes('glass'));
      else if (q.includes('key') || q.includes('चाबी') || q.includes('ଚାବି')) matched = objects.find(o => o.object_name.toLowerCase().includes('key'));
      else if (q.includes('pill') || q.includes('दवा') || q.includes('ଔଷଧ')) matched = objects.find(o => o.object_name.toLowerCase().includes('pill'));
      else if (q.includes('bag') || q.includes('wallet')) matched = objects.find(o => o.object_name.toLowerCase().includes('bag'));
      else matched = objects[0];

      if (matched) {
        entityData = { type: 'object', record: matched };

        if (isHindi) {
          if (level === 1) responseText = `आपकी वस्तुएं आपके घर में रखी हुई हैं।`;
          else if (level === 2) responseText = `आपका ${matched.object_name} कमरे में ${matched.current_location.split(',')[0]} के पास रखा गया था।`;
          else responseText = `आपका ${matched.object_name} अंतिम बार यहाँ देखा गया था: ${matched.current_location}।`;
        } else if (isOdia) {
          if (level === 1) responseText = `ଆପଣଙ୍କ ଜିନିଷ ଘର ଭିତରେ ରଖାଯାଇଛି।`;
          else if (level === 2) responseText = `ଆପଣଙ୍କର ${matched.object_name} ${matched.current_location.split(',')[0]} ପାଖରେ ରଖାଯାଇଥିଲା।`;
          else responseText = `ଆପଣଙ୍କର ${matched.object_name} ଶେଷ ଥର ଏଠାରେ ଦେଖାଯାଇଥିଲା: ${matched.current_location}।`;
        } else {
          if (level === 1) {
            responseText = `Your ${matched.object_name.toLowerCase()} are stored in your home.`;
          } else if (level === 2) {
            responseText = `Your ${matched.object_name.toLowerCase()} were left near your ${matched.current_location.split(',')[0].toLowerCase()}.`;
          } else {
            responseText = `Your ${matched.object_name} were last recorded at: ${matched.current_location} (recorded ${matched.last_seen_at}).`;
          }
        }
      } else {
        confidence = 'uncertain';
        responseText = isHindi 
          ? 'इस वस्तु का अंतिम स्थान अभी तक दर्ज नहीं किया गया है।'
          : (isOdia ? 'ଏହି ଜିନିଷର ଶେଷ ସ୍ଥାନ ଏପର୍ଯ୍ୟନ୍ତ ଲିପିବଦ୍ଧ ହୋଇନାହିଁ।' : 'The last known location for this item has not yet been logged in your tracked belongings.');
      }
    }
    // 3. Reminders & Daily Tasks Inquiries
    else if (q.includes('reminder') || q.includes('medication') || q.includes('schedule') || q.includes('today') || q.includes('task') || q.includes('routine') || q.includes('remember about today')) {
      difficultyCategory = 'task_routine';
      const Routine = require('../models/Routine');
      const SmartReminder = require('../models/SmartReminder');
      const todayStr = new Date().toISOString().split('T')[0];
      const routines = Routine.findAllByPatientId(patientId, { includeCompletionsForDate: todayStr, isPaused: 0 });
      const smartReminders = SmartReminder.findAllByPatientId(patientId, { status: 'pending' });
      const reminders = Reminder.findAllByPatientId(patientId);

      // Check if there is an upcoming family visit scheduled for today
      const visitReminder = smartReminders.find(sr => 
        sr.title.toLowerCase().includes('visit') || 
        (sr.description && sr.description.toLowerCase().includes('visit')) ||
        sr.title.toLowerCase().includes('rahul') ||
        (sr.description && sr.description.toLowerCase().includes('rahul'))
      );

      if (visitReminder) {
        entityData = { type: 'smart_reminder', record: visitReminder };
        if (isHindi) {
          if (level === 1) responseText = 'आज आपके परिवार के एक सदस्य आपसे मिलने आ रहे हैं।';
          else if (level === 2) responseText = 'आज आपके पोते राहुल आपसे मिलने आ रहे हैं।';
          else responseText = `आज आपका एक पारिवारिक कार्यक्रम है: ${visitReminder.title}। ${visitReminder.description}`;
        } else if (isOdia) {
          if (level === 1) responseText = 'ଆଜି ଆପଣଙ୍କ ପରିବାରର ଜଣେ ସଦସ୍ୟ ଭେଟିବାକୁ ଆସୁଛନ୍ତି।';
          else if (level === 2) responseText = 'ଆଜି ଆପଣଙ୍କ ନାତି ରାହୁଲ ଆପଣଙ୍କୁ ଭେଟିବାକୁ ଆସୁଛନ୍ତି।';
          else responseText = `ଆଜି ଏକ ପାରିବାରିକ ଭେଟଘାଟ ନିର୍ଦ୍ଧାରିତ ଅଛି: ${visitReminder.title}।`;
        } else {
          if (level === 1) {
            responseText = 'You have a scheduled family visit today.';
          } else if (level === 2) {
            responseText = 'You have a scheduled family visit today. Your grandson Rahul is expected to visit.';
          } else {
            responseText = `You have a scheduled family visit today. ${visitReminder.description || 'Your grandson Rahul is expected to visit.'}`;
          }
        }
      } else if (routines && routines.length > 0) {
        entityData = { type: 'routines', records: routines };
        const pending = routines.filter(r => !r.is_completed);

        if (level === 1) {
          responseText = 'You have daily care routines scheduled for today.';
        } else if (level === 2) {
          responseText = `You have ${pending.length} pending daily routine task${pending.length === 1 ? '' : 's'} remaining today, including ${pending[0] ? pending[0].title : 'care routines'}.`;
        } else {
          const items = routines.map(r => `• ${r.scheduled_time}: ${r.title} (${r.is_completed ? 'Completed' : 'Pending'})`).join('\n');
          responseText = `Your daily care routine schedule for today:\n${items}`;
        }
      } else if (reminders && reminders.length > 0) {
        entityData = { type: 'reminders', records: reminders };

        if (level === 1) {
          responseText = 'You have daily routines and tasks scheduled for today.';
        } else if (level === 2) {
          const pending = reminders.filter(r => r.status === 'pending');
          responseText = `You have ${pending.length} pending scheduled task${pending.length === 1 ? '' : 's'} remaining today, including medication.`;
        } else {
          const items = reminders.map(r => `• ${r.reminder_time}: ${r.title} (${r.status})`).join('\n');
          responseText = `Your scheduled care routine today:\n${items}`;
        }
      } else {
        confidence = 'uncertain';
        responseText = 'No specific scheduled reminders or events are currently listed for today.';
      }
    }
    // 4. Autobiographical Memories Inquiries
    else if (q.includes('visit') || q.includes('dinner') || q.includes('wedding') || q.includes('home') || q.includes('address') || q.includes('remember') || q.includes('memory')) {
      difficultyCategory = 'event_recall';
      const memories = Memory.findAllByPatientId(patientId);

      let matched = memories.find(m => m.verification_status !== 'unverified') || memories[0];

      if (matched) {
        entityData = { type: 'memory', record: matched };

        if (level === 1) {
          responseText = `You have a preserved memory about ${matched.category.toLowerCase()}.`;
        } else if (level === 2) {
          responseText = `This relates to: "${matched.title}" (${matched.event_date || 'Past Event'}).`;
        } else {
          responseText = `"${matched.title}": ${matched.description} (Source: ${matched.source_reference || matched.source_type}).`;
        }
      } else {
        confidence = 'uncertain';
        responseText = 'No verified memory record was found matching this topic in your Personal Memory Graph.';
      }
    }
    // 5. Default General Reassurance
    else {
      difficultyCategory = 'general_orientation';
      responseText = 'Masthishq connects your verified personal memories, familiar people, and tracked objects. Try asking about your glasses, family visitors, or today\'s medication schedule.';
    }

    // Automatically record an assistance encounter for cognitive difficulty profiling
    CognitiveProfilingService.recordEvent({
      patientId,
      difficultyCategory,
      context: queryText,
      assistanceLevel: level,
      outcome: confidence === 'verified' ? 'resolved' : 'unresolved'
    });

    return {
      query: queryText,
      assistance_level: level,
      difficulty_category: difficultyCategory,
      confidence,
      response: responseText,
      entity: entityData,
      disclaimer: 'Masthishq provides cognitive orientation cues from verified records. It is not medical treatment and does not claim to restore memory function.'
    };
  }
};

module.exports = AdaptiveAssistanceService;
