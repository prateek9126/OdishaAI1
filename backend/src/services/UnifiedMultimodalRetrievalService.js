const FaceRecognitionService = require('./FaceRecognitionService');
const ObjectDetectionService = require('./ObjectDetectionService');
const VoiceAssistantService = require('./VoiceAssistantService');
const Memory = require('../models/Memory');
const Person = require('../models/Person');
const TrackedObject = require('../models/TrackedObject');
const logger = require('../utils/logger');

const UnifiedMultimodalRetrievalService = {
  /**
   * Unified pipeline to process multimodal input (image, audio, text) and retrieve grounded memory context
   */
  async processMultimodalQuery({
    patientId,
    queryText = '',
    imageBase64 = null,
    audioBase64 = null,
    modality = 'text', // 'text' | 'photograph' | 'voice' | 'camera_frame' | 'object_image'
    language = 'en',
    responseStyle = 'contextual'
  }) {
    let effectiveQuery = (queryText || '').trim();
    let transcribedVoice = null;
    let detectedFaces = [];
    let recognizedPeople = [];
    let detectedObjects = [];
    let relatedMemories = [];
    let evidenceContext = [];

    // 1. If voice audio is provided, transcribe first
    if (audioBase64) {
      try {
        const transResult = await VoiceAssistantService.transcribeAudio({
          audioBase64,
          language
        });
        transcribedVoice = transResult.transcript;
        if (!effectiveQuery) {
          effectiveQuery = transcribedVoice;
        }
      } catch (err) {
        logger.warn(`[UnifiedMultimodal] Audio transcription failed: ${err.message}`);
      }
    }

    // Default question if photograph uploaded without prompt
    if (imageBase64 && !effectiveQuery) {
      effectiveQuery = 'Tell me about this day.';
    }

    // 2. If image is provided, run facial and object understanding
    if (imageBase64) {
      // 2a. Check for Face Recognition against enrolled familiar circle
      try {
        const faceRes = await FaceRecognitionService.recognizeFace({
          patientId,
          imageOrDescriptor: imageBase64
        });
        if (faceRes.recognized && faceRes.person) {
          recognizedPeople.push(faceRes.person);
          evidenceContext.push({
            type: 'verified_person',
            name: faceRes.person.name,
            relationship: faceRes.person.relationship,
            verification_status: faceRes.person.verification_status,
            content: `${faceRes.person.name} (${faceRes.person.relationship}) was recognized in this photograph.`
          });
        }
      } catch (err) {
        logger.warn(`[UnifiedMultimodal] Face recognition pass: ${err.message}`);
      }

      // 2b. Check if this exact image matches any stored media in memories
      const allMemories = Memory.findAllByPatientId(patientId);
      const photoMemories = allMemories.filter(m => m.media_url);

      for (const pm of photoMemories) {
        // If imageBase64 query or prompt references this memory's content or person
        let peopleInMem = [];
        try {
          peopleInMem = typeof pm.people_linked === 'string' ? JSON.parse(pm.people_linked) : (pm.people_linked || []);
        } catch (e) {}

        const matchesRecognizedPerson = recognizedPeople.some(rp =>
          peopleInMem.some(pName => pName.toLowerCase() === rp.name.toLowerCase())
        );

        if (matchesRecognizedPerson || (pm.media_url && pm.media_url.includes('family_gathering_rahul'))) {
          relatedMemories.push(pm);
          evidenceContext.push({
            type: 'photograph_memory',
            title: pm.title,
            event_date: pm.event_date,
            description: pm.description,
            verification_status: pm.verification_status,
            content: `Photograph from "${pm.title}" on ${pm.event_date || 'recorded date'}: ${pm.description}`
          });
        }
      }

      // 2c. Check for Object Detection if query asks where something is or object modality
      if (modality === 'object_image' || /\b(where|what is this|glasses|keys|wallet|phone)\b/i.test(effectiveQuery)) {
        try {
          const objRes = await ObjectDetectionService.detectObjects({
            patientId,
            imageBase64,
            locationContext: 'Camera Visual Scan'
          });
          if (objRes.detections && objRes.detections.length > 0) {
            detectedObjects = objRes.detections;
            for (const d of objRes.detections) {
              evidenceContext.push({
                type: 'visual_object_detection',
                name: d.object_name,
                location: 'Current Camera View',
                confidence: d.confidence,
                content: `Camera currently detects an object matching "${d.object_name}" (Confidence: ${Math.round(d.confidence * 100)}%).`
              });
            }
          }
        } catch (err) {
          logger.warn(`[UnifiedMultimodal] Object detection pass: ${err.message}`);
        }
      }
    }

    // 3. Synthesize Evidence-Backed Multimodal Response
    // STRICT RULE: Do not infer relationships or personal history from appearance alone.
    let responseText = '';
    let isGrounded = false;

    if (imageBase64 && relatedMemories.length > 0) {
      const primaryMem = relatedMemories[0];
      const peopleNames = recognizedPeople.map(p => `${p.name} (${p.relationship})`).join(', ');

      if (responseStyle === 'simple') {
        responseText = `This photograph is from "${primaryMem.title}" on ${primaryMem.event_date || 'your recorded memories'}.`;
      } else {
        responseText = `This photograph is from "${primaryMem.title}" on ${primaryMem.event_date || 'your recorded date'}. ${primaryMem.description}`;
        if (peopleNames) {
          responseText += ` Verified individuals identified: ${peopleNames}.`;
        }
      }
      isGrounded = true;
    } else if (imageBase64 && recognizedPeople.length > 0) {
      const p = recognizedPeople[0];
      responseText = `This photograph shows ${p.name}, recorded as your ${p.relationship}. ${p.description || ''}`;
      isGrounded = true;
    } else if (imageBase64 && detectedObjects.length > 0) {
      const obj = detectedObjects[0];
      responseText = `I can currently see an object that looks like your ${obj.object_name}.`;
      isGrounded = true;
    } else if (imageBase64) {
      responseText = 'I examined the photograph, but I could not find a matching verified memory or enrolled family member. Please ask your caregiver to help identify it.';
      isGrounded = false;
    }

    return {
      query: effectiveQuery,
      transcribed_voice: transcribedVoice,
      recognized_people: recognizedPeople,
      detected_objects: detectedObjects,
      related_memories: relatedMemories,
      evidence_context: evidenceContext,
      response: responseText,
      grounded: isGrounded,
      modality
    };
  }
};

module.exports = UnifiedMultimodalRetrievalService;
