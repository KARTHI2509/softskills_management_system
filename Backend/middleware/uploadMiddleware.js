const multer = require('multer');
const path = require('path');
const fs = require('fs');

const UPLOADS_DIR = path.join(__dirname, '../uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '');
    const safeBase = file.fieldname.replace(/[^a-z0-9_-]/gi, '');
    cb(null, `${safeBase}-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`);
  }
});

const RESUME_MIMES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'text/plain'
]);
const RESUME_EXTS = new Set(['.pdf', '.docx', '.doc', '.txt']);

const MEDIA_MIMES = new Set(['video/webm', 'video/mp4', 'audio/webm', 'audio/ogg', 'audio/mpeg']);
const MEDIA_EXTS = new Set(['.webm', '.mp4', '.ogg', '.mp3']);

const resumeUpload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (RESUME_MIMES.has(file.mimetype) && RESUME_EXTS.has(ext)) {
      return cb(null, true);
    }
    return cb(new Error('Only PDF, DOCX, DOC, or TXT resume files up to 5 MB are allowed'));
  }
});

const mediaUpload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (MEDIA_MIMES.has(file.mimetype) && MEDIA_EXTS.has(ext)) {
      return cb(null, true);
    }
    return cb(new Error('Only WebM/MP4/OGG media files up to 25 MB are allowed'));
  }
});

module.exports = {
  UPLOADS_DIR,
  resumeUpload,
  mediaUpload
};
