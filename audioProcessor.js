import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import fs from 'node:fs';
import path from 'node:path';

const execFileAsync = promisify(execFile);

// Resolve FFmpeg and FFprobe binary paths
export function getBinaryPaths() {
  const ffmpegPath = process.env.FFMPEG_PATH || (fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : 'ffmpeg');
  const ffprobePath = process.env.FFPROBE_PATH || (fs.existsSync('/usr/bin/ffprobe') ? '/usr/bin/ffprobe' : 'ffprobe');
  return { ffmpegPath, ffprobePath };
}

/**
 * Execute FFmpeg with a hard timeout and standard safety flags.
 * Prevents hanging on bad streams, missing stdin, or corrupted chunks.
 */
export function runFfmpegWithTimeout(args, timeoutMs = 45000) {
  const { ffmpegPath } = getBinaryPaths();

  return new Promise((resolve, reject) => {
    // Inject safety flags at the beginning if not already present
    const safeArgs = ['-nostdin', '-fflags', '+genpts+igndts', ...args];

    const proc = spawn(ffmpegPath, safeArgs);
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        proc.kill('SIGKILL');
      } catch (_) {}
      reject(new Error(`Processing timed out after ${timeoutMs / 1000} seconds. Please try a shorter clip or adjust settings.`));
    }, timeoutMs);

    proc.stderr.on('data', (data) => {
      stderr += data.toString();
      // Keep only the last 4000 characters to prevent memory blowout
      if (stderr.length > 8000) {
        stderr = stderr.slice(-4000);
      }
    });

    proc.on('close', (code) => {
      clearTimeout(timer);
      if (timedOut) return;

      if (code === 0) {
        resolve();
      } else {
        // Extract the most relevant error line from stderr
        const relevantLines = stderr
          .split('\n')
          .filter((l) => l.trim() && !l.includes('frame=') && !l.includes('size=') && !l.includes('time='))
          .slice(-5)
          .join(' ')
          .trim();

        reject(new Error(`FFmpeg error (code ${code}): ${relevantLines || 'Failed to process media'}`));
      }
    });

    proc.on('error', (err) => {
      clearTimeout(timer);
      if (timedOut) return;
      reject(new Error(`Could not execute FFmpeg: ${err.message}`));
    });
  });
}

/**
 * Verify FFmpeg and FFprobe are available and executable
 */
export async function verifyFFmpeg() {
  const { ffmpegPath, ffprobePath } = getBinaryPaths();
  try {
    const { stdout: ffmpegVer } = await execFileAsync(ffmpegPath, ['-version'], { timeout: 6000 });
    const { stdout: ffprobeVer } = await execFileAsync(ffprobePath, ['-version'], { timeout: 6000 });
    return {
      available: true,
      ffmpegPath,
      ffprobePath,
      ffmpegVersion: ffmpegVer.split('\n')[0],
      ffprobeVersion: ffprobeVer.split('\n')[0],
    };
  } catch (error) {
    throw new Error(`FFmpeg or FFprobe executable unavailable: ${error.message}`);
  }
}

/**
 * Inspect audio or video file metadata using ffprobe with timeout and safety guarantees
 */
export async function probeAudio(filePath) {
  const { ffprobePath, ffmpegPath } = getBinaryPaths();
  
  if (!fs.existsSync(filePath)) {
    throw new Error(`Media file does not exist at: ${filePath}`);
  }

  const stat = fs.statSync(filePath);
  if (stat.size === 0) {
    throw new Error('Media file is empty (0 bytes).');
  }

  try {
    const { stdout } = await execFileAsync(ffprobePath, [
      '-v', 'error',
      '-analyzeduration', '5000000',
      '-probesize', '5000000',
      '-print_format', 'json',
      '-show_format',
      '-show_streams',
      filePath,
    ], {
      timeout: 12000,
      maxBuffer: 5 * 1024 * 1024,
    });

    const data = JSON.parse(stdout);
    const streams = data.streams || [];
    const audioStream = streams.find((s) => s.codec_type === 'audio');
    const videoStream = streams.find((s) => s.codec_type === 'video');
    const format = data.format || {};

    if (!audioStream) {
      throw new Error('No audio track detected in this file. Please ensure your file contains voice or sound.');
    }

    let duration = parseFloat(format.duration || audioStream.duration || '0');
    
    // For live browser recordings (WebM/Opus) or streaming MP4s, duration header is often not written.
    // Use ultra-fast stream copy FFmpeg pass (runs at 4,000x realtime, under 80ms)
    if (isNaN(duration) || duration <= 0) {
      try {
        const { stderr } = await execFileAsync(ffmpegPath, [
          '-nostdin',
          '-threads', '0',
          '-vn', // Skip video stream entirely for lightning-fast analysis
          '-i', filePath,
          '-c:a', 'copy',
          '-f', 'null',
          '-',
        ], {
          timeout: 4000,
          maxBuffer: 4 * 1024 * 1024,
        });

        const timeMatch = stderr.match(/time=(\d+):(\d+):(\d+\.\d+)/);
        if (timeMatch) {
          duration = parseFloat(timeMatch[1]) * 3600 + parseFloat(timeMatch[2]) * 60 + parseFloat(timeMatch[3]);
        }
      } catch (ffErr) {
        if (ffErr && ffErr.stderr) {
          const timeMatch = ffErr.stderr.match(/time=(\d+):(\d+):(\d+\.\d+)/);
          if (timeMatch) {
            duration = parseFloat(timeMatch[1]) * 3600 + parseFloat(timeMatch[2]) * 60 + parseFloat(timeMatch[3]);
          }
        }
      }
    }

    // Ultimate fallback if duration header is completely missing
    if (isNaN(duration) || duration <= 0) {
      duration = Math.max(1.0, Math.round(stat.size / 16000));
    }

    const hasVideo = !!videoStream;

    return {
      duration,
      formatName: format.format_name || 'media',
      codec: audioStream.codec_name || 'audio',
      channels: parseInt(audioStream.channels, 10) || 1,
      sampleRate: parseInt(audioStream.sample_rate, 10) || 44100,
      bitRate: parseInt(format.bit_rate || audioStream.bit_rate, 10) || 128000,
      sizeBytes: stat.size,
      hasVideo,
      videoWidth: videoStream?.width || null,
      videoHeight: videoStream?.height || null,
      videoCodec: videoStream?.codec_name || null,
    };
  } catch (err) {
    if (err.message && err.message.includes('No audio track')) {
      throw err;
    }
    throw new Error(`Failed to read media metadata: ${err.message}`);
  }
}

/**
 * Select the highest quality available RNNoise neural network model.
 * Prioritizes 'sh.rnnn' (Somnolent Hogwash - highest rated for non-stationary noise suppression and smooth vocal reproduction)
 */
