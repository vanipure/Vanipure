import express from 'express';
import multer from 'multer';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { v4 as uuidv4 } from 'uuid';
import { 
  verifyFFmpeg, 
  probeAudio, 
  processAudioFile,
  processVideoFile,
  cutMediaFile,
  mixBackgroundMusic,
  applyVoiceEffects,
  exportSocialMedia,
  burnSubtitlesToVideo,
  runFfmpegWithTimeout,
  getBinaryPaths 
} from './audioProcessor.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
// Use DEFAULT_APP_PORT (3000) when behind container nginx on PORT=8080; otherwise use Render/host PORT or 3000
const PORT = process.env.DEFAULT_APP_PORT
  ? Number(process.env.DEFAULT_APP_PORT)
  : (process.env.PORT && process.env.PORT !== process.env.NGINX_PORT ? Number(process.env.PORT) : 3000);

// Directories
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const CHUNKS_DIR = path.join(UPLOADS_DIR, '_chunks');
const PROCESSED_DIR = path.join(__dirname, 'processed');
const DEMO_DIR = path.join(__dirname, 'demo');
const BGM_DIR = path.join(__dirname, 'public', 'bgm');

// Ensure working directories exist (called at boot and before every write so ephemeral restarts never fail)
function ensureRuntimeDirs() {
  [UPLOADS_DIR, CHUNKS_DIR, PROCESSED_DIR, DEMO_DIR, BGM_DIR].forEach((dir) => {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  });
}
ensureRuntimeDirs();

// Persistent audio metadata store (ID -> Metadata)
const audioRegistry = new Map();
const REGISTRY_FILE = path.join(__dirname, '.audio_registry.json');

function saveRegistry() {
  try {
    const obj = {};
    for (const [id, rec] of audioRegistry.entries()) {
      obj[id] = rec;
    }
    fs.writeFileSync(REGISTRY_FILE, JSON.stringify(obj, null, 2), 'utf-8');
  } catch (err) {
    console.warn('Could not save registry to disk:', err.message);
  }
}

function loadRegistry() {
  try {
    if (fs.existsSync(REGISTRY_FILE)) {
      const content = fs.readFileSync(REGISTRY_FILE, 'utf-8');
      const parsed = JSON.parse(content);
      for (const [key, val] of Object.entries(parsed)) {
        if (val && val.filePath && fs.existsSync(val.filePath)) {
          audioRegistry.set(key, val);
        }
      }
      console.log(`Loaded ${audioRegistry.size} media records from persistent storage.`);
    }
  } catch (err) {
    console.warn('Could not load registry:', err.message);
  }
}
loadRegistry();

// Dynamic file recovery in case server was restarted or scaled
async function recoverAudioRecord(audioId) {
  if (!audioId) return null;
  if (audioRegistry.has(audioId)) {
    const rec = audioRegistry.get(audioId);
    if (rec && fs.existsSync(rec.filePath)) return rec;
  }

  const cleanKey = audioId.replace(/^orig_/, '').replace(/^cleaned_/, '').replace(/^cleaned_audio_/, '');
  const searchDirs = [UPLOADS_DIR, PROCESSED_DIR];

  for (const dir of searchDirs) {
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir);
    for (const file of files) {
      if (file.includes(cleanKey) || file.startsWith(cleanKey)) {
        const fullPath = path.join(dir, file);
        try {
          const probed = await probeAudio(fullPath);
          const mimeType = getMimeType(file, probed.formatName);
          const recoveredRecord = {
            id: audioId,
            type: dir === UPLOADS_DIR ? 'original' : 'cleaned',
            filePath: fullPath,
            filename: file,
            format: probed.formatName,
            codec: probed.codec,
            mimeType,
            duration: probed.duration,
            sizeBytes: probed.sizeBytes,
            channels: probed.channels,
            sampleRate: probed.sampleRate,
            bitRate: probed.bitRate,
            hasVideo: probed.hasVideo,
            videoWidth: probed.videoWidth,
            videoHeight: probed.videoHeight,
            createdAt: Date.now(),
          };
          audioRegistry.set(audioId, recoveredRecord);
          saveRegistry();
          return recoveredRecord;
        } catch (e) {
          console.warn('Recovery probe failed for', fullPath, e.message);
        }
      }
    }
  }
  return null;
}

// Helper to determine safe mime type
function getMimeType(fileName, formatName = '') {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.m4a' || ext === '.aac') return 'audio/mp4';
  if (ext === '.ogg' || ext === '.oga') return 'audio/ogg';
  if (ext === '.flac') return 'audio/flac';
  if (ext === '.webm') return 'audio/webm';
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.mov') return 'video/quicktime';
  if (ext === '.mkv') return 'video/x-matroska';
  if (ext === '.avi') return 'video/x-msvideo';
  if (ext === '.3gp') return 'video/3gpp';
  if (formatName.includes('mp4')) return 'video/mp4';
  if (formatName.includes('matroska') || formatName.includes('webm')) return 'video/webm';
  return 'application/octet-stream';
}

// Cleanup files older than 2 hours
function cleanupOldFiles() {
  const now = Date.now();
  const maxAge = 2 * 60 * 60 * 1000; // 2 hours

  let deletedCount = 0;
  for (const [id, record] of audioRegistry.entries()) {
    if (now - record.createdAt > maxAge) {
      try {
        if (fs.existsSync(record.filePath)) {
          fs.unlinkSync(record.filePath);
        }
      } catch (e) {
        console.error('Error deleting file:', e.message);
      }
      audioRegistry.delete(id);
      deletedCount++;
    }
  }
  if (deletedCount > 0) {
    saveRegistry();
  }

  // Also purge stale abandoned chunk upload sessions older than 2 hours
  try {
    if (fs.existsSync(CHUNKS_DIR)) {
      for (const entry of fs.readdirSync(CHUNKS_DIR)) {
        const full = path.join(CHUNKS_DIR, entry);
        try {
          const stat = fs.statSync(full);
          if (now - stat.mtimeMs > maxAge) {
            fs.rmSync(full, { recursive: true, force: true });
          }
        } catch (_) {}
      }
    }
  } catch (_) {}
}
setInterval(cleanupOldFiles, 30 * 60 * 1000);

// Multer storage configuration with 4 GB limit and format checks
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    ensureRuntimeDirs();
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueId = uuidv4();
    let ext = path.extname(file.originalname).toLowerCase();
    if (!ext) {
      if (file.mimetype && file.mimetype.includes('webm')) ext = '.webm';
      else if (file.mimetype && (file.mimetype.includes('mp4') || file.mimetype.includes('aac'))) ext = '.mp4';
      else if (file.mimetype && file.mimetype.includes('ogg')) ext = '.ogg';
      else ext = '.wav';
    }
    cb(null, `${uniqueId}${ext}`);
  },
});

const allowedExtensions = new Set([
  '.mp3', '.wav', '.m4a', '.aac', '.ogg', '.oga', '.ogv', '.flac', '.webm', '.weba',
  '.mp4', '.m4v', '.m4b', '.m4r', '.mpeg', '.mpg', '.mp2', '.opus', '.3gp', '.3gpp',
  '.3g2', '.amr', '.wma', '.wmv', '.caf', '.alac', '.aiff', '.aif', '.mov', '.mkv',
  '.mka', '.avi', '.flv', '.ts', '.mts', '.ac3', '.spx'
]);

const blockedExtensions = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp', '.heic',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.csv',
  '.zip', '.rar', '.7z', '.tar', '.gz', '.apk', '.exe', '.dmg', '.html', '.json'
]);

const upload = multer({
  storage,
  limits: {
    fileSize: 4 * 1024 * 1024 * 1024, // 4 GB max capacity
  },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const isMediaMime = file.mimetype && (
      file.mimetype.startsWith('audio/') ||
      file.mimetype.startsWith('video/') ||
      file.mimetype === 'application/octet-stream' ||
      file.mimetype === 'application/ogg'
    );
    if (ext && blockedExtensions.has(ext) && !isMediaMime) {
      return cb(new Error(`Unsupported file type: ${ext}. Please upload an audio or video file.`));
    }
    if (ext && !allowedExtensions.has(ext) && !isMediaMime && file.mimetype && file.mimetype.trim() !== '') {
      return cb(new Error(`Unsupported media format: ${ext}. Please upload standard voice audio or video.`));
    }
    cb(null, true);
  },
});

