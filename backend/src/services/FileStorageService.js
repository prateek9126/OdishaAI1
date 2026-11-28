const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const config = require('../config');
const logger = require('../utils/logger');

const ALLOWED_MIME_TYPES = new Map([
  ['image/jpeg', 'jpg'],
  ['image/jpg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp']
]);

const FileStorageService = {
  /**
   * Ensures the uploads directory exists
   */
  ensureUploadDir() {
    if (!fs.existsSync(config.uploadDir)) {
      fs.mkdirSync(config.uploadDir, { recursive: true });
    }
  },

  /**
   * Validates and saves an uploaded image from a base64 Data URI
   * @param {number} patientId
   * @param {string} dataUri - e.g. "data:image/jpeg;base64,..."
   * @returns {{ relativeUrl: string, filename: string, mimeType: string, sizeBytes: number }}
   */
  saveImage(patientId, dataUri) {
    if (!dataUri || typeof dataUri !== 'string') {
      throw new Error('Image data must be a valid base64 data URI string.');
    }

    const matches = dataUri.match(/^data:([a-zA-Z0-9\/\-.+]+);base64,(.+)$/);
    if (!matches || matches.length !== 3) {
      throw new Error('Invalid image format. Expected a base64 encoded image (JPEG, PNG, or WebP).');
    }

    const claimedMime = matches[1].toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(claimedMime)) {
      throw new Error(`Unsupported image format: ${claimedMime}. Only JPEG, PNG, and WebP images are allowed.`);
    }

    const base64Data = matches[2];
    const buffer = Buffer.from(base64Data, 'base64');

    // 1. Validate file size
    if (buffer.length > config.maxUploadSizeBytes) {
      const maxMb = (config.maxUploadSizeBytes / (1024 * 1024)).toFixed(1);
      throw new Error(`Image size exceeds the maximum allowed limit of ${maxMb}MB.`);
    }

    // 2. Binary magic byte validation (prevents disguised executables / malicious payloads)
    const detected = this._detectFormatFromMagicBytes(buffer);
    if (!detected) {
      throw new Error('Image header validation failed. Uploaded file fails image binary signature verification.');
    }

    const ext = detected.ext;
    const mimeType = detected.mimeType;

    this.ensureUploadDir();

    // 3. Generate safe server-side filename (never use client-provided filename)
    const safeFilename = `patient_${patientId}_${crypto.randomUUID()}.${ext}`;
    const destinationPath = path.join(config.uploadDir, safeFilename);

    // Path traversal guard
    const normalizedDest = path.normalize(destinationPath);
    if (!normalizedDest.startsWith(path.normalize(config.uploadDir))) {
      throw new Error('Illegal file destination path detected.');
    }

    fs.writeFileSync(destinationPath, buffer);
    logger.info(`[FileStorageService] Saved secure media: ${safeFilename} (${buffer.length} bytes)`);

    return {
      relativeUrl: `/uploads/${safeFilename}`,
      filename: safeFilename,
      mimeType,
      sizeBytes: buffer.length
    };
  },

  /**
   * Safely deletes an uploaded file from disk
   * @param {string} fileUrl - e.g. "/uploads/patient_1_abcd.jpg"
   */
  deleteFile(fileUrl) {
    if (!fileUrl || typeof fileUrl !== 'string') return false;

    try {
      // Extract safe basename only to prevent directory traversal
      const safeBasename = path.basename(fileUrl);
      const filePath = path.join(config.uploadDir, safeBasename);

      // Verify resolved path resides within uploads directory
      const normalizedPath = path.normalize(filePath);
      if (!normalizedPath.startsWith(path.normalize(config.uploadDir))) {
        logger.warn(`[FileStorageService] Prevented directory traversal attempt on delete: ${fileUrl}`);
        return false;
      }

      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
        logger.info(`[FileStorageService] Deleted media file: ${safeBasename}`);
        return true;
      }
    } catch (err) {
      logger.warn(`[FileStorageService] Error deleting file ${fileUrl}: ${err.message}`);
    }
    return false;
  },

  /**
   * Deletes all media files associated with a patient upon account deletion
   * @param {number} patientId
   */
  deletePatientFiles(patientId) {
    try {
      this.ensureUploadDir();
      const files = fs.readdirSync(config.uploadDir);
      const prefix = `patient_${patientId}_`;

      let count = 0;
      for (const file of files) {
        if (file.startsWith(prefix)) {
          const filePath = path.join(config.uploadDir, file);
          fs.unlinkSync(filePath);
          count++;
        }
      }

      if (count > 0) {
        logger.info(`[FileStorageService] Cleaned up ${count} uploaded file(s) for patient ${patientId}`);
      }
      return count;
    } catch (err) {
      logger.error(`[FileStorageService] Error cleaning patient files: ${err.message}`);
      return 0;
    }
  },

  /**
   * Internal magic byte detector & validator
   * Returns detected { ext, mimeType } or null if invalid/unsupported
   */
  _detectFormatFromMagicBytes(buffer) {
    if (!buffer || buffer.length < 4) return null;

    // JPEG starts with 0xFF 0xD8 0xFF
    if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) {
      return { ext: 'jpg', mimeType: 'image/jpeg' };
    }

    // PNG starts with 0x89 'P' 'N' 'G'
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) {
      return { ext: 'png', mimeType: 'image/png' };
    }

    // WebP starts with 'RIFF' and has 'WEBP' at offset 8
    if (buffer.length >= 12) {
      const riff = buffer.toString('ascii', 0, 4);
      const webp = buffer.toString('ascii', 8, 12);
      if (riff === 'RIFF' && webp === 'WEBP') {
        return { ext: 'webp', mimeType: 'image/webp' };
      }
    }

    return null;
  },

  _verifyMagicBytes(buffer, ext) {
    const detected = this._detectFormatFromMagicBytes(buffer);
    return detected ? detected.ext === ext : false;
  }
};

module.exports = FileStorageService;