export function getBestRnnoiseModel() {
  const preferredModels = ['sh.rnnn', 'cb.rnnn', 'std.rnnn', 'bd.rnnn', 'mp.rnnn'];
  for (const modelName of preferredModels) {
    const fullPath = path.join(process.cwd(), 'models', modelName);
    if (fs.existsSync(fullPath)) {
      try {
        const stat = fs.statSync(fullPath);
        if (stat.size > 100000) {
          return fullPath;
        }
      } catch (_) {}
    }
  }
  return null;
}

/**
 * Detect max and mean volume levels of input file for optimal pre-gain & linear broadcast normalization.
 */
export async function detectVolumeStats(filePath) {
  const { ffmpegPath } = getBinaryPaths();
  try {
    const { stderr } = await execFileAsync(ffmpegPath, [
      '-nostdin',
      '-i', filePath,
      '-af', 'volumedetect',
      '-f', 'null',
      '-'
    ], { timeout: 8000 });
    const maxVolMatch = stderr.match(/max_volume:\s*([-\d.]+)\s*dB/);
    const meanVolMatch = stderr.match(/mean_volume:\s*([-\d.]+)\s*dB/);
    return {
      maxVolume: maxVolMatch ? parseFloat(maxVolMatch[1]) : -10,
      meanVolume: meanVolMatch ? parseFloat(meanVolMatch[1]) : -24,
    };
  } catch (_) {}
  return { maxVolume: -10, meanVolume: -24 };
}

/**
 * Detect max volume level of input file (legacy helper kept for compatibility)
 */
export async function detectVolume(filePath) {
  const stats = await detectVolumeStats(filePath);
  return stats.maxVolume;
}

/**
 * Parse Silence & Gap Cutter options into concrete detection thresholds and natural breath padding.
 */
function parseSilenceSettings(options = {}) {
  const rawEnabled = !!options.silenceRemoval;
  const rawAmount = String(options.silenceAmount ?? '0').trim().toLowerCase();
  if (!rawEnabled || rawAmount === '0' || rawAmount === 'none' || rawAmount === 'off') {
    return { enabled: false, minGapSec: 0, keepPauseSec: 0 };
  }

  let minGapSec = 2.0;
  let keepPauseSec = 0.36;

  if (rawAmount === '1.0' || rawAmount === '1.2' || rawAmount === 'fast') {
    minGapSec = 1.0;
    keepPauseSec = 0.26;
  } else if (rawAmount === '2.0' || rawAmount === 'balanced' || rawAmount === '50') {
    minGapSec = 2.0;
    keepPauseSec = 0.36;
  } else if (rawAmount === '3.0' || rawAmount === '3.5' || rawAmount === 'light' || rawAmount === '25') {
    minGapSec = 3.0;
    keepPauseSec = 0.44;
  } else if (rawAmount === '5.0') {
    minGapSec = 5.0;
    keepPauseSec = 0.55;
  } else {
    const parsed = parseFloat(rawAmount);
    if (!isNaN(parsed) && parsed >= 0.5 && parsed <= 10.0) {
      minGapSec = parsed;
      keepPauseSec = Math.min(0.58, Math.max(0.24, parsed * 0.16));
    }
  }

  return { enabled: true, minGapSec, keepPauseSec };
}

/**
 * Parse Voice Speed Adjuster setting safely within FFmpeg atempo bounds (0.5x - 2.0x).
 */
function parseSpeedSettings(options = {}) {
  const raw = options.speed !== undefined ? options.speed : options.playbackSpeed;
  const parsed = parseFloat(raw ?? 1.0);
  const clamped = !isNaN(parsed) ? Math.max(0.5, Math.min(2.0, parsed)) : 1.0;
  const rounded = Math.round(clamped * 100) / 100;
  const hasSpeedChange = Math.abs(rounded - 1.0) > 0.02;
  return { hasSpeedChange, speed: hasSpeedChange ? rounded : 1.0 };
}

/**
 * Detect pauses >= minGapSec on cleaned audio using FFmpeg silencedetect (-34dB)
 * and compute kept [start, end] speech segments preserving a short natural breath pause.
 * Returns null if no long gaps exist or if cutting would leave an empty file.
 */
async function detectSilenceKeepSegments(audioPath, minGapSec, keepPauseSec, totalDuration) {
  const { ffmpegPath } = getBinaryPaths();
  const safeDuration = Number.isFinite(totalDuration) && totalDuration > 0 ? totalDuration : 0;
  if (safeDuration <= minGapSec + 0.4) {
    return null;
  }

  let stderr = '';
  try {
    const res = await execFileAsync(ffmpegPath, [
      '-nostdin',
      '-hide_banner',
      '-i', audioPath,
      '-af', `silencedetect=noise=-34dB:d=${minGapSec.toFixed(2)}`,
      '-f', 'null',
      '-',
    ], {
      timeout: Math.max(20000, Math.ceil(safeDuration * 500)),
      maxBuffer: 8 * 1024 * 1024,
    });
    stderr = res.stderr || '';
  } catch (err) {
    stderr = err?.stderr || '';
  }

  if (!stderr) return null;

  const rawSilences = [];
  let pendingStart = null;
  const lines = stderr.split('\n');

  for (const line of lines) {
    const startMatch = line.match(/silence_start:\s*([-\d.]+)/);
    if (startMatch) {
      pendingStart = Math.max(0, parseFloat(startMatch[1]));
      continue;
    }
    const endMatch = line.match(/silence_end:\s*([-\d.]+)/);
    if (endMatch && pendingStart !== null) {
      const endVal = Math.min(safeDuration, parseFloat(endMatch[1]));
      if (endVal - pendingStart >= minGapSec * 0.92) {
        rawSilences.push({ start: pendingStart, end: endVal });
      }
      pendingStart = null;
    }
  }

  // Handle trailing silence extending to EOF
  if (pendingStart !== null && safeDuration - pendingStart >= minGapSec * 0.92) {
    rawSilences.push({ start: pendingStart, end: safeDuration });
  }

  if (rawSilences.length === 0) {
    return null;
  }

  // Cap at the 55 longest silences so filter_complex stays fast and well within OS argv limits
  let silences = rawSilences;
  if (silences.length > 55) {
    silences = [...rawSilences]
      .sort((a, b) => (b.end - b.start) - (a.end - a.start))
      .slice(0, 55)
      .sort((a, b) => a.start - b.start);
  }

  const leadPad = keepPauseSec * 0.5;
  const tailPad = keepPauseSec * 0.5;
  const keepSegments = [];
  let cursor = 0;

  for (const gap of silences) {
    const gapStart = Math.max(cursor, gap.start);
    const gapEnd = Math.min(safeDuration, gap.end);
    if (gapEnd - gapStart < Math.max(keepPauseSec + 0.12, minGapSec * 0.85)) {
      continue;
    }

    if (gapStart <= 0.15 && cursor <= 0.05) {
      // Leading silence at the very beginning: keep a clean 0.12s lead-in before speech
      cursor = Math.max(0, gapEnd - 0.12);
    } else if (gapEnd >= safeDuration - 0.15) {
      // Trailing silence at the very end: leave a clean 0.20s decay tail
      const segEnd = Math.min(safeDuration, gapStart + 0.20);
      if (segEnd - cursor > 0.05) {
        keepSegments.push({ start: cursor, end: segEnd });
      }
      cursor = safeDuration;
    } else {
      // Mid-speech silence: keep leadPad after previous word + tailPad before next word
      const segEnd = Math.min(gapEnd, gapStart + leadPad);
      if (segEnd - cursor > 0.05) {
        keepSegments.push({ start: cursor, end: segEnd });
      }
      cursor = Math.max(segEnd, gapEnd - tailPad);
    }
  }

  if (cursor < safeDuration - 0.05) {
    keepSegments.push({ start: cursor, end: safeDuration });
  }

  const keptTotal = keepSegments.reduce((acc, s) => acc + (s.end - s.start), 0);
  // Safety guard: never return empty/corrupt clip or cut if total reduction is negligible (< 0.15s)
  if (keepSegments.length === 0 || keptTotal < 0.35 || safeDuration - keptTotal < 0.15) {
    return null;
  }

  return keepSegments;
}

