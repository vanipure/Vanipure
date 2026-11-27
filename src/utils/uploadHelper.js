/**
 * Resilient media upload helper for VaniPure.
 * - Files <= 8 MB: Direct XHR upload to /api/upload with real progress & automatic warmup retry.
 * - Files > 8 MB: Automatic 4 MB binary chunked upload (/api/upload/chunk + /api/upload/complete)
 *   so Cloud Run / Render proxy body-size caps (e.g. 32 MB) and mobile network blips never fail uploads.
 */

const CHUNK_THRESHOLD_BYTES = 8 * 1024 * 1024; // 8 MB
const CHUNK_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB chunks (well below 32 MB proxy caps)
const MAX_CHUNK_RETRIES = 3;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Safely parse JSON from fetch/XHR text, translating proxy HTML warmup pages into friendly errors.
 */
export function parseServerResponseText(text, status, lang = 'hi') {
  const isHindi = lang === 'hi';
  try {
    return { parsed: JSON.parse(text), isHtml: false };
  } catch {
    const trimmed = typeof text === 'string' ? text.trim() : '';
    const isHtml = trimmed.startsWith('<');
    if (status === 413) {
      return {
        parsed: null,
        isHtml,
        error: isHindi
          ? 'फ़ाइल का आकार सर्वर सीमा से अधिक था। कृपया पुनः प्रयास करें।'
          : 'File payload was too large for the network proxy. Please retry.',
      };
    }
    if (isHtml || status === 502 || status === 503 || status === 504) {
      return {
        parsed: null,
        isHtml: true,
        error: isHindi
          ? 'सर्वर अभी शुरू हो रहा है — कृपया 5 सेकंड बाद पुनः प्रयास करें।'
          : 'Server is waking up — please wait 5 seconds and try again.',
      };
    }
    return {
      parsed: null,
      isHtml: false,
      error: isHindi
        ? `सर्वर से सही उत्तर नहीं मिला (${status || 'network'})। कृपया पुनः प्रयास करें।`
        : `Unexpected server response (${status || 'network'}). Please try again.`,
    };
  }
}

/**
 * Safe Google Analytics 4 event helper (no-op when GA4 is not configured).
 */
export function trackAnalyticsEvent(eventName, params = {}) {
  try {
    if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
      window.gtag('event', eventName, params);
    }
  } catch (_) {}
}

/**
 * Single-request XHR upload (used for files <= 8 MB)
 */
function uploadDirectSingle(file, { onProgress, onStatusText, lang }) {
  const isHindi = lang === 'hi';

  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append('audio', file);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/upload', true);
    xhr.timeout = 180000; // 3 minutes

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        const percent = Math.min(98, Math.round((e.loaded / e.total) * 100));
        if (onProgress) onProgress(percent);
        if (onStatusText) {
          onStatusText(
            percent >= 98
              ? (isHindi ? 'ऑडियो व वीडियो ट्रैक की जांच हो रही है...' : 'Checking media tracks...')
              : `${isHindi ? 'अपलोड हो रहा है' : 'Uploading'} ${percent}%`
          );
        }
      }
    };

    xhr.onload = () => {
      const { parsed, isHtml, error } = parseServerResponseText(xhr.responseText, xhr.status, lang);
      if (xhr.status >= 200 && xhr.status < 300 && parsed && parsed.success && parsed.audio) {
        if (onProgress) onProgress(100);
        return resolve(parsed.audio);
      }

      const errObj = new Error(
        (parsed && parsed.error) ||
        error ||
        (isHindi ? `फ़ाइल अपलोड नहीं हो पाई (${xhr.status})।` : `Upload failed (status ${xhr.status}).`)
      );
      errObj.retryable = isHtml || xhr.status === 502 || xhr.status === 503 || xhr.status === 504 || xhr.status === 0;
      reject(errObj);
    };

    xhr.onerror = () => {
      const errObj = new Error(
        isHindi
          ? 'नेटवर्क समस्या: फ़ाइल अपलोड नहीं हो सकी। कृपया इंटरनेट कनेक्शन जांचें।'
          : 'Network error during upload. Please check your connection and try again.'
      );
      errObj.retryable = true;
      reject(errObj);
    };

    xhr.ontimeout = () => {
      const errObj = new Error(
        isHindi
          ? 'समय समाप्त: इंटरनेट धीमा था। कृपया पुनः प्रयास करें।'
          : 'Upload timed out due to slow connection. Please try again.'
      );
      errObj.retryable = true;
      reject(errObj);
    };

    xhr.send(formData);
  });
}

/**
 * Send one binary chunk with XHR upload progress
 */
