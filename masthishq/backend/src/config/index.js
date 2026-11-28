const path = require('path');
const dotenv = require('dotenv');

// Load environment variables from .env file
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const config = {
  port: parseInt(process.env.PORT || '5000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: process.env.JWT_SECRET || 'fallback_development_secret_key_masthishq_32ch',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  databasePath: process.env.DATABASE_PATH
    ? path.resolve(__dirname, '../../', process.env.DATABASE_PATH)
    : path.resolve(__dirname, '../../database/masthishq.db'),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:8000',
  uploadDir: process.env.UPLOAD_DIR
    ? path.resolve(__dirname, '../../', process.env.UPLOAD_DIR)
    : path.resolve(__dirname, '../../uploads'),
  maxUploadSizeBytes: parseInt(process.env.MAX_UPLOAD_SIZE_BYTES || '5242880', 10), // 5MB limit
  rateLimitWindowMs: 15 * 60 * 1000, // 15 minutes
  rateLimitMaxRequests: 400, // max 400 requests per 15 min window
  rateLimitAuthMax: parseInt(process.env.RATE_LIMIT_AUTH_MAX || '20', 10), // 20 login/register attempts per 15 min
  rateLimitAiMax: parseInt(process.env.RATE_LIMIT_AI_MAX || '40', 10), // 40 AI requests per minute
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-1.5-flash',
  geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'text-embedding-004'
};

module.exports = config;