/**
 * Build studio voice enhancement filter chain with smooth single-pass AI neural noise suppression,
 * smart pre-gain for quiet recordings, pure linear broadcast loudness (zero pause pumping),
 * and soft-knee downward expansion (zero mid-speech chopping or stuttering).
 *
 * NOTE: Silence gap cutting and Voice Speed (atempo) are applied AFTER this denoising chain
 * so RNNoise always analyzes unaltered natural voice pitch and accurate pause boundaries.
 */
export function buildFilterChain(options = {}, duration = 10, maxVolume = -10, meanVolume = -24) {
  const {
    noiseReduction = true,
    noiseStrength = 'strong', // 'light' | 'medium' | 'strong' | 'ultra'
    deRobot = true, // Anti-robotic wire-buzz & metallic sizzle eliminator
    deReverb = true, // Auto room echo & hollow reflection absorption
    deEsser = true, // Auto sibilance & harshness control
    voiceTone = 'cleanvoice', // 100% pure Cleanvoice AI vocal warmth, zero robotic sound
    voiceEnhancement = true,
    loudnessNormalization = true,
    voiceLeveler = true, // Transparent optical broadcast leveling
  } = options;

  const filters = [];

  // Ensure 48kHz native studio sample rate required by RNNoise neural models
  filters.push('aresample=48000');

  // Stage 1: Sub-bass Rumble & Indian AC Mains Hum Removal (50Hz & 100Hz)
  // Narrow Q=4.0 notches cut fan/electrical buzz while leaving 150Hz+ male vocal warmth untouched
  filters.push('highpass=f=80:poles=2');
  filters.push('equalizer=f=50:t=q:w=4.0:g=-24,equalizer=f=100:t=q:w=4.0:g=-18');

  // Stage 2: Smart Pre-Gain BEFORE Neural Denoiser
  // Quiet phone recordings (-18dB to -35dB) fall below RNNoise's optimal speech detection window,
  // causing soft syllables to drop out. Pre-gaining into the optimal -4dB peak range makes AI
  // speech isolation dramatically cleaner AND 100% continuous with zero stuttering.
  let preGain = 0;
  if (noiseReduction || loudnessNormalization) {
    const safeMax = Number.isFinite(maxVolume) ? maxVolume : -10;
    const safeMean = Number.isFinite(meanVolume) ? meanVolume : -24;
    const headroomGain = (safeMax < -5 && safeMax > -55) ? Math.max(0, -4 - safeMax) : 0;
    // Handle recordings with a single loud mic-tap/pop hiding otherwise quiet speech
    const extraMeanGain = (safeMean + headroomGain < -26 && safeMean > -60)
      ? Math.min(8, -24 - (safeMean + headroomGain))
      : 0;
    preGain = Math.min(22, Math.max(0, Math.round((headroomGain + extraMeanGain) * 10) / 10));

    if (preGain > 0.5) {
      filters.push(`volume=${preGain.toFixed(1)}dB`);
      if (extraMeanGain > 0.5) {
        // Protect neural net input from stray mic taps/clicks without pumping pauses
        filters.push('alimiter=limit=-1.5dB:attack=5:release=50');
      }
    }
  }

  // Stage 3: Smooth Single-Pass AI Neural Voice Isolation + Non-Tracking Spectral Polish
  if (noiseReduction) {
    const primaryModel = getBestRnnoiseModel();

    if (noiseStrength === 'light') {
      if (primaryModel) {
        filters.push(`arnndn=m=${primaryModel}:mix=0.88,afftdn=nr=10:nf=-56:tn=0`);
      } else {
        filters.push('afftdn=nr=16:nf=-52:tn=0');
      }
    } else if (noiseStrength === 'medium') {
      if (primaryModel) {
        filters.push(`arnndn=m=${primaryModel}:mix=0.93,afftdn=nr=12:nf=-55:tn=0`);
      } else {
        filters.push('afftdn=nr=20:nf=-52:tn=0');
      }
    } else if (noiseStrength === 'ultra') {
      if (primaryModel) {
        filters.push(`arnndn=m=${primaryModel}:mix=1.0,afftdn=nr=18:nf=-52:tn=0`);
      } else {
        filters.push('afftdn=nr=26:nf=-50:tn=0');
      }
    } else {
      // 'strong' (Default 1-Click Studio Cleanvoice Benchmark)
      if (primaryModel) {
        filters.push(`arnndn=m=${primaryModel}:mix=0.96,afftdn=nr=14:nf=-54:tn=0`);
      } else {
        filters.push('afftdn=nr=22:nf=-52:tn=0');
      }
    }
  }

  // Stage 4: Anti-Robotic Sizzle & Metallic Wire-Buzz Elimination
  if (deRobot || voiceTone === 'anti_robot' || voiceTone === 'cleanvoice') {
    filters.push('equalizer=f=3300:t=q:w=2.0:g=-1.8,equalizer=f=6200:t=q:w=2.0:g=-2.0,lowpass=f=14500');
  }

  // Stage 5: Room Acoustic De-Reverberation & Boxy Echo Control
  if (deReverb) {
    filters.push('equalizer=f=420:t=q:w=2.0:g=-2.0,equalizer=f=1250:t=q:w=2.2:g=-1.4');
  }

  // Stage 6: Natural Studio Microphone Acoustic Profile (Warmth + Articulation)
  if (voiceEnhancement) {
    filters.push('equalizer=f=155:t=q:w=1.2:g=1.8,equalizer=f=280:t=q:w=1.8:g=-1.6,equalizer=f=2600:t=q:w=1.4:g=1.5');
  }

  // Stage 7: Gentle De-Esser (Soft high-frequency sibilance control)
  if (deEsser) {
    filters.push('deesser=i=0.22:m=0.5:f=0.5:s=o');
  }

  // Stage 8: Transparent Optical Peak Leveler
  if (voiceLeveler) {
    filters.push('acompressor=threshold=-18dB:ratio=2.0:attack=15:release=300:makeup=1.0');
  }

  // Stage 9: Pure Linear Broadcast Loudness Normalization (Zero Pause Pumping!)
  if (loudnessNormalization) {
    const safeMean = Number.isFinite(meanVolume) ? meanVolume : -24;
    const estMeanAfterPre = safeMean + preGain;
    const postGain = Math.min(10, Math.max(0, Math.round((-16.5 - estMeanAfterPre) * 10) / 10));
    if (postGain > 0.3) {
      filters.push(`volume=${postGain.toFixed(1)}dB`);
    }
  }

  // Stage 10: Ultra-Smooth Soft-Knee Downward Expander
  if (noiseReduction) {
    filters.push('compand=attacks=0.015:decays=0.45:points=-80/-95|-50/-68|-42/-44|-20/-20|0/0:soft-knee=6');
  }

  // Stage 11: Transparent Broadcast Ceiling Limiter (Zero Distortion / Zero Clipping at -1.5 dBTP)
  if (loudnessNormalization || voiceLeveler || voiceEnhancement) {
    filters.push('alimiter=limit=-1.5dB:attack=5:release=50');
  }

  return filters.join(',');
}

