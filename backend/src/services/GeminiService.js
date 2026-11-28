const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('../config');
const logger = require('../utils/logger');

class GeminiService {
  constructor() {
    this.apiKey = config.geminiApiKey || '';
    this.modelName = config.geminiModel || 'gemini-1.5-flash';
    this.embeddingModelName = config.geminiEmbeddingModel || 'text-embedding-004';
    this.client = null;
    this.timeoutMs = 8000; // 8 second request timeout (Phase 8 Reliability)

    // In-memory safe TTL cache for embeddings and semantic queries
    this.cache = new Map();
    this.maxCacheSize = 250;
    this.cacheTTL = 15 * 60 * 1000; // 15 minutes

    // Operational performance & reliability metrics (Strictly Non-Sensitive)
    this.metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      timedOutRequests: 0,
      cacheHits: 0,
      localFallbacks: 0,
      totalLatencyMs: 0
    };

    if (this.apiKey) {
      try {
        this.client = new GoogleGenerativeAI(this.apiKey);
        logger.info(`[GeminiService] Initialized with model: ${this.modelName}`);
      } catch (err) {
        logger.warn(`[GeminiService] Failed to initialize GoogleGenerativeAI client: ${err.message}`);
      }
    } else {
      logger.info('[GeminiService] No GEMINI_API_KEY detected. Running in grounded local retrieval mode.');
    }
  }

  isAvailable() {
    return Boolean(this.client && this.apiKey);
  }

  /**
   * Retrieves non-sensitive operational telemetry
   */
  getOperationalMetrics() {
    const avgLatency = this.metrics.successfulRequests > 0
      ? Math.round(this.metrics.totalLatencyMs / this.metrics.successfulRequests)
      : 0;

    return {
      model: this.modelName,
      is_remote_available: this.isAvailable(),
      total_requests: this.metrics.totalRequests,
      successful_requests: this.metrics.successfulRequests,
      timed_out_requests: this.metrics.timedOutRequests,
      cache_hits: this.metrics.cacheHits,
      local_fallbacks: this.metrics.localFallbacks,
      avg_latency_ms: avgLatency,
      cache_entries_count: this.cache.size,
      privacy_note: 'Telemetry tracks request counts and performance latencies only. No patient memory texts or identities are logged.'
    };
  }

  /**
   * Generates a grounded conversational response given patient evidence context
   */
  async generateChatResponse({ prompt, contextEvidence = [], imageBase64 = null, imageMime = 'image/jpeg', language = 'en' }) {
    const lang = (language || 'en').toLowerCase();
    const startTime = Date.now();
    this.metrics.totalRequests++;

    const systemPrompt = `You are Masthishq, a compassionate, respectful cognitive memory assistant for an individual experiencing memory difficulties (Eleanor Vance).

CRITICAL OPERATIONAL RULES:
1. Ground your response STRICTLY and SOLELY in the RETRIEVED EVIDENCE below.
2. NEVER invent, hallucinate, or fabricate personal memories, relationships, places, times, or events.
3. If the provided evidence is empty or does not directly answer the user's inquiry, state gently and clearly that you do not have verified records on this topic, and recommend confirming with their authorized caregiver (Sarah Jenkins).
4. Keep sentences concise, reassuring, and easy to understand for someone with memory challenges.
5. Provide the response in the requested language: ${lang === 'hi' ? 'Hindi (हिन्दी)' : (lang === 'or' ? 'Odia (ଓଡ଼ିଆ)' : 'English')}.

RETRIEVED EVIDENCE FROM VERIFIED MEMORY GRAPH:
${contextEvidence.length > 0 ? contextEvidence.map((e, idx) => `[Evidence ${idx + 1}] (${e.type} | Status: ${e.verification_status || 'verified'}): ${e.content}`).join('\n') : 'No matching verified evidence found.'}
`;

    // 1. If Gemini client is active, call Google Gemini API with timeout & retry
    if (this.isAvailable()) {
      try {
        const model = this.client.getGenerativeModel({
          model: this.modelName,
          systemInstruction: systemPrompt
        });

        const contents = [];
        if (imageBase64) {
          const cleanBase64 = imageBase64.replace(/^data:image\/\w+;base64,/, '');
          contents.push({
            inlineData: {
              data: cleanBase64,
              mimeType: imageMime
            }
          });
        }
        contents.push(prompt);

        // Execute with timeout race
        const result = await this._callWithTimeout(model.generateContent(contents), this.timeoutMs);
        const responseText = result.response.text();

        const latency = Date.now() - startTime;
        this.metrics.successfulRequests++;
        this.metrics.totalLatencyMs += latency;

        return {
          response: responseText.trim(),
          grounded: contextEvidence.length > 0,
          source: 'gemini',
          model: this.modelName,
          language: lang,
          latency_ms: latency
        };
      } catch (err) {
        if (err.message && err.message.includes('timed out')) {
          this.metrics.timedOutRequests++;
          logger.warn(`[GeminiService] Request timed out after ${this.timeoutMs}ms. Falling back to local grounded synthesis.`);
        } else {
          logger.warn(`[GeminiService] API call failed (${err.message}). Falling back to local evidence synthesis.`);
        }
      }
    }

    // 2. High-fidelity Grounded Local Synthesis Fallback
    this.metrics.localFallbacks++;
    const fallbackResult = this._synthesizeLocalGroundedResponse({ prompt, contextEvidence, language: lang });
    fallbackResult.latency_ms = Date.now() - startTime;
    return fallbackResult;
  }

  /**
   * Promise timeout wrapper
   */
  _callWithTimeout(promise, ms) {
    return Promise.race([
      promise,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error(`Gemini API request timed out after ${ms}ms`)), ms)
      )
    ]);
  }

  /**
   * Fallback synthesis strictly grounded in retrieved evidence
   */
  _synthesizeLocalGroundedResponse({ prompt, contextEvidence, language }) {
    const q = (prompt || '').toLowerCase();

    if (!contextEvidence || contextEvidence.length === 0) {
      if (language === 'hi') {
        return {
          response: 'मुझे आपकी मेमोरी में इस सवाल का जवाब देने के लिए पर्याप्त सत्यापित जानकारी नहीं मिली।',
          grounded: false,
          source: 'local_grounded_engine',
          language
        };
      }
      if (language === 'or') {
        return {
          response: 'ଏହି ପ୍ରଶ୍ନର ଉତ୍ତର ଦେବା ପାଇଁ ମୋତେ ଆପଣଙ୍କ ସ୍ମୃତିରେ ଯଥେଷ୍ଟ ପ୍ରମାଣିତ ତଥ୍ୟ ମିଳିଲା ନାହିଁ।',
          grounded: false,
          source: 'local_grounded_engine',
          language
        };
      }
      return {
        response: 'I could not find enough verified information to answer that question.',
        grounded: false,
        source: 'local_grounded_engine',
        language
      };
    }

    // Grounded synthesis from primary evidence
    const primary = contextEvidence[0];
    let reply = '';

    if (language === 'hi') {
      if (primary.type === 'person') {
        reply = `यह ${primary.name || 'आपके परिचित'} हैं, जो आपके ${primary.relationship || 'परिवार के सदस्य'} हैं। ${primary.content}`;
      } else if (primary.type === 'object') {
        reply = `आपकी वस्तु (${primary.name || 'वस्तु'}) का अंतिम ज्ञात स्थान: ${primary.location || primary.content}।`;
      } else {
        reply = `${primary.content}`;
      }
    } else if (language === 'or') {
      if (primary.type === 'person') {
        reply = `ଏହା ${primary.name || 'ଆପଣଙ୍କ ପରିଚିତ'} ଅଟନ୍ତି, ଯିଏ ଆପଣଙ୍କର ${primary.relationship || 'ପରିବାର ସଦସ୍ୟ'}। ${primary.content}`;
      } else if (primary.type === 'object') {
        reply = `ଆପଣଙ୍କର ଜିନିଷ (${primary.name || 'ଜିନିଷ'}) ଶେଷ ଥର ଏଠାରେ ଦେଖାଯାଇଥିଲା: ${primary.location || primary.content}।`;
      } else {
        reply = `${primary.content}`;
      }
    } else {
      if (primary.type === 'person') {
        reply = `This is ${primary.name}, your ${primary.relationship}. ${primary.content}`;
      } else if (primary.type === 'object') {
        reply = `Your ${primary.name || 'belonging'} was last recorded at: ${primary.location || primary.content}.`;
      } else if (primary.type === 'reminders') {
        reply = `Here is your scheduled care routine: ${primary.content}`;
      } else {
        reply = `${primary.content}`;
      }
    }

    return {
      response: reply,
      grounded: true,
      source: 'local_grounded_engine',
      language
    };
  }

  /**
   * Generates text embedding vectors with caching & fallback
   */
  async getEmbedding(text) {
    if (!text || typeof text !== 'string') {
      return this._generateLocalSemanticEmbedding('');
    }

    // Check safe cache
    const cacheKey = `emb_${text.trim().toLowerCase()}`;
    const cached = this.cache.get(cacheKey);
    if (cached && (Date.now() - cached.timestamp < this.cacheTTL)) {
      this.metrics.cacheHits++;
      return cached.vector;
    }

    let vector = null;
    if (this.isAvailable()) {
      try {
        const model = this.client.getGenerativeModel({ model: this.embeddingModelName });
        const result = await this._callWithTimeout(model.embedContent(text), this.timeoutMs);
        if (result && result.embedding && result.embedding.values) {
          vector = result.embedding.values;
        }
      } catch (err) {
        logger.warn(`[GeminiService] Remote embedding failed (${err.message}). Using local semantic embedding.`);
      }
    }

    if (!vector) {
      vector = this._generateLocalSemanticEmbedding(text);
    }

    // Store in cache with eviction
    if (this.cache.size >= this.maxCacheSize) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }
    this.cache.set(cacheKey, { vector, timestamp: Date.now() });

    return vector;
  }

  /**
   * High-dimensional normalized term-hash semantic embedding for portable local vector search
   */
  _generateLocalSemanticEmbedding(text) {
    const dim = 128;
    const vector = new Array(dim).fill(0);
    const STOP_WORDS = new Set([
      'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'in', 'to', 'for', 'of', 'or', 'by',
      'what', 'who', 'where', 'when', 'how', 'why', 'this', 'that', 'my', 'your', 'his', 'her',
      'with', 'from', 'as', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had',
      'do', 'does', 'did', 'but', 'not', 'so', 'can', 'could', 'would', 'should', 'all', 'any'
    ]);

    const tokens = (text || '')
      .toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(t => t.length > 2 && !STOP_WORDS.has(t));

    if (tokens.length === 0) return vector;

    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      let hash = 0;
      for (let j = 0; j < token.length; j++) {
        hash = ((hash << 5) - hash + token.charCodeAt(j)) | 0;
      }
      const idx = Math.abs(hash) % dim;
      vector[idx] += 1.0;
    }

    // L2 Normalize
    let norm = 0;
    for (let k = 0; k < dim; k++) {
      norm += vector[k] * vector[k];
    }
    norm = Math.sqrt(norm);
    if (norm > 0) {
      for (let k = 0; k < dim; k++) {
        vector[k] = vector[k] / norm;
      }
    }

    return vector;
  }
}

module.exports = new GeminiService();
