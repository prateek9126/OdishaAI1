const EnvironmentalScan = require('../models/EnvironmentalScan');
const TrackedObject = require('../models/TrackedObject');
const ObjectDetectionService = require('./ObjectDetectionService');
const GeminiService = require('./GeminiService');
const RecurringObjectService = require('./RecurringObjectService');
const logger = require('../utils/logger');

const EnvironmentalContextService = {
  /**
   * Explicitly triggered camera scan to analyze environmental scene and match belongings
   */
  async analyzeScene({ patientId, imageBase64, roomHint = 'Living Space', simulateObject = null }) {
    logger.info(`[EnvironmentalContextService] Explicit camera scene analysis triggered for patient ${patientId} in ${roomHint}`);

    let sceneDescription = `Camera view of ${roomHint}.`;
    let rawDetections = [];

    // 1. If Gemini Vision available, extract natural scene description + objects
    if (GeminiService.isAvailable() && imageBase64) {
      try {
        const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
        const prompt = `You are a cognitive assistance vision assistant. Analyze this camera frame of a domestic environment (${roomHint}).
Provide:
1. A factual, respectful description of the visible surface or room (1-2 sentences). Do NOT guess medical or emotional states.
2. An array of visible domestic items (e.g. glasses, keys, wallet, phone, mug, medicine organizer, book).

Return ONLY valid JSON:
{
  "scene_description": "A wooden table surface with a desk lamp, a ceramic coffee mug, and a pair of reading glasses.",
  "detected_objects": [
    { "label": "Reading Glasses", "confidence": 0.92, "visual_features": "Tortoiseshell frame near desk lamp" }
  ]
}`;
        const model = GeminiService.client.getGenerativeModel({ model: GeminiService.modelName });
        const result = await model.generateContent([
          prompt,
          { inlineData: { data: cleanBase64, mimeType: 'image/jpeg' } }
        ]);

        const text = result.response.text();
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          sceneDescription = parsed.scene_description || sceneDescription;
          rawDetections = parsed.detected_objects || [];
        }
      } catch (err) {
        logger.warn(`[EnvironmentalContextService] Gemini vision fallback: ${err.message}`);
      }
    }

    // 2. Fallback heuristic detection / mock image simulation
    if (rawDetections.length === 0) {
      const detected = ObjectDetectionService._detectHeuristicObjects(imageBase64, roomHint);
      rawDetections = detected.map(d => ({
        label: d.label,
        confidence: d.confidence || 0.88,
        visual_features: d.description || `${d.label} in ${roomHint}`
      }));
      if (simulateObject) {
        rawDetections.push({
          label: simulateObject,
          confidence: 0.91,
          visual_features: `${simulateObject} placed clearly in view`
        });
      }
      sceneDescription = `Surface view in ${roomHint} with everyday household furnishings and items.`;
    }

    // 3. Compare detected items with patient's registered belongings in SQLite
    const trackedBelongings = TrackedObject.findAllByPatientId(patientId);
    const matchedBelongings = [];
    const narrativeSentences = [];

    for (const det of rawDetections) {
      // Find matching tracked object
      const matched = trackedBelongings.find(obj => {
        const oName = obj.object_name.toLowerCase();
        const dName = det.label.toLowerCase();
        return oName.includes(dName) || dName.includes(oName) ||
          (dName.includes('glasses') && oName.includes('glasses')) ||
          (dName.includes('key') && oName.includes('key')) ||
          (dName.includes('pill') && oName.includes('pill'));
      });

      if (matched) {
        // Calculate recurring frequency stats
        const frequentLocation = RecurringObjectService.calculateFrequentLocation(matched.id);

        const record = {
          object_id: matched.id,
          object_name: matched.object_name,
          current_detection: {
            detected: true,
            observed_at: new Date().toISOString(),
            room_context: roomHint,
            confidence: det.confidence,
            visual_details: det.visual_features
          },
          historical_last_location: {
            location: matched.current_location,
            last_seen_at: matched.last_seen_at
          },
          most_frequent_location: frequentLocation
        };

        matchedBelongings.push(record);

        narrativeSentences.push(
          `Current visual detection shows an item resembling your "${matched.object_name}" in ${roomHint} (${Math.round(det.confidence * 100)}% confidence). ` +
          `Your historical database record shows it was last recorded at "${matched.current_location}"${matched.last_seen_at ? ' on ' + matched.last_seen_at : ''}. ` +
          `Historically, your most frequent recorded location for this item is "${frequentLocation.location}" (${frequentLocation.observation_count} sightings).`
        );
      }
    }

    // 4. Save scan to database for environmental audit history
    const scan = EnvironmentalScan.create({
      patientId,
      sceneDescription,
      detectedObjects: rawDetections,
      detectedBelongings: matchedBelongings,
      roomHint
    });

    const overallNarrative = narrativeSentences.length > 0
      ? narrativeSentences.join('\n\n')
      : `I analyzed the camera scene in ${roomHint}. I can see: ${rawDetections.map(d => d.label).join(', ') || 'no prominent belongings'}. No specific tracked belongings were positively matched in this frame.`;

    return {
      scan_id: scan.id,
      scene_description: sceneDescription,
      room_hint: roomHint,
      detected_objects: rawDetections,
      matched_belongings: matchedBelongings,
      narrative: overallNarrative,
      created_at: scan.created_at,
      disclaimer: 'Environmental context awareness is explicitly activated by user command. Masthishq strictly does not perform continuous surveillance and does not infer medical or emotional conditions.'
    };
  },

  /**
   * Retrieves past environmental scan records
   */
  async getScanHistory(patientId, limit = 20) {
    return EnvironmentalScan.findAllByPatientId(patientId, limit);
  }
};

module.exports = EnvironmentalContextService;