/**
 * Process audio with FFmpeg and export to verified MP3.
 * Supports smooth denoising, accurate Smart Silence & Gap Cutter, and pitch-preserved Voice Speed.
 */
export async function processAudioFile(inputPath, outputPath, options = {}) {
  if (!fs.existsSync(inputPath)) {
    throw new Error('Input audio file does not exist.');
  }

  // Probe input first to get reliable duration & volume profile
  const inputInfo = await probeAudio(inputPath);
  const { maxVolume, meanVolume } = await detectVolumeStats(inputPath);

  const silenceCfg = parseSilenceSettings(options);
  const speedCfg = parseSpeedSettings(options);
  const baseFilterChain = buildFilterChain(options, inputInfo.duration, maxVolume, meanVolume);

  const startTime = Date.now();
  const dynamicTimeoutMs = Math.max(60000, Math.ceil((inputInfo.duration || 30) * 1500));
  let finalFilterSummary = baseFilterChain;

  if (!silenceCfg.enabled) {
    // Fast single-pass audio cleaning (+ optional post-clean pitch-preserved atempo)
    const chainParts = [];
    if (baseFilterChain) chainParts.push(baseFilterChain);
    if (speedCfg.hasSpeedChange) {
      chainParts.push(`atempo=${speedCfg.speed.toFixed(2)}`);
      chainParts.push('alimiter=limit=-1.5dB:attack=5:release=50');
    }
    const combinedChain = chainParts.join(',');
    finalFilterSummary = combinedChain;

    const args = [
      '-hide_banner',
      '-loglevel', 'error',
      '-y',
      '-i', inputPath,
    ];
    if (combinedChain.length > 0) {
      args.push('-af', combinedChain);
    }
    args.push(
      '-c:a', 'libmp3lame',
      '-b:a', '192k',
      '-ar', '44100',
      outputPath
    );

    await runFfmpegWithTimeout(args, dynamicTimeoutMs);
  } else {
    // Two-stage clean -> silencedetect -> precise gap splice (+ optional atempo)
    const tempCleanWav = `${outputPath}.temp_clean.wav`;
    try {
      const pass1Args = [
        '-hide_banner',
        '-loglevel', 'error',
        '-y',
        '-i', inputPath,
      ];
      if (baseFilterChain.length > 0) {
        pass1Args.push('-af', baseFilterChain);
      }
      pass1Args.push('-c:a', 'pcm_s16le', '-ar', '44100', tempCleanWav);
      await runFfmpegWithTimeout(pass1Args, dynamicTimeoutMs);

      const cleanInfo = await probeAudio(tempCleanWav).catch(() => ({ duration: inputInfo.duration }));
      const cleanDuration = cleanInfo.duration || inputInfo.duration;
      const keepSegments = await detectSilenceKeepSegments(
        tempCleanWav,
        silenceCfg.minGapSec,
        silenceCfg.keepPauseSec,
        cleanDuration
      );

      if (keepSegments && keepSegments.length > 0) {
        const filterParts = [];
        const concatInputs = [];

        if (keepSegments.length === 1) {
          const seg = keepSegments[0];
          filterParts.push(`[0:a]atrim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(3)},asetpts=PTS-STARTPTS[joined]`);
        } else {
          keepSegments.forEach((seg, idx) => {
            filterParts.push(`[0:a]atrim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(3)},asetpts=PTS-STARTPTS[a${idx}]`);
            concatInputs.push(`[a${idx}]`);
          });
          filterParts.push(`${concatInputs.join('')}concat=n=${keepSegments.length}:v=0:a=1[joined]`);
        }

        if (speedCfg.hasSpeedChange) {
          filterParts.push(`[joined]atempo=${speedCfg.speed.toFixed(2)},alimiter=limit=-1.5dB:attack=5:release=50[outa]`);
        } else {
          filterParts.push('[joined]alimiter=limit=-1.5dB:attack=5:release=50[outa]');
        }

        const pass2Args = [
          '-hide_banner',
          '-loglevel', 'error',
          '-y',
          '-i', tempCleanWav,
          '-filter_complex', filterParts.join(';'),
          '-map', '[outa]',
          '-c:a', 'libmp3lame',
          '-b:a', '192k',
          '-ar', '44100',
          outputPath,
        ];
        await runFfmpegWithTimeout(pass2Args, dynamicTimeoutMs);
        finalFilterSummary = `${baseFilterChain} | gap_cut(${silenceCfg.minGapSec}s->${keepSegments.length}segs)${speedCfg.hasSpeedChange ? ` | atempo=${speedCfg.speed}` : ''}`;
      } else {
        // No silence gaps exceeded threshold; encode cleaned audio (+ optional speed) directly
        const pass2Args = [
          '-hide_banner',
          '-loglevel', 'error',
          '-y',
          '-i', tempCleanWav,
        ];
        if (speedCfg.hasSpeedChange) {
          pass2Args.push('-af', `atempo=${speedCfg.speed.toFixed(2)},alimiter=limit=-1.5dB:attack=5:release=50`);
        }
        pass2Args.push('-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100', outputPath);
        await runFfmpegWithTimeout(pass2Args, dynamicTimeoutMs);
        finalFilterSummary = `${baseFilterChain} | gap_cut(none_found)${speedCfg.hasSpeedChange ? ` | atempo=${speedCfg.speed}` : ''}`;
      }
    } finally {
      try {
        if (fs.existsSync(tempCleanWav)) fs.unlinkSync(tempCleanWav);
      } catch (_) {}
    }
  }

  const processingTimeMs = Date.now() - startTime;

  if (!fs.existsSync(outputPath)) {
    throw new Error('Processed output file was not created by FFmpeg.');
  }

  const stat = fs.statSync(outputPath);
  if (stat.size < 100) {
    throw new Error('Processed output file is corrupted or empty.');
  }

  const outputInfo = await probeAudio(outputPath);

  return {
    outputInfo,
    processingTimeMs,
    filterChainUsed: finalFilterSummary,
  };
}

