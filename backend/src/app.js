const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const config = require('./config');
const apiRoutes = require('./routes/api');
const { rateLimiter, authRateLimiter, aiRateLimiter } = require('./middleware/rateLimiter');
const { errorHandler } = require('./middleware/errorHandler');
const { errorResponse } = require('./utils/response');

const app = express();

// Secure HTTP Headers
app.use(helmet({
  contentSecurityPolicy: false, // Allow inline styles & local fonts
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

// CORS Configuration - Allows configured frontend origin or local access
const allowedOrigins = (config.nodeEnv === 'production' && config.frontendUrl)
  ? config.frontendUrl.split(',').map(o => o.trim())
  : '*';

app.use(cors({
  origin: allowedOrigins,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Patient-Id']
}));

// Body Parsers with safe request size bounds
app.use(express.json({ limit: '6mb' }));
app.use(express.urlencoded({ extended: true, limit: '6mb' }));

// Dedicated Rate Limiters
app.use('/api/auth/login', authRateLimiter());
app.use('/api/auth/register', authRateLimiter());
app.use('/api/ai', aiRateLimiter());
app.use('/api', rateLimiter());

// Mount API Endpoints
app.use('/api', apiRoutes);

// Secure static uploads serving with nosniff header
app.use('/uploads', express.static(config.uploadDir, {
  dotfiles: 'ignore',
  index: false,
  maxAge: '1d',
  setHeaders: (res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
  }
}));

// Also serve the static frontend files directly if requested through this server
const frontendStaticPath = path.resolve(__dirname, '../../frontend');
app.use(express.static(frontendStaticPath));

// 404 Handler for undefined API routes
app.use('/api/*', (req, res) => {
  return errorResponse(res, `API route '${req.originalUrl}' not found`, 404);
});

// Centralized Error Handler
app.use(errorHandler);

module.exports = app;
