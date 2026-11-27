import React, { useEffect, useRef, useState, useCallback } from 'react';
import WaveSurfer from 'wavesurfer.js';
import { Play, Pause, Volume2, VolumeX, RotateCcw, FastForward, Film, Music } from 'lucide-react';

export default function WaveformPlayer({
  audioUrl,
  title,
  subtitle,
  theme = 'indigo', // 'indigo' or 'pink'
  onPlay,
  registerController,
  accentLabel,
  hasVideo = false,
  videoWidth,
  videoHeight,
}) {
  const containerRef = useRef(null);
  const mediaRef = useRef(null);
  const wavesurferRef = useRef(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isReady, setIsReady] = useState(false);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [loadError, setLoadError] = useState(null);

  const isPink = theme === 'pink' || theme === 'rose' || theme === 'cyan';
  const primaryColor = isPink ? '#f43f5e' : '#6366f1';
  const cursorColor = isPink ? '#fb7185' : '#818cf8';
  const unplayedColor = isPink ? 'rgba(244, 63, 94, 0.22)' : 'rgba(99, 102, 241, 0.22)';

  // Initialize WaveSurfer bound to media element for native pitch-preserved playback
  useEffect(() => {
    if (!containerRef.current || !mediaRef.current || !audioUrl) return;

    setIsReady(false);
    setLoadError(null);
    setIsPlaying(false);
    setCurrentTime(0);

    // Ensure container is empty to avoid duplicate canvas
    if (containerRef.current) {
      containerRef.current.innerHTML = '';
    }

    const mediaEl = mediaRef.current;
    mediaEl.preservesPitch = true;
    mediaEl.mozPreservesPitch = true;
    mediaEl.webkitPreservesPitch = true;
    mediaEl.src = audioUrl;
    try {
      mediaEl.load();
    } catch (_) {}

    const ws = WaveSurfer.create({
      container: containerRef.current,
      media: mediaEl,
      waveColor: unplayedColor,
      progressColor: primaryColor,
      cursorColor: cursorColor,
      cursorWidth: 2,
      barWidth: 3,
      barGap: 2,
      barRadius: 2,
      height: 64,
      normalize: true,
    });

    wavesurferRef.current = ws;

    ws.on('ready', () => {
      setIsReady(true);
      const dur = ws.getDuration() || mediaEl.duration || 0;
      setDuration(dur);
      mediaEl.preservesPitch = true;
      ws.setVolume(isMuted ? 0 : volume);
      try {
        ws.setPlaybackRate(playbackRate, true);
      } catch (_) {}
    });

    ws.on('play', () => {
      setIsPlaying(true);
      if (onPlay) onPlay();
    });

    ws.on('pause', () => {
      setIsPlaying(false);
    });

    ws.on('timeupdate', (curr) => {
      setCurrentTime(curr);
    });

    ws.on('seeking', (curr) => {
      setCurrentTime(curr);
    });

    ws.on('finish', () => {
      setIsPlaying(false);
      setCurrentTime(0);
    });

    ws.on('error', (err) => {
      console.warn('WaveSurfer warning:', err);
      // Fallback: media element can still play
      setIsReady(true);
    });

    // Register external control API
    if (registerController) {
      registerController({
        pause: () => {
          if (mediaRef.current) mediaRef.current.pause();
          if (ws) ws.pause();
        },
        play: () => {
          if (mediaRef.current) mediaRef.current.play();
          if (ws) ws.play();
        },
        seekToTime: (time) => {
          const dur = ws.getDuration() || (mediaRef.current?.duration) || 0;
          if (dur > 0 && ws) {
            ws.setTime(time);
          }
        },
        getCurrentTime: () => ws?.getCurrentTime() || mediaRef.current?.currentTime || 0,
        getDuration: () => ws?.getDuration() || mediaRef.current?.duration || 0,
      });
    }

    const handleNativePlay = () => {
      setIsPlaying(true);
      if (onPlay) onPlay();
    };
    const handleNativePause = () => {
      setIsPlaying(false);
    };
    const handleNativeTimeUpdate = () => {
      setCurrentTime(mediaEl.currentTime);
    };
    const handleNativeLoadedMetadata = () => {
      setIsReady(true);
      if (mediaEl.duration && !isNaN(mediaEl.duration)) {
        setDuration(mediaEl.duration);
      }
    };

    const handleNativeError = (err) => {
      console.warn('Native media playback error:', err);
      setLoadError('फ़ाइल लोड नहीं हो सकी (शायद सर्वर पर समाप्त हो गई)');
      setIsReady(true);
    };

    const handleNativeCanPlay = () => {
      setIsReady(true);
    };

    mediaEl.addEventListener('play', handleNativePlay);
    mediaEl.addEventListener('pause', handleNativePause);
    mediaEl.addEventListener('timeupdate', handleNativeTimeUpdate);
    mediaEl.addEventListener('loadedmetadata', handleNativeLoadedMetadata);
    mediaEl.addEventListener('canplay', handleNativeCanPlay);
    mediaEl.addEventListener('error', handleNativeError);

    return () => {
      mediaEl.removeEventListener('play', handleNativePlay);
      mediaEl.removeEventListener('pause', handleNativePause);
      mediaEl.removeEventListener('timeupdate', handleNativeTimeUpdate);
      mediaEl.removeEventListener('loadedmetadata', handleNativeLoadedMetadata);
      mediaEl.removeEventListener('canplay', handleNativeCanPlay);
      mediaEl.removeEventListener('error', handleNativeError);
      try {
        ws.destroy();
      } catch (_) {}
    };
  }, [audioUrl, theme, hasVideo]);

  // Toggle play/pause with dual fallback
  const togglePlay = useCallback(async () => {
    try {
      if (wavesurferRef.current) {
        await wavesurferRef.current.playPause();
      } else if (mediaRef.current) {
        if (mediaRef.current.paused) {
          await mediaRef.current.play();
        } else {
          mediaRef.current.pause();
        }
      }
    } catch (err) {
      console.warn('Playback error, falling back to direct mediaEl:', err);
      if (mediaRef.current) {
        if (mediaRef.current.paused) {
          mediaRef.current.play().catch((e) => console.error('Direct play error:', e));
        } else {
          mediaRef.current.pause();
        }
      }
    }
  }, []);

  // Handle volume change
  const handleVolumeChange = (e) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (val === 0) {
      setIsMuted(true);
    } else if (isMuted) {
      setIsMuted(false);
    }
    if (mediaRef.current) {
      mediaRef.current.volume = val;
    }
    if (wavesurferRef.current) {
      wavesurferRef.current.setVolume(val);
    }
  };

  // Toggle mute
  const toggleMute = () => {
    if (!mediaRef.current) return;
    if (isMuted) {
      setIsMuted(false);
      const newVol = volume || 0.8;
      mediaRef.current.volume = newVol;
      mediaRef.current.muted = false;
      if (wavesurferRef.current) wavesurferRef.current.setVolume(newVol);
    } else {
      setIsMuted(true);
      mediaRef.current.volume = 0;
      mediaRef.current.muted = true;
      if (wavesurferRef.current) wavesurferRef.current.setVolume(0);
    }
  };

  // Change playback speed with 100% natural pitch preservation
  const handleSpeedChange = (speed) => {
    setPlaybackRate(speed);
    if (mediaRef.current) {
      mediaRef.current.preservesPitch = true;
      mediaRef.current.mozPreservesPitch = true;
      mediaRef.current.webkitPreservesPitch = true;
      mediaRef.current.playbackRate = speed;
    }
    if (wavesurferRef.current) {
      try {
        wavesurferRef.current.setPlaybackRate(speed, true);
      } catch (_) {}
    }
  };

  // Skip back 5s
  const skipBackward = () => {
    if (!wavesurferRef.current && !mediaRef.current) return;
    const curr = wavesurferRef.current ? wavesurferRef.current.getCurrentTime() : mediaRef.current.currentTime;
    const newTime = Math.max(0, curr - 5);
    if (wavesurferRef.current) wavesurferRef.current.setTime(newTime);
    else if (mediaRef.current) mediaRef.current.currentTime = newTime;
  };

  // Skip forward 5s
  const skipForward = () => {
    if (!wavesurferRef.current && !mediaRef.current) return;
    const curr = wavesurferRef.current ? wavesurferRef.current.getCurrentTime() : mediaRef.current.currentTime;
    const newTime = Math.min(duration, curr + 5);
    if (wavesurferRef.current) wavesurferRef.current.setTime(newTime);
    else if (mediaRef.current) mediaRef.current.currentTime = newTime;
  };

  // Format time (mm:ss)
  const formatTime = (seconds) => {
    if (!seconds || isNaN(seconds)) return '00:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div className={`p-4 sm:p-5 rounded-2xl border transition-all duration-200 ${
      isPink 
        ? 'bg-slate-900/80 border-rose-500/40 hover:border-rose-500/60 shadow-lg shadow-rose-950/25' 
        : 'bg-slate-900/80 border-indigo-500/30 hover:border-indigo-500/50 shadow-lg shadow-indigo-950/20'
    }`}>
      {/* Header Info - Responsive mobile & desktop layout without overlapping */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <span className={`px-2.5 py-1 rounded-full text-xs font-mono font-bold tracking-wide uppercase flex items-center gap-1.5 shrink-0 ${
            isPink 
              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' 
              : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
          }`}>
            {hasVideo ? <Film className="w-3.5 h-3.5" /> : <Music className="w-3.5 h-3.5" />}
            <span>{accentLabel || (isPink ? 'Cleaned' : 'Original')}</span>
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-bold text-sm text-slate-100 truncate">{title}</h3>
            {subtitle && <p className="text-xs text-slate-400 truncate">{subtitle}</p>}
          </div>
        </div>

        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 pt-1.5 sm:pt-0 border-t sm:border-t-0 border-slate-800/60">
          <div className="text-right shrink-0">
            <span className="font-mono text-xs font-semibold text-slate-300 bg-slate-950/60 px-2 py-1 rounded-lg border border-slate-800">
              {formatTime(currentTime)} / {formatTime(duration)}
            </span>
          </div>
        </div>
      </div>

      {/* Load Error Alert if media failed or expired */}
      {loadError && (
        <div className="mb-3 p-2.5 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between gap-2">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => {
              if (mediaRef.current) {
                setLoadError(null);
                mediaRef.current.load();
              }
            }}
            className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold shrink-0 text-[11px] transition-colors"
          >
            रीलोड (Retry)
          </button>
        </div>
      )}

      {/* Video Preview Frame (if file contains video) */}
      {hasVideo ? (
        <div className="mb-3 rounded-xl overflow-hidden bg-black/80 border border-slate-800 aspect-video max-h-64 sm:max-h-72 mx-auto flex items-center justify-center">
          <video
            ref={mediaRef}
            src={audioUrl}
            preload="auto"
            crossOrigin="anonymous"
            playsInline
            webkit-playsinline="true"
            controls={false}
            className="w-full h-full object-contain cursor-pointer"
            onClick={togglePlay}
          />
        </div>
      ) : (
        /* Hidden Audio Element for pitch-preserved WebAudio sync */
        <audio
          ref={mediaRef}
          src={audioUrl}
          preload="auto"
          crossOrigin="anonymous"
          playsInline
          webkit-playsinline="true"
          className="hidden"
        />
      )}

      {/* Waveform Container */}
      <div className="relative mb-3 bg-slate-950/70 p-2.5 rounded-xl border border-slate-800/80">
        <div ref={containerRef} className="w-full" />
      </div>

      {/* Player Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        {/* Playback Transport Buttons */}
        <div className="flex items-center gap-2">
          {/* Skip Back 5s */}
          <button
            type="button"
            onClick={skipBackward}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
            title="Rewind 5s"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          {/* Play / Pause Toggle Button */}
          <button
            type="button"
            onClick={togglePlay}
            className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200 active:scale-95 shadow-md ${
              isPink
                ? 'bg-gradient-to-tr from-rose-600 to-indigo-600 text-white shadow-rose-500/25'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-indigo-500/25'
            }`}
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          {/* Skip Forward 5s */}
          <button
            type="button"
            onClick={skipForward}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 transition-colors"
            title="Fast Forward 5s"
          >
            <FastForward className="w-4 h-4" />
          </button>
        </div>

        {/* Speed Controls with 100% Native Pitch Preservation */}
        <div className="flex items-center gap-1 bg-slate-950/80 p-1 rounded-xl border border-slate-800 text-xs">
          {[0.75, 1, 1.25, 1.5].map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => handleSpeedChange(rate)}
              className={`px-2 py-1 rounded-lg font-mono font-medium transition-colors ${
                playbackRate === rate
                  ? (isPink ? 'bg-rose-500 text-white font-bold' : 'bg-indigo-600 text-white font-bold')
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
              title={`${rate}x Speed (Pitch Preserved)`}
            >
              {rate}x
            </button>
          ))}
        </div>

        {/* Volume Slider & Mute Toggle */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 transition-colors"
            title={isMuted ? 'Unmute' : 'Mute'}
          >
            {isMuted || volume === 0 ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-slate-300" />
            )}
          </button>

          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={isMuted ? 0 : volume}
            onChange={handleVolumeChange}
            className="w-16 sm:w-20 h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
            title="Volume"
          />
        </div>
      </div>
    </div>
  );
}