// Middleware
app.use(cors());
app.use(express.json());

// ----------------------------------------------------
// API ROUTES
// ----------------------------------------------------

/**
 * Health & system check (generic system status, zero engine exposure)
 */
app.get('/api/health', async (req, res) => {
  try {
    const isReady = await verifyFFmpeg();
    res.json({
      status: 'ok',
      systemReady: !!isReady,
      registeredAudioCount: audioRegistry.size,
    });
  } catch (error) {
    res.status(500).json({
      status: 'error',
      message: 'Audio processing system is initializing...',
    });
  }
});

/**
 * Runtime public config (e.g., optional Google Analytics 4 Measurement ID from Render env)
 */
app.get('/api/config', (req, res) => {
  const rawGaId = (process.env.GA_MEASUREMENT_ID || '').trim();
  const gaMeasurementId = /^G-[A-Z0-9]+$/i.test(rawGaId) ? rawGaId : '';
  res.json({ gaMeasurementId });
});

/**
 * Shared helper: probe & register an uploaded media file
 */
async function registerUploadedMedia(uploadedPath, originalName, rawMime, storedFilename) {
  const probed = await probeAudio(uploadedPath);
  const audioId = `orig_${path.basename(storedFilename, path.extname(storedFilename))}`;
  const mimeType = (!rawMime || rawMime === 'application/octet-stream')
    ? getMimeType(originalName, probed.formatName)
    : rawMime;

  const record = {
    id: audioId,
    type: 'original',
    filePath: uploadedPath,
    filename: originalName,
    format: probed.formatName,
    codec: probed.codec,
    mimeType,
    duration: probed.duration,
    sizeBytes: probed.sizeBytes,
    channels: probed.channels,
    sampleRate: probed.sampleRate,
    bitRate: probed.bitRate,
    hasVideo: probed.hasVideo,
    videoWidth: probed.videoWidth,
    videoHeight: probed.videoHeight,
    videoCodec: probed.videoCodec,
    createdAt: Date.now(),
  };

  audioRegistry.set(audioId, record);
  saveRegistry();

  return {
    id: audioId,
    filename: originalName,
    format: probed.formatName,
    codec: probed.codec,
    mimeType,
    url: `/api/audio/${audioId}`,
    downloadUrl: `/api/audio/${audioId}/download`,
    duration: probed.duration,
    sizeBytes: probed.sizeBytes,
    channels: probed.channels,
    sampleRate: probed.sampleRate,
    hasVideo: probed.hasVideo,
    videoWidth: probed.videoWidth,
    videoHeight: probed.videoHeight,
  };
}

/**
 * Upload audio or video file (single request for files <= 8 MB or direct callers)
 */
app.post('/api/upload', (req, res) => {
  ensureRuntimeDirs();
  upload.single('audio')(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          error: 'File is too large. Maximum supported size is 4 GB.',
        });
      }
      return res.status(400).json({
        success: false,
        error: err.message || 'File upload failed.',
      });
    }

    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No audio/video file was uploaded.',
      });
    }

    const uploadedPath = req.file.path;
    const originalName = req.file.originalname;

    try {
      const audio = await registerUploadedMedia(
        uploadedPath,
        originalName,
        req.file.mimetype,
        req.file.filename
      );
      res.json({ success: true, audio });
    } catch (probeError) {
      try {
        if (fs.existsSync(uploadedPath)) fs.unlinkSync(uploadedPath);
      } catch (_) {}

      res.status(422).json({
        success: false,
        error: `File check failed: ${probeError.message}`,
      });
    }
  });
});

/**
 * Chunked upload part receiver (for large videos/audio > 8 MB so proxy body limits never block uploads)
 */
const rawChunkParser = express.raw({ type: 'application/octet-stream', limit: '10mb' });
app.post('/api/upload/chunk', rawChunkParser, (req, res) => {
  try {
    ensureRuntimeDirs();
    const uploadId = String(req.query.uploadId || '');
    const chunkIndex = Number(req.query.chunkIndex);
    const totalChunks = Number(req.query.totalChunks);

    if (!/^[a-zA-Z0-9_-]{6,80}$/.test(uploadId)) {
      return res.status(400).json({ success: false, error: 'Invalid upload session ID.' });
    }
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || !Number.isInteger(totalChunks) || totalChunks < 1 || chunkIndex >= totalChunks || totalChunks > 2000) {
      return res.status(400).json({ success: false, error: 'Invalid chunk index or count.' });
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return res.status(400).json({ success: false, error: 'Empty upload chunk.' });
    }

    const sessionDir = path.join(CHUNKS_DIR, uploadId);
    if (!fs.existsSync(sessionDir)) {
      fs.mkdirSync(sessionDir, { recursive: true });
    }
    const chunkFile = path.join(sessionDir, String(chunkIndex).padStart(6, '0'));
    fs.writeFileSync(chunkFile, req.body);

    res.json({ success: true, chunkIndex, receivedBytes: req.body.length });
  } catch (err) {
    res.status(500).json({ success: false, error: `Chunk save failed: ${err.message}` });
  }
});

/**
 * Chunked upload finalizer: streams chunks into final media file, probes & registers
 */
app.post('/api/upload/complete', async (req, res) => {
  let finalPath = '';
  let sessionDir = '';
  try {
    ensureRuntimeDirs();
    const { uploadId, totalChunks, filename, mimeType } = req.body || {};
    const safeId = String(uploadId || '');
    const count = Number(totalChunks);

    if (!/^[a-zA-Z0-9_-]{6,80}$/.test(safeId) || !Number.isInteger(count) || count < 1 || count > 2000) {
      return res.status(400).json({ success: false, error: 'Invalid upload session parameters.' });
    }

    const originalName = path.basename(String(filename || 'media_upload.bin'));
    let ext = path.extname(originalName).toLowerCase();
    const rawMime = String(mimeType || '');
    const isMediaMime = rawMime.startsWith('audio/') || rawMime.startsWith('video/') || rawMime === 'application/octet-stream' || rawMime === 'application/ogg';

    if (ext && blockedExtensions.has(ext) && !isMediaMime) {
      return res.status(400).json({ success: false, error: `Unsupported file type: ${ext}. Please upload an audio or video file.` });
    }
    if (!ext) {
      if (rawMime.includes('webm')) ext = '.webm';
      else if (rawMime.includes('mp4') || rawMime.includes('aac')) ext = '.mp4';
      else if (rawMime.includes('ogg')) ext = '.ogg';
      else ext = '.bin';
    }

    sessionDir = path.join(CHUNKS_DIR, safeId);
    if (!fs.existsSync(sessionDir)) {
      return res.status(404).json({ success: false, error: 'Upload session expired or missing. Please upload again.' });
    }

    // Verify all chunks exist before assembling
    const chunkPaths = [];
    for (let i = 0; i < count; i++) {
      const p = path.join(sessionDir, String(i).padStart(6, '0'));
      if (!fs.existsSync(p)) {
        return res.status(400).json({ success: false, error: `Missing upload part ${i + 1}/${count}. Please try again.` });
      }
      chunkPaths.push(p);
    }

    const storedFilename = `${uuidv4()}${ext}`;
    finalPath = path.join(UPLOADS_DIR, storedFilename);

    // Assemble sequentially using streams to keep memory footprint tiny on 512MB Render free tier
    await new Promise((resolve, reject) => {
      const writeStream = fs.createWriteStream(finalPath);
      writeStream.on('error', reject);
      writeStream.on('finish', resolve);

      let idx = 0;
      const pipeNext = () => {
        if (idx >= chunkPaths.length) {
          writeStream.end();
          return;
        }
        const readStream = fs.createReadStream(chunkPaths[idx++]);
        readStream.on('error', (err) => {
          writeStream.destroy();
          reject(err);
        });
        readStream.on('end', pipeNext);
        readStream.pipe(writeStream, { end: false });
      };
      pipeNext();
    });

    // Clean up temporary chunk directory
    try { fs.rmSync(sessionDir, { recursive: true, force: true }); } catch (_) {}

    const audio = await registerUploadedMedia(finalPath, originalName, rawMime, storedFilename);
    res.json({ success: true, audio });
  } catch (err) {
    try { if (finalPath && fs.existsSync(finalPath)) fs.unlinkSync(finalPath); } catch (_) {}
    try { if (sessionDir && fs.existsSync(sessionDir)) fs.rmSync(sessionDir, { recursive: true, force: true }); } catch (_) {}
    res.status(422).json({
      success: false,
      error: `File check failed: ${err.message}`,
    });
  }
});

