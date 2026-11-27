import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Mic,
  Film,
  Scissors,
  Sliders,
  Volume2,
  ShieldCheck,
  Zap,
  ArrowRight,
  Play,
  Pause,
  UploadCloud,
  CheckCircle2,
  Radio,
  Headphones,
  Share2
} from 'lucide-react';

export default function FeatureShowcaseCarousel({
  lang = 'hi',
  onSelectAction,
  className = ''
}) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const [touchStartX, setTouchStartX] = useState(null);
  const [touchEndX, setTouchEndX] = useState(null);
  const [isHovered, setIsHovered] = useState(false);

  const SLIDE_DURATION = 4800; // ~4.8 seconds (within the 4-5s requested range)
  const isHindi = lang === 'hi';

  // 7 Rich Feature Slides
  const slides = [
    {
      id: 'denoise',
      badge: isHindi ? 'AI डीप डी-नॉइज़' : 'AI Deep De-Noise',
      badgeIcon: Sparkles,
      badgeColor: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
      gradient: 'from-emerald-950/90 via-slate-900/90 to-cyan-950/80',
      borderColor: 'border-emerald-500/40',
      accentColor: 'text-emerald-400',
      glowColor: 'rgba(16, 185, 129, 0.25)',
      icon: Sparkles,
      iconBg: 'from-emerald-500 to-teal-600',
      title: isHindi ? 'पंखे, कूलर व ट्रैफ़िक का शोर 1 सेकंड में साफ़' : 'Crystal Clear Voice & Zero Fan Noise in 1 Click',
      subtitle: isHindi
        ? 'AI बैकग्राउंड की सरसराहट, हवा और हम्म (Hum) को आपकी असली आवाज़ को बिना दबाए पूरी तरह साफ़ करता है।'
        : 'Smart AI filters background hiss, fan whine, and room noise while keeping your natural vocal warmth intact.',
      actionText: isHindi ? 'अभी साफ़ करें' : 'Try Voice Clean',
      actionType: 'upload',
      graphicType: 'waveform_comparison',
      stats: [
        { label: isHindi ? 'नॉइज़ रिडक्शन' : 'Noise Cut', val: 'Up to 98%' },
        { label: isHindi ? 'वोकल क्लैरिटी' : 'Voice Clarity', val: '100% Crisp' },
        { label: isHindi ? 'प्रोसेसिंग टाइम' : 'Speed', val: '< 2 Sec' }
      ]
    },
    {
      id: 'video',
      badge: isHindi ? '4K व Full HD वीडियो सपोर्ट' : 'Lossless Video Audio Cleaner',
      badgeIcon: Film,
      badgeColor: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
      gradient: 'from-rose-950/90 via-slate-900/90 to-amber-950/80',
      borderColor: 'border-rose-500/40',
      accentColor: 'text-rose-400',
      glowColor: 'rgba(244, 63, 94, 0.25)',
      icon: Film,
      iconBg: 'from-rose-500 to-amber-600',
      title: isHindi ? 'रील्स व यूट्यूब वीडियो की आवाज़ साफ़, बिना वीडियो क्वालिटी खोए' : 'Clean Video Audio with 100% Original Video Quality',
      subtitle: isHindi
        ? 'MP4, MOV या MKV वीडियो अपलोड करें—ऑडियो साफ़ होकर ठीक उसी फ्रेम और लिप-सिंक (Lip-sync) पर वापस जुड़ जाती है।'
        : 'Upload YouTube videos or Reels. Strips video noise while maintaining crisp 1080p/4K resolution and frame-accurate lip-sync.',
      actionText: isHindi ? 'वीडियो अपलोड करें' : 'Upload Video',
      actionType: 'upload',
      graphicType: 'video_sync',
      stats: [
        { label: isHindi ? 'वीडियो रिज़ॉल्यूशन' : 'Video Res', val: 'Up to 4K' },
        { label: isHindi ? 'लिप-सिंक' : 'Lip-Sync', val: 'Perfect' },
        { label: isHindi ? 'फॉर्मेट्स' : 'Formats', val: 'MP4 / MOV' }
      ]
    },
    {
      id: 'studio_clean',
      badge: isHindi ? '1-क्लिक ऑल-इन-वन सफ़ाई' : '1-Click All-in-One Clean',
      badgeIcon: Sparkles,
      badgeColor: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40',
      gradient: 'from-indigo-950/90 via-slate-900/90 to-purple-950/80',
      borderColor: 'border-indigo-500/40',
      accentColor: 'text-indigo-400',
      glowColor: 'rgba(99, 102, 241, 0.25)',
      icon: Sparkles,
      iconBg: 'from-indigo-500 to-purple-600',
      title: isHindi ? 'रूम इको, पंखा, हॉर्न व तार की झनझनाहट—सब 1 क्लिक में साफ़' : 'Room Echo, Fans, Horns & Wire Buzz Cleared in 1 Click',
      subtitle: isHindi
        ? 'अलग-अलग बटन ऑन करने का झंझट ख़त्म। किसी भी साधारण माइक या फोन की आवाज़ को सीधे प्रीमियम स्टूडियो माइक जैसी वॉर्मथ मिलती है।'
        : 'Zero complex sliders. Automatic room dereverberation, deep noise isolation, and Shure SM7B studio broadcast warmth.',
      actionText: isHindi ? '1-क्लिक में साफ़ करें' : 'Try 1-Click Clean',
      actionType: 'upload',
      graphicType: 'waveform_comparison',
      stats: [
        { label: isHindi ? 'रूम इको' : 'Echo Cut', val: '100% Absorbed' },
        { label: isHindi ? 'माइक क्वालिटी' : 'Quality', val: 'Studio SM7B' },
        { label: isHindi ? 'डिस्टॉर्शन' : 'Distortion', val: '0.0%' }
      ]
    },
    {
      id: 'normalization',
      badge: isHindi ? 'स्मार्ट नॉर्मलाइज़ेशन' : 'Loudness Normalization',
      badgeIcon: Volume2,
      badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40',
      gradient: 'from-cyan-950/90 via-slate-900/90 to-blue-950/80',
      borderColor: 'border-cyan-500/40',
      accentColor: 'text-cyan-400',
      glowColor: 'rgba(6, 182, 212, 0.25)',
      icon: Volume2,
      iconBg: 'from-cyan-500 to-blue-600',
      title: isHindi ? 'धीमी आवाज़ को बिना फटे लाउड, बैलेंस्ड व क्रिस्प बनाएं' : 'Boost Quiet Whispers & Tame Loud Spikes Automatically',
      subtitle: isHindi
        ? 'EBU R128 ब्रॉडकास्ट स्टैंडर्ड द्वारा वॉल्यूम को एक समान लेवल पर सेट करता है ताकि सुनने वाले को बार-बार आवाज़ न बढ़ानी पड़े।'
        : 'Professional EBU R128 broadcast leveling brings quiet sections up and tames harsh shouting without distortion.',
      actionText: isHindi ? 'साउंड बूस्ट करें' : 'Boost Sound',
      actionType: 'upload',
      graphicType: 'volume_level',
      stats: [
        { label: isHindi ? 'ब्रॉडकास्ट मानक' : 'Standard', val: 'EBU R128' },
        { label: isHindi ? 'पीक लिमिटर' : 'Peak Guard', val: '-1.0 dB' },
        { label: isHindi ? 'डिस्टॉर्शन' : 'Distortion', val: '0.0%' }
      ]
    },
    {
      id: 'mic_record',
      badge: isHindi ? 'फ़ोन माइक लाइव रिकॉर्ड' : 'Instant Mic Recording',
      badgeIcon: Mic,
      badgeColor: 'bg-teal-500/20 text-teal-300 border-teal-500/40',
      gradient: 'from-teal-950/90 via-slate-900/90 to-emerald-950/80',
      borderColor: 'border-teal-500/40',
      accentColor: 'text-teal-400',
      glowColor: 'rgba(20, 184, 166, 0.25)',
      icon: Mic,
      iconBg: 'from-teal-500 to-emerald-600',
      title: isHindi ? 'फ़ोन या लैपटॉप के साधारण माइक से भी स्टूडियो जैसी रिकॉर्डिंग' : 'Record Live from Phone Mic with Real-time Spectrum',
      subtitle: isHindi
        ? 'ब्राउज़र में सीधे बोलकर रिकॉर्ड करें। पॉज़, रिज्यूम और लाइव वेवफ़ॉर्म विज़ुअलाइज़र के साथ 1 क्लिक में ऑडियो साफ़ करें।'
        : 'Record live interviews, notes, or lectures. Features pause/resume, decibel metering, and instant auto-clean on stop.',
      actionText: isHindi ? 'माइक से रिकॉर्ड करें' : 'Start Mic Record',
      actionType: 'record',
      graphicType: 'live_mic_pulse',
      stats: [
        { label: isHindi ? 'ऑडियो फ़ॉर्मेट' : 'Format', val: 'WAV / WebM' },
        { label: isHindi ? 'सैंपल रेट' : 'Sample Rate', val: '48 kHz HD' },
        { label: isHindi ? 'लेटेंसी' : 'Latency', val: 'Zero Lag' }
      ]
    },
    {
      id: 'privacy_export',
      badge: isHindi ? '100% सुरक्षित व मुफ़्त' : '100% Free & No Watermark',
      badgeIcon: ShieldCheck,
      badgeColor: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/40',
      gradient: 'from-fuchsia-950/90 via-slate-900/90 to-violet-950/80',
      borderColor: 'border-fuchsia-500/40',
      accentColor: 'text-fuchsia-400',
      glowColor: 'rgba(217, 70, 239, 0.25)',
      icon: ShieldCheck,
      iconBg: 'from-fuchsia-500 to-violet-600',
      title: isHindi ? 'बिना वॉटरमार्क, 320kbps MP3 / WAV व MP4 में तुरंत डाउनलोड' : 'No Watermark, No Sign-up Barrier, Pure Lossless Downloads',
      subtitle: isHindi
        ? 'आपकी फ़ाइलें पूरी तरह सुरक्षित हैं। जब चाहें डाउनलोड करें और ब्राउज़र हिस्ट्री से कभी भी दोबारा एक्सेस करें।'
        : 'Zero watermarks, completely free, and saves straight to your device in studio-standard 320kbps MP3 or MP4.',
      actionText: isHindi ? 'फ़ाइल जोड़ें' : 'Get Started Free',
      actionType: 'upload',
      graphicType: 'security_badges',
      stats: [
        { label: isHindi ? 'वॉटरमार्क' : 'Watermark', val: 'None' },
        { label: isHindi ? 'MP3 बिटरेट' : 'MP3 Bitrate', val: '320 kbps' },
        { label: isHindi ? 'प्राइवेसी' : 'Privacy', val: 'Encrypted' }
      ]
    }
  ];

  // Auto-play timer with smooth 100ms progress increments
  useEffect(() => {
    if (isPaused || isHovered) return;

    const interval = 50; // update progress every 50ms
    const step = (interval / SLIDE_DURATION) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          setCurrentSlide((curr) => (curr + 1) % slides.length);
          return 0;
        }
        return prev + step;
      });
    }, interval);

    return () => clearInterval(timer);
  }, [isPaused, isHovered, slides.length]);

  // When slide index changes manually, reset progress bar
  const goToSlide = useCallback((index) => {
    setCurrentSlide(index);
    setProgress(0);
  }, []);

  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % slides.length);
    setProgress(0);
  }, [slides.length]);

  const prevSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev - 1 + slides.length) % slides.length);
    setProgress(0);
  }, [slides.length]);

  // Touch handlers for mobile swipe
  const handleTouchStart = (e) => {
    setTouchStartX(e.targetTouches[0].clientX);
    setIsPaused(true);
  };

  const handleTouchMove = (e) => {
    setTouchEndX(e.targetTouches[0].clientX);
  };

  const handleTouchEnd = () => {
    setIsPaused(false);
    if (!touchStartX || !touchEndX) return;
    const distance = touchStartX - touchEndX;
    const minSwipeDistance = 45; // 45px threshold

    if (distance > minSwipeDistance) {
      // Swiped Left -> Next slide
      nextSlide();
    } else if (distance < -minSwipeDistance) {
      // Swiped Right -> Prev slide
      prevSlide();
    }

    setTouchStartX(null);
    setTouchEndX(null);
  };

  const current = slides[currentSlide];
  const BadgeIcon = current.badgeIcon;
  const MainIcon = current.icon;

  return (
    <div
      className={`vp-carousel-card relative w-full rounded-3xl overflow-hidden shadow-2xl border transition-all duration-500 mb-8 select-none ${current.borderColor} ${className}`}
      style={{
        boxShadow: `0 20px 45px -15px ${current.glowColor}, 0 0 1px 1px rgba(255, 255, 255, 0.05)`
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {/* Top Slide Countdown Progress Bar */}
      <div className="absolute top-0 left-0 right-0 h-1 bg-slate-900/80 z-30">
        <div
          className={`h-full bg-gradient-to-r ${current.iconBg} transition-all duration-75 ease-linear`}
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Main Slide Card with Background Glow Gradients */}
      <div className={`vp-carousel-slide relative p-5 sm:p-7 md:p-8 bg-gradient-to-br ${current.gradient} min-h-[260px] sm:min-h-[290px] flex flex-col justify-between overflow-hidden backdrop-blur-xl`}>
        
        {/* Ambient background blur elements */}
        <div
          className="absolute -right-16 -top-16 w-64 h-64 rounded-full blur-3xl opacity-30 pointer-events-none transition-all duration-700"
          style={{ background: current.glowColor }}
        />
        <div
          className="absolute -left-16 -bottom-16 w-56 h-56 rounded-full blur-3xl opacity-20 pointer-events-none transition-all duration-700"
          style={{ background: current.glowColor }}
        />

        {/* Top Meta Bar */}
        <div className="flex items-center justify-between gap-3 relative z-10">
          <div className="flex items-center gap-2">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${current.badgeColor} shadow-sm backdrop-blur-md`}>
              <BadgeIcon className="w-3.5 h-3.5" />
              <span>{current.badge}</span>
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 bg-slate-950/60 px-2 py-0.5 rounded-full border border-slate-800">
              <span>{currentSlide + 1}</span>
              <span className="text-slate-600">/</span>
              <span>{slides.length}</span>
            </span>
          </div>

          {/* Quick Auto-Slide Pause/Play & Slide Arrows */}
          <div className="flex items-center gap-1.5 bg-slate-950/70 p-1 rounded-2xl border border-slate-800/80 backdrop-blur-md">
            <button
              type="button"
              onClick={() => setIsPaused(!isPaused)}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 transition-colors"
              title={isPaused ? 'Resume auto slide' : 'Pause auto slide'}
            >
              {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            <div className="w-[1px] h-3.5 bg-slate-800 mx-0.5" />
            <button
              type="button"
              onClick={prevSlide}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 transition-colors active:scale-90"
              title="Previous feature"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={nextSlide}
              className="p-1.5 rounded-xl text-slate-400 hover:text-slate-200 hover:bg-slate-800/70 transition-colors active:scale-90"
              title="Next feature"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Center Content: Split Text & Custom Visual Graphic */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center my-3 relative z-10">
          
          {/* Left Text Column */}
          <div className="md:col-span-7 text-left space-y-3">
            <h2 className="text-lg sm:text-2xl font-black text-white tracking-tight leading-snug">
              {current.title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300/90 leading-relaxed max-w-xl">
              {current.subtitle}
            </p>

            {/* Quick Action Button & Key Stats Row */}
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onSelectAction && onSelectAction(current.actionType)}
                className={`px-4 py-2 rounded-xl bg-gradient-to-r ${current.iconBg} text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg shadow-black/40 hover:opacity-95 transition-all active:scale-95 cursor-pointer`}
              >
                <span>{current.actionText}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center gap-2 sm:gap-3">
                {current.stats.map((stat, idx) => (
                  <div
                    key={idx}
                    className="px-2.5 py-1 rounded-xl bg-slate-950/60 border border-slate-800/80 backdrop-blur-sm text-left"
                  >
                    <div className="text-[10px] text-slate-400 font-medium">{stat.label}</div>
                    <div className={`text-xs font-bold font-mono ${current.accentColor}`}>{stat.val}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Visual Graphic / Card Banner (Simulated live UI state) */}
          <div className="md:col-span-5 hidden sm:flex justify-end">
            <div className="w-full max-w-[320px] p-4 rounded-2xl bg-slate-950/80 border border-slate-800 shadow-xl backdrop-blur-md relative overflow-hidden">
              <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-slate-800/80">
                <div className="flex items-center gap-2">
                  <div className={`w-6 h-6 rounded-lg bg-gradient-to-tr ${current.iconBg} flex items-center justify-center text-white text-xs shadow-sm`}>
                    <MainIcon className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-xs font-bold text-slate-200">{current.id.toUpperCase()}</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="text-[10px] font-mono text-emerald-400">ACTIVE</span>
                </div>
              </div>

              {/* Graphic Variation 1: Waveform Comparison */}
              {current.graphicType === 'waveform_comparison' && (
                <div className="space-y-2 py-1">
                  <div>
                    <div className="flex justify-between text-[10px] text-rose-400 font-mono mb-1">
                      <span>ORIGINAL (NOISY)</span>
                      <span>-12 dB NOISE</span>
                    </div>
                    <div className="h-5 bg-rose-950/50 rounded-lg flex items-center px-1.5 gap-0.5 border border-rose-900/40 overflow-hidden">
                      {Array.from({ length: 28 }).map((_, i) => (
                        <div
                          key={i}
                          className="flex-1 bg-rose-500/70 rounded-full"
                          style={{ height: `${20 + ((i * 17) % 70)}%` }}
                        />
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px] text-emerald-400 font-mono mb-1">
                      <span>STUDIO CLEANED</span>
                      <span>PURE VOICE</span>
                    </div>
                    <div className="h-5 bg-emerald-950/50 rounded-lg flex items-center px-1.5 gap-0.5 border border-emerald-900/40 overflow-hidden">
                      {Array.from({ length: 28 }).map((_, i) => (
                        <div
                          key={i}
                          className="flex-1 bg-emerald-400 rounded-full"
                          style={{ height: `${i % 4 === 0 ? 10 : 30 + ((i * 13) % 65)}%` }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Graphic Variation 2: Video Sync */}
              {current.graphicType === 'video_sync' && (
                <div className="space-y-2 py-1">
                  <div className="h-14 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between px-3 relative overflow-hidden">
                    <div className="flex items-center gap-2">
                      <Film className="w-5 h-5 text-rose-400" />
                      <div>
                        <div className="text-[11px] font-bold text-white">Reel_Sync_4K.mp4</div>
                        <div className="text-[9px] text-slate-400 font-mono">1080x1920 • 60 FPS</div>
                      </div>
                    </div>
                    <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                      SYNC 100%
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 px-1">
                    <span>Audio & Video Merged</span>
                    <span className="text-emerald-400">Zero Lag</span>
                  </div>
                </div>
              )}

              {/* Graphic Variation 3: Cutter / Trimmer Preview */}
              {current.graphicType === 'cutter_preview' && (
                <div className="space-y-2 py-1">
                  <div className="h-10 bg-slate-900 rounded-xl p-1 border border-slate-800 flex items-center relative overflow-hidden">
                    <div className="w-1/4 h-full bg-slate-800/40 rounded flex items-center justify-center text-[9px] text-slate-500 line-through">
                      Cut
                    </div>
                    <div className="w-2/4 h-full bg-amber-500/20 border-x-2 border-amber-400 rounded flex items-center justify-center text-[10px] font-bold text-amber-300">
                      KEEP CLIP
                    </div>
                    <div className="w-1/4 h-full bg-slate-800/40 rounded flex items-center justify-center text-[9px] text-slate-500 line-through">
                      Cut
                    </div>
                  </div>
                  <div className="flex justify-between text-[10px] font-mono text-slate-400">
                    <span>Trim Handles: 00:04</span>
                    <span className="text-amber-400">Split Point: 00:18</span>
                  </div>
                </div>
              )}

              {/* Graphic Variation 4: Equalizer Bars */}
              {current.graphicType === 'equalizer_bars' && (
                <div className="space-y-2 py-1">
                  <div className="flex items-end justify-between gap-1.5 h-12 bg-slate-900 p-2 rounded-xl border border-slate-800">
                    {[40, 75, 95, 60, 85, 45, 90, 70].map((h, i) => (
                      <div key={i} className="flex-1 flex flex-col items-center gap-0.5">
                        <div
                          className="w-full bg-indigo-500 rounded-t transition-all duration-300"
                          style={{ height: `${h}%` }}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-between text-[10px] font-mono text-slate-400 px-1">
                    <span>Bass Warmth</span>
                    <span>Vocal Clarity</span>
                    <span>Air 12kHz</span>
                  </div>
                </div>
              )}

              {/* Graphic Variation 5: Volume Level */}
              {current.graphicType === 'volume_level' && (
                <div className="space-y-2 py-1">
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] font-mono text-cyan-400">
                      <span>Target Level: -16 LUFS</span>
                      <span>Peak: -1.0 dB</span>
                    </div>
                    <div className="w-full h-3 bg-slate-900 rounded-full overflow-hidden p-0.5 border border-slate-800">
                      <div className="h-full bg-gradient-to-r from-cyan-500 via-emerald-400 to-amber-400 rounded-full w-4/5" />
                    </div>
                  </div>
                  <div className="flex justify-between text-[9px] font-mono text-slate-400 px-0.5">
                    <span>-36dB</span>
                    <span>-18dB</span>
                    <span>-6dB</span>
                    <span>0dB</span>
                  </div>
                </div>
              )}

              {/* Graphic Variation 6: Live Mic Pulse */}
              {current.graphicType === 'live_mic_pulse' && (
                <div className="py-2 flex items-center justify-around">
                  <div className="relative flex items-center justify-center">
                    <div className="w-12 h-12 rounded-full bg-teal-500/20 animate-ping absolute" />
                    <div className="w-10 h-10 rounded-full bg-teal-500/40 flex items-center justify-center text-teal-300 relative z-10">
                      <Mic className="w-5 h-5" />
                    </div>
                  </div>
                  <div className="text-left">
                    <div className="text-xs font-bold text-teal-300">48,000 Hz Stereo</div>
                    <div className="text-[10px] text-slate-400 font-mono">Live Input Connected</div>
                    <div className="text-[9px] text-emerald-400 font-semibold mt-0.5">Ready to record</div>
                  </div>
                </div>
              )}

              {/* Graphic Variation 7: Security Badges */}
              {current.graphicType === 'security_badges' && (
                <div className="py-1 space-y-1.5">
                  <div className="flex items-center gap-2 p-1.5 rounded-lg bg-slate-900 text-xs text-slate-200">
                    <CheckCircle2 className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
                    <span className="text-[11px]">100% Free & No Account Needed</span>
                  </div>
                  <div className="flex items-center gap-2 p-1.5 rounded-lg bg-slate-900 text-xs text-slate-200">
                    <CheckCircle2 className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" />
                    <span className="text-[11px]">320kbps MP3 & Lossless WAV</span>
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>

        {/* Bottom Pagination Dots & Thumb Indicators */}
        <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-800/60 relative z-10">
          <div className="flex items-center gap-1.5 sm:gap-2">
            {slides.map((slide, idx) => {
              const isActive = idx === currentSlide;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => goToSlide(idx)}
                  className={`h-2.5 rounded-full transition-all cursor-pointer ${
                    isActive
                      ? `w-8 sm:w-10 bg-gradient-to-r ${slide.iconBg} shadow-sm`
                      : 'w-2 sm:w-2.5 bg-slate-800 hover:bg-slate-700'
                  }`}
                  title={`Feature ${idx + 1}: ${slide.badge}`}
                />
              );
            })}
          </div>

          <div className="text-[11px] text-slate-400 font-mono hidden xs:inline-flex items-center gap-2">
            <span>{isHindi ? 'उंगली से स्वाइप करें' : 'Swipe left/right to browse'}</span>
            <span className="text-slate-600">•</span>
            <span>{Math.round((currentSlide + 1) / slides.length * 100)}%</span>
          </div>
        </div>

      </div>
    </div>
  );
}