function sendSingleChunk(blob, url, { onChunkProgress, lang }) {
  const isHindi = lang === 'hi';

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.timeout = 120000;

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onChunkProgress) {
        onChunkProgress(e.loaded);
      }
    };

    xhr.onload = () => {
      const { parsed, isHtml, error } = parseServerResponseText(xhr.responseText, xhr.status, lang);
      if (xhr.status >= 200 && xhr.status < 300 && parsed && parsed.success) {
        return resolve(parsed);
      }
      const errObj = new Error(
        (parsed && parsed.error) ||
        error ||
        (isHindi ? `अपलोड भाग विफल (${xhr.status})।` : `Chunk upload failed (${xhr.status}).`)
      );
      errObj.retryable = isHtml || xhr.status === 502 || xhr.status === 503 || xhr.status === 504 || xhr.status === 429;
      reject(errObj);
    };

    xhr.onerror = () => {
      const errObj = new Error(
        isHindi ? 'नेटवर्क कनेक्शन टूट गया। पुनः प्रयास किया जा रहा है...' : 'Network glitch while uploading chunk.'
      );
      errObj.retryable = true;
      reject(errObj);
    };

    xhr.ontimeout = () => {
      const errObj = new Error(isHindi ? 'भाग अपलोड का समय समाप्त हुआ।' : 'Chunk upload timed out.');
      errObj.retryable = true;
      reject(errObj);
    };

    xhr.send(blob);
  });
}

/**
 * Chunked upload for large audio/video files (> 8 MB)
 */
async function uploadChunked(file, { onProgress, onStatusText, lang }) {
  const isHindi = lang === 'hi';
  const totalChunks = Math.ceil(file.size / CHUNK_SIZE_BYTES);
  const uploadId = `up_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
    const start = chunkIndex * CHUNK_SIZE_BYTES;
    const end = Math.min(file.size, start + CHUNK_SIZE_BYTES);
    const chunkBlob = file.slice(start, end);
    const url = `/api/upload/chunk?uploadId=${encodeURIComponent(uploadId)}&chunkIndex=${chunkIndex}&totalChunks=${totalChunks}`;

    let lastErr = null;
    for (let attempt = 1; attempt <= MAX_CHUNK_RETRIES; attempt++) {
      try {
        await sendSingleChunk(chunkBlob, url, {
          lang,
          onChunkProgress: (loadedInChunk) => {
            const totalLoaded = start + loadedInChunk;
            const percent = Math.min(95, Math.round((totalLoaded / file.size) * 95));
            if (onProgress) onProgress(percent);
            if (onStatusText) {
              onStatusText(
                `${isHindi ? 'अपलोड हो रहा है' : 'Uploading'} ${percent}% (${chunkIndex + 1}/${totalChunks})`
              );
            }
          },
        });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (!err.retryable || attempt === MAX_CHUNK_RETRIES) {
          throw err;
        }
        if (onStatusText) {
          onStatusText(
            isHindi
              ? `नेटवर्क पुनः जुड़ रहा है (${attempt}/${MAX_CHUNK_RETRIES})...`
              : `Reconnecting (${attempt}/${MAX_CHUNK_RETRIES})...`
          );
        }
        await wait(1200 * attempt);
      }
    }
    if (lastErr) throw lastErr;
  }

  // Finalize and probe assembled media on server
  if (onProgress) onProgress(97);
  if (onStatusText) {
    onStatusText(isHindi ? 'फ़ाइल जोड़ी और जांची जा रही है...' : 'Assembling & verifying media tracks...');
  }

  const completeRes = await fetch('/api/upload/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      uploadId,
      totalChunks,
      filename: file.name || 'media_upload.bin',
      mimeType: file.type || '',
    }),
  });

  const completeText = await completeRes.text();
  const { parsed, error } = parseServerResponseText(completeText, completeRes.status, lang);

  if (!completeRes.ok || !parsed || !parsed.success || !parsed.audio) {
    throw new Error(
      (parsed && parsed.error) ||
      error ||
      (isHindi ? 'फ़ाइल सत्यापन विफल रहा।' : 'Media verification failed.')
    );
  }

  if (onProgress) onProgress(100);
  return parsed.audio;
}

/**
 * Main resilient upload entrypoint used across UploadSection, BatchProcessingModal, and AudioRecorder.
 */
export async function uploadMediaFile(file, options = {}) {
  const { onProgress, onStatusText, lang = 'hi' } = options;

  if (file.size > CHUNK_THRESHOLD_BYTES) {
    return uploadChunked(file, { onProgress, onStatusText, lang });
  }

  // Small file (<= 8 MB): direct upload with 1 automatic warmup retry on transient 502/503/HTML warmup
  try {
    return await uploadDirectSingle(file, { onProgress, onStatusText, lang });
  } catch (err) {
    if (err && err.retryable) {
      if (onStatusText) {
        onStatusText(lang === 'hi' ? 'पुनः प्रयास किया जा रहा है...' : 'Retrying upload...');
      }
      await wait(1800);
      return await uploadDirectSingle(file, { onProgress, onStatusText, lang });
    }
    throw err;
  }
}