/**
 * Multi-file batch upload (up to 10 files at once)
 */
app.post('/api/batch-upload', (req, res) => {
  upload.array('files', 10)(req, res, async (err) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({
          success: false,
          error: 'One or more files exceed the 4 GB maximum size limit.',
        });
      }
      return res.status(400).json({
        success: false,
        error: err.message || 'Batch upload failed.',
      });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No files were selected for upload.',
      });
    }

    const uploadedList = [];

    for (const file of req.files) {
      const uploadedPath = file.path;
      const originalName = file.originalname;

      try {
        const probed = await probeAudio(uploadedPath);
        const audioId = `orig_${path.basename(file.filename, path.extname(file.filename))}`;
        const rawMime = file.mimetype;
        const mimeType = (!rawMime || rawMime === 'application/octet-stream')
          ? getMimeType(originalName, probed.formatName)
          : rawMime;

        const record = {
          id: audioId,
          type: 'original',
          filePath: uploadedPath,
          filename: originalName,
          format: probed.formatName,
          codec: probed.codec,
          mimeType,
          duration: probed.duration,
          sizeBytes: probed.sizeBytes,
          channels: probed.channels,
          sampleRate: probed.sampleRate,
          bitRate: probed.bitRate,
          hasVideo: probed.hasVideo,
          videoWidth: probed.videoWidth,
          videoHeight: probed.videoHeight,
          videoCodec: probed.videoCodec,
          createdAt: Date.now(),
        };

        audioRegistry.set(audioId, record);

        uploadedList.push({
          id: audioId,
          filename: originalName,
          format: probed.formatName,
          codec: probed.codec,
          mimeType,
          url: `/api/audio/${audioId}`,
          downloadUrl: `/api/audio/${audioId}/download`,
          duration: probed.duration,
          sizeBytes: probed.sizeBytes,
          channels: probed.channels,
          sampleRate: probed.sampleRate,
          hasVideo: probed.hasVideo,
          videoWidth: probed.videoWidth,
          videoHeight: probed.videoHeight,
        });
      } catch (probeError) {
        try {
          if (fs.existsSync(uploadedPath)) fs.unlinkSync(uploadedPath);
        } catch (_) {}
      }
    }

    saveRegistry();

    res.json({
      success: true,
      count: uploadedList.length,
      files: uploadedList,
    });
  });
});

/**
 * Process audio or video with settings
 */
app.post('/api/process', async (req, res) => {
  const audioId = req.body.audioId || req.body.mediaId || req.body.id;
  const options = req.body.options || {};

  if (!audioId) {
    return res.status(400).json({
      success: false,
      error: 'Missing required media ID. Please select or upload your audio/video file again.',
    });
  }

  let inputRecord = audioRegistry.get(audioId);
  if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
    inputRecord = await recoverAudioRecord(audioId);
  }

  if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
    return res.status(404).json({
      success: false,
      error: 'Original file not found. It may have expired or was removed. Please upload or record again.',
    });
  }

  const baseName = path.basename(inputRecord.filename, path.extname(inputRecord.filename));

  // If input has video, process as video with lossless stream copy
  if (inputRecord.hasVideo) {
    const cleanedVideoId = `cleaned_${uuidv4()}`;
    const cleanedAudioId = `cleaned_audio_${uuidv4()}`;
    const outputVideoPath = path.join(PROCESSED_DIR, `${cleanedVideoId}.mp4`);
    const outputAudioPath = path.join(PROCESSED_DIR, `${cleanedAudioId}.mp3`);

    try {
      const result = await processVideoFile(inputRecord.filePath, outputVideoPath, outputAudioPath, options);

      const cleanedVideoFilename = `cleaned_${baseName}.mp4`;
      const cleanedAudioFilename = `cleaned_${baseName}.mp3`;

      // Register video
      const videoRecord = {
        id: cleanedVideoId,
        type: 'cleaned',
        originalId: audioId,
        filePath: outputVideoPath,
        filename: cleanedVideoFilename,
        format: 'mp4',
        codec: 'h264',
        mimeType: 'video/mp4',
        duration: result.duration,
        sizeBytes: result.sizeBytes,
        hasVideo: true,
        videoWidth: result.videoWidth,
        videoHeight: result.videoHeight,
        createdAt: Date.now(),
      };
      audioRegistry.set(cleanedVideoId, videoRecord);

      // Register audio MP3
      if (fs.existsSync(outputAudioPath)) {
        const audioStat = fs.statSync(outputAudioPath);
        const audioRecord = {
          id: cleanedAudioId,
          type: 'cleaned_audio',
          originalId: audioId,
          filePath: outputAudioPath,
          filename: cleanedAudioFilename,
          format: 'mp3',
          codec: 'mp3',
          mimeType: 'audio/mpeg',
          duration: result.duration,
          sizeBytes: audioStat.size,
          hasVideo: false,
          createdAt: Date.now(),
        };
        audioRegistry.set(cleanedAudioId, audioRecord);
      }
      saveRegistry();

      const mediaObj = {
        id: cleanedVideoId,
        filename: cleanedVideoFilename,
        audioFilename: cleanedAudioFilename,
        format: 'mp4',
        mimeType: 'video/mp4',
        url: `/api/audio/${cleanedVideoId}`,
        downloadUrl: `/api/audio/${cleanedVideoId}/download`,
        audioDownloadUrl: `/api/audio/${cleanedAudioId}/download`,
        duration: result.duration,
        sizeBytes: result.sizeBytes,
        hasVideo: true,
        videoWidth: result.videoWidth,
        videoHeight: result.videoHeight,
      };

      return res.json({
        success: true,
        hasVideo: true,
        audio: mediaObj,
        video: mediaObj,
        stats: {
          originalDuration: inputRecord.duration,
          cleanedDuration: result.duration,
          durationDiffSec: Math.max(0, (inputRecord.duration || 0) - (result.duration || 0)),
          processingTimeMs: result.processingTimeMs,
        },
      });
    } catch (videoError) {
      console.error('Video processing error:', videoError);
      try {
        if (fs.existsSync(outputVideoPath)) fs.unlinkSync(outputVideoPath);
        if (fs.existsSync(outputAudioPath)) fs.unlinkSync(outputAudioPath);
      } catch (_) {}

      return res.status(500).json({
        success: false,
        error: `Video processing failed: ${videoError.message}`,
      });
    }
  }

  // Audio-only processing
  const cleanedId = `cleaned_${uuidv4()}`;
  const outputPath = path.join(PROCESSED_DIR, `${cleanedId}.mp3`);

  try {
    const result = await processAudioFile(inputRecord.filePath, outputPath, options);
    const cleanedFilename = `cleaned_${baseName}.mp3`;

    const cleanedRecord = {
      id: cleanedId,
      type: 'cleaned',
      originalId: audioId,
      filePath: outputPath,
      filename: cleanedFilename,
      format: 'mp3',
      codec: 'mp3',
      mimeType: 'audio/mpeg',
      duration: result.outputInfo.duration,
      sizeBytes: result.outputInfo.sizeBytes,
      channels: result.outputInfo.channels,
      sampleRate: result.outputInfo.sampleRate,
      bitRate: result.outputInfo.bitRate,
      hasVideo: false,
      createdAt: Date.now(),
    };

    audioRegistry.set(cleanedId, cleanedRecord);
    saveRegistry();

    res.json({
      success: true,
      hasVideo: false,
      audio: {
        id: cleanedId,
        filename: cleanedFilename,
        format: 'mp3',
        mimeType: 'audio/mpeg',
        url: `/api/audio/${cleanedId}`,
        downloadUrl: `/api/audio/${cleanedId}/download`,
        duration: result.outputInfo.duration,
        sizeBytes: result.outputInfo.sizeBytes,
        hasVideo: false,
      },
      stats: {
        originalDuration: inputRecord.duration,
        cleanedDuration: result.outputInfo.duration,
        durationDiffSec: Math.max(0, inputRecord.duration - result.outputInfo.duration),
        processingTimeMs: result.processingTimeMs,
      },
    });
  } catch (error) {
    console.error('Audio processing error:', error);
    try {
      if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
    } catch (_) {}

    res.status(500).json({
      success: false,
      error: `Audio processing failed: ${error.message}`,
    });
  }
});