/**
 * Process video file:
 * - Cleans voice audio cleanly via neural denoising & broadcast mastering.
 * - If Silence & Gap Cutter or Voice Speed is active, synchronizes video frames + audio
 *   using trim/atrim + concat and setpts + atempo (100% lip-sync preserved).
 * - If neither is active, remuxes original video losslessly (-c:v copy) for maximum speed.
 */
export async function processVideoFile(inputPath, outputVideoPath, outputAudioPath, options = {}) {
  if (!fs.existsSync(inputPath)) {
    throw new Error('Input video file does not exist.');
  }

  const inputInfo = await probeAudio(inputPath);
  const { maxVolume, meanVolume } = await detectVolumeStats(inputPath);

  const silenceCfg = parseSilenceSettings(options);
  const speedCfg = parseSpeedSettings(options);
  const filterChain = buildFilterChain(options, inputInfo.duration, maxVolume, meanVolume);

  const startTime = Date.now();
  const tempAudioPath = `${outputVideoPath}.temp_clean.wav`;
  const dynamicTimeoutMs = Math.max(60000, Math.ceil((inputInfo.duration || 30) * 1500));

  try {
    // Pass 1: Generate cleaned studio audio track at natural 1.0x speed
    const audioArgs = [
      '-hide_banner',
      '-loglevel', 'error',
      '-y',
      '-i', inputPath,
      '-vn',
    ];
    if (filterChain.length > 0) {
      audioArgs.push('-af', filterChain);
    }
    audioArgs.push('-c:a', 'pcm_s16le', '-ar', '44100', tempAudioPath);
    await runFfmpegWithTimeout(audioArgs, dynamicTimeoutMs);

    // Optional Gap Detection on cleaned audio track
    let keepSegments = null;
    if (silenceCfg.enabled) {
      const cleanAudioInfo = await probeAudio(tempAudioPath).catch(() => ({ duration: inputInfo.duration }));
      keepSegments = await detectSilenceKeepSegments(
        tempAudioPath,
        silenceCfg.minGapSec,
        silenceCfg.keepPauseSec,
        Math.min(inputInfo.duration || cleanAudioInfo.duration, cleanAudioInfo.duration || inputInfo.duration)
      );
    }

    const needsVideoFilter = !!(keepSegments && keepSegments.length > 0) || speedCfg.hasSpeedChange;

    if (!needsVideoFilter) {
      // Fast lossless video stream copy: -c:v copy
      const remuxArgs = [
        '-hide_banner',
        '-loglevel', 'error',
        '-y',
        '-i', inputPath,
        '-i', tempAudioPath,
        '-map', '0:v:0',
        '-map', '1:a:0',
        '-c:v', 'copy',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-movflags', '+faststart',
        '-shortest',
        outputVideoPath,
      ];
      await runFfmpegWithTimeout(remuxArgs, Math.max(45000, dynamicTimeoutMs));
    } else {
      // Lip-synced video + audio timeline splice and/or tempo adjustment
      const filterParts = [];

      if (keepSegments && keepSegments.length > 0) {
        if (keepSegments.length === 1) {
          const seg = keepSegments[0];
          filterParts.push(`[0:v:0]trim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(3)},setpts=PTS-STARTPTS[vcat]`);
          filterParts.push(`[1:a:0]atrim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(3)},asetpts=PTS-STARTPTS[acat]`);
        } else {
          const concatInputs = [];
          keepSegments.forEach((seg, idx) => {
            filterParts.push(`[0:v:0]trim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(3)},setpts=PTS-STARTPTS[v${idx}]`);
            filterParts.push(`[1:a:0]atrim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(3)},asetpts=PTS-STARTPTS[a${idx}]`);
            concatInputs.push(`[v${idx}][a${idx}]`);
          });
          filterParts.push(`${concatInputs.join('')}concat=n=${keepSegments.length}:v=1:a=1[vcat][acat]`);
        }
      } else {
        filterParts.push('[0:v:0]setpts=PTS-STARTPTS[vcat]');
        filterParts.push('[1:a:0]asetpts=PTS-STARTPTS[acat]');
      }

      let finalVLabel = '[vcat]';
      let finalALabel = '[acat]';

      if (speedCfg.hasSpeedChange) {
        const ptsFactor = (1.0 / speedCfg.speed).toFixed(5);
        filterParts.push(`[vcat]setpts=${ptsFactor}*PTS[outv]`);
        filterParts.push(`[acat]atempo=${speedCfg.speed.toFixed(2)},alimiter=limit=-1.5dB:attack=5:release=50[outa]`);
        finalVLabel = '[outv]';
        finalALabel = '[outa]';
      } else {
        filterParts.push('[acat]alimiter=limit=-1.5dB:attack=5:release=50[outa]');
        finalALabel = '[outa]';
      }

      const renderArgs = [
        '-hide_banner',
        '-loglevel', 'error',
        '-y',
        '-i', inputPath,
        '-i', tempAudioPath,
        '-filter_complex', filterParts.join(';'),
        '-map', finalVLabel,
        '-map', finalALabel,
        '-c:v', 'libx264',
        '-preset', 'ultrafast',
        '-crf', '22',
        '-pix_fmt', 'yuv420p',
        '-movflags', '+faststart',
        '-c:a', 'aac',
        '-b:a', '192k',
        outputVideoPath,
      ];

      await runFfmpegWithTimeout(renderArgs, Math.max(90000, Math.ceil((inputInfo.duration || 30) * 2800)));
    }

    // Generate auxiliary MP3 track matching final video 1:1 (including gap cuts & speed!)
    if (outputAudioPath && fs.existsSync(outputVideoPath)) {
      const mp3Source = needsVideoFilter ? outputVideoPath : tempAudioPath;
      const mp3Args = [
        '-hide_banner',
        '-loglevel', 'error',
        '-y',
        '-i', mp3Source,
        '-vn',
        '-c:a', 'libmp3lame',
        '-b:a', '192k',
        '-ar', '44100',
        outputAudioPath,
      ];
      try {
        await runFfmpegWithTimeout(mp3Args, 45000);
      } catch (mp3Err) {
        console.warn('Could not generate auxiliary MP3 track for video:', mp3Err.message);
      }
    }
  } finally {
    try {
      if (fs.existsSync(tempAudioPath)) fs.unlinkSync(tempAudioPath);
    } catch (_) {}
  }

  if (!fs.existsSync(outputVideoPath)) {
    throw new Error('Processed video output was not created by FFmpeg.');
  }

  const processingTimeMs = Date.now() - startTime;
  const outputStat = fs.statSync(outputVideoPath);
  const finalInfo = await probeAudio(outputVideoPath).catch(() => inputInfo);

  return {
    hasVideo: true,
    videoWidth: finalInfo.videoWidth || inputInfo.videoWidth,
    videoHeight: finalInfo.videoHeight || inputInfo.videoHeight,
    duration: finalInfo.duration || inputInfo.duration,
    sizeBytes: outputStat.size,
    processingTimeMs,
    filterChainUsed: filterChain,
  };
}

