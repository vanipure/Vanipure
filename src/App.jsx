import React, { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, 
  History, 
  Languages, 
  FileAudio, 
  Download, 
  Wand2, 
  CheckCircle2, 
  AlertCircle, 
  Clock, 
  HardDrive, 
  ArrowRightLeft, 
  RotateCcw, 
  Loader2,
  Smartphone,
  Monitor,
  Mic,
  Scissors,
  Film,
  Music,
  Share2,
  X,
  Layers,
  ShieldCheck,
  Sliders,
  Sun,
  Moon
} from 'lucide-react';

import UploadSection from './components/UploadSection';
import WaveformPlayer from './components/WaveformPlayer';
import CleaningControls from './components/CleaningControls';
import HistoryDrawer from './components/HistoryDrawer';
import LegalModal from './components/LegalModal';
import FeatureShowcaseCarousel from './components/FeatureShowcaseCarousel';
import BatchProcessingModal from './components/BatchProcessingModal';
import SocialExportModal from './components/SocialExportModal';
import BeforeAfterDemo from './components/BeforeAfterDemo';
import { translations } from './translations';
import { parseServerResponseText, trackAnalyticsEvent } from './utils/uploadHelper';
import heroStudioMicImg from './assets/images/hero_studio_mic_1795258683913.jpg';
import creatorPodcastImg from './assets/images/creator_podcast_card_1795258681010.jpg';
import creatorVideoImg from './assets/images/creator_video_card_1795258699083.jpg';
import creatorBatchImg from './assets/images/creator_batch_card_1795258698333.jpg';

const STORAGE_KEY = 'clean_voice_history_v2';

const DEFAULT_SETTINGS = {
  noiseReduction: true,
  noiseStrength: 'strong', // Default Cleanvoice spectral isolation with zero background noise
  deRobot: true, // Anti-robotic wire-buzz & synthetic metallic sizzle eliminator
  breathReduction: false,
  deReverb: true, // 1-Click Auto Room Echo & Boxy Reverb Absorption
  deEsser: true, // 1-Click Auto Harsh Sibilance & Sharp 'S' Tamer
  voiceTone: 'cleanvoice', // 100% pure Cleanvoice AI vocal warmth, zero robotic sound
  speed: 1.0, // 0.8x to 1.5x
  silenceRemoval: false, // Default off: preserves natural speech timing
  silenceAmount: '0', // Off by default (options: Off, 1s, 2s, 3s, 5s)
  voiceEnhancement: true, // Broadcast vocal warmth & Shure SM7B articulation
  loudnessNormalization: true,
  voiceLeveler: true, // Smooth optical broadcast leveler (no pumping)
  fillerWordRemoval: false,
};

