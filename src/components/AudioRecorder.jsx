import React, { useState, useRef, useEffect } from 'react';
import { 
  Mic, 
  Square, 
  Play, 
  Pause, 
  RotateCcw, 
  AlertCircle, 
  Volume2, 
  CheckCircle2, 
  Sparkles, 
  Loader2 
} from 'lucide-react';
import { uploadMediaFile } from '../utils/uploadHelper';

export default function AudioRecorder({ onRecordingComplete, onError, isProcessingUpload, setIsProcessingUpload, t, lang }) {
  const [isRecording, setIsRecording] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [recordTimeSec, setRecordTimeSec] = useState(0);
  const [audioLevel, setAudioLevel] = useState(0);
  const [micPermissionDenied, setMicPermissionDenied] = useState(false);

  // Post-recording preview state
  const [recordedBlob, setRecordedBlob] = useState(null);
  const [recordedUrl, setRecordedUrl] = useState(null);
  const [recordedMime, setRecordedMime] = useState('audio/webm');
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);

  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const streamRef = useRef(null);
  const audioContextRef = useRef(null);
  const analyserRef = useRef(null);
  const animationFrameRef = useRef(null);
  const timerIntervalRef = useRef(null);
  const previewAudioRef = useRef(null);

  // Format seconds to mm:ss
  const formatTime = (seconds) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  // Determine best supported audio format for browser
  const getSupportedMimeType = () => {
    if (typeof MediaRecorder === 'undefined') return '';
    const candidates = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/mp4',
      'audio/aac',
      'audio/wav',
    ];
    for (const type of candidates) {
      if (MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(type)) {
        return type;
      }
    }
    return '';
  };

  // Start audio recording
  const startRecording = async () => {
    try {
      setMicPermissionDenied(false);
      audioChunksRef.current = [];
      setRecordedBlob(null);
      if (recordedUrl) {
        URL.revokeObjectURL(recordedUrl);
        setRecordedUrl(null);
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        onError(lang === 'hi'
          ? 'यह ब्राउज़र सीधे माइक रिकॉर्डिंग सपोर्ट नहीं करता। कृपया फ़ाइल अपलोड टैब का उपयोग करें या HTTPS पर खोलें।'
          : 'Direct microphone recording requires HTTPS and a supported browser. Please use the File Upload tab.');
        return;
      }

      if (typeof MediaRecorder === 'undefined') {
        onError(lang === 'hi'
          ? 'इस ब्राउज़र में MediaRecorder उपलब्ध नहीं है। कृपया Safari/Chrome अपडेट करें या ऑडियो अपलोड करें।'
          : 'MediaRecorder is unavailable in this browser. Please update your browser or upload an audio file.');
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: false, // Let our backend DSP do the heavy suppression
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      // Audio visualizer setup (iOS Safari requires resuming AudioContext on user gesture)
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioCtx();
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        audioContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        analyser.smoothingTimeConstant = 0.6;
        source.connect(analyser);
        analyserRef.current = analyser;

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const updateMeter = () => {
          if (!analyserRef.current) return;
          analyserRef.current.getByteFrequencyData(dataArray);
          let sum = 0;
          for (let i = 0; i < dataArray.length; i++) {
            sum += dataArray[i];
          }
          const avg = sum / dataArray.length;
          setAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
          animationFrameRef.current = requestAnimationFrame(updateMeter);
        };
        updateMeter();
      } catch (e) {
        console.warn('Web Audio API visualizer unsupported:', e);
      }

      const mimeType = getSupportedMimeType();
      setRecordedMime(mimeType);
      const recorderOptions = mimeType ? { mimeType } : {};
      const mediaRecorder = new MediaRecorder(stream, recorderOptions);
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = () => {
        const finalType = mimeType || 'audio/webm';
        const blob = new Blob(audioChunksRef.current, { type: finalType });

        // Safe stream track release
        if (streamRef.current) {
          streamRef.current.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
        }
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
          animationFrameRef.current = null;
        }
        if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
          audioContextRef.current.close().catch(() => {});
          audioContextRef.current = null;
        }
        setAudioLevel(0);

        if (!blob || blob.size === 0) {
          onError(lang === 'hi'
            ? 'कोई आवाज़ रिकॉर्ड नहीं हो पाई। कृपया माइक चेक करें और कम से कम 1-2 सेकंड बोलें।'
            : 'No audio was captured. Please check your microphone and speak for at least 1-2 seconds.');
          return;
        }

        setRecordedBlob(blob);
        const url = URL.createObjectURL(blob);
        setRecordedUrl(url);
      };

      // Collect data every 250ms for reliability
      mediaRecorder.start(250);
      setIsRecording(true);
      setIsPaused(false);
      setRecordTimeSec(0);

      if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = setInterval(() => {
        setRecordTimeSec((prev) => prev + 1);
      }, 1000);

    } catch (err) {
      console.error('Error starting microphone recording:', err);
      if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
        setMicPermissionDenied(true);
      } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
        onError(lang === 'hi'
          ? 'इस डिवाइस में कोई माइक्रोफ़ोन नहीं मिला। कृपया माइक/हेडसेट जोड़ें या फ़ाइल अपलोड करें।'
          : 'No microphone was found on this device. Please connect a mic or upload a file.');
      } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
        onError(lang === 'hi'
          ? 'माइक्रोफ़ोन किसी अन्य ऐप में उपयोग हो रहा है। कृपया अन्य ऐप बंद कर पुनः प्रयास करें।'
          : 'Microphone is busy in another app. Please close other apps and try again.');
      } else if (err.name === 'SecurityError') {
        onError(lang === 'hi'
          ? 'लाइव रिकॉर्डिंग के लिए सुरक्षित HTTPS कनेक्शन आवश्यक है। कृपया HTTPS पर खोलें या फ़ाइल अपलोड करें।'
          : 'Live recording requires a secure HTTPS connection. Please open via HTTPS or upload a file.');
      } else {
        onError(err.message || (lang === 'hi' ? 'माइक्रोफ़ोन शुरू करने में समस्या आई।' : 'Could not access your microphone.'));
      }
    }
  };

  // Pause or Resume (with safe guard for older iOS Safari versions)
  const togglePause = () => {
    if (!mediaRecorderRef.current) return;
    try {
      if (isPaused) {
        if (typeof mediaRecorderRef.current.resume === 'function') {
          mediaRecorderRef.current.resume();
        }
        setIsPaused(false);
        timerIntervalRef.current = setInterval(() => {
          setRecordTimeSec((prev) => prev + 1);
        }, 1000);
      } else {
        if (typeof mediaRecorderRef.current.pause === 'function') {
          mediaRecorderRef.current.pause();
        }
        setIsPaused(true);
        if (timerIntervalRef.current) {
          clearInterval(timerIntervalRef.current);
        }
      }
    } catch (e) {
      console.warn('Pause/resume not supported on this browser:', e);
    }
  };

  // Stop recording and show preview
  const stopRecording = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        // Only flush pending buffer when actively recording (requestData on paused throws in Safari/mobile)
        if (mediaRecorderRef.current.state === 'recording' && typeof mediaRecorderRef.current.requestData === 'function') {
          mediaRecorderRef.current.requestData();
        }
      } catch (_) {}
      try {
        mediaRecorderRef.current.stop();
      } catch (e) {
        console.warn('Error stopping MediaRecorder:', e);
      }
    }
    setIsRecording(false);
    setIsPaused(false);
  };

  // Cancel and reset
  const cancelRecording = () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try { mediaRecorderRef.current.stop(); } catch (_) {}
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
    }
    audioChunksRef.current = [];
    setIsRecording(false);
    setIsPaused(false);
    setRecordTimeSec(0);
    setAudioLevel(0);
    setRecordedBlob(null);
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
  };

  // Upload the recorded audio blob to backend
  const handleUploadAndClean = async () => {
    if (!recordedBlob) return;

    if (recordedBlob.size < 1000 && recordTimeSec < 1) {
      onError(t.tooShortError || 'Recording was too short. Please speak for at least 1-2 seconds.');
      return;
    }

    try {
      setIsProcessingUpload(true);

      const mime = recordedBlob.type || recordedMime || 'audio/webm';
      let ext = 'webm';
      if (mime.includes('mp4') || mime.includes('aac')) ext = 'mp4';
      else if (mime.includes('ogg')) ext = 'ogg';
      else if (mime.includes('wav')) ext = 'wav';

      const file = new File(
        [recordedBlob], 
        `voice_mic_${new Date().toISOString().slice(0, 10)}_${Date.now().toString().slice(-4)}.${ext}`, 
        { type: mime }
      );

      const uploadedAudio = await uploadMediaFile(file, { lang });
      onRecordingComplete(uploadedAudio, true);

    } catch (err) {
      console.error('Error uploading voice recording:', err);
      onError(err?.message || (lang === 'hi' ? 'रिकॉर्डिंग अपलोड नहीं हो पाई। कृपया पुनः प्रयास करें।' : 'Error sending voice recording to server.'));
    } finally {
      setIsProcessingUpload(false);
    }
  };

  // Preview audio play toggle (safe async play guard for iOS/Chrome)
  const togglePreviewPlay = async () => {
    if (!previewAudioRef.current) return;
    if (isPreviewPlaying) {
      previewAudioRef.current.pause();
      setIsPreviewPlaying(false);
    } else {
      try {
        await previewAudioRef.current.play();
        setIsPreviewPlaying(true);
      } catch (err) {
        console.warn('Preview playback error:', err);
        setIsPreviewPlaying(false);
        onError(lang === 'hi'
          ? 'प्रीव्यू चलाने में समस्या आई। आप सीधे "आवाज़ साफ़ करें" बटन पर क्लिक कर सकते हैं।'
          : 'Preview playback failed in this browser. You can still click Clean Voice directly.');
      }
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cancelRecording();
    };
  }, []);

  return (
    <div className="w-full">
      {/* Permission Denied Notice */}
      {micPermissionDenied && (
        <div className="p-5 rounded-2xl bg-rose-950/40 border border-rose-800/80 text-rose-200 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-rose-900/50 text-rose-400 mx-auto flex items-center justify-center">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div>
            <h4 className="font-bold text-sm sm:text-base text-rose-200">
              {t.micPermissionTitle}
            </h4>
            <p className="text-xs text-rose-300/80 max-w-md mx-auto mt-1">
              {t.micPermissionDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={startRecording}
            className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-md transition-all active:scale-95"
          >
            {t.micGrantBtn}
          </button>
        </div>
      )}

      {/* STATE 1: Ready to Record (Idle) */}
      {!isRecording && !recordedBlob && !micPermissionDenied && (
        <div className="text-center py-6 sm:py-8 space-y-5">
          <div className="flex flex-col items-center justify-center">
            <button
              type="button"
              onClick={startRecording}
              className="group relative w-24 h-24 rounded-full bg-gradient-to-tr from-indigo-600 via-indigo-500 to-rose-500 hover:from-indigo-500 hover:to-rose-400 text-white flex items-center justify-center shadow-xl shadow-indigo-500/25 transition-all duration-300 hover:scale-105 active:scale-95 focus:outline-none focus:ring-4 focus:ring-indigo-500/30"
              title={t.startRecordingBtn}
            >
              <span className="absolute inset-0 rounded-full bg-indigo-400/20 animate-ping opacity-75"></span>
              <Mic className="w-10 h-10 text-white transition-transform duration-200 group-hover:scale-110" />
            </button>
          </div>

          <div>
            <h3 className="text-base sm:text-lg font-bold text-white tracking-tight">
              {t.micReadyTitle}
            </h3>
            <p className="text-xs sm:text-sm text-slate-400 max-w-sm mx-auto mt-1">
              {t.micReadyDesc}
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-900 border border-slate-800 text-[11px] text-slate-400 font-mono">
            <Volume2 className="w-3.5 h-3.5 text-indigo-400" />
            <span>Automatic gain control • Real-time capture</span>
          </div>
        </div>
      )}

      {/* STATE 2: Active Recording */}
      {isRecording && (
        <div className="py-6 space-y-6">
          {/* Animated Pulsing Mic Visualizer */}
          <div className="flex flex-col items-center justify-center">
            <div className="relative flex items-center justify-center">
              {/* Pulsing rings */}
              <div
                className="absolute w-32 h-32 rounded-full bg-rose-500/20 transition-transform duration-100"
                style={{ transform: `scale(${1 + (audioLevel / 100) * 0.4})` }}
              ></div>
              <div
                className="absolute w-24 h-24 rounded-full bg-rose-500/30 transition-transform duration-100"
                style={{ transform: `scale(${1 + (audioLevel / 100) * 0.25})` }}
              ></div>

              <div className={`relative w-20 h-20 rounded-full flex items-center justify-center shadow-xl ${
                isPaused
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-gradient-to-tr from-rose-600 to-indigo-600 text-white shadow-rose-500/30 animate-pulse'
              }`}>
                <Mic className="w-8 h-8 fill-current" />
              </div>
            </div>

            {/* Timer Display */}
            <div className="mt-4 text-center">
              <div className="text-3xl sm:text-4xl font-mono font-extrabold tracking-wider text-white">
                {formatTime(recordTimeSec)}
              </div>
              <div className="flex items-center justify-center gap-2 mt-1">
                <span className={`w-2.5 h-2.5 rounded-full ${isPaused ? 'bg-amber-400' : 'bg-rose-500 animate-ping'}`}></span>
                <span className="text-xs font-mono uppercase tracking-widest text-slate-300">
                  {isPaused ? t.recordingPaused : t.recordingLive}
                </span>
              </div>
            </div>

            {/* Live Volume Level Meter Bar */}
            <div className="w-52 sm:w-64 h-2 bg-slate-800 rounded-full overflow-hidden mt-3 border border-slate-700">
              <div
                className="h-full bg-gradient-to-r from-indigo-500 via-rose-500 to-pink-400 rounded-full transition-all duration-75"
                style={{ width: `${Math.max(6, audioLevel)}%` }}
              ></div>
            </div>
          </div>

          {/* Action Control Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {/* Cancel Button */}
            <button
              type="button"
              onClick={cancelRecording}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold border border-slate-700 flex items-center gap-1.5 transition-colors min-h-[44px]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.cancelBtn}</span>
            </button>

            {/* Pause / Resume Button */}
            <button
              type="button"
              onClick={togglePause}
              className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 hover:text-amber-200 text-xs font-semibold border border-amber-500/30 flex items-center gap-1.5 transition-colors min-h-[44px]"
            >
              {isPaused ? (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>{t.resumeBtn}</span>
                </>
              ) : (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  <span>{t.pauseBtn}</span>
                </>
              )}
            </button>

            {/* STOP RECORDING BUTTON (High-Visibility Rose/Red Stop Button) */}
            <button
              type="button"
              onClick={stopRecording}
              className="px-6 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-bold shadow-lg shadow-rose-600/30 flex items-center gap-2 transition-all active:scale-95 min-h-[44px]"
            >
              <Square className="w-4 h-4 fill-current" />
              <span>{t.stopBtn}</span>
            </button>
          </div>
        </div>
      )}

      {/* STATE 3: Recording Stopped -> Review & Clean */}
      {!isRecording && recordedBlob && (
        <div className="py-5 space-y-5">
          {/* Header summary of recording */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-slate-900/90 border border-slate-800 shadow-md">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="font-bold text-sm text-slate-100">
                  {t.reviewTitle}
                </h4>
                <p className="text-xs text-slate-400">
                  {formatTime(recordTimeSec)} • {(recordedBlob.size / 1024).toFixed(1)} KB • {recordedMime.split(';')[0]}
                </p>
              </div>
            </div>

            {/* Quick in-place play preview button */}
            <button
              type="button"
              onClick={togglePreviewPlay}
              className="px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-indigo-300 font-semibold border border-indigo-500/30 flex items-center gap-1.5 transition-colors"
            >
              {isPreviewPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5 fill-current" />
                  <span>{t.pauseBtn}</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>{lang === 'hi' ? 'सुनें (Play Preview)' : 'Play Preview'}</span>
                </>
              )}
            </button>
          </div>

          {/* Hidden audio element for preview */}
          {recordedUrl && (
            <audio
              ref={previewAudioRef}
              src={recordedUrl}
              playsInline
              onPlay={() => setIsPreviewPlaying(true)}
              onPause={() => setIsPreviewPlaying(false)}
              onEnded={() => setIsPreviewPlaying(false)}
              className="hidden"
            />
          )}

          {/* Action buttons: Record Again OR Clean Voice */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={cancelRecording}
              disabled={isProcessingUpload}
              className="px-5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs sm:text-sm font-semibold border border-slate-700 flex items-center gap-2 transition-colors min-h-[48px]"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.reRecordBtn}</span>
            </button>

            <button
              type="button"
              onClick={handleUploadAndClean}
              disabled={isProcessingUpload}
              className={`px-7 py-3 rounded-xl font-bold text-xs sm:text-sm shadow-xl flex items-center gap-2.5 transition-all min-h-[48px] ${
                isProcessingUpload
                  ? 'bg-slate-800 text-indigo-300 cursor-not-allowed border border-indigo-500/30'
                  : 'bg-gradient-to-r from-indigo-600 via-indigo-500 to-rose-600 hover:from-indigo-500 hover:to-rose-500 text-white shadow-indigo-500/25 active:scale-95'
              }`}
            >
              {isProcessingUpload ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
                  <span>{t.uploading}</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-rose-300 fill-current" />
                  <span>{t.cleanRecordedBtn}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
