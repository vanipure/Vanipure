import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Play, Pause, Volume2, Sparkles, Radio, Loader2, AlertCircle } from 'lucide-react';

const BEFORE_URL = '/demo/before_noisy.mp3?v=2';
const AFTER_URL = '/demo/after_cleaned.mp3?v=2';

/**
 * Sample-accurate Before vs After Audio Demo Switcher.
 * Uses Web Audio API dual-buffer lockstep playback with instant 25ms crossfade
 * so tapping "Before" / "After" switches live with 0ms lag on Android, iOS & Desktop.
 */
export default function BeforeAfterDemo({ lang = 'hi' }) {
  const isHindi = lang === 'hi';
  const [mode, setMode] = useState('before'); // 'before' | 'after'
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(15.75);

  const audioCtxRef = useRef(null);
  const buffersRef = useRef({ before: null, after: null });
  const loadPromiseRef = useRef(null);

  const beforeSourceRef = useRef(null);
  const afterSourceRef = useRef(null);
  const beforeGainRef = useRef(null);
  const afterGainRef = useRef(null);

  const startedAtCtxTimeRef = useRef(0);
  const offsetAtStartRef = useRef(0);
  const rafRef = useRef(null);
  const isPlayingRef = useRef(false);
  const modeRef = useRef('before');

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const stopSources = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    try {
      if (beforeSourceRef.current) {
        beforeSourceRef.current.onended = null;
        beforeSourceRef.current.stop();
        beforeSourceRef.current.disconnect();
      }
    } catch (_) {}
    try {
      if (afterSourceRef.current) {
        afterSourceRef.current.onended = null;
        afterSourceRef.current.stop();
        afterSourceRef.current.disconnect();
      }
    } catch (_) {}
    beforeSourceRef.current = null;
    afterSourceRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      stopSources();
      if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, [stopSources]);

  const ensureAudioContext = () => {
    if (!audioCtxRef.current) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtxRef.current = new Ctx();
    }
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().catch(() => {});
    }
    return audioCtxRef.current;
  };

  const ensureBuffersLoaded = async (ctx) => {
    if (buffersRef.current.before && buffersRef.current.after) {
      return buffersRef.current;
    }
    if (loadPromiseRef.current) {
      return loadPromiseRef.current;
    }

    setIsLoading(true);
    setErrorMsg('');

    loadPromiseRef.current = (async () => {
      const [resBefore, resAfter] = await Promise.all([
        fetch(BEFORE_URL),
        fetch(AFTER_URL),
      ]);
      if (!resBefore.ok || !resAfter.ok) {
        throw new Error(isHindi ? 'डेमो ऑडियो लोड नहीं हो पाया।' : 'Could not load demo audio.');
      }
      const [abBefore, abAfter] = await Promise.all([
        resBefore.arrayBuffer(),
        resAfter.arrayBuffer(),
      ]);
      const [bufBefore, bufAfter] = await Promise.all([
        ctx.decodeAudioData(abBefore.slice(0)),
        ctx.decodeAudioData(abAfter.slice(0)),
      ]);
      buffersRef.current = { before: bufBefore, after: bufAfter };
      const minDur = Math.min(bufBefore.duration, bufAfter.duration);
      if (Number.isFinite(minDur) && minDur > 0) {
        setDuration(minDur);
      }
      return buffersRef.current;
    })();

    try {
      return await loadPromiseRef.current;
    } catch (err) {
      loadPromiseRef.current = null;
      throw err;
    } finally {
      setIsLoading(false);
    }
  };

  const applyGainForMode = (targetMode, smooth = true) => {
    const ctx = audioCtxRef.current;
    const gBefore = beforeGainRef.current;
    const gAfter = afterGainRef.current;
    if (!ctx || !gBefore || !gAfter) return;

    const now = ctx.currentTime;
    const beforeTarget = targetMode === 'before' ? 1.0 : 0.0;
    const afterTarget = targetMode === 'after' ? 1.0 : 0.0;

    if (smooth) {
      gBefore.gain.cancelScheduledValues(now);
      gAfter.gain.cancelScheduledValues(now);
      gBefore.gain.setValueAtTime(gBefore.gain.value, now);
      gAfter.gain.setValueAtTime(gAfter.gain.value, now);
      gBefore.gain.linearRampToValueAtTime(beforeTarget, now + 0.025);
      gAfter.gain.linearRampToValueAtTime(afterTarget, now + 0.025);
    } else {
      gBefore.gain.setValueAtTime(beforeTarget, now);
      gAfter.gain.setValueAtTime(afterTarget, now);
    }
  };

  const startPlaybackFrom = async (offsetSeconds, targetMode) => {
    try {
      setErrorMsg('');
      const ctx = ensureAudioContext();
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }

      const { before, after } = await ensureBuffersLoaded(ctx);
      const trackDuration = Math.min(before.duration, after.duration);
      const safeOffset = offsetSeconds >= trackDuration - 0.15 ? 0 : Math.max(0, offsetSeconds);

      stopSources();

      const gBefore = ctx.createGain();
      const gAfter = ctx.createGain();
      gBefore.gain.setValueAtTime(targetMode === 'before' ? 1.0 : 0.0, ctx.currentTime);
      gAfter.gain.setValueAtTime(targetMode === 'after' ? 1.0 : 0.0, ctx.currentTime);
      gBefore.connect(ctx.destination);
      gAfter.connect(ctx.destination);
      beforeGainRef.current = gBefore;
      afterGainRef.current = gAfter;

      const srcBefore = ctx.createBufferSource();
      const srcAfter = ctx.createBufferSource();
      srcBefore.buffer = before;
      srcAfter.buffer = after;
      srcBefore.connect(gBefore);
      srcAfter.connect(gAfter);

      beforeSourceRef.current = srcBefore;
      afterSourceRef.current = srcAfter;

      const startAt = ctx.currentTime + 0.01;
      startedAtCtxTimeRef.current = startAt;
      offsetAtStartRef.current = safeOffset;
      isPlayingRef.current = true;
      setIsPlaying(true);

      srcBefore.start(startAt, safeOffset);
      srcAfter.start(startAt, safeOffset);

      const tick = () => {
        if (!isPlayingRef.current || !audioCtxRef.current) return;
        const elapsed = Math.max(0, audioCtxRef.current.currentTime - startedAtCtxTimeRef.current);
        const pos = offsetAtStartRef.current + elapsed;
        if (pos >= trackDuration) {
          stopSources();
          isPlayingRef.current = false;
          setIsPlaying(false);
          setCurrentTime(0);
          offsetAtStartRef.current = 0;
          return;
        }
        setCurrentTime(pos);
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch (err) {
      console.warn('Demo playback error:', err);
      isPlayingRef.current = false;
      setIsPlaying(false);
      setErrorMsg(
        isHindi
          ? 'डेमो चलाने में समस्या आई। कृपया पुनः टैप करें।'
          : 'Could not play demo audio. Please tap again.'
      );
    }
  };

  const pausePlayback = () => {
    if (!isPlayingRef.current) return;
    if (audioCtxRef.current) {
      const elapsed = Math.max(0, audioCtxRef.current.currentTime - startedAtCtxTimeRef.current);
      const pos = Math.min(duration, offsetAtStartRef.current + elapsed);
      offsetAtStartRef.current = pos;
      setCurrentTime(pos);
    }
    stopSources();
    isPlayingRef.current = false;
    setIsPlaying(false);
  };

  const handleTogglePlay = async () => {
    if (isLoading) return;
    if (isPlayingRef.current) {
      pausePlayback();
    } else {
      await startPlaybackFrom(currentTime, modeRef.current);
    }
  };

  const handleSwitchMode = async (nextMode) => {
    if (isLoading) return;
    setMode(nextMode);
    modeRef.current = nextMode;

    if (isPlayingRef.current) {
      // Instant 0ms sample-accurate live crossfade!
      applyGainForMode(nextMode, true);
    } else {
      // Auto-start playback right away when user taps "Before" or "After"
      await startPlaybackFrom(currentTime, nextMode);
    }
  };

  const handleSeek = (e) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    offsetAtStartRef.current = val;
    if (isPlayingRef.current) {
      startPlaybackFrom(val, modeRef.current);
    }
  };

  const formatSec = (sec) => {
    const s = Math.max(0, Math.floor(sec || 0));
    return `0:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="mb-6 glass-panel rounded-2xl p-4 sm:p-5 border border-slate-800 shadow-lg">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* Left Label & Play Button */}
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={handleTogglePlay}
            disabled={isLoading}
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 text-white shadow-lg transition-all active:scale-95 cursor-pointer disabled:opacity-70 ${
              mode === 'after'
                ? 'bg-gradient-to-tr from-emerald-600 to-teal-500 shadow-emerald-600/30'
                : 'bg-gradient-to-tr from-rose-600 to-amber-500 shadow-rose-600/30'
            }`}
            aria-label={isPlaying ? 'Pause demo' : 'Play demo'}
          >
            {isLoading ? (
              <Loader2 className="w-5 h-5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="w-5 h-5 fill-current" />
            ) : (
              <Play className="w-5 h-5 fill-current ml-0.5" />
            )}
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs sm:text-sm font-extrabold text-white">
                {isHindi ? 'असली फ़र्क सुनें (Live Before vs After)' : 'Hear the Real Difference (Before vs After)'}
              </span>
              <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${
                mode === 'after'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-rose-500/15 text-rose-300 border-rose-500/30'
              }`}>
                {isPlaying && (
                  <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                    mode === 'after' ? 'bg-emerald-400' : 'bg-rose-400'
                  }`} />
                )}
                <span>
                  {mode === 'after'
                    ? (isHindi ? 'साफ़ आवाज़ चालू' : 'Cleaned Playing')
                    : (isHindi ? 'शोर वाली आवाज़' : 'Noisy Original')}
                </span>
              </span>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              {isHindi
                ? 'किसी भी बटन पर टैप करें और चलते-चलते दोनों बदलकर पंखे के शोर का असली फ़र्क सुनें'
                : 'Tap either button and switch live mid-sentence to hear fan & room noise vanish'}
            </p>
          </div>
        </div>

        {/* Right Controls: Live A/B Switch Pills */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleSwitchMode('before')}
            className={`flex-1 md:flex-initial px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 ${
              mode === 'before'
                ? 'bg-rose-600 text-white border-rose-400 shadow-md shadow-rose-600/25'
                : 'bg-slate-900/80 text-slate-300 border-slate-700 hover:border-rose-500/50'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>{isHindi ? 'पहले (शोर)' : 'Before (Noisy)'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSwitchMode('after')}
            className={`flex-1 md:flex-initial px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 ${
              mode === 'after'
                ? 'bg-emerald-600 text-white border-emerald-400 shadow-md shadow-emerald-600/25'
                : 'bg-slate-900/80 text-slate-300 border-slate-700 hover:border-emerald-500/50'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{isHindi ? 'बाद में (साफ़)' : 'After (Cleaned)'}</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="mt-3 px-3 py-2 rounded-xl bg-rose-950/50 border border-rose-700/50 text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Synced Scrub Bar */}
      <div className="mt-3.5 pt-3 border-t border-slate-800/70 flex items-center gap-3">
        <Volume2 className={`w-4 h-4 shrink-0 ${mode === 'after' ? 'text-emerald-400' : 'text-rose-400'}`} />
        <span className="text-[11px] font-mono text-slate-400 w-8">{formatSec(currentTime)}</span>
        <input
          type="range"
          min="0"
          max={duration || 15.75}
          step="0.05"
          value={currentTime}
          onChange={handleSeek}
          aria-label="Demo playback progress"
          className={`w-full h-1.5 rounded-lg appearance-none cursor-pointer bg-slate-800 ${
            mode === 'after' ? 'accent-emerald-500' : 'accent-rose-500'
          }`}
        />
        <span className="text-[11px] font-mono text-slate-400 w-8 text-right">{formatSec(duration)}</span>
      </div>
    </div>
  );
}