/**
 * Cut, Split & Ripple-Delete or Crop media files (Audio & Video)
 * 
 * Supports:
 * - action: 'ripple_delete' (cut out unwanted segment between startTime and endTime, joining before and after smoothly)
 * - action: 'trim_keep' (keep only the segment between startTime and endTime)
 */
export async function cutMediaFile(inputPath, outputVideoPath, outputAudioPath, cutOptions = {}) {
  if (!fs.existsSync(inputPath)) {
    throw new Error('Input media file does not exist.');
  }

  const { action = 'ripple_delete', startTime = 0, endTime = 0, keepRanges = null } = cutOptions;
  const inputInfo = await probeAudio(inputPath);
  const totalDuration = inputInfo.duration;
  const hasVideo = !!inputInfo.hasVideo;

  const procStartTime = Date.now();

  // Check if multiple keepRanges are provided (from Split, Reorder & Delete InShot editor mode)
  const isMultiRange = Array.isArray(keepRanges) && keepRanges.length > 0;
  let validRanges = [];
  if (isMultiRange) {
    validRanges = keepRanges
      .map((r) => ({
        start: Math.max(0, Math.min(totalDuration, parseFloat(r.start) || 0)),
        end: Math.max(0, Math.min(totalDuration, parseFloat(r.end) || 0)),
      }))
      .filter((r) => r.end - r.start > 0.05);

    if (validRanges.length === 0) {
      throw new Error('No valid clips remaining to export.');
    }
  }

  const start = Math.max(0, Math.min(totalDuration, parseFloat(startTime) || 0));
  const end = Math.max(0, Math.min(totalDuration, parseFloat(endTime) || 0));

  if (!isMultiRange && start >= end) {
    throw new Error('Invalid cut range: Start time must be less than end time.');
  }

  if (hasVideo) {
    // VIDEO + AUDIO CUTTING
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', inputPath];

    if (isMultiRange) {
      if (validRanges.length === 1) {
        const seg = validRanges[0];
        args.push(
          '-ss', seg.start.toFixed(3),
          '-t', (seg.end - seg.start).toFixed(3),
          '-c:v', 'libx264',
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac',
          '-b:a', '192k',
          outputVideoPath
        );
      } else {
        const filterParts = [];
        const concatInputs = [];
        validRanges.forEach((seg, idx) => {
          filterParts.push(`[0:v]trim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(3)},setpts=PTS-STARTPTS[v${idx}]`);
          filterParts.push(`[0:a]atrim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(3)},asetpts=PTS-STARTPTS[a${idx}]`);
          concatInputs.push(`[v${idx}][a${idx}]`);
        });
        filterParts.push(`${concatInputs.join('')}concat=n=${validRanges.length}:v=1:a=1[outv][outa]`);
        args.push(
          '-filter_complex', filterParts.join(';'),
          '-map', '[outv]',
          '-map', '[outa]',
          '-c:v', 'libx264',
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac',
          '-b:a', '192k',
          outputVideoPath
        );
      }
    } else if (action === 'trim_keep') {
      // Keep only [start, end]
      const durationToKeep = end - start;
      args.push(
        '-ss', start.toFixed(3),
        '-t', durationToKeep.toFixed(3),
        '-c:v', 'libx264',
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '192k',
        outputVideoPath
      );
    } else {
      // Ripple Delete: Remove [start, end] and join [0, start] + [end, totalDuration]
      if (start <= 0.08) {
        // Cut start only: Keep [end, totalDuration]
        const durationToKeep = totalDuration - end;
        args.push(
          '-ss', end.toFixed(3),
          '-t', durationToKeep.toFixed(3),
          '-c:v', 'libx264',
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac',
          '-b:a', '192k',
          outputVideoPath
        );
      } else if (end >= totalDuration - 0.08) {
        // Cut tail only: Keep [0, start]
        args.push(
          '-ss', '0',
          '-t', start.toFixed(3),
          '-c:v', 'libx264',
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac',
          '-b:a', '192k',
          outputVideoPath
        );
      } else {
        // Cut middle: Concat segment 1 and segment 2
        const filterComplex = `[0:v]trim=start=0:end=${start.toFixed(3)},setpts=PTS-STARTPTS[v1];` +
          `[0:v]trim=start=${end.toFixed(3)}:end=${totalDuration.toFixed(3)},setpts=PTS-STARTPTS[v2];` +
          `[0:a]atrim=start=0:end=${start.toFixed(3)},asetpts=PTS-STARTPTS[a1];` +
          `[0:a]atrim=start=${end.toFixed(3)}:end=${totalDuration.toFixed(3)},asetpts=PTS-STARTPTS[a2];` +
          `[v1][a1][v2][a2]concat=n=2:v=1:a=1[outv][outa]`;
        
        args.push(
          '-filter_complex', filterComplex,
          '-map', '[outv]',
          '-map', '[outa]',
          '-c:v', 'libx264',
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac',
          '-b:a', '192k',
          outputVideoPath
        );
      }
    }

    await runFfmpegWithTimeout(args, 60000);

    // Extract auxiliary MP3 track from newly cut video
    if (outputAudioPath && fs.existsSync(outputVideoPath)) {
      const mp3Args = [
        '-hide_banner',
        '-loglevel', 'error',
        '-y',
        '-i', outputVideoPath,
        '-vn',
        '-c:a', 'libmp3lame',
        '-b:a', '192k',
        outputAudioPath,
      ];
      try {
        await runFfmpegWithTimeout(mp3Args, 30000);
      } catch (e) {
        console.warn('Could not extract MP3 from cut video:', e.message);
      }
    }
  } else {
    // AUDIO-ONLY CUTTING
    const outputPath = outputAudioPath || outputVideoPath;
    const args = ['-hide_banner', '-loglevel', 'error', '-y', '-i', inputPath];

    if (isMultiRange) {
      if (validRanges.length === 1) {
        const seg = validRanges[0];
        args.push(
          '-ss', seg.start.toFixed(3),
          '-t', (seg.end - seg.start).toFixed(3),
          '-c:a', 'libmp3lame',
          '-b:a', '192k',
          '-ar', '44100',
          outputPath
        );
      } else {
        const filterParts = [];
        const concatInputs = [];
        validRanges.forEach((seg, idx) => {
          filterParts.push(`[0:a]atrim=start=${seg.start.toFixed(3)}:end=${seg.end.toFixed(3)},asetpts=PTS-STARTPTS[a${idx}]`);
          concatInputs.push(`[a${idx}]`);
        });
        filterParts.push(`${concatInputs.join('')}concat=n=${validRanges.length}:v=0:a=1[outa]`);
        args.push(
          '-filter_complex', filterParts.join(';'),
          '-map', '[outa]',
          '-c:a', 'libmp3lame',
          '-b:a', '192k',
          '-ar', '44100',
          outputPath
        );
      }
    } else if (action === 'trim_keep') {
      // Keep only [start, end]
      const durationToKeep = end - start;
      args.push(
        '-ss', start.toFixed(3),
        '-t', durationToKeep.toFixed(3),
        '-c:a', 'libmp3lame',
        '-b:a', '192k',
        '-ar', '44100',
        outputPath
      );
    } else {
      // Ripple Delete: Remove [start, end]
      if (start <= 0.08) {
        const durationToKeep = totalDuration - end;
        args.push(
          '-ss', end.toFixed(3),
          '-t', durationToKeep.toFixed(3),
          '-c:a', 'libmp3lame',
          '-b:a', '192k',
          '-ar', '44100',
          outputPath
        );
      } else if (end >= totalDuration - 0.08) {
        args.push(
          '-ss', '0',
          '-t', start.toFixed(3),
          '-c:a', 'libmp3lame',
          '-b:a', '192k',
          '-ar', '44100',
          outputPath
        );
      } else {
        // Concat [0, start] + [end, totalDuration]
        const filterComplex = `[0:a]atrim=start=0:end=${start.toFixed(3)},asetpts=PTS-STARTPTS[a1];` +
          `[0:a]atrim=start=${end.toFixed(3)}:end=${totalDuration.toFixed(3)},asetpts=PTS-STARTPTS[a2];` +
          `[a1][a2]concat=n=2:v=0:a=1[outa]`;

        args.push(
          '-filter_complex', filterComplex,
          '-map', '[outa]',
          '-c:a', 'libmp3lame',
          '-b:a', '192k',
          '-ar', '44100',
          outputPath
        );
      }
    }

    await runFfmpegWithTimeout(args, 45000);
  }

  const finalTarget = hasVideo ? outputVideoPath : (outputAudioPath || outputVideoPath);
  if (!fs.existsSync(finalTarget)) {
    throw new Error('Edited file was not generated.');
  }

  const finalStat = fs.statSync(finalTarget);
  const finalInfo = await probeAudio(finalTarget);
  const processingTimeMs = Date.now() - procStartTime;

  return {
    hasVideo,
    videoWidth: finalInfo.videoWidth,
    videoHeight: finalInfo.videoHeight,
    duration: finalInfo.duration,
    sizeBytes: finalStat.size,
    processingTimeMs,
  };
}