export default function App() {
  // Language state (default Hindi for Indian creators, with instant English switch)
  const [lang, setLang] = useState(() => {
    return localStorage.getItem('clean_voice_lang') || 'hi';
  });

  const t = translations[lang] || translations.hi;

  const toggleLang = () => {
    const next = lang === 'en' ? 'hi' : 'en';
    setLang(next);
    localStorage.setItem('clean_voice_lang', next);
  };

  // Theme state: Dark Studio Mode vs Normal Light Mode (persisted in localStorage)
  const [themeMode, setThemeMode] = useState(() => {
    try {
      return localStorage.getItem('vanipure_theme') || 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    const metaTheme = document.getElementById('meta-theme-color');
    if (themeMode === 'light') {
      root.classList.remove('dark');
      root.classList.add('light');
      if (metaTheme) metaTheme.setAttribute('content', '#f4f7fb');
    } else {
      root.classList.add('dark');
      root.classList.remove('light');
      if (metaTheme) metaTheme.setAttribute('content', '#090d16');
    }
    try {
      localStorage.setItem('vanipure_theme', themeMode);
    } catch {}
  }, [themeMode]);

  const toggleThemeMode = () => {
    setThemeMode((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const [originalAudio, setOriginalAudio] = useState(null);
  const [cleanedAudio, setCleanedAudio] = useState(null);
  const [cleaningStats, setCleaningStats] = useState(null);
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [lastAppliedSettings, setLastAppliedSettings] = useState(null);

  const [isUploading, setIsUploading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStage, setProcessingStage] = useState('');
  const [errorMessage, setErrorMessage] = useState(null);
  const [serverHealth, setServerHealth] = useState(null);

  // Auto-dismiss transient error/notice messages after 7 seconds
  useEffect(() => {
    if (!errorMessage) return;
    const timer = setTimeout(() => {
      setErrorMessage(null);
    }, 7000);
    return () => clearTimeout(timer);
  }, [errorMessage]);
  const [isPwaModalOpen, setIsPwaModalOpen] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);

  const [isLegalModalOpen, setIsLegalModalOpen] = useState(false);
  const [legalModalType, setLegalModalType] = useState('privacy');

  // Studio Features Modals State
  const [isSocialModalOpen, setIsSocialModalOpen] = useState(false);

  // Helper to pause any running audio players
  const pauseActivePlayers = () => {
    if (originalControllerRef.current) {
      try { originalControllerRef.current.pause(); } catch (_) {}
    }
    if (cleanedControllerRef.current) {
      try { cleanedControllerRef.current.pause(); } catch (_) {}
    }
  };

  const openSocialModal = () => {
    pauseActivePlayers();
    setIsSocialModalOpen(true);
  };

  // Video & Audio Export Settings
  const [exportRes, setExportRes] = useState('original');
  const [exportFps, setExportFps] = useState('original');
  const [audioExportFormat, setAudioExportFormat] = useState('mp3');

  // Multi-File Batch Processing Modal state
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);

  // Active tab in UploadSection ('record' or 'upload') & scroll reference
  const [activeUploadTab, setActiveUploadTab] = useState('record');
  const uploadSectionRef = useRef(null);

  // Handle click on any feature carousel action
  const handleCarouselAction = (actionType) => {
    if (actionType === 'record') {
      setActiveUploadTab('record');
    } else if (actionType === 'upload') {
      setActiveUploadTab('upload');
    } else if (actionType === 'batch') {
      setIsBatchModalOpen(true);
      return;
    } else if (actionType === 'social') {
      if (originalAudio || cleanedAudio) {
        openSocialModal();
        return;
      } else {
        setActiveUploadTab('upload');
      }
    }

    // Smooth scroll down to the upload/record tool area
    if (uploadSectionRef.current) {
      uploadSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const openLegalModal = (type) => {
    setLegalModalType(type);
    setIsLegalModalOpen(true);
  };

  // Local History state
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [historyItems, setHistoryItems] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Save history items to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(historyItems));
    } catch (err) {
      console.warn('Failed to save history to localStorage:', err);
    }
  }, [historyItems]);

  // Capture PWA install prompt if available
  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  const handleInstallApp = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
    } else {
      setIsPwaModalOpen(true);
    }
  };

  // Controllers to coordinate mutual play/pause exclusion
  const originalControllerRef = useRef(null);
  const cleanedControllerRef = useRef(null);

  // Check backend & FFmpeg readiness + optional Google Analytics 4 runtime config on mount
  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        if (data.status === 'ok') {
          setServerHealth(data);
        }
      })
      .catch((err) => {
        console.warn('Health check failed:', err);
      });

    // Dynamically initialize Google Analytics 4 (GA4) when GA_MEASUREMENT_ID is set in Render/env
    const initAnalytics = (gaId) => {
      const id = (gaId || '').trim();
      if (!/^G-[A-Z0-9]+$/i.test(id)) return;
      if (document.getElementById('vanipure-ga4-script')) return;

      window.dataLayer = window.dataLayer || [];
      window.gtag = function gtag() {
        window.dataLayer.push(arguments);
      };
      window.gtag('js', new Date());
      window.gtag('config', id, { anonymize_ip: true });

      const script = document.createElement('script');
      script.id = 'vanipure-ga4-script';
      script.async = true;
      script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
      document.head.appendChild(script);
    };

    const envGaId = import.meta.env?.VITE_GA_MEASUREMENT_ID;
    if (envGaId) {
      initAnalytics(envGaId);
    } else {
      fetch('/api/config')
        .then((res) => (res.ok ? res.json() : null))
        .then((cfg) => {
          if (cfg?.gaMeasurementId) initAnalytics(cfg.gaMeasurementId);
        })
        .catch(() => {});
    }
  }, []);

  // Format file size in KB/MB
  const formatBytes = (bytes) => {
    if (!bytes || bytes <= 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Format seconds to mm:ss
  const formatDuration = (sec) => {
    if (!sec || isNaN(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  // Handle successful upload or live mic recording
  const handleUploadSuccess = (audioData, autoClean = false) => {
    setOriginalAudio(audioData);
    setCleanedAudio(null);
    setCleaningStats(null);
    setLastAppliedSettings(null);
    setErrorMessage(null);
    trackAnalyticsEvent('file_uploaded', {
      media_type: audioData?.hasVideo ? 'video' : 'audio',
      source: autoClean ? 'live_mic' : 'file_upload',
    });

    if (autoClean) {
      setTimeout(() => {
        handleProcessAudio(audioData);
      }, 80);
    }
  };

  // Mutual exclusion: pause cleaned when original plays
  const handleOriginalPlay = () => {
    if (cleanedControllerRef.current) {
      cleanedControllerRef.current.pause();
    }
  };

  // Mutual exclusion: pause original when cleaned plays
  const handleCleanedPlay = () => {
    if (originalControllerRef.current) {
      originalControllerRef.current.pause();
    }
  };

  // Quick A/B compare: sync position and switch player
  const handleCompareSwitch = (toCleaned) => {
    if (toCleaned) {
      if (originalControllerRef.current && cleanedControllerRef.current) {
        const time = originalControllerRef.current.getCurrentTime();
        originalControllerRef.current.pause();
        cleanedControllerRef.current.seekToTime(time);
        cleanedControllerRef.current.play();
      }
    } else {
      if (originalControllerRef.current && cleanedControllerRef.current) {
        const time = cleanedControllerRef.current.getCurrentTime();
        cleanedControllerRef.current.pause();
        originalControllerRef.current.seekToTime(time);
        originalControllerRef.current.play();
      }
    }
  };

  // Process audio or video on server with user-controlled settings
  const handleProcessAudio = async (targetAudio = null) => {
    // CRITICAL: If targetAudio is a React event or missing an id, fall back to originalAudio
    const audioToClean = (targetAudio && typeof targetAudio === 'object' && targetAudio.id)
      ? targetAudio
      : originalAudio;
    if (!audioToClean || !audioToClean.id || isProcessing) return;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 240000);

    try {
      setIsProcessing(true);
      setErrorMessage(null);

      const isVideo = !!audioToClean.hasVideo;

      // Friendly stage progression messages in active language
      const stage1 = lang === 'hi' 
        ? (isVideo ? 'वीडियो व ऑडियो स्पेक्ट्रम की जांच हो रही है...' : 'ध्वनि स्पेक्ट्रम की जांच की जा रही है...')
        : 'Analyzing acoustic spectrum and low-frequency rumble...';
      const stage2 = lang === 'hi' 
        ? 'पंखे, कूलर व बैकग्राउंड का शोर हटाया जा रहा है...' 
        : 'Applying spectral noise suppression...';
      const stage3 = lang === 'hi' 
        ? (settings.silenceRemoval
            ? `लंबा सन्नाटा (>${settings.silenceAmount}s) और खाली गैप्स काटे जा रहे हैं...`
            : (Math.abs((parseFloat(settings.speed) || 1.0) - 1.0) > 0.02
                ? `वॉइस स्पीड ${(parseFloat(settings.speed) || 1.0).toFixed(2)}x सेट की जा रही है...`
                : (isVideo ? 'वीडियो के साथ साफ़ स्टूडियो आवाज़ जोड़ी जा रही है...' : 'सांस व हल्की गूँज को संतुलित किया जा रहा है...')))
        : (settings.silenceRemoval
            ? `Cutting dead-air pauses longer than ${settings.silenceAmount}s...`
            : (Math.abs((parseFloat(settings.speed) || 1.0) - 1.0) > 0.02
                ? `Adjusting pitch-preserved speed to ${(parseFloat(settings.speed) || 1.0).toFixed(2)}x...`
                : (isVideo ? 'Remuxing video with studio voice audio...' : 'Polishing vocal clarity and room acoustics...')));
      const stage4 = lang === 'hi' 
        ? 'आवाज़ को क्रिस्प EQ और -16 LUFS पर नॉर्मलाइज़ किया जा रहा है...' 
        : 'Sculpting vocal clarity EQ & normalizing to -16 LUFS...';

      setProcessingStage(stage1);
      const timer1 = setTimeout(() => setProcessingStage(stage2), 600);
      const timer2 = setTimeout(() => setProcessingStage(stage3), 1400);
      const timer3 = setTimeout(() => setProcessingStage(stage4), 2200);

      const res = await fetch('/api/process', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          audioId: audioToClean.id,
          options: settings,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);

      const rawText = await res.text();
      const { parsed: data, error: parseErr } = parseServerResponseText(rawText, res.status, lang);
      if (!res.ok || !data || !data.success) {
        throw new Error((data && data.error) || parseErr || 'Server processing failed.');
      }

      setCleanedAudio(data.audio);
      setCleaningStats(data.stats);
      setLastAppliedSettings({ ...settings });
      trackAnalyticsEvent('voice_cleaned', {
        media_type: data.hasVideo ? 'video' : 'audio',
        silence_cutter: !!settings.silenceRemoval,
        speed: Number(settings.speed) || 1.0,
      });

      // Save to local history list
      const newHistoryItem = {
        id: data.audio.id || `${Date.now()}`,
        filename: data.audio.filename,
        cleanedFilename: data.audio.filename,
        originalId: audioToClean.id,
        originalName: audioToClean.filename,
        originalUrl: audioToClean.url,
        originalDownloadUrl: audioToClean.downloadUrl || audioToClean.url,
        originalSizeBytes: audioToClean.sizeBytes,
        originalDuration: audioToClean.duration,
        originalHasVideo: !!audioToClean.hasVideo,
        duration: data.audio.duration || audioToClean.duration,
        sizeBytes: data.audio.sizeBytes,
        url: data.audio.url,
        downloadUrl: data.audio.downloadUrl,
        audioDownloadUrl: data.audio.audioDownloadUrl,
        hasVideo: !!data.hasVideo,
        timestamp: new Date().toISOString(),
        silenceAmount: settings.silenceAmount || '0',
      };

      setHistoryItems((prev) => [newHistoryItem, ...prev.filter((i) => i.id !== newHistoryItem.id)]);

      // Smooth scroll to cleaned media section
      setTimeout(() => {
        const el = document.getElementById('cleaned-section');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 200);

    } catch (err) {
      clearTimeout(timeoutId);
      console.error('Processing error:', err);
      if (err.name === 'AbortError') {
        setErrorMessage(lang === 'hi' ? 'समय समाप्त: आवाज़ साफ़ करने में अधिक समय लगा। कृपया पुनः प्रयास करें।' : 'Processing timed out. Please try again.');
      } else {
        setErrorMessage(err.message || 'Processing encountered an error.');
      }
    } finally {
      setIsProcessing(false);
      setProcessingStage('');
    }
  };

  // Reset to process another audio/video
  const handleProcessAnother = () => {
    if (originalControllerRef.current) originalControllerRef.current.pause();
    if (cleanedControllerRef.current) cleanedControllerRef.current.pause();
    setOriginalAudio(null);
    setCleanedAudio(null);
    setCleaningStats(null);
    setLastAppliedSettings(null);
    setErrorMessage(null);
  };

  // Load an item from history back into workspace
  const handleLoadHistoryItem = (item) => {
    pauseActivePlayers();

    // 1. Restore Original Media
    const loadedOriginal = {
      id: item.originalId || `orig_${item.id}`,
      filename: item.originalName || item.filename,
      url: item.originalUrl || item.url,
      downloadUrl: item.originalDownloadUrl || item.downloadUrl || item.url,
      duration: item.originalDuration || item.duration,
      sizeBytes: item.originalSizeBytes || item.sizeBytes,
      hasVideo: !!(item.originalHasVideo !== undefined ? item.originalHasVideo : item.hasVideo),
      format: (item.originalHasVideo || item.hasVideo) ? 'mp4' : 'mp3',
    };
    setOriginalAudio(loadedOriginal);

    // 2. Restore Cleaned Media
    const loadedCleaned = {
      id: item.id,
      filename: item.cleanedFilename || item.filename,
      url: item.url,
      downloadUrl: item.downloadUrl || item.url,
      audioDownloadUrl: item.audioDownloadUrl,
      duration: item.duration,
      sizeBytes: item.sizeBytes,
      hasVideo: !!item.hasVideo,
      format: item.hasVideo ? 'mp4' : 'mp3',
    };
    setCleanedAudio(loadedCleaned);
    setErrorMessage(null);

    // 3. Smooth scroll to media workspace
    setTimeout(() => {
      const el = document.getElementById('media-workspace');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }, 150);
  };

  // Clear all local history
  const handleClearHistory = () => {
    setHistoryItems([]);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  };

  // Delete a single history item
  const handleDeleteHistoryItem = (id) => {
    setHistoryItems((prev) => prev.filter((i) => i.id !== id));
  };

  return (
    <div className="vp-app-shell min-h-screen bg-[#090d16] text-slate-100 flex flex-col selection:bg-rose-500/30 selection:text-rose-200 transition-colors duration-200">
      {/* Top Navigation Bar - Ultra-responsive mobile, iOS, tablet & desktop layout */}
      <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-md border-b border-slate-800/80 px-2.5 sm:px-6 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))]">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
          {/* Logo & Brand - Guaranteed visible with shrink-0 */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div 
              onClick={handleProcessAnother}
              className="relative cursor-pointer hover:scale-105 transition-transform shrink-0"
              title="VaniPure Home"
            >
              <img 
                src="/icon.svg" 
                alt="VaniPure Logo" 
                className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl shadow-lg shadow-cyan-500/20 border border-cyan-500/30 shrink-0 block" 
              />
              <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 rounded-full border-2 border-slate-950 flex items-center justify-center">
                <div className="w-1 h-1 bg-white rounded-full"></div>
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-black text-sm sm:text-lg tracking-tight text-white whitespace-nowrap">{t.appName}</span>
                <span className="hidden sm:inline-block text-[10px] font-mono uppercase px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-500/30 shadow-sm shadow-cyan-500/10">
                  {t.appTag}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 font-medium hidden md:block truncate">
                {t.appTagline}
              </p>
            </div>
          </div>

          {/* Right Header Actions - Mobile-optimized buttons */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            {/* Install on Phone Button */}
            <button
              type="button"
              onClick={handleInstallApp}
              className="flex items-center gap-1 text-xs font-bold p-1.5 sm:px-2.5 sm:py-1.5 rounded-full bg-gradient-to-r from-cyan-600/90 to-emerald-600/90 hover:from-cyan-500 hover:to-emerald-500 text-white shadow-sm border border-cyan-400/30 transition-all active:scale-95"
              title="Install app on mobile home screen"
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">{t.installAppBtn}</span>
            </button>

            {/* Dark / Normal (Light) Mode Switcher */}
            <button
              type="button"
              onClick={toggleThemeMode}
              className="flex items-center gap-1 text-xs font-semibold p-2 sm:px-2.5 sm:py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-amber-300 border border-slate-700/80 hover:border-amber-400/60 shadow-sm transition-all shrink-0 active:scale-95"
              title={themeMode === 'dark'
                ? (lang === 'hi' ? 'नॉर्मल (लाइट) मोड चालू करें' : 'Switch to Normal (Light) Mode')
                : (lang === 'hi' ? 'डार्क मोड चालू करें' : 'Switch to Dark Mode')}
              aria-label={themeMode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {themeMode === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span className="hidden lg:inline text-slate-300 text-[11px] font-semibold">
                    {lang === 'hi' ? 'लाइट' : 'Light'}
                  </span>
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="hidden lg:inline text-slate-700 text-[11px] font-semibold">
                    {lang === 'hi' ? 'डार्क' : 'Dark'}
                  </span>
                </>
              )}
            </button>

            {/* Language Switcher Toggle - Clean mobile pill */}
            <button
              type="button"
              onClick={toggleLang}
              className="flex items-center gap-1 text-xs font-semibold px-2 py-1.5 sm:px-2.5 rounded-full bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-700/80 hover:border-cyan-500/50 shadow-sm transition-all shrink-0"
              title="Change Language / भाषा बदलें"
            >
              <Languages className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="font-bold text-[11px] text-cyan-300">
                {lang === 'en' ? 'EN' : 'HI'}
              </span>
              <span className="hidden sm:inline text-slate-300 font-medium text-xs">
                {lang === 'en' ? 'English' : 'हिन्दी'}
              </span>
            </button>

            {/* History Button with Counter Badge */}
            <button
              type="button"
              onClick={() => setIsHistoryOpen(true)}
              className="flex items-center gap-1 text-xs font-semibold p-1.5 sm:px-3 sm:py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-cyan-200 hover:text-white border border-cyan-500/30 hover:border-cyan-500/60 shadow-sm transition-all shrink-0"
              title="View recent recordings"
            >
              <History className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
              <span className="hidden sm:inline">{t.historyBtn}</span>
              {historyItems.length > 0 && (
                <span className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-cyan-600 text-white text-[9px] sm:text-[10px] font-bold flex items-center justify-center shrink-0">
                  {historyItems.length}
                </span>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {/* Editorial Split Hero Section if no file loaded */}
        {!originalAudio && (
          <section className="mb-8 sm:mb-10">
            <div className="glass-panel vp-light-surface-card rounded-3xl p-5 sm:p-8 lg:p-9 border border-slate-800/90 shadow-2xl overflow-hidden relative">
              {/* Subtle Ambient Glow */}
              <div className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-indigo-600/15 blur-3xl" />
              <div className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-rose-600/15 blur-3xl" />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center relative z-10">
                {/* Left Column: Brand Copy, Primary CTAs & Key Studio Metrics */}
                <div className="lg:col-span-7 text-center lg:text-left space-y-4">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-slate-900 border border-rose-500/30 text-xs text-rose-300 font-mono shadow-sm shadow-rose-500/10">
                    <Sparkles className="w-3.5 h-3.5 text-rose-400" />
                    <span>{t.heroBadge}</span>
                  </div>

                  <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-[1.15]">
                    {t.heroTitlePrefix}
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-rose-400 to-amber-300">
                      {t.heroTitleAccent}
                    </span>
                  </h1>

                  <p className="text-slate-400 max-w-xl mx-auto lg:mx-0 text-sm sm:text-base leading-relaxed">
                    {t.heroSubtitle}
                  </p>

                  {/* Primary Action Buttons */}
                  <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => handleCarouselAction('upload')}
                      className="px-5 py-3 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-rose-600 hover:from-indigo-500 hover:to-rose-500 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-indigo-600/25 transition-all active:scale-95 cursor-pointer"
                    >
                      <Wand2 className="w-4 h-4" />
                      <span>{lang === 'hi' ? 'ऑडियो / वीडियो साफ़ करें' : 'Clean Audio / Video'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCarouselAction('record')}
                      className="px-5 py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 hover:text-white font-semibold text-xs sm:text-sm border border-slate-700/90 flex items-center gap-2 shadow-sm transition-all active:scale-95 cursor-pointer"
                    >
                      <Mic className="w-4 h-4 text-rose-400" />
                      <span>{lang === 'hi' ? 'लाइव माइक रिकॉर्ड करें' : 'Record Live Voice'}</span>
                    </button>
                  </div>

                  {/* Studio Trust & Performance Metrics */}
                  <div className="grid grid-cols-3 gap-2.5 sm:gap-3 pt-2 max-w-md mx-auto lg:mx-0">
                    <div className="px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800/80 text-center lg:text-left">
                      <div className="text-sm sm:text-base font-extrabold text-emerald-400 font-mono">98%</div>
                      <div className="text-[10px] sm:text-[11px] text-slate-400 font-medium">
                        {lang === 'hi' ? 'बैकग्राउंड शोर साफ़' : 'Noise Removed'}
                      </div>
                    </div>
                    <div className="px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800/80 text-center lg:text-left">
                      <div className="text-sm sm:text-base font-extrabold text-indigo-400 font-mono">4K HD</div>
                      <div className="text-[10px] sm:text-[11px] text-slate-400 font-medium">
                        {lang === 'hi' ? 'वीडियो लिप-सिंक' : 'Video Lip-Sync'}
                      </div>
                    </div>
                    <div className="px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800/80 text-center lg:text-left">
                      <div className="text-sm sm:text-base font-extrabold text-rose-400 font-mono">100%</div>
                      <div className="text-[10px] sm:text-[11px] text-slate-400 font-medium">
                        {lang === 'hi' ? 'मुफ़्त' : 'Free'}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right Column: High-Resolution Studio Microphone Photography */}
                <div className="lg:col-span-5">
                  <div className="relative rounded-2xl overflow-hidden border border-slate-700/70 shadow-2xl group">
                    <img
                      src={heroStudioMicImg}
                      alt={lang === 'hi' ? 'वाणीप्योर स्टूडियो माइक्रोफ़ोन और AI ऑडियो वेवफ़ॉर्म' : 'VaniPure AI broadcast studio microphone with acoustic waveform'}
                      className="w-full aspect-[16/10] object-cover object-center transition-transform duration-700 group-hover:scale-105 block"
                    />
                    <div className="vp-photo-scrim absolute inset-0 pointer-events-none" />

                    {/* Top-Left Live Studio Pill */}
                    <div className="vp-photo-badge absolute top-3 left-3 px-2.5 py-1 rounded-full flex items-center gap-1.5 text-[10px] sm:text-[11px] font-semibold shadow-lg">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span>{lang === 'hi' ? 'AI स्टूडियो इंजन • 48kHz' : 'AI Studio Engine • 48kHz'}</span>
                    </div>

                    {/* Bottom Caption Overlay */}
                    <div className="vp-photo-badge absolute bottom-3 left-3 right-3 px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-[11px] shadow-lg">
                      <div className="flex items-center gap-2 min-w-0">
                        <ShieldCheck className="w-4 h-4 vp-badge-accent-emerald shrink-0" />
                        <span className="font-bold truncate">
                          {lang === 'hi' ? 'स्टूडियो माइक जैसी क्रिस्प आवाज़' : 'Broadcast Mic Studio Clarity'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* Global Error Banner */}
        {errorMessage && (
          <div className="mb-6 p-4 rounded-xl bg-rose-950/40 border border-rose-800/80 text-rose-200 flex items-start justify-between gap-3 shadow-lg">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-semibold text-rose-300">{t.noticeTitle}</h4>
                <p className="text-xs text-rose-200/90 mt-0.5">{errorMessage}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-xs text-rose-400 hover:text-rose-200 font-mono px-2 py-1 rounded hover:bg-rose-900/50"
            >
              {t.dismiss}
            </button>
          </div>
        )}

        {/* Interactive 7-Slide Feature Showcase Carousel (Auto 4.8s + Touch/Mouse Swipe) */}
        {!originalAudio && (
          <FeatureShowcaseCarousel
            lang={lang}
            onSelectAction={handleCarouselAction}
          />
        )}

        {/* SECTION 1: BEFORE/AFTER REAL DEMO + UPLOAD OR RECORD AUDIO/VIDEO */}
        {!originalAudio && (
          <div ref={uploadSectionRef} className="space-y-8 scroll-mt-20">
            <BeforeAfterDemo lang={lang} />

            <UploadSection
              onUploadSuccess={handleUploadSuccess}
              isUploading={isUploading}
              setIsUploading={setIsUploading}
              onError={(err) => setErrorMessage(err)}
              t={t}
              lang={lang}
              externalActiveTab={activeUploadTab}
              onTabChange={setActiveUploadTab}
              onOpenBatchModal={() => setIsBatchModalOpen(true)}
            />

            {/* Professional Photo-Backed Creator Showcase Grid */}
            <section className="pt-4 space-y-4">
              <div className="flex flex-wrap items-end justify-between gap-2 px-1">
                <div>
                  <span className="text-[11px] font-mono font-bold uppercase tracking-wider text-indigo-400">
                    {lang === 'hi' ? 'क्रिएटर्स की पहली पसंद' : 'BUILT FOR CREATORS'}
                  </span>
                  <h2 className="text-lg sm:text-xl font-extrabold text-white mt-0.5">
                    {lang === 'hi' ? 'पॉडकास्ट, यूट्यूब व रील्स—हर आवाज़ बने स्टूडियो क्वालिटी' : 'Podcasts, YouTube & Reels — Studio Sound Everywhere'}
                  </h2>
                </div>
                <p className="text-xs text-slate-400 max-w-sm">
                  {lang === 'hi'
                    ? 'बिना महंगे माइक या साउंडप्रूफ़ कमरे के, साधारण फ़ोन रिकॉर्डिंग को प्रोफेशनल बनाएं।'
                    : 'Turn everyday phone recordings into broadcast-ready voiceovers without a soundproof room.'}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5">
                {/* Card 1: Podcast & Live Voice Studio */}
                <div
                  onClick={() => handleCarouselAction('record')}
                  className="vp-showcase-card glass-panel group rounded-2xl overflow-hidden border border-slate-800 hover:border-indigo-500/50 transition-all duration-300 shadow-lg cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-[16/10] overflow-hidden">
                    <img
                      src={creatorPodcastImg}
                      alt={lang === 'hi' ? 'पॉडकास्ट और वॉइसओवर स्टूडियो रिकॉर्डिंग' : 'Podcast and voiceover studio recording'}
                      loading="lazy"
                      className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105 block"
                    />
                    <div className="vp-photo-scrim absolute inset-0 pointer-events-none" />
                    <div className="vp-photo-badge absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1.5">
                      <Mic className="w-3 h-3 vp-badge-accent-cyan" />
                      <span>{lang === 'hi' ? 'पॉडकास्ट व वॉइसओवर' : 'Podcast & Voiceover'}</span>
                    </div>
                  </div>
                  <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-2">
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-100 mb-1">
                        {lang === 'hi' ? '1-क्लिक स्टूडियो वॉइस क्लीनर' : '1-Click Studio Voice Cleaner'}
                      </h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {lang === 'hi'
                          ? 'पंखा, कूलर, कमरे की गूँज और हॉर्न को हटाकर आपकी आवाज़ को प्राकृतिक व क्रिस्प बनाता है।'
                          : 'Removes fan hum, room echo, and traffic noise while preserving natural warm vocal tone.'}
                      </p>
                    </div>
                    <div className="pt-2 text-xs font-bold text-indigo-400 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                      <span>{lang === 'hi' ? 'माइक रिकॉर्डिंग आज़माएँ →' : 'Try Live Recording →'}</span>
                    </div>
                  </div>
                </div>

                {/* Card 2: YouTube & Reels Video Audio */}
                <div
                  onClick={() => handleCarouselAction('upload')}
                  className="vp-showcase-card glass-panel group rounded-2xl overflow-hidden border border-slate-800 hover:border-rose-500/50 transition-all duration-300 shadow-lg cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-[16/10] overflow-hidden">
                    <img
                      src={creatorVideoImg}
                      alt={lang === 'hi' ? 'यूट्यूब व रील्स वीडियो ऑडियो क्लीनिंग सेटअप' : 'YouTube and Reels video audio studio desk'}
                      loading="lazy"
                      className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105 block"
                    />
                    <div className="vp-photo-scrim absolute inset-0 pointer-events-none" />
                    <div className="vp-photo-badge absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1.5">
                      <Film className="w-3 h-3 vp-badge-accent-rose" />
                      <span>{lang === 'hi' ? 'यूट्यूब व रील्स 4K' : 'YouTube & Reels 4K'}</span>
                    </div>
                  </div>
                  <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-2">
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-100 mb-1">{t.feat1Title}</h3>
                      <p className="text-xs text-slate-400 leading-relaxed">{t.feat1Desc}</p>
                    </div>
                    <div className="pt-2 text-xs font-bold text-rose-400 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                      <span>{lang === 'hi' ? 'वीडियो अपलोड करें →' : 'Upload Video Now →'}</span>
                    </div>
                  </div>
                </div>

                {/* Card 3: Smart Gap Cutter, Speed & Batch Mastering */}
                <div
                  onClick={() => setIsBatchModalOpen(true)}
                  className="vp-showcase-card glass-panel group rounded-2xl overflow-hidden border border-slate-800 hover:border-emerald-500/50 transition-all duration-300 shadow-lg cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-[16/10] overflow-hidden">
                    <img
                      src={creatorBatchImg}
                      alt={lang === 'hi' ? 'ऑडियो मास्टरिंग, गैप कटर और बैच प्रोसेसिंग स्टूडियो' : 'Audio mastering console and studio headphones'}
                      loading="lazy"
                      className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105 block"
                    />
                    <div className="vp-photo-scrim absolute inset-0 pointer-events-none" />
                    <div className="vp-photo-badge absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[10px] font-bold flex items-center gap-1.5">
                      <Scissors className="w-3 h-3 vp-badge-accent-emerald" />
                      <span>{lang === 'hi' ? 'गैप कटर, स्पीड व बैच' : 'Gap Cut, Speed & Batch'}</span>
                    </div>
                  </div>
                  <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-2">
                    <div>
                      <h3 className="text-sm sm:text-base font-bold text-slate-100 mb-1">
                        {lang === 'hi' ? 'गैप कटर, वॉइस स्पीड व बैच क्लीन' : 'Gap Cutter, Voice Speed & Batch Clean'}
                      </h3>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        {lang === 'hi'
                          ? 'बोलने के बीच का लंबा सन्नाटा काटें, 0.8x–1.5x स्पीड सेट करें या 10 फ़ाइलें एक साथ साफ़ करें।'
                          : 'Auto-trim dead air pauses, tune pitch-safe speech speed (0.8x–1.5x), or batch-clean 10 files at once.'}
                      </p>
                    </div>
                    <div className="pt-2 text-xs font-bold text-emerald-400 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                      <span>{lang === 'hi' ? 'बैच क्लीन खोलें →' : 'Open Batch Clean →'}</span>
                    </div>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* SECTION 2: AUDIO / VIDEO LOADED WORKFLOW */}
        {originalAudio && (
          <div id="media-workspace" className="space-y-6">
            {/* Media Metadata Summary Bar - Fully Responsive Mobile & Desktop */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 p-3.5 sm:p-4 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-md">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 flex items-center justify-center shrink-0">
                  {originalAudio.hasVideo ? <Film className="w-5 h-5 text-rose-400" /> : <FileAudio className="w-5 h-5" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold text-sm sm:text-base text-slate-100 truncate max-w-full">
                      {originalAudio.filename}
                    </h3>
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 uppercase shrink-0">
                      {originalAudio.hasVideo ? 'MP4 Video' : (originalAudio.format || 'Audio')}
                    </span>
                    {originalAudio.hasVideo && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 shrink-0">
                        {originalAudio.videoWidth ? `${originalAudio.videoWidth}x${originalAudio.videoHeight}` : 'HD'}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-400 font-mono mt-0.5">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-slate-500" />
                      {formatDuration(originalAudio.duration)}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <HardDrive className="w-3 h-3 text-slate-500" />
                      {formatBytes(originalAudio.sizeBytes)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Action Buttons - Clean Row without vertical overlaps */}
              <div className="flex flex-wrap items-center gap-2 shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-800/60">
                {/* 1-Click Social Media Export Button */}
                <button
                  type="button"
                  onClick={openSocialModal}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-pink-600 to-purple-600 hover:from-pink-500 hover:to-purple-500 text-white text-xs font-semibold border border-pink-500/40 transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm active:scale-95 min-h-[38px]"
                  title={lang === 'hi' ? 'Reels, YouTube व WhatsApp के लिए 1-क्लिक एक्सपोर्ट' : '1-click export for Reels, YouTube, Podcast, WhatsApp'}
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'सोशल एक्सपोर्ट' : 'Social Export'}</span>
                </button>

                {/* Load another file button */}
                <button
                  type="button"
                  onClick={handleProcessAnother}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold border border-slate-700 transition-colors flex items-center gap-1.5 cursor-pointer min-h-[38px]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{t.newAudioBtn}</span>
                </button>
              </div>
            </div>

            {/* WAVEFORM / VIDEO PLAYERS SECTION */}
            <div className="space-y-4">
              {/* 1. Original Media Player with dynamic key for pristine state restoration */}
              <WaveformPlayer
                key={`orig_${originalAudio.id || ''}_${originalAudio.url || ''}`}
                audioUrl={originalAudio.url}
                title={originalAudio.filename}
                subtitle={t.originalSubtitle}
                theme="indigo"
                accentLabel={t.originalLabel}
                hasVideo={originalAudio.hasVideo}
                videoWidth={originalAudio.videoWidth}
                videoHeight={originalAudio.videoHeight}
                onPlay={handleOriginalPlay}
                registerController={(ctl) => {
                  originalControllerRef.current = ctl;
                }}
              />

              {/* 2. Cleaned Studio Media Player (when generated) */}
              {cleanedAudio && (
                <div id="cleaned-section" className="space-y-4 pt-2">
                  {/* Processing Success Stats Banner */}
                  <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-3 shadow-lg shadow-emerald-950/20">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-emerald-200">{t.successTitle}</h4>
                        <p className="text-xs text-emerald-300/80">
                          {cleaningStats?.durationDiffSec > 0.1
                            ? t.prunedStats(cleaningStats.durationDiffSec.toFixed(1), (cleaningStats.processingTimeMs / 1000).toFixed(2))
                            : t.enhancedStats((cleaningStats?.processingTimeMs / 1000).toFixed(2))}
                        </p>
                      </div>
                    </div>

                    {/* Quick A/B Compare Toggle */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCompareSwitch(false)}
                        className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-indigo-300 font-medium border border-indigo-500/30 transition-colors flex items-center gap-1.5"
                        title="Listen to Original"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>{t.playOriginal}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleCompareSwitch(true)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-xs text-emerald-200 font-bold border border-emerald-500/40 transition-colors flex items-center gap-1.5"
                        title="Listen to Cleaned"
                      >
                        <ArrowRightLeft className="w-3.5 h-3.5" />
                        <span>{t.playCleaned}</span>
                      </button>
                    </div>
                  </div>

                  {/* Cleaned Waveform / Video Player with dynamic key for clean re-mounts */}
                  <WaveformPlayer
                    key={`cleaned_${cleanedAudio.id || ''}_${cleanedAudio.url || ''}`}
                    audioUrl={cleanedAudio.url}
                    title={cleanedAudio.filename}
                    subtitle={t.cleanedSubtitle}
                    theme="rose"
                    accentLabel={t.cleanedLabel}
                    hasVideo={cleanedAudio.hasVideo}
                    videoWidth={cleanedAudio.videoWidth}
                    videoHeight={cleanedAudio.videoHeight}
                    onPlay={handleCleanedPlay}
                    registerController={(ctl) => {
                      cleanedControllerRef.current = ctl;
                    }}
                  />

                  {/* Download Bar (Provides Video MP4 + Audio MP3 options if video) */}
                  <div className="vp-light-surface-card p-5 rounded-2xl bg-gradient-to-r from-indigo-950/50 via-slate-900 to-rose-950/40 border border-indigo-500/30 shadow-xl space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                          <h4 className="font-bold text-slate-100 text-sm sm:text-base">{t.downloadTitle}</h4>
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5">
                          {t.downloadDesc}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                        {cleanedAudio.hasVideo ? (
                          <>
                            <a
                              href={`${cleanedAudio.downloadUrl}?res=${exportRes}&fps=${exportFps}`}
                              download={cleanedAudio.filename}
                              className="flex-1 sm:flex-initial px-6 py-3 rounded-xl bg-gradient-to-r from-rose-600 via-rose-500 to-indigo-600 hover:from-rose-500 hover:to-indigo-500 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-rose-500/30 transition-all active:scale-95 min-h-[46px]"
                            >
                              <Film className="w-4 h-4" />
                              <span>{t.downloadVideoBtn}</span>
                            </a>

                            {cleanedAudio.audioDownloadUrl && (
                              <a
                                href={cleanedAudio.audioDownloadUrl}
                                download={cleanedAudio.audioFilename || 'clean_audio.mp3'}
                                className="px-4 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 border border-slate-700 transition-all active:scale-95 min-h-[46px]"
                              >
                                <Music className="w-4 h-4 text-indigo-400" />
                                <span>{t.downloadAudioAltBtn}</span>
                              </a>
                            )}
                          </>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                            <div className="flex items-center gap-1.5 bg-slate-950 px-3 py-2 rounded-xl border border-slate-800 min-h-[48px]">
                              <span className="text-[11px] text-slate-400 font-semibold">
                                {lang === 'hi' ? 'फ़ॉर्मेट:' : 'Format:'}
                              </span>
                              <select
                                value={audioExportFormat}
                                onChange={(e) => setAudioExportFormat(e.target.value)}
                                className="bg-transparent text-xs font-bold text-indigo-300 focus:outline-none cursor-pointer"
                                aria-label="Audio export format"
                              >
                                <option value="mp3" className="bg-slate-900 text-slate-200">MP3 (192k)</option>
                                <option value="mp3_320" className="bg-slate-900 text-slate-200">MP3 HD (320k)</option>
                                <option value="wav" className="bg-slate-900 text-slate-200">WAV (Studio)</option>
                              </select>
                            </div>
                            <a
                              href={audioExportFormat === 'mp3' ? cleanedAudio.downloadUrl : `${cleanedAudio.downloadUrl}?format=${audioExportFormat}`}
                              download={audioExportFormat === 'wav' ? cleanedAudio.filename.replace(/\.mp3$/i, '.wav') : cleanedAudio.filename}
                              className="flex-1 sm:flex-initial px-7 py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-rose-600 hover:from-indigo-500 hover:to-rose-500 text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2.5 shadow-lg shadow-indigo-500/30 transition-all active:scale-95 min-h-[48px]"
                            >
                              <Download className="w-5 h-5" />
                              <span>{t.downloadBtn}</span>
                            </a>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Video Resolution & FPS Options Bar */}
                    {cleanedAudio.hasVideo && (
                      <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2 text-slate-300 font-semibold">
                          <Sliders className="w-3.5 h-3.5 text-rose-400" />
                          <span>{lang === 'hi' ? 'एक्सपोर्ट रिज़ॉल्यूशन व FPS:' : 'Export Resolution & FPS:'}</span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {/* Resolution Select */}
                          <div className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1.5 rounded-xl border border-slate-800">
                            <span className="text-[11px] text-slate-400">{lang === 'hi' ? 'क्वालिटी:' : 'Quality:'}</span>
                            <select
                              value={exportRes}
                              onChange={(e) => setExportRes(e.target.value)}
                              className="bg-transparent text-xs font-bold text-indigo-300 focus:outline-none cursor-pointer"
                            >
                              <option value="original" className="bg-slate-900 text-slate-200">
                                {lang === 'hi' ? 'मूल रिज़ॉल्यूशन (Original 100%)' : 'Original Quality (100%)'}
                              </option>
                              <option value="480p" className="bg-slate-900 text-slate-200">480p SD</option>
                              <option value="720p" className="bg-slate-900 text-slate-200">720p HD</option>
                              <option value="1080p" className="bg-slate-900 text-slate-200">1080p Full HD</option>
                              <option value="1440p" className="bg-slate-900 text-slate-200">2K (1440p QHD)</option>
                              <option value="2160p" className="bg-slate-900 text-slate-200">4K (2160p UHD)</option>
                            </select>
                          </div>

                          {/* FPS Select */}
                          <div className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1.5 rounded-xl border border-slate-800">
                            <span className="text-[11px] text-slate-400">FPS:</span>
                            <select
                              value={exportFps}
                              onChange={(e) => setExportFps(e.target.value)}
                              className="bg-transparent text-xs font-bold text-rose-300 focus:outline-none cursor-pointer"
                            >
                              <option value="original" className="bg-slate-900 text-slate-200">
                                {lang === 'hi' ? 'मूल FPS (Original)' : 'Original FPS'}
                              </option>
                              <option value="24" className="bg-slate-900 text-slate-200">24 FPS (Cinematic)</option>
                              <option value="30" className="bg-slate-900 text-slate-200">30 FPS (Standard)</option>
                              <option value="60" className="bg-slate-900 text-slate-200">60 FPS (Smooth)</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* CLEANING CONTROLS PANEL */}
            <CleaningControls
              settings={settings}
              onChange={setSettings}
              onReset={() => setSettings(DEFAULT_SETTINGS)}
              isProcessing={isProcessing}
              hasVideo={originalAudio.hasVideo}
              hasUnappliedChanges={Boolean(
                cleanedAudio &&
                lastAppliedSettings &&
                JSON.stringify(settings) !== JSON.stringify(lastAppliedSettings)
              )}
              onApplyNow={() => handleProcessAudio()}
              t={t}
              lang={lang}
            />

            {/* ACTION / PROCESS BUTTON & IN-FLIGHT PROGRESS */}
            <div className="flex flex-col items-center justify-center pt-2">
              <button
                type="button"
                onClick={() => handleProcessAudio()}
                disabled={isProcessing}
                className={`w-full sm:w-auto min-w-[300px] px-8 py-4 rounded-xl font-extrabold text-base transition-all duration-300 flex items-center justify-center gap-3 shadow-xl min-h-[54px] ${
                  isProcessing
                    ? 'bg-slate-800 text-indigo-300 cursor-not-allowed border border-indigo-500/30'
                    : 'bg-gradient-to-r from-indigo-600 via-indigo-500 to-rose-600 hover:from-indigo-500 hover:to-rose-500 text-white active:scale-95 shadow-indigo-500/25 hover:shadow-indigo-500/40'
                }`}
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-5 h-5 text-indigo-400 animate-spin" />
                    <span>{t.processingBtn}</span>
                  </>
                ) : (
                  <>
                    <Wand2 className="w-5 h-5 fill-current" />
                    <span>{cleanedAudio ? t.recleanBtn : t.cleanNowBtn}</span>
                  </>
                )}
              </button>

              {/* In-Flight Processing Status */}
              {isProcessing && (
                <div className="mt-4 p-4 rounded-xl bg-slate-900/90 border border-indigo-500/30 text-center max-w-md w-full animate-pulse">
                  <div className="flex items-center justify-center gap-1.5 mb-2">
                    <span className="w-1.5 h-4 bg-indigo-400 rounded-full audio-bar"></span>
                    <span className="w-1.5 h-6 bg-rose-400 rounded-full audio-bar" style={{ animationDelay: '0.2s' }}></span>
                    <span className="w-1.5 h-8 bg-indigo-500 rounded-full audio-bar" style={{ animationDelay: '0.4s' }}></span>
                    <span className="w-1.5 h-5 bg-cyan-400 rounded-full audio-bar" style={{ animationDelay: '0.1s' }}></span>
                    <span className="w-1.5 h-3 bg-indigo-400 rounded-full audio-bar" style={{ animationDelay: '0.3s' }}></span>
                  </div>
                  <p className="text-xs font-mono text-indigo-300 font-medium">
                    {processingStage || t.processingBtn}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {t.processingSubtitle}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </main>

      {/* PWA Install Guidance Modal (Android, iOS Safari & Desktop) */}
      {isPwaModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-slate-900 border border-indigo-500/40 rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800">
              <div className="flex items-center gap-2.5">
                <img src="/icon-192.png" alt="VaniPure App Icon" className="w-9 h-9 rounded-xl shadow-md" />
                <div>
                  <h3 className="font-bold text-slate-100 text-sm sm:text-base">{t.pwaTitle}</h3>
                  <p className="text-[11px] text-slate-400">
                    {lang === 'hi' ? 'Android, iPhone (iOS) व लैपटॉप / डेस्कटॉप' : 'Android, iPhone (iOS) & Desktop'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsPwaModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs sm:text-sm text-slate-300 bg-slate-950/60 p-4 rounded-xl border border-slate-800">
              <div>
                <p className="font-bold text-emerald-400 mb-0.5">🤖 Android (Chrome):</p>
                <p className="text-xs leading-relaxed">
                  {lang === 'hi'
                    ? 'ऊपर दाएँ कोने में 3 डॉट्स (⋮) पर टैप करें → "Add to Home screen" या "Install App" चुनें।'
                    : 'Tap the 3 dots (⋮) in the top right → Select "Install App" or "Add to Home screen".'}
                </p>
              </div>
              <div className="pt-2 border-t border-slate-800/80">
                <p className="font-bold text-cyan-400 mb-0.5">🍎 iPhone / iPad (iOS Safari):</p>
                <p className="text-xs leading-relaxed">
                  {lang === 'hi'
                    ? 'नीचे Share बटन (↑) पर टैप करें → नीचे स्क्रॉल कर "Add to Home Screen" पर टैप करें।'
                    : 'Tap the Share button (↑) at the bottom → Scroll down and tap "Add to Home Screen".'}
                </p>
              </div>
              <div className="pt-2 border-t border-slate-800/80">
                <p className="font-bold text-indigo-400 mb-0.5">💻 Laptop / Desktop (Chrome / Edge):</p>
                <p className="text-xs leading-relaxed">
                  {lang === 'hi'
                    ? 'एड्रेस बार के दाईं ओर Install आइकॉन (⊕) पर क्लिक करें और सीधे डेस्कटॉप ऐप की तरह चलाएँ।'
                    : 'Click the Install icon (⊕) in the browser address bar to run VaniPure as a standalone desktop app.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsPwaModalOpen(false)}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs sm:text-sm transition-colors"
            >
              {t.gotIt}
            </button>
          </div>
        </div>
      )}

      {/* History Modal / Drawer */}
      <HistoryDrawer
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        historyItems={historyItems}
        onClearHistory={handleClearHistory}
        onDeleteItem={handleDeleteHistoryItem}
        onLoadIntoWorkspace={handleLoadHistoryItem}
        t={t}
        lang={lang}
      />

      {/* Legal & Copyright Modal (Privacy Policy & Terms) */}
      <LegalModal
        isOpen={isLegalModalOpen}
        onClose={() => setIsLegalModalOpen(false)}
        modalType={legalModalType}
        lang={lang}
      />

      {/* 1-Click Social Media Export Modal */}
      {isSocialModalOpen && (cleanedAudio || originalAudio) && (
        <SocialExportModal
          isOpen={isSocialModalOpen}
          onClose={() => setIsSocialModalOpen(false)}
          media={cleanedAudio || originalAudio}
          lang={lang}
        />
      )}

      {/* Multi-File Batch Processing Modal */}
      <BatchProcessingModal
        isOpen={isBatchModalOpen}
        onClose={() => setIsBatchModalOpen(false)}
        t={t}
        lang={lang}
        activeSettings={settings}
        onBatchComplete={(results) => {
          if (!Array.isArray(results) || results.length === 0) return;
          const newItems = results.map((item) => ({
            id: item.cleanedAudio?.id || `batch_${Date.now()}_${Math.random()}`,
            filename: item.cleanedAudio?.filename || `cleaned_${item.name}`,
            cleanedFilename: item.cleanedAudio?.filename || `cleaned_${item.name}`,
            originalId: item.originalAudio?.id,
            originalName: item.originalAudio?.filename || item.name,
            originalUrl: item.originalAudio?.url,
            originalDownloadUrl: item.originalAudio?.downloadUrl || item.originalAudio?.url,
            originalSizeBytes: item.originalAudio?.sizeBytes || item.size,
            originalDuration: item.originalAudio?.duration || item.cleanedAudio?.duration || 0,
            originalHasVideo: !!item.originalAudio?.hasVideo,
            duration: item.cleanedAudio?.duration || 0,
            sizeBytes: item.cleanedAudio?.sizeBytes || item.size,
            url: item.cleanedAudio?.url,
            downloadUrl: item.downloadUrl,
            audioDownloadUrl: item.cleanedAudio?.audioDownloadUrl,
            hasVideo: !!item.hasVideo,
            timestamp: new Date().toISOString(),
            silenceAmount: '0',
          }));
          setHistoryItems((prev) => [...newItems, ...prev]);
        }}
      />

      {/* Professional Footer */}
      <footer className="mt-auto border-t border-slate-900 bg-slate-950/80 px-4 py-6 text-center text-xs text-slate-500">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <img src="/icon.svg" alt="VaniPure" className="w-5 h-5 rounded-md opacity-80" />
            <p className="text-slate-400 font-medium">
              {lang === 'hi' ? '© 2026 VaniPure (वाणीप्योर)। सर्वाधिकार सुरक्षित।' : '© 2026 VaniPure. All rights reserved.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4 text-xs">
            <button
              type="button"
              onClick={() => openLegalModal('privacy')}
              className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2 transition-colors cursor-pointer"
            >
              {lang === 'hi' ? 'गोपनीयता नीति (Privacy Policy)' : 'Privacy Policy'}
            </button>
            <span className="text-slate-700">•</span>
            <button
              type="button"
              onClick={() => openLegalModal('terms')}
              className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2 transition-colors cursor-pointer"
            >
              {lang === 'hi' ? 'नियम व शर्तें (Terms)' : 'Terms of Service'}
            </button>
            <span className="text-slate-700">•</span>
            <button
              type="button"
              onClick={() => openLegalModal('disclaimer')}
              className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2 transition-colors cursor-pointer"
            >
              {lang === 'hi' ? 'अस्वीकरण (Disclaimer)' : 'Disclaimer'}
            </button>
            <span className="text-slate-700">•</span>
            <span className="text-emerald-400/90 font-mono text-[11px] flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              {lang === 'hi' ? '100% सुरक्षित और मुफ़्त' : '100% Secure & Free'}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
