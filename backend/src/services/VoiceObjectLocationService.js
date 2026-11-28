const GeminiService = require('./GeminiService');
const ObjectLocationLog = require('../models/ObjectLocationLog');
const TrackedObject = require('../models/TrackedObject');
const logger = require('../utils/logger');

// Known common household objects tracked for cognitive assistance
const COMMON_OBJECTS = [
  'glasses', 'spectacles', 'reading glasses', 'sunglasses',
  'keys', 'house keys', 'car keys', 'keychain',
  'wallet', 'purse', 'handbag',
  'phone', 'cellphone', 'mobile', 'smartphone',
  'medicine', 'pills', 'medication', 'blood pressure medicine', 'insulin',
  'watch', 'wristwatch',
  'bottle', 'water bottle', 'thermos', 'flask',
  'book', 'notebook', 'diary',
  'walking stick', 'cane',
  'hearing aid', 'dentures',
  'mug', 'cup', 'plate', 'bowl', 'spoon', 'fork',
  'umbrella', 'hat', 'cap', 'jacket', 'coat', 'blanket',
  'remote', 'tv remote', 'remote control',
  'charger', 'phone charger', 'laptop', 'tablet', 'ipad',
  'newspaper', 'magazine', 'shoes', 'slippers'
];

// Common domestic rooms and zones
const ROOM_KEYWORDS = [
  'bedroom', 'master bedroom', 'living room', 'kitchen', 'dining room',
  'bathroom', 'washroom', 'hallway', 'entryway', 'veranda', 'porch',
  'study', 'office', 'balcony', 'patio', 'garage', 'garden'
];

class VoiceObjectLocationService {
  /**
   * Interpret spoken or transcribed natural-language text
   * Extracts structured object, location, room, action, confidence, and intent
   */
  async interpretVoiceInput({ transcript, language = 'en', patientId = null, speakerId = null }) {
    if (!transcript || !transcript.trim()) {
      return {
        intent: 'UNKNOWN',
        object: null,
        location: null,
        room: null,
        action: 'UNCERTAIN',
        confidence: 0.0,
        needs_confirmation: true,
        clarification_prompt: 'I did not catch that clearly. Could you please repeat?',
        raw_transcript: ''
      };
    }

    const cleanText = transcript.trim();

    // 1. Try Gemini Structured Extraction if available
    if (GeminiService.isAvailable()) {
      try {
        const geminiResult = await this._extractWithGemini(cleanText, language);
        if (geminiResult && geminiResult.intent) {
          return {
            ...geminiResult,
            raw_transcript: cleanText,
            language
          };
        }
      } catch (err) {
        logger.warn(`[VoiceObjectLocationService] Gemini NLU fallback to rule-based parser: ${err.message}`);
      }
    }

    // 2. Deterministic, highly accurate rule-based extraction fallback
    const ruleResult = this._extractWithRuleParser(cleanText, language);
    return {
      ...ruleResult,
      raw_transcript: cleanText,
      language
    };
  }

  /**
   * Gemini extraction using strict JSON prompt
   */
  async _extractWithGemini(transcript, language) {
    const prompt = `You are the NLU parser for Masthishq's Voice-Based Object Location Memory System.
Parse the following user voice transcript into strict, valid JSON with no markdown wrapping.

Transcript: "${transcript}"

Required JSON Schema:
{
  "intent": "OBJECT_LOCATION_UPDATE" | "OBJECT_LOCATION_QUERY" | "OBJECT_MOVED" | "OBJECT_RETRIEVAL" | "OBJECT_NOT_FOUND" | "LOCATION_CORRECTION" | "OBJECT_USAGE",
  "object": string or null (the specific household belonging, e.g. "glasses", "medicine", "wallet", "keys", "phone"),
  "location": string or null (the specific location mentioned, e.g. "bedroom table", "kitchen counter", "living room"),
  "room": string or null (e.g. "bedroom", "kitchen", "living room", or null if unspecified),
  "previous_location": string or null (if moved or corrected from somewhere, e.g. "bedroom table"),
  "action": "PLACED" | "MOVED" | "RETRIEVED" | "MISSING" | "USED" | "CORRECTED" | "UNCERTAIN",
  "confidence": number between 0.0 and 1.0 (DO NOT FABRICATE: if missing object or location, set < 0.6),
  "needs_confirmation": boolean (true if ambiguous, e.g. "I put it there" or "medicine taken"),
  "clarification_prompt": string or null (question to ask user if needs_confirmation is true),
  "is_usage_only": boolean (true for sentences like "I have taken my medicine" which does not move the medicine bottle)
}

RULES:
1. If sentence is "I have taken my medicine", action is "USED", is_usage_only is true, needs_confirmation is false, do not change location.
2. If sentence is "My glasses are not on the table anymore", action is "MISSING", intent is "OBJECT_NOT_FOUND", needs_confirmation is true.
3. If user asks "Where are my glasses?" or "I don't remember where I kept my phone", intent is "OBJECT_LOCATION_QUERY".
4. If object or location is ambiguous (e.g. "I put it there"), confidence must be < 0.5 and needs_confirmation must be true.
5. Return ONLY pure JSON.`;

    const model = GeminiService.client.getGenerativeModel({ model: GeminiService.modelName });
    const result = await model.generateContent(prompt);
    const text = result.response.text().trim();
    
    // Clean potential markdown fences
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    return null;
  }