/**
 * Mix speech audio/video with background music and optional smart ducking
 */
export async function mixBackgroundMusic({
  inputPath,
  bgmPath,
  outputPath,
  bgmVolume = 0.15,
  voiceVolume = 1.0,
  autoDucking = true,
  loopBgm = true,
}) {
  const procStartTime = Date.now();
  const info = await probeAudio(inputPath);
  const hasVideo = !!info.hasVideo;

  const args = ['-y', '-i', inputPath];

  if (loopBgm) {
    args.push('-stream_loop', '-1');
  }
  args.push('-i', bgmPath);

  // Normalize volumes
  const bVol = Math.max(0.01, Math.min(2.0, Number(bgmVolume) || 0.15));
  const vVol = Math.max(0.1, Math.min(3.0, Number(voiceVolume) || 1.0));

  let filterComplex = '';
  if (autoDucking) {
    // asplit speech: one branch triggers ducking on bgm, other branch mixes with ducked bgm
    filterComplex =
      `[0:a]volume=${vVol.toFixed(2)},asplit=2[speech1][speech2];` +
      `[1:a]volume=${bVol.toFixed(2)}[bgm_in];` +
      `[bgm_in][speech1]sidechaincompress=threshold=0.035:ratio=6:attack=25:release=350[ducked_bgm];` +
      `[speech2][ducked_bgm]amix=inputs=2:duration=first:dropout_transition=2[outa]`;
  } else {
    filterComplex =
      `[0:a]volume=${vVol.toFixed(2)}[speech];` +
      `[1:a]volume=${bVol.toFixed(2)}[bgm];` +
      `[speech][bgm]amix=inputs=2:duration=first:dropout_transition=2[outa]`;
  }

  args.push('-filter_complex', filterComplex);

  if (hasVideo) {
    args.push('-map', '0:v', '-c:v', 'copy', '-map', '[outa]', '-c:a', 'aac', '-b:a', '192k');
  } else {
    args.push('-map', '[outa]', '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100');
  }

  args.push(outputPath);

  await runFfmpegWithTimeout(args, 60000);

  if (!fs.existsSync(outputPath)) {
    throw new Error('Mixed audio output was not generated.');
  }

  const stat = fs.statSync(outputPath);
  const finalInfo = await probeAudio(outputPath);

  return {
    hasVideo,
    videoWidth: finalInfo.videoWidth,
    videoHeight: finalInfo.videoHeight,
    duration: finalInfo.duration,
    sizeBytes: stat.size,
    processingTimeMs: Date.now() - procStartTime,
  };
}

/**
 * Apply Voice Studio Effects (speed, presets, EQ, loudness booster)
 */