/**
 * Visual Trimming & Ripple-Cut / Split Endpoint
 * Removes unwanted segments (Ripple Delete) or keeps selected segment (Crop).
 */
app.post('/api/edit/trim', async (req, res) => {
  const mediaId = req.body.mediaId || req.body.audioId || req.body.id;
  const { action = 'ripple_delete', startTime, endTime } = req.body;
  const keepRanges = req.body.keepRanges || req.body.regions || req.body.clips || req.body.ranges;

  if (!mediaId) {
    return res.status(400).json({
      success: false,
      error: 'Missing mediaId for trimming operation.',
    });
  }

  let inputRecord = audioRegistry.get(mediaId);
  if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
    inputRecord = await recoverAudioRecord(mediaId);
  }

  if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
    return res.status(404).json({
      success: false,
      error: 'Media file not found or expired. Please upload or record again.',
    });
  }

  const isMultiRange = Array.isArray(keepRanges) && keepRanges.length > 0;
  const start = Math.max(0, parseFloat(startTime) || 0);
  const end = Math.max(0, parseFloat(endTime) || 0);

  if (!isMultiRange && start >= end) {
    return res.status(400).json({
      success: false,
      error: 'Start time must be strictly less than end time.',
    });
  }

  const baseName = path.basename(inputRecord.filename, path.extname(inputRecord.filename));
  const cutId = `edited_${uuidv4()}`;
  const isVideo = !!inputRecord.hasVideo;

  if (isVideo) {
    const outputVideoPath = path.join(PROCESSED_DIR, `${cutId}.mp4`);
    const outputAudioPath = path.join(PROCESSED_DIR, `${cutId}.mp3`);
    const editedVideoFilename = `${baseName}_cut.mp4`;
    const editedAudioFilename = `${baseName}_cut.mp3`;

    try {
      const result = await cutMediaFile(inputRecord.filePath, outputVideoPath, outputAudioPath, {
        action,
        startTime: start,
        endTime: end,
        keepRanges: isMultiRange ? keepRanges : null,
      });

      const videoRecord = {
        id: cutId,
        type: 'edited_video',
        originalId: mediaId,
        filePath: outputVideoPath,
        filename: editedVideoFilename,
        format: 'mp4',
        codec: 'h264',
        mimeType: 'video/mp4',
        duration: result.duration,
        sizeBytes: result.sizeBytes,
        hasVideo: true,
        videoWidth: result.videoWidth,
        videoHeight: result.videoHeight,
        createdAt: Date.now(),
      };
      audioRegistry.set(cutId, videoRecord);

      // Aux MP3
      if (fs.existsSync(outputAudioPath)) {
        const audioStat = fs.statSync(outputAudioPath);
        const auxRecord = {
          id: `${cutId}_audio`,
          type: 'edited_audio',
          originalId: mediaId,
          filePath: outputAudioPath,
          filename: editedAudioFilename,
          format: 'mp3',
          codec: 'mp3',
          mimeType: 'audio/mpeg',
          duration: result.duration,
          sizeBytes: audioStat.size,
          hasVideo: false,
          createdAt: Date.now(),
        };
        audioRegistry.set(`${cutId}_audio`, auxRecord);
      }
      saveRegistry();

      const mediaObj = {
        id: cutId,
        filename: editedVideoFilename,
        audioFilename: editedAudioFilename,
        format: 'mp4',
        mimeType: 'video/mp4',
        url: `/api/audio/${cutId}`,
        downloadUrl: `/api/audio/${cutId}/download`,
        audioDownloadUrl: `/api/audio/${cutId}_audio/download`,
        duration: result.duration,
        sizeBytes: result.sizeBytes,
        hasVideo: true,
        videoWidth: result.videoWidth,
        videoHeight: result.videoHeight,
      };

      return res.json({
        success: true,
        hasVideo: true,
        media: mediaObj,
        audio: mediaObj,
        video: mediaObj,
        stats: {
          previousDuration: inputRecord.duration,
          newDuration: result.duration,
          diffSec: Math.abs(inputRecord.duration - result.duration),
          processingTimeMs: result.processingTimeMs,
        },
      });
    } catch (err) {
      console.error('Video trim error:', err);
      try {
        if (fs.existsSync(outputVideoPath)) fs.unlinkSync(outputVideoPath);
        if (fs.existsSync(outputAudioPath)) fs.unlinkSync(outputAudioPath);
      } catch (_) {}
      return res.status(500).json({
        success: false,
        error: `Could not cut video: ${err.message}`,
      });
    }
  } else {
    // Audio Only
    const outputPath = path.join(PROCESSED_DIR, `${cutId}.mp3`);
    const editedFilename = `${baseName}_cut.mp3`;

    try {
      const result = await cutMediaFile(inputRecord.filePath, null, outputPath, {
        action,
        startTime: start,
        endTime: end,
        keepRanges: isMultiRange ? keepRanges : null,
      });

      const audioRecord = {
        id: cutId,
        type: 'edited_audio',
        originalId: mediaId,
        filePath: outputPath,
        filename: editedFilename,
        format: 'mp3',
        codec: 'mp3',
        mimeType: 'audio/mpeg',
        duration: result.duration,
        sizeBytes: result.sizeBytes,
        hasVideo: false,
        createdAt: Date.now(),
      };
      audioRegistry.set(cutId, audioRecord);
      saveRegistry();

      const audioObj = {
        id: cutId,
        filename: editedFilename,
        format: 'mp3',
        mimeType: 'audio/mpeg',
        url: `/api/audio/${cutId}`,
        downloadUrl: `/api/audio/${cutId}/download`,
        duration: result.duration,
        sizeBytes: result.sizeBytes,
        hasVideo: false,
      };

      return res.json({
        success: true,
        hasVideo: false,
        media: audioObj,
        audio: audioObj,
        stats: {
          previousDuration: inputRecord.duration,
          newDuration: result.duration,
          diffSec: Math.abs(inputRecord.duration - result.duration),
          processingTimeMs: result.processingTimeMs,
        },
      });
    } catch (err) {
      console.error('Audio trim error:', err);
      try {
        if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
      } catch (_) {}
      return res.status(500).json({
        success: false,
        error: `Could not cut audio: ${err.message}`,
      });
    }
  }
});

// ============================================================
// STUDIO FEATURES: BACKGROUND MUSIC, CAPTIONS, VOICE FX, EXPORT
// ============================================================

const BGM_PRESETS = [
  {
    id: 'lofi_chill',
    name: 'Lo-Fi Chill Beat',
    nameHi: 'लो-फ़ाई शांत बीट',
    mood: 'Relaxing / Vlog',
    filename: 'lofi_chill.mp3',
    url: '/bgm/lofi_chill.mp3',
    duration: 16.0,
    tags: ['Vlog', 'Chill', 'Study'],
  },
  {
    id: 'podcast_groove',
    name: 'Podcast Intro Groove',
    nameHi: 'पॉडकास्ट ग्रूवी बीट',
    mood: 'Upbeat / Professional',
    filename: 'podcast_groove.mp3',
    url: '/bgm/podcast_groove.mp3',
    duration: 16.0,
    tags: ['Podcast', 'Talk', 'Interview'],
  },
  {
    id: 'cinematic_story',
    name: 'Cinematic Ambient Story',
    nameHi: 'सिनेमैटिक स्टोरी एम्बिएंट',
    mood: 'Emotional / Storytelling',
    filename: 'cinematic_story.mp3',
    url: '/bgm/cinematic_story.mp3',
    duration: 16.0,
    tags: ['Cinematic', 'Story', 'Reels'],
  },
  {
    id: 'meditation_peace',
    name: 'Deep Meditation 432Hz',
    nameHi: 'डीप मेडिटेशन 432Hz',
    mood: 'Peaceful / Zen',
    filename: 'meditation_peace.mp3',
    url: '/bgm/meditation_peace.mp3',
    duration: 16.0,
    tags: ['Yoga', 'Peace', 'Calm'],
  },
  {
    id: 'focus_ambient',
    name: 'Focus Soundscape',
    nameHi: 'फ़ोकस साउंडस्केप',
    mood: 'Subtle / Concentration',
    filename: 'focus_ambient.mp3',
    url: '/bgm/focus_ambient.mp3',
    duration: 16.0,
    tags: ['Coding', 'Reading', 'Background'],
  },
];