  /**
   * Deterministic Rule-Based Natural Language Parser
   */
  _extractWithRuleParser(transcript, language = 'en') {
    const text = transcript.trim();
    const lower = text.toLowerCase();

    // 1. Identify Intent & Action
    let intent = 'OBJECT_LOCATION_UPDATE';
    let action = 'PLACED';
    let isUsageOnly = false;
    let needsConfirmation = false;
    let clarificationPrompt = null;
    let previousLocation = null;
    let location = null;
    let room = null;
    let targetObject = null;

    // Detect target object from common vocabulary or heuristic noun extraction
    for (const obj of COMMON_OBJECTS) {
      // Check full word match
      const regex = new RegExp(`\\b${obj}\\b`, 'i');
      if (regex.test(lower)) {
        targetObject = obj;
        break;
      }
    }

    // Detect Room
    for (const r of ROOM_KEYWORDS) {
      const regex = new RegExp(`\\b${r}\\b`, 'i');
      if (regex.test(lower)) {
        room = r;
        break;
      }
    }

    // A) QUERY INTENT: "Where are my glasses?", "Where did I put...", "I don't remember where I kept my phone"
    if (
      lower.startsWith('where') ||
      lower.includes("don't remember where") ||
      lower.includes("do not remember where") ||
      lower.includes("can't find") ||
      lower.includes("cannot find") ||
      lower.includes("kahan") || // Hindi
      lower.includes("keunthi")  // Odia
    ) {
      intent = 'OBJECT_LOCATION_QUERY';
      action = 'UNCERTAIN';

      if (!targetObject) {
        // Try to extract noun after 'where are my ...' or 'where is my ...'
        const match = lower.match(/where (?:is|are|did i (?:keep|put|leave)) (?:my |the )?([a-z\s]+?)(?:\?|$)/i);
        if (match && match[1]) {
          targetObject = match[1].trim();
        }
      }

      const conf = targetObject ? 0.95 : 0.4;
      return {
        intent,
        object: targetObject,
        location: null,
        room: null,
        previous_location: null,
        action,
        confidence: conf,
        needs_confirmation: !Boolean(targetObject),
        clarification_prompt: targetObject ? null : 'Which object are you trying to find?',
        is_usage_only: false
      };
    }

    // B) MISSING / NOT FOUND: "My glasses are not on the table anymore", "keys are missing"
    if (
      lower.includes('not on the') ||
      lower.includes('not in the') ||
      lower.includes('not inside') ||
      lower.includes('anymore') ||
      lower.includes('missing') ||
      lower.includes('disappeared')
    ) {
      intent = 'OBJECT_NOT_FOUND';
      action = 'MISSING';
      needsConfirmation = true;

      // Extract previous location if mentioned: "not on the table anymore" -> "table"
      const prevLocMatch = lower.match(/not (?:on|in|inside) (?:the )?([a-z0-9\s]+?)(?: anymore|\.|$)/i);
      if (prevLocMatch && prevLocMatch[1]) {
        previousLocation = prevLocMatch[1].trim();
      }

      clarificationPrompt = targetObject
        ? `I have noted that your ${targetObject} is no longer at ${previousLocation || 'its previous location'}. Would you like to tell me where you last kept it?`
        : 'Which object is no longer in its place?';

      return {
        intent,
        object: targetObject,
        location: null,
        room,
        previous_location: previousLocation,
        action,
        confidence: targetObject ? 0.92 : 0.45,
        needs_confirmation: true,
        clarification_prompt: clarificationPrompt,
        is_usage_only: false
      };
    }

    // C) OBJECT USAGE: "I have taken my medicine", "I took my pills"
    // Distinguish object usage from object movement!
    if (
      (lower.includes('taken my medicine') || lower.includes('took my medicine') || lower.includes('taken my pills') || lower.includes('took my pills')) &&
      !lower.includes('from')
    ) {
      intent = 'OBJECT_USAGE';
      action = 'USED';
      isUsageOnly = true;
      targetObject = targetObject || 'medicine';

      return {
        intent,
        object: targetObject,
        location: null,
        room: null,
        previous_location: null,
        action,
        confidence: 0.95,
        needs_confirmation: false,
        clarification_prompt: null,
        is_usage_only: true,
        note: 'Object usage recorded. The medicine container location was not changed.'
      };
    }

    // D) OBJECT RETRIEVAL: "I have taken my glasses from the table", "picked up my keys"
    if (lower.includes('taken my') && lower.includes('from') || lower.includes('picked up my') || lower.includes('grabbed my')) {
      intent = 'OBJECT_RETRIEVAL';
      action = 'RETRIEVED';

      const fromMatch = lower.match(/from (?:the )?([a-z0-9\s]+?)(?:\.|$)/i);
      if (fromMatch && fromMatch[1]) {
        previousLocation = fromMatch[1].trim();
      }
      location = 'with patient';

      return {
        intent,
        object: targetObject,
        location,
        room,
        previous_location: previousLocation,
        action,
        confidence: (targetObject && previousLocation) ? 0.94 : 0.55,
        needs_confirmation: !Boolean(targetObject),
        clarification_prompt: targetObject ? null : 'Which item did you pick up?',
        is_usage_only: false
      };
    }

    // E) OBJECT MOVED: "I moved my wallet from the bedroom to the living room"
    if (lower.includes('moved') && lower.includes('from') && lower.includes('to')) {
      intent = 'OBJECT_MOVED';
      action = 'MOVED';

      const moveMatch = lower.match(/from (?:the )?([a-z0-9\s]+?) to (?:the )?([a-z0-9\s]+?)(?:\.|$)/i);
      if (moveMatch) {
        previousLocation = moveMatch[1].trim();
        location = moveMatch[2].trim();
      }

      // Check if new location contains room
      for (const r of ROOM_KEYWORDS) {
        if (location && location.toLowerCase().includes(r)) {
          room = r;
          break;
        }
      }

      const conf = (targetObject && location && previousLocation) ? 0.96 : 0.6;
      return {
        intent,
        object: targetObject,
        location,
        room,
        previous_location: previousLocation,
        action,
        confidence: conf,
        needs_confirmation: !Boolean(targetObject && location),
        clarification_prompt: (!targetObject || !location) ? 'Could you clarify the object or destination room?' : null,
        is_usage_only: false
      };
    }

    // F) LOCATION CORRECTION: "Actually my glasses are on the kitchen counter, not the table"
    if (lower.includes('actually') || lower.includes('correction') || lower.includes(', not the')) {
      intent = 'LOCATION_CORRECTION';
      action = 'CORRECTED';

      const notMatch = lower.match(/not (?:the |on the )?([a-z0-9\s]+?)(?:\.|$)/i);
      if (notMatch && notMatch[1]) {
        previousLocation = notMatch[1].trim();
      }

      const locMatch = lower.match(/(?:on|in|inside|near|under|at) (?:the )?([a-z0-9\s]+?)(?:, not|\.|$)/i);
      if (locMatch && locMatch[1]) {
        location = locMatch[1].trim();
      }

      return {
        intent,
        object: targetObject,
        location,
        room,
        previous_location: previousLocation,
        action,
        confidence: (targetObject && location) ? 0.95 : 0.55,
        needs_confirmation: !Boolean(targetObject && location),
        clarification_prompt: (!targetObject || !location) ? 'Please clarify the corrected object or location.' : null,
        is_usage_only: false
      };
    }

    // G) STANDARD OBJECT_LOCATION_UPDATE: "I have kept my glasses on the table", "I put my medicine inside the bedroom drawer", "My keys are near the television"
    intent = 'OBJECT_LOCATION_UPDATE';
    action = 'PLACED';

    // Ambiguity checks: "I put it there", "I kept something on the table"
    if (lower.includes(' it ') || lower.startsWith('it ') || lower.includes('something') || lower.includes('there')) {
      if (!targetObject) {
        return {
          intent,
          object: null,
          location: null,
          room,
          previous_location: null,
          action: 'UNCERTAIN',
          confidence: 0.35,
          needs_confirmation: true,
          clarification_prompt: 'Which object did you place? Please mention the name (e.g. glasses, keys).',
          is_usage_only: false
        };
      }
    }

    // Extract location following prepositions: on / in / inside / near / beside / under / at
    const locMatch = lower.match(/(?:on|in|inside|near|beside|by|under|at|onto|into) (?:the )?([a-z0-9\s]+?)(?:\.|$)/i);
    if (locMatch && locMatch[1]) {
      location = locMatch[1].trim();
    }

    // If targetObject was not found in dictionary, attempt syntactic extraction
    if (!targetObject) {
      // Pattern 1: "[Subject] is on/in/near the [Location]" (e.g. "Bottle is on the table")
      const subjMatch = lower.match(/^(?:my |the |a )?([a-z0-9\s]+?) (?:is|are|was|were) (?:on|in|inside|near|beside|by|under|at) (?:the )?([a-z0-9\s]+?)(?:\.|$)/i);
      if (subjMatch && subjMatch[1] && !['it', 'this', 'that', 'something'].includes(subjMatch[1].trim())) {
        targetObject = subjMatch[1].trim();
        if (!location && subjMatch[2]) {
          location = subjMatch[2].trim();
        }
      }

      // Pattern 2: "I have kept my [Object] on the [Location]"
      if (!targetObject) {
        const verbObjMatch = lower.match(/(?:kept|put|placed|left|stored|have kept) (?:my |the |a )?([a-z0-9\s]+?) (?:on|in|inside|near|beside|by|under|at|into|onto) (?:the )?([a-z0-9\s]+?)(?:\.|$)/i);
        if (verbObjMatch && verbObjMatch[1] && !['it', 'this', 'that', 'something'].includes(verbObjMatch[1].trim())) {
          targetObject = verbObjMatch[1].trim();
          if (!location && verbObjMatch[2]) {
            location = verbObjMatch[2].trim();
          }
        }
      }
    }

    // If location is just "table" but room is "bedroom", combine: "bedroom table"
    if (location && room && !location.includes(room)) {
      if (lower.includes(`${room} ${location}`)) {
        location = `${room} ${location}`;
      }
    }

    // If no targetObject detected
    if (!targetObject) {
      return {
        intent,
        object: null,
        location,
        room,
        previous_location: null,
        action: 'UNCERTAIN',
        confidence: 0.4,
        needs_confirmation: true,
        clarification_prompt: 'Which object did you put in that location?',
        is_usage_only: false
      };
    }

    // If no location detected
    if (!location) {
      return {
        intent,
        object: targetObject,
        location: null,
        room,
        previous_location: null,
        action: 'UNCERTAIN',
        confidence: 0.45,
        needs_confirmation: true,
        clarification_prompt: `Where did you put your ${targetObject}?`,
        is_usage_only: false
      };
    }

    // Calculate non-fabricated confidence based on structural factors
    let calculatedConfidence = 0.70;
    if (targetObject) calculatedConfidence += 0.15;
    if (location) calculatedConfidence += 0.10;
    if (room) calculatedConfidence += 0.03;
    calculatedConfidence = Math.min(0.98, Math.round(calculatedConfidence * 100) / 100);

    return {
      intent,
      object: targetObject,
      location,
      room,
      previous_location: null,
      action,
      confidence: calculatedConfidence,
      needs_confirmation: false,
      clarification_prompt: null,
      is_usage_only: false
    };
  }