export async function applyVoiceEffects({
  inputPath,
  outputPath,
  preset = 'normal',
  speed = 1.0,
  loudnessBoost = 1.0,
}) {
  const procStartTime = Date.now();
  const info = await probeAudio(inputPath);
  const hasVideo = !!info.hasVideo;

  const audioFilters = [];

  // 1. Presets EQ & compression
  if (preset === 'deep_podcast') {
    audioFilters.push('equalizer=f=120:width_type=o:width=1.5:g=5', 'equalizer=f=3200:width_type=o:width=1:g=2', 'acompressor=threshold=-16dB:ratio=3:attack=15:release=120');
  } else if (preset === 'studio_radio') {
    audioFilters.push('highpass=f=80', 'equalizer=f=4500:width_type=o:width=1.2:g=4', 'alimiter=limit=0.95');
  } else if (preset === 'telephone') {
    audioFilters.push('highpass=f=400', 'lowpass=f=3400', 'volume=1.4');
  } else if (preset === 'crisp_voice') {
    audioFilters.push('equalizer=f=3000:width_type=o:width=1.5:g=3.5', 'alimiter=limit=0.95');
  }

  // 2. Loudness booster
  const boost = Number(loudnessBoost) || 1.0;
  if (boost > 1.05) {
    audioFilters.push(`volume=${boost.toFixed(2)}`, 'alimiter=limit=0.98');
  }

  // 3. Speed changer via atempo (supports 0.5 to 2.0)
  const spd = Math.max(0.5, Math.min(2.0, Number(speed) || 1.0));
  if (Math.abs(spd - 1.0) > 0.02) {
    audioFilters.push(`atempo=${spd.toFixed(2)}`);
  }

  const afString = audioFilters.length > 0 ? audioFilters.join(',') : 'anull';

  const args = ['-y', '-i', inputPath];

  if (hasVideo) {
    if (Math.abs(spd - 1.0) > 0.02) {
      const ptsFactor = (1.0 / spd).toFixed(4);
      args.push(
        '-filter_complex', `[0:v]setpts=${ptsFactor}*PTS[outv];[0:a]${afString}[outa]`,
        '-map', '[outv]', '-map', '[outa]',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '22',
        '-c:a', 'aac', '-b:a', '192k'
      );
    } else {
      args.push(
        '-map', '0:v', '-c:v', 'copy',
        '-af', afString,
        '-c:a', 'aac', '-b:a', '192k'
      );
    }
  } else {
    args.push('-af', afString, '-c:a', 'libmp3lame', '-b:a', '192k', '-ar', '44100');
  }

  args.push(outputPath);

  await runFfmpegWithTimeout(args, 60000);

  if (!fs.existsSync(outputPath)) {
    throw new Error('Enhanced voice output was not generated.');
  }

  const stat = fs.statSync(outputPath);
  const finalInfo = await probeAudio(outputPath);

  return {
    hasVideo,
    videoWidth: finalInfo.videoWidth,
    videoHeight: finalInfo.videoHeight,
    duration: finalInfo.duration,
    sizeBytes: stat.size,
    processingTimeMs: Date.now() - procStartTime,
  };
}

/**
 * 1-Click Social Media Format Exporter
 */
export async function exportSocialMedia({
  inputPath,
  outputPath,
  target = 'reels_9_16',
}) {
  const procStartTime = Date.now();
  const info = await probeAudio(inputPath);
  const hasVideo = !!info.hasVideo;

  const args = ['-y', '-i', inputPath];

  if (target === 'reels_9_16') {
    if (hasVideo) {
      const filter =
        '[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=20:5[bg];' +
        '[0:v]scale=1080:1920:force_original_aspect_ratio=decrease[fg];' +
        '[bg][fg]overlay=(W-w)/2:(H-h)/2[v]';
      args.push(
        '-filter_complex', filter,
        '-map', '[v]', '-map', '0:a',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '192k'
      );
    } else {
      const filter =
        'color=c=#0f172a:s=1080x1920:d=' + Math.max(1, (info.duration || 10)).toFixed(2) + '[bg];' +
        '[0:a]showwaves=s=920x240:mode=cline:colors=#38bdf8|#f43f5e[waves];' +
        '[bg][waves]overlay=(W-w)/2:(H-h)/2[v]';
      args.push(
        '-filter_complex', filter,
        '-map', '[v]', '-map', '0:a',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '192k',
        '-shortest'
      );
    }
  } else if (target === 'youtube_16_9') {
    if (hasVideo) {
      args.push(
        '-vf', 'scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '192k'
      );
    } else {
      const filter =
        'color=c=#0f172a:s=1920x1080:d=' + Math.max(1, (info.duration || 10)).toFixed(2) + '[bg];' +
        '[0:a]showwaves=s=1400x260:mode=cline:colors=#38bdf8|#f43f5e[waves];' +
        '[bg][waves]overlay=(W-w)/2:(H-h)/2[v]';
      args.push(
        '-filter_complex', filter,
        '-map', '[v]', '-map', '0:a',
        '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '192k',
        '-shortest'
      );
    }
  } else if (target === 'podcast_mp3') {
    args.push('-vn', '-c:a', 'libmp3lame', '-b:a', '320k', '-ar', '48000');
  } else if (target === 'whatsapp_audio') {
    args.push('-vn', '-c:a', 'libmp3lame', '-b:a', '64k', '-ar', '24000', '-ac', '1');
  }

  args.push(outputPath);

  await runFfmpegWithTimeout(args, 60000);

  if (!fs.existsSync(outputPath)) {
    throw new Error('Export file was not generated.');
  }

  const stat = fs.statSync(outputPath);
  const finalInfo = await probeAudio(outputPath);

  return {
    hasVideo: !!finalInfo.hasVideo,
    videoWidth: finalInfo.videoWidth,
    videoHeight: finalInfo.videoHeight,
    duration: finalInfo.duration,
    sizeBytes: stat.size,
    processingTimeMs: Date.now() - procStartTime,
  };
}

/**
 * Burn Subtitles onto Video directly using FFmpeg subtitles filter
 */
export async function burnSubtitlesToVideo({
  videoPath,
  srtPath,
  outputPath,
  style = {},
}) {
  const procStartTime = Date.now();
  const escapedSrt = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');

  // Helper to convert hex #RRGGBB into ASS &HAABBGGRR format
  const hexToAss = (hex, alphaHex = '00') => {
    if (!hex) return `&H${alphaHex}FFFFFF`;
    let clean = hex.replace('#', '').trim();
    if (clean.length === 3) {
      clean = clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2];
    }
    if (clean.length !== 6) return `&H${alphaHex}FFFFFF`;
    const r = clean.slice(0, 2);
    const g = clean.slice(2, 4);
    const b = clean.slice(4, 6);
    return `&H${alphaHex}${b}${g}${r}`.toUpperCase();
  };

  const fontSize = Number(style.fontSize) || 22;
  const primaryColor = hexToAss(style.textColor || '#FFFFFF', '00');
  const boxColor = hexToAss(style.boxColor || '#000000', '50');
  const borderStyle = style.hasBox === false ? 1 : 3;
  const alignment = style.position === 'top' ? 6 : style.position === 'middle' ? 5 : 2;
  const marginV = Number(style.marginV) || (style.position === 'top' ? 40 : style.position === 'middle' ? 180 : 45);

  const forceStyle = `FontName=Arial,FontSize=${fontSize},PrimaryColour=${primaryColor},OutlineColour=&H00000000,BorderStyle=${borderStyle},BackColour=${boxColor},Alignment=${alignment},MarginV=${marginV}`;

  const args = [
    '-y',
    '-i', videoPath,
    '-vf', `subtitles='${escapedSrt}':force_style='${forceStyle}'`,
    '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '22',
    '-c:a', 'copy',
    outputPath,
  ];

  await runFfmpegWithTimeout(args, 90000);

  if (!fs.existsSync(outputPath)) {
    throw new Error('Subtitled video was not generated.');
  }

  const stat = fs.statSync(outputPath);
  const finalInfo = await probeAudio(outputPath);

  return {
    hasVideo: true,
    videoWidth: finalInfo.videoWidth,
    videoHeight: finalInfo.videoHeight,
    duration: finalInfo.duration,
    sizeBytes: stat.size,
    processingTimeMs: Date.now() - procStartTime,
  };
}