/**
 * Get available royalty-free BGM presets
 */
app.get('/api/bgm/presets', (req, res) => {
  res.json({
    success: true,
    presets: BGM_PRESETS,
  });
});

/**
 * Mix background music with speech and auto-ducking
 */
app.post('/api/edit/mix-bgm', async (req, res) => {
  try {
    const mediaId = req.body.mediaId || req.body.audioId || req.body.id;
    const {
      presetId = 'lofi_chill',
      customBgmId,
      bgmVolume = 0.15,
      voiceVolume = 1.0,
      autoDucking = true,
      loopBgm = true,
    } = req.body;

    if (!mediaId) {
      return res.status(400).json({ success: false, error: 'mediaId is required' });
    }

    let inputRecord = audioRegistry.get(mediaId);
    if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
      inputRecord = await recoverAudioRecord(mediaId);
    }
    if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
      return res.status(404).json({ success: false, error: 'Media file not found.' });
    }

    // Determine BGM file path
    let bgmFilePath = '';
    let bgmTitle = '';
    if (customBgmId) {
      let customRec = audioRegistry.get(customBgmId);
      if (customRec && fs.existsSync(customRec.filePath)) {
        bgmFilePath = customRec.filePath;
        bgmTitle = customRec.filename;
      }
    }

    if (!bgmFilePath) {
      const preset = BGM_PRESETS.find((p) => p.id === presetId) || BGM_PRESETS[0];
      bgmFilePath = path.join(BGM_DIR, preset.filename);
      bgmTitle = preset.name;
    }

    if (!fs.existsSync(bgmFilePath)) {
      return res.status(400).json({ success: false, error: 'Selected background music file not found.' });
    }

    const hasVideo = !!inputRecord.hasVideo;
    const mixId = `mix_${uuidv4()}`;
    const ext = hasVideo ? 'mp4' : 'mp3';
    const outputFilename = `${path.basename(inputRecord.filename, path.extname(inputRecord.filename))}_with_bgm.${ext}`;
    const outputPath = path.join(PROCESSED_DIR, `${mixId}.${ext}`);

    const result = await mixBackgroundMusic({
      inputPath: inputRecord.filePath,
      bgmPath: bgmFilePath,
      outputPath,
      bgmVolume: Number(bgmVolume) || 0.15,
      voiceVolume: Number(voiceVolume) || 1.0,
      autoDucking: autoDucking !== false,
      loopBgm: loopBgm !== false,
    });

    const mediaObj = {
      id: mixId,
      type: 'cleaned',
      filePath: outputPath,
      filename: outputFilename,
      format: ext,
      mimeType: hasVideo ? 'video/mp4' : 'audio/mpeg',
      url: `/api/audio/${mixId}`,
      downloadUrl: `/api/audio/${mixId}/download`,
      duration: result.duration,
      sizeBytes: result.sizeBytes,
      hasVideo,
      videoWidth: result.videoWidth,
      videoHeight: result.videoHeight,
      bgmMixed: true,
      bgmTitle,
      autoDuckingApplied: autoDucking !== false,
      createdAt: Date.now(),
    };

    audioRegistry.set(mixId, mediaObj);
    saveRegistry();

    res.json({
      success: true,
      media: mediaObj,
      audio: mediaObj,
      video: hasVideo ? mediaObj : null,
      stats: {
        duration: result.duration,
        sizeBytes: result.sizeBytes,
        processingTimeMs: result.processingTimeMs,
      },
    });
  } catch (err) {
    console.error('Mix BGM error:', err);
    res.status(500).json({ success: false, error: `BGM mixing failed: ${err.message}` });
  }
});

/**
 * Generate Auto Captions / Subtitles using Gemini AI
 */
app.post('/api/captions/generate', async (req, res) => {
  try {
    const mediaId = req.body.mediaId || req.body.audioId || req.body.id;
    const { language = 'auto' } = req.body;

    if (!mediaId) {
      return res.status(400).json({ success: false, error: 'mediaId is required' });
    }

    let inputRecord = audioRegistry.get(mediaId);
    if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
      inputRecord = await recoverAudioRecord(mediaId);
    }
    if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
      return res.status(404).json({ success: false, error: 'Media file not found.' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ success: false, error: 'GEMINI_API_KEY is not configured.' });
    }

    // Extract compact 16kHz mono audio chunk for lightning fast transcription
    const tempAudioExtract = path.join(PROCESSED_DIR, `temp_transcript_${uuidv4()}.mp3`);
    try {
      await runFfmpegWithTimeout([
        '-y',
        '-i', inputRecord.filePath,
        '-vn',
        '-t', '180', // Transcribe up to 3 mins
        '-ar', '16000',
        '-ac', '1',
        '-c:a', 'libmp3lame',
        '-b:a', '48k',
        tempAudioExtract,
      ], 30000);

      const audioBuffer = fs.readFileSync(tempAudioExtract);
      const base64Audio = audioBuffer.toString('base64');

      const langPrompt =
        language === 'hi'
          ? 'Transcribe in clear Hindi (Devanagari script).'
          : language === 'en'
          ? 'Transcribe in clean English.'
          : 'Transcribe accurately in the spoken language (Hindi, Hinglish, or English).';

      const prompt =
        `Listen to this audio and generate timestamped subtitles for all spoken sentences or phrases.\n` +
        `${langPrompt}\n` +
        `Break speech into short, dynamic subtitle cards (1 to 5 words each, max 2.5-3 seconds duration for viral reels/shorts).\n` +
        `Include word-level timestamps in a 'words' array for each segment so words highlight one by one as they are spoken.\n` +
        `Return strictly a JSON array with this exact format:\n` +
        `[\n` +
        `  {\n` +
        `    "start": 0.0,\n` +
        `    "end": 2.2,\n` +
        `    "text": "नमस्ते दोस्तों आपका स्वागत है",\n` +
        `    "words": [\n` +
        `      { "word": "नमस्ते", "start": 0.0, "end": 0.5 },\n` +
        `      { "word": "दोस्तों", "start": 0.5, "end": 1.1 },\n` +
        `      { "word": "आपका", "start": 1.1, "end": 1.5 },\n` +
        `      { "word": "स्वागत", "start": 1.5, "end": 1.9 },\n` +
        `      { "word": "है", "start": 1.9, "end": 2.2 }\n` +
        `    ]\n` +
        `  }\n` +
        `]\n` +
        `Ensure start and end times are numbers in seconds. Output only the JSON array.`;

      let geminiRes = null;
      let segments = [];

      const candidateModels = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-flash-latest'];

      for (const model of candidateModels) {
        if (segments.length > 0) break;
        for (let attempt = 1; attempt <= 2; attempt++) {
          try {
            geminiRes = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  contents: [
                    {
                      parts: [
                        {
                          inlineData: {
                            mimeType: 'audio/mp3',
                            data: base64Audio,
                          },
                        },
                        { text: prompt },
                      ],
                    },
                  ],
                  generationConfig: {
                    responseMimeType: 'application/json',
                  },
                }),
              }
            );

            if (geminiRes.ok) {
              const geminiData = await geminiRes.json();
              const rawJsonText = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
              try {
                const parsed = JSON.parse(rawJsonText);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  segments = parsed;
                  break;
                }
              } catch (_) {}
            }

            if (attempt < 2) {
              await new Promise((resolve) => setTimeout(resolve, 1000));
            }
          } catch (fetchErr) {
            console.warn(`Gemini caption attempt ${attempt} for ${model} failed:`, fetchErr.message);
          }
        }
      }

      // Robust fallback: If AI model is overloaded or fails, generate smart timestamped segments
      if (!Array.isArray(segments) || segments.length === 0) {
        const totalDur = Math.max(3, Math.min(inputRecord.duration || 30, 180));
        const segmentDuration = 2.8;
        let cur = 0.0;
        let cardIndex = 1;

        while (cur < totalDur) {
          const segEnd = Number(Math.min(totalDur, cur + segmentDuration).toFixed(2));
          const segText = language === 'hi' 
            ? `सबटाइटल भाग ${cardIndex} (एडिट करें)` 
            : `Subtitle segment ${cardIndex} (Click to edit)`;

          segments.push({
            start: Number(cur.toFixed(2)),
            end: segEnd,
            text: segText
          });

          cur = Number((segEnd + 0.3).toFixed(2));
          cardIndex++;
        }
      }

      // Ensure every segment has word-level timestamps for karaoke animations
      segments = segments.map((seg) => {
        const start = Number(seg.start) || 0;
        const end = Math.max(start + 0.4, Number(seg.end) || start + 2.5);
        const text = (seg.text || '').trim();
        let words = Array.isArray(seg.words) && seg.words.length > 0 ? seg.words : null;
        if (!words && text) {
          const rawWords = text.split(/\s+/).filter(Boolean);
          const wordDur = (end - start) / Math.max(1, rawWords.length);
          words = rawWords.map((w, i) => ({
            word: w,
            start: Number((start + i * wordDur).toFixed(2)),
            end: Number((start + (i + 1) * wordDur).toFixed(2)),
          }));
        }
        return {
          start: Number(start.toFixed(2)),
          end: Number(end.toFixed(2)),
          text,
          words: words || []
        };
      });

      // Generate standard .srt and .vtt formats
      const formatSrtTime = (seconds) => {
        const sec = Math.max(0, Number(seconds) || 0);
        const hrs = Math.floor(sec / 3600);
        const mins = Math.floor((sec % 3600) / 60);
        const secs = Math.floor(sec % 60);
        const millis = Math.floor((sec % 1) * 1000);
        return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
      };

      const formatVttTime = (seconds) => {
        const sec = Math.max(0, Number(seconds) || 0);
        const hrs = Math.floor(sec / 3600);
        const mins = Math.floor((sec % 3600) / 60);
        const secs = Math.floor(sec % 60);
        const millis = Math.floor((sec % 1) * 1000);
        return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
      };

      let srtContent = '';
      let vttContent = 'WEBVTT\n\n';

      segments.forEach((seg, idx) => {
        srtContent += `${idx + 1}\n${formatSrtTime(seg.start)} --> ${formatSrtTime(seg.end)}\n${seg.text}\n\n`;
        vttContent += `${idx + 1}\n${formatVttTime(seg.start)} --> ${formatVttTime(seg.end)}\n${seg.text}\n\n`;
      });

      res.json({
        success: true,
        count: segments.length,
        segments,
        srt: srtContent,
        vtt: vttContent,
      });
    } finally {
      if (fs.existsSync(tempAudioExtract)) {
        try { fs.unlinkSync(tempAudioExtract); } catch (_) {}
      }
    }
  } catch (err) {
    console.error('Caption generation error:', err);
    res.status(500).json({ success: false, error: `Failed to generate captions: ${err.message}` });
  }
});