  /**
   * Confirm and save an interpreted object location
   * Writes to SQLite database, updates TrackedObject, and creates full audit entry in object_location_logs
   */
  async confirmAndSave({
    patientId,
    objectName,
    location,
    room = null,
    additionalDetails = null,
    speakerId = null,
    speakerName = null,
    updateSource = 'voice',
    action = 'PLACED',
    verificationStatus = 'verified',
    previousLocation = null,
    rawTranscript = null,
    confidence = 0.95
  }) {
    if (!patientId) throw new Error('patientId is required');
    if (!objectName || !objectName.trim()) throw new Error('objectName is required');

    // 1. If usage only, log assistance/usage event without altering object's physical location
    if (action === 'USED') {
      const existingObj = TrackedObject.findByName(patientId, objectName);
      const log = ObjectLocationLog.create({
        patientId,
        objectId: existingObj ? existingObj.id : null,
        objectName,
        location: existingObj ? existingObj.current_location : 'Home storage',
        room: existingObj ? existingObj.room : room,
        additionalDetails: additionalDetails || 'Object usage recorded via voice',
        speakerId,
        speakerName,
        updateSource,
        action: 'USED',
        verificationStatus: 'verified',
        previousLocation: null,
        rawTranscript,
        confidence,
        isLatest: 0 // Do not displace latest physical location
      });

      return {
        saved_log: log,
        tracked_object: existingObj,
        message: `Usage for "${objectName}" recorded. Location remains unchanged.`,
        action: 'USED'
      };
    }

    // 2. If missing / not found, mark previous location as outdated/missing
    if (action === 'MISSING') {
      const updatedLog = ObjectLocationLog.markOutdated(
        patientId,
        objectName,
        rawTranscript || 'Marked missing by patient via voice'
      );

      const existingObj = TrackedObject.findByName(patientId, objectName);
      if (existingObj) {
        TrackedObject.update(existingObj.id, patientId, {
          status: 'missing',
          verification_status: 'outdated'
        });
      }

      return {
        saved_log: updatedLog,
        tracked_object: existingObj,
        message: `Marked "${objectName}" previous location as outdated. Please let me know when you place it somewhere.`,
        action: 'MISSING'
      };
    }

    if (!location || !location.trim()) {
      throw new Error('location is required to record object placement');
    }

    const cleanName = objectName.trim();
    const cleanLocation = location.trim();

    // 3. Upsert or update TrackedObject in `objects` table
    let trackedObj = TrackedObject.findByName(patientId, cleanName);
    let resolvedPrevLocation = previousLocation;

    if (trackedObj) {
      if (!resolvedPrevLocation && trackedObj.current_location !== cleanLocation) {
        resolvedPrevLocation = trackedObj.current_location;
      }

      trackedObj = TrackedObject.update(trackedObj.id, patientId, {
        object_name: trackedObj.object_name,
        current_location: cleanLocation,
        room: room || trackedObj.room,
        location_details: additionalDetails || trackedObj.location_details,
        status: 'present',
        verification_status: verificationStatus,
        previous_location: resolvedPrevLocation,
        last_source: updateSource
      });
    } else {
      // Create new tracked object record
      trackedObj = TrackedObject.create({
        patientId,
        objectName: cleanName,
        description: `Tracked via ${updateSource} memory assistant`,
        currentLocation: cleanLocation,
        reminders: ''
      });
    }

    // 4. Save into full audit log `object_location_logs` (Never overwrites historical records)
    const logEntry = ObjectLocationLog.create({
      patientId,
      objectId: trackedObj ? trackedObj.id : null,
      objectName: cleanName,
      location: cleanLocation,
      room,
      additionalDetails,
      speakerId,
      speakerName,
      updateSource,
      action,
      verificationStatus,
      previousLocation: resolvedPrevLocation,
      rawTranscript,
      confidence,
      isLatest: 1
    });

    return {
      saved_log: logEntry,
      tracked_object: trackedObj,
      message: `Location for "${cleanName}" saved as "${cleanLocation}".`,
      action
    };
  }