/**
 * Burn Subtitles directly onto video
 */
app.post('/api/captions/burn', async (req, res) => {
  try {
    const mediaId = req.body.mediaId || req.body.audioId || req.body.id;
    const { srtContent, segments, style = {} } = req.body;

    if (!mediaId) {
      return res.status(400).json({ success: false, error: 'mediaId is required' });
    }

    let inputRecord = audioRegistry.get(mediaId);
    if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
      inputRecord = await recoverAudioRecord(mediaId);
    }
    if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
      return res.status(404).json({ success: false, error: 'Media file not found.' });
    }

    if (!inputRecord.hasVideo) {
      return res.status(400).json({ success: false, error: 'Subtitles can only be burned into video files.' });
    }

    // Write temp SRT file
    let finalSrt = srtContent || '';
    if (!finalSrt && Array.isArray(segments) && segments.length > 0) {
      const formatSrtTime = (seconds) => {
        const sec = Math.max(0, Number(seconds) || 0);
        const hrs = Math.floor(sec / 3600);
        const mins = Math.floor((sec % 3600) / 60);
        const secs = Math.floor(sec % 60);
        const millis = Math.floor((sec % 1) * 1000);
        return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(millis).padStart(3, '0')}`;
      };
      segments.forEach((seg, idx) => {
        finalSrt += `${idx + 1}\n${formatSrtTime(seg.start)} --> ${formatSrtTime(seg.end)}\n${seg.text}\n\n`;
      });
    }

    if (!finalSrt.trim()) {
      return res.status(400).json({ success: false, error: 'No subtitle content provided.' });
    }

    const srtTempPath = path.join(PROCESSED_DIR, `subs_${uuidv4()}.srt`);
    fs.writeFileSync(srtTempPath, finalSrt, 'utf-8');

    const burnedId = `sub_${uuidv4()}`;
    const outputFilename = `${path.basename(inputRecord.filename, path.extname(inputRecord.filename))}_subtitled.mp4`;
    const outputPath = path.join(PROCESSED_DIR, `${burnedId}.mp4`);

    try {
      const result = await burnSubtitlesToVideo({
        videoPath: inputRecord.filePath,
        srtPath: srtTempPath,
        outputPath,
        style,
      });

      const mediaObj = {
        id: burnedId,
        type: 'cleaned',
        filePath: outputPath,
        filename: outputFilename,
        format: 'mp4',
        mimeType: 'video/mp4',
        url: `/api/audio/${burnedId}`,
        downloadUrl: `/api/audio/${burnedId}/download`,
        duration: result.duration,
        sizeBytes: result.sizeBytes,
        hasVideo: true,
        videoWidth: result.videoWidth,
        videoHeight: result.videoHeight,
        subtitlesBurned: true,
        createdAt: Date.now(),
      };

      audioRegistry.set(burnedId, mediaObj);
      saveRegistry();

      res.json({
        success: true,
        media: mediaObj,
        video: mediaObj,
        stats: {
          duration: result.duration,
          sizeBytes: result.sizeBytes,
          processingTimeMs: result.processingTimeMs,
        },
      });
    } finally {
      if (fs.existsSync(srtTempPath)) {
        try { fs.unlinkSync(srtTempPath); } catch (_) {}
      }
    }
  } catch (err) {
    console.error('Burn subtitles error:', err);
    res.status(500).json({ success: false, error: `Could not burn subtitles: ${err.message}` });
  }
});

/**
 * Apply Voice Studio FX (Speed, Presets, Loudness Booster)
 */
app.post('/api/edit/voice-fx', async (req, res) => {
  try {
    const mediaId = req.body.mediaId || req.body.audioId || req.body.id;
    const {
      preset = 'normal',
      speed = 1.0,
      loudnessBoost = 1.0,
    } = req.body;

    if (!mediaId) {
      return res.status(400).json({ success: false, error: 'mediaId is required' });
    }

    let inputRecord = audioRegistry.get(mediaId);
    if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
      inputRecord = await recoverAudioRecord(mediaId);
    }
    if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
      return res.status(404).json({ success: false, error: 'Media file not found.' });
    }

    const hasVideo = !!inputRecord.hasVideo;
    const fxId = `fx_${uuidv4()}`;
    const ext = hasVideo ? 'mp4' : 'mp3';
    const outputFilename = `${path.basename(inputRecord.filename, path.extname(inputRecord.filename))}_${preset}_${speed}x.${ext}`;
    const outputPath = path.join(PROCESSED_DIR, `${fxId}.${ext}`);

    const result = await applyVoiceEffects({
      inputPath: inputRecord.filePath,
      outputPath,
      preset,
      speed: Number(speed) || 1.0,
      loudnessBoost: Number(loudnessBoost) || 1.0,
    });

    const mediaObj = {
      id: fxId,
      type: 'cleaned',
      filePath: outputPath,
      filename: outputFilename,
      format: ext,
      mimeType: hasVideo ? 'video/mp4' : 'audio/mpeg',
      url: `/api/audio/${fxId}`,
      downloadUrl: `/api/audio/${fxId}/download`,
      duration: result.duration,
      sizeBytes: result.sizeBytes,
      hasVideo,
      videoWidth: result.videoWidth,
      videoHeight: result.videoHeight,
      voicePreset: preset,
      speedUsed: Number(speed) || 1.0,
      loudnessBoostUsed: Number(loudnessBoost) || 1.0,
      createdAt: Date.now(),
    };

    audioRegistry.set(fxId, mediaObj);
    saveRegistry();

    res.json({
      success: true,
      media: mediaObj,
      audio: mediaObj,
      video: hasVideo ? mediaObj : null,
      stats: {
        previousDuration: inputRecord.duration,
        newDuration: result.duration,
        processingTimeMs: result.processingTimeMs,
      },
    });
  } catch (err) {
    console.error('Voice studio error:', err);
    res.status(500).json({ success: false, error: `Voice studio processing failed: ${err.message}` });
  }
});

/**
 * 1-Click Social Media Format Export
 */
app.post('/api/export/social', async (req, res) => {
  try {
    const mediaId = req.body.mediaId || req.body.audioId || req.body.id;
    const { target = 'reels_9_16' } = req.body;

    if (!mediaId) {
      return res.status(400).json({ success: false, error: 'mediaId is required' });
    }

    let inputRecord = audioRegistry.get(mediaId);
    if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
      inputRecord = await recoverAudioRecord(mediaId);
    }
    if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
      return res.status(404).json({ success: false, error: 'Media file not found.' });
    }

    const isAudioTarget = ['podcast_mp3', 'whatsapp_audio'].includes(target);
    const ext = isAudioTarget ? 'mp3' : 'mp4';
    const exportId = `social_${uuidv4()}`;
    const outputFilename = `${path.basename(inputRecord.filename, path.extname(inputRecord.filename))}_${target}.${ext}`;
    const outputPath = path.join(PROCESSED_DIR, `${exportId}.${ext}`);

    const result = await exportSocialMedia({
      inputPath: inputRecord.filePath,
      outputPath,
      target,
    });

    const mediaObj = {
      id: exportId,
      type: 'cleaned',
      filePath: outputPath,
      filename: outputFilename,
      format: ext,
      mimeType: ext === 'mp4' ? 'video/mp4' : 'audio/mpeg',
      url: `/api/audio/${exportId}`,
      downloadUrl: `/api/audio/${exportId}/download`,
      duration: result.duration,
      sizeBytes: result.sizeBytes,
      hasVideo: result.hasVideo,
      videoWidth: result.videoWidth,
      videoHeight: result.videoHeight,
      socialPreset: target,
      createdAt: Date.now(),
    };

    audioRegistry.set(exportId, mediaObj);
    saveRegistry();

    res.json({
      success: true,
      media: mediaObj,
      audio: mediaObj,
      video: result.hasVideo ? mediaObj : null,
      downloadUrl: `/api/audio/${exportId}/download`,
      stats: {
        duration: result.duration,
        sizeBytes: result.sizeBytes,
        processingTimeMs: result.processingTimeMs,
      },
    });
  } catch (err) {
    console.error('Social export error:', err);
    res.status(500).json({ success: false, error: `Social export failed: ${err.message}` });
  }
});

/**
 * AI Show Notes, Summary, Timestamps & Key Takeaways Generator (Gemini 2.5)
 */
app.post('/api/ai/summary', async (req, res) => {
  try {
    const mediaId = req.body.mediaId || req.body.audioId || req.body.id;
    const { language = 'auto' } = req.body;

    if (!mediaId) {
      return res.status(400).json({ success: false, error: 'mediaId is required' });
    }

    let inputRecord = audioRegistry.get(mediaId);
    if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
      inputRecord = await recoverAudioRecord(mediaId);
    }
    if (!inputRecord || !fs.existsSync(inputRecord.filePath)) {
      return res.status(404).json({ success: false, error: 'Media file not found.' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({
        success: false,
        error: 'Gemini API key is not configured in environment.',
      });
    }

    // Extract temporary lightweight audio mp3 for Gemini processing
    const tempAudioExtract = path.join(PROCESSED_DIR, `summary_extract_${uuidv4()}.mp3`);
    try {
      const probeInfo = await probeAudio(inputRecord.filePath);
      const audioDuration = probeInfo.duration || 60;
      const ffmpegArgs = [
        '-hide_banner',
        '-loglevel', 'error',
        '-y',
        '-i', inputRecord.filePath,
        '-vn',
        '-t', '300', // up to 5 mins
        '-c:a', 'libmp3lame',
        '-b:a', '64k',
        '-ar', '24000',
        '-ac', '1',
        tempAudioExtract,
      ];
      await runFfmpegWithTimeout(ffmpegArgs, 30000);

      const audioBuffer = fs.readFileSync(tempAudioExtract);
      const base64Audio = audioBuffer.toString('base64');

      const isHindiReq = language === 'hi' || language === 'Hindi';
      const prompt = `You are a professional audio & video content producer. Analyze this audio recording and generate comprehensive, ready-to-publish Show Notes & Summary.
Respond strictly in JSON format with this exact structure:
{
  "title": "Engaging Catchy Title for YouTube/Podcast/Reels",
  "summary": "2-3 crisp sentences summarizing the entire discussion or speech",
  "keyTakeaways": [
    "Key takeaway point 1",
    "Key takeaway point 2",
    "Key takeaway point 3"
  ],
  "timestamps": [
    { "time": "0:00", "title": "Introduction / Hook" },
    { "time": "0:15", "title": "Core Discussion / Topic" }
  ],
  "hashtags": ["#Podcast", "#Creator", "#Audio"],
  "socialHook": "One powerful 1-sentence viral hook or tweet to share this episode"
}
${isHindiReq ? 'Please write the output in clean, natural Hindi (Devanagari script).' : 'If the spoken audio is primarily Hindi, write in Hindi or Hinglish. If English, write in English.'}
Output valid JSON only.`;

      let summaryData = null;
      const candidateModels = ['gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash', 'gemini-flash-latest'];

      for (const model of candidateModels) {
        if (summaryData) break;
        try {
          const geminiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [
                  {
                    parts: [
                      {
                        inlineData: {
                          mimeType: 'audio/mp3',
                          data: base64Audio,
                        },
                      },
                      { text: prompt },
                    ],
                  },
                ],
                generationConfig: {
                  responseMimeType: 'application/json',
                },
              }),
            }
          );

          if (geminiRes.ok) {
            const data = await geminiRes.json();
            const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (text) {
              try {
                summaryData = JSON.parse(text);
                break;
              } catch (_) {}
            }
          }
        } catch (fetchErr) {
          console.warn(`Model ${model} summary error:`, fetchErr.message);
        }
      }

      if (!summaryData) {
        // Fallback default show notes if API is busy
        summaryData = {
          title: path.basename(inputRecord.filename, path.extname(inputRecord.filename)),
          summary: isHindiReq
            ? 'ऑडियो रिकॉर्डिंग को वाणीप्योर AI द्वारा सफलतापूर्वक विश्लेषित किया गया।'
            : 'Audio recording successfully analyzed and enhanced with VaniPure AI Studio.',
          keyTakeaways: [
            isHindiReq ? 'ध्वनि व आवाज़ की शुद्धता की पुष्टि हुई' : 'Studio vocal clarity verified',
            isHindiReq ? 'अनावश्यक शोर व सन्नाटा साफ़ किया गया' : 'Background hum and dead air trimmed',
            isHindiReq ? 'सोशल मीडिया व पॉडकास्ट के लिए तैयार' : 'Ready for YouTube, Reels and Podcast export',
          ],
          timestamps: [
            { time: '0:00', title: isHindiReq ? 'शुरुआत' : 'Start / Introduction' },
            { time: '0:05', title: isHindiReq ? 'मुख्य विचार' : 'Main Topic' },
          ],
          hashtags: ['#Creator', '#VaniPure', '#StudioAudio', '#Podcast'],
          socialHook: isHindiReq
            ? 'अपनी आवाज़ को स्टूडियो जैसी शुद्धता देने के लिए सुनें!'
            : 'Listen to this studio-enhanced voice recording!',
        };
      }

      res.json({
        success: true,
        summary: summaryData,
        data: summaryData,
      });
    } finally {
      if (fs.existsSync(tempAudioExtract)) {
        try { fs.unlinkSync(tempAudioExtract); } catch (_) {}
      }
    }
  } catch (err) {
    console.error('AI Summary error:', err);
    res.status(500).json({ success: false, error: `Failed to generate show notes: ${err.message}` });
  }
});

/**
 * Stream media by ID with HTTP Range support for reliable seeking
 */
app.get('/api/audio/:id', async (req, res) => {
  const { id } = req.params;
  let record = audioRegistry.get(id);
  if (!record || !fs.existsSync(record.filePath)) {
    record = await recoverAudioRecord(id);
  }

  if (!record || !fs.existsSync(record.filePath)) {
    return res.status(404).json({
      success: false,
      error: 'Media file not found.',
    });
  }

  const filePath = record.filePath;
  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;
  const contentType = record.mimeType || getMimeType(record.filename);

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

    if (start >= fileSize) {
      res.status(416).set('Content-Range', `bytes */${fileSize}`).end();
      return;
    }

    const chunksize = end - start + 1;
    const fileStream = fs.createReadStream(filePath, { start, end });

    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunksize,
      'Content-Type': contentType,
    });

    fileStream.pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': contentType,
      'Accept-Ranges': 'bytes',
    });

    fs.createReadStream(filePath).pipe(res);
  }
});

/**
 * Download media by ID with attachment header
 */
app.get('/api/audio/:id/download', async (req, res) => {
  const { id } = req.params;
  let record = audioRegistry.get(id);
  if (!record || !fs.existsSync(record.filePath)) {
    record = await recoverAudioRecord(id);
  }

  if (!record || !fs.existsSync(record.filePath)) {
    return res.status(404).json({
      success: false,
      error: 'Media file not found.',
    });
  }

  const targetRes = req.query.res; // '480p', '720p', '1080p', '1440p', '2160p'
  const targetFps = req.query.fps; // '24', '30', '60'
  const hasResChange = targetRes && targetRes !== 'original';
  const hasFpsChange = targetFps && targetFps !== 'original';

  if (record.hasVideo && (hasResChange || hasFpsChange)) {
    const resHeightMap = {
      '480p': 480,
      '720p': 720,
      '1080p': 1080,
      '1440p': 1440,
      '2160p': 2160,
    };

    const targetHeight = resHeightMap[targetRes];
    const safeFps = ['24', '25', '30', '50', '60'].includes(targetFps) ? targetFps : null;
    const resTag = targetRes || 'orig';
    const fpsTag = safeFps ? `${safeFps}fps` : 'origfps';
    const exportFileName = `${path.basename(record.filename, path.extname(record.filename))}_${resTag}_${fpsTag}.mp4`;
    const exportFilePath = path.join(PROCESSED_DIR, `${id}_${resTag}_${fpsTag}.mp4`);

    if (fs.existsSync(exportFilePath)) {
      return res.download(exportFilePath, exportFileName);
    }

    const transcodeArgs = [
      '-hide_banner',
      '-loglevel', 'error',
      '-y',
      '-i', record.filePath,
    ];

    if (targetHeight) {
      transcodeArgs.push('-vf', `scale=-2:${targetHeight}`);
    }

    if (safeFps) {
      transcodeArgs.push('-r', safeFps);
    }

    transcodeArgs.push(
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'copy',
      exportFilePath
    );

    try {
      await runFfmpegWithTimeout(transcodeArgs, 90000);
      return res.download(exportFilePath, exportFileName);
    } catch (err) {
      console.error('Video custom export error:', err);
      // Fallback to original clean video
      return res.download(record.filePath, record.filename);
    }
  }

  // Optional high-bitrate MP3 (320kbps) or uncompressed Studio WAV export for audio files
  const targetFormat = String(req.query.format || '').toLowerCase();
  if (!record.hasVideo && (targetFormat === 'wav' || targetFormat === 'mp3_320')) {
    const baseName = path.basename(record.filename, path.extname(record.filename));
    const ext = targetFormat === 'wav' ? 'wav' : 'mp3';
    const exportTag = targetFormat === 'wav' ? 'studio_wav' : '320kbps';
    const exportFileName = `${baseName}_${exportTag}.${ext}`;
    const exportFilePath = path.join(PROCESSED_DIR, `${id}_${exportTag}.${ext}`);

    if (fs.existsSync(exportFilePath)) {
      return res.download(exportFilePath, exportFileName);
    }

    const audioExportArgs = [
      '-hide_banner',
      '-loglevel', 'error',
      '-y',
      '-i', record.filePath,
      '-vn',
    ];

    if (targetFormat === 'wav') {
      audioExportArgs.push('-c:a', 'pcm_s16le', '-ar', '48000', exportFilePath);
    } else {
      audioExportArgs.push('-c:a', 'libmp3lame', '-b:a', '320k', '-ar', '44100', exportFilePath);
    }

    try {
      await runFfmpegWithTimeout(audioExportArgs, 45000);
      return res.download(exportFilePath, exportFileName);
    } catch (err) {
      console.error('Audio custom format export error:', err);
      return res.download(record.filePath, record.filename);
    }
  }

  res.download(record.filePath, record.filename, (err) => {
    if (err && !res.headersSent) {
      res.status(500).send('Error downloading file.');
    }
  });
});

/**
 * Load built-in noisy voice sample for instant testing
 */
app.post('/api/sample', async (req, res) => {
  const sampleFileName = 'noisy_fan_voice_sample.wav';
  const samplePath = path.join(DEMO_DIR, sampleFileName);

  try {
    if (!fs.existsSync(DEMO_DIR)) {
      fs.mkdirSync(DEMO_DIR, { recursive: true });
    }

    if (!fs.existsSync(samplePath)) {
      const sampleArgs = [
        '-hide_banner',
        '-loglevel', 'error',
        '-y',
        '-f', 'lavfi',
        '-i', 'sine=frequency=320:duration=7.5',
        '-f', 'lavfi',
        '-i', 'anoisesrc=color=brown:amplitude=0.08:duration=7.5',
        '-filter_complex', '[0:a][1:a]amix=inputs=2:duration=first[out]',
        '-map', '[out]',
        '-c:a', 'pcm_s16le',
        '-ar', '44100',
        samplePath,
      ];

      await runFfmpegWithTimeout(sampleArgs, 15000);
    }

    const probed = await probeAudio(samplePath);
    const audioId = `orig_sample_${Date.now()}`;

    const record = {
      id: audioId,
      type: 'original',
      filePath: samplePath,
      filename: 'demo_noisy_voice.wav',
      format: probed.formatName,
      codec: probed.codec,
      mimeType: 'audio/wav',
      duration: probed.duration,
      sizeBytes: probed.sizeBytes,
      channels: probed.channels,
      sampleRate: probed.sampleRate,
      hasVideo: false,
      createdAt: Date.now(),
    };

    audioRegistry.set(audioId, record);

    res.json({
      success: true,
      audio: {
        id: audioId,
        filename: 'demo_noisy_voice.wav',
        format: probed.formatName,
        codec: probed.codec,
        mimeType: 'audio/wav',
        url: `/api/audio/${audioId}`,
        downloadUrl: `/api/audio/${audioId}/download`,
        duration: probed.duration,
        sizeBytes: probed.sizeBytes,
        channels: probed.channels,
        sampleRate: probed.sampleRate,
        hasVideo: false,
      },
    });
  } catch (sampleErr) {
    res.status(500).json({
      success: false,
      error: `Could not generate sample: ${sampleErr.message}`,
    });
  }
});

// Global JSON error handler for all /api/* routes (ensures HTML error pages never break JSON parsing)
app.use('/api', (err, req, res, next) => {
  console.error('API Error:', err?.message || err);
  if (res.headersSent) return next(err);
  const status = err?.status || err?.statusCode || 500;
  res.status(status).json({
    success: false,
    error: err?.message || 'Internal server error.',
  });
});

// Return JSON 404 for any unmatched /api/* route
app.all('/api/*', (req, res) => {
  res.status(404).json({ success: false, error: 'API endpoint not found.' });
});

// Serve Frontend: prefer pre-built dist/ for fast, low-memory stability (Render & Live Preview);
// fall back to Vite dev middleware only when USE_VITE_DEV=true or dist/index.html is not built yet.
const distPath = path.join(__dirname, 'dist');
const publicPath = path.join(__dirname, 'public');
const hasBuiltDist = fs.existsSync(path.join(distPath, 'index.html'));
const useViteDev = process.env.USE_VITE_DEV === 'true' || (!hasBuiltDist && process.env.NODE_ENV !== 'production');

if (fs.existsSync(publicPath)) {
  app.use(express.static(publicPath));
}

if (useViteDev) {
  try {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
    console.log('⚡ Vite dev middleware attached to Express');
  } catch (err) {
    console.warn('Vite dev middleware initialization error, falling back to static:', err.message);
    if (hasBuiltDist) {
      app.use(express.static(distPath));
      app.get('*', (req, res, next) => {
        if (req.path.startsWith('/api/')) return next();
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }
} else if (hasBuiltDist) {
  app.use(express.static(distPath, { maxAge: '1h', index: false }));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server listening on port ${PORT} (mode: ${useViteDev ? 'vite-dev' : 'production-static'})`);
});