  /**
   * Voice Location Retrieval
   * Answers questions like "Where are my glasses?" strictly grounded in database records
   */
  async queryLocation({ patientId, objectName = null, queryText = null, language = 'en' }) {
    if (!patientId) throw new Error('patientId is required');

    let targetObject = objectName;

    // If queryText provided without explicit objectName, extract it
    if (!targetObject && queryText) {
      const interp = await this.interpretVoiceInput({ transcript: queryText, language, patientId });
      targetObject = interp.object;
    }

    if (!targetObject) {
      return {
        found: false,
        object: null,
        location: null,
        response: 'Which object are you looking for? You can ask "Where are my glasses?" or "Where are my keys?".',
        confidence: 0.0,
        status: 'unknown_object'
      };
    }

    // Search authenticated user's records strictly (zero cross-tenant leakage)
    const latestLog = ObjectLocationLog.findLatestByObjectName(patientId, targetObject);
    const trackedObj = TrackedObject.findByName(patientId, targetObject);

    // If no record exists at all
    if (!latestLog && (!trackedObj || !trackedObj.current_location)) {
      return {
        found: false,
        object: targetObject,
        location: null,
        response: `I don't have a recorded location for your ${targetObject} yet. Please tell me where you kept them using the Remember microphone.`,
        confidence: 0.0,
        status: 'not_recorded'
      };
    }

    // Determine latest valid data
    const activeLocation = latestLog ? latestLog.location : trackedObj.current_location;
    const activeRoom = latestLog ? latestLog.room : (trackedObj ? trackedObj.room : null);
    const recordedTimestamp = latestLog ? latestLog.timestamp : (trackedObj ? trackedObj.last_seen_at : null);
    const action = latestLog ? latestLog.action : 'PLACED';
    const status = latestLog ? latestLog.verification_status : 'verified';

    // Handle missing / outdated state
    if (action === 'MISSING' || status === 'outdated') {
      const prev = latestLog ? latestLog.previous_location : activeLocation;
      return {
        found: true,
        object: targetObject,
        location: prev,
        is_missing: true,
        response: `Your ${targetObject} was previously marked as missing from the ${prev || 'last location'}. Please tell me where you kept them using the Remember microphone.`,
        confidence: 0.9,
        status: 'missing'
      };
    }

    // Handle retrieved / in hand state
    if (action === 'RETRIEVED') {
      return {
        found: true,
        object: targetObject,
        location: 'with you',
        response: `You recently mentioned taking your ${targetObject} from the ${latestLog.previous_location || 'table'}. It was with you.`,
        confidence: 0.95,
        status: 'retrieved'
      };
    }

    // Format natural human-friendly timestamp (e.g. "at 8:30 PM" or "on 14 November at 8:30 PM")
    const timeFormatted = this._formatRelativeTime(recordedTimestamp);
    const isOld = this._isOlderThanHours(recordedTimestamp, 12);

    const prep = (activeLocation.toLowerCase().includes('drawer') || activeLocation.toLowerCase().includes('cupboard') || activeLocation.toLowerCase().includes('room') || activeLocation.toLowerCase().includes('pocket')) ? 'in the' : 'on the';

    let naturalResponse = '';
    if (language === 'hi') {
      naturalResponse = isOld
        ? `आपके ${targetObject} ${activeLocation} में दर्ज किए गए थे। वे तब से हटाए गए हो सकते हैं।`
        : `आपके ${targetObject} ${activeLocation} पर रखे गए थे (${timeFormatted})।`;
    } else if (language === 'or') {
      naturalResponse = isOld
        ? `ଆପଣଙ୍କ ${targetObject} ${activeLocation} ରେ ରେକର୍ଡ ହୋଇଥିଲା। ସେହି ସମୟ ପରେ ସ୍ଥାନାନ୍ତରିତ ହୋଇଥାଇପାରେ।`
        : `ଆପଣଙ୍କ ${targetObject} ${activeLocation} ରେ ରଖାଯାଇଥିଲା (${timeFormatted})।`;
    } else {
      if (isOld) {
        naturalResponse = `Your ${targetObject} were last recorded in the ${activeLocation}. They may have been moved since then. Your last recorded location for your ${targetObject} was ${prep} ${activeLocation} (${timeFormatted}).`;
      } else {
        naturalResponse = `Your ${targetObject} were last recorded ${prep} ${activeLocation}. You last mentioned keeping your ${targetObject} ${prep} ${activeLocation} ${timeFormatted}.`;
      }
    }

    return {
      found: true,
      object: targetObject,
      location: activeLocation,
      room: activeRoom,
      recorded_at: recordedTimestamp,
      formatted_time: timeFormatted,
      is_old: isOld,
      response: naturalResponse,
      action,
      verification_status: status,
      confidence: latestLog ? latestLog.confidence : 0.95,
      status: 'found'
    };
  }

  /**
   * Helper: Format readable time string
   */
  _formatRelativeTime(timestamp) {
    if (!timestamp) return 'recently';
    try {
      const date = new Date(timestamp);
      if (isNaN(date.getTime())) return timestamp;

      const now = new Date();
      const isToday = date.toDateString() === now.toDateString();

      const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      if (isToday) {
        return `at ${timeStr}`;
      }

      const dateStr = date.toLocaleDateString([], { day: 'numeric', month: 'short' });
      return `on ${dateStr} at ${timeStr}`;
    } catch (e) {
      return timestamp;
    }
  }

  /**
   * Helper: Check if timestamp is older than threshold
   */
  _isOlderThanHours(timestamp, hours = 12) {
    if (!timestamp) return false;
    try {
      const date = new Date(timestamp);
      if (isNaN(date.getTime())) return false;
      const diffMs = Date.now() - date.getTime();
      return diffMs > (hours * 60 * 60 * 1000);
    } catch (e) {
      return false;
    }
  }
}

module.exports = new VoiceObjectLocationService();
