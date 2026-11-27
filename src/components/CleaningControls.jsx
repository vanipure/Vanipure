import React from 'react';
import { 
  Sliders, 
  Volume2, 
  Scissors, 
  Sparkles, 
  RefreshCw, 
  Zap, 
  CheckCircle2, 
  FastForward,
  ShieldCheck,
  Mic2,
  Building2,
  Car,
  BellOff
} from 'lucide-react';

export default function CleaningControls({ 
  settings, 
  onChange, 
  onReset, 
  isProcessing, 
  t, 
  lang, 
  hasVideo = false,
  hasUnappliedChanges = false,
  onApplyNow = null,
}) {
  const updateSetting = (key, value) => {
    onChange({ ...settings, [key]: value });
  };

  const updateMultipleSettings = (partial) => {
    onChange({ ...settings, ...partial });
  };

  const isHindi = lang === 'hi';

  // Master All-in-One Clean State
  const isMasterCleanActive = 
    settings.noiseReduction !== false && 
    settings.voiceEnhancement !== false && 
    settings.loudnessNormalization !== false;

  const toggleMasterClean = () => {
    if (isProcessing) return;
    if (isMasterCleanActive) {
      // Turn off processing
      onChange({
        ...settings,
        noiseReduction: false,
        deReverb: false,
        deRobot: false,
        deEsser: false,
        voiceEnhancement: false,
        loudnessNormalization: false,
        voiceLeveler: false,
      });
    } else {
      // Turn on all-in-one studio clean
      onChange({
        ...settings,
        noiseReduction: true,
        noiseStrength: 'strong',
        deRobot: true,
        deReverb: true,
        deEsser: true,
        voiceEnhancement: true,
        loudnessNormalization: true,
        voiceLeveler: true,
        voiceTone: 'cleanvoice',
      });
    }
  };

  return (
    <div className="glass-panel rounded-2xl p-5 sm:p-6 border border-slate-800 shadow-xl space-y-5">
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
            <Sliders className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-semibold text-slate-100 text-base">
              {isHindi ? '1-क्लिक स्टूडियो वॉइस क्लीनर' : '1-Click Studio Voice Cleaner'}
            </h2>
            <p className="text-xs text-slate-400">
              {isHindi 
                ? 'शोर, गूँज, हॉर्न, पंखा व झनझनाहट—सब कुछ एक क्लिक में साफ़' 
                : 'Noise, room echo, horns, fan, and wire buzz—cleaned in 1 click'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onReset}
            disabled={isProcessing}
            className="flex items-center gap-1.5 text-xs text-slate-400 hover:text-indigo-300 transition-colors disabled:opacity-40 px-3 py-1.5 rounded-lg hover:bg-slate-800/60 border border-slate-800 cursor-pointer active:scale-95"
            title="Reset to recommended studio defaults"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{isHindi ? 'रीसेट डिफ़ॉल्ट' : 'Reset Defaults'}</span>
          </button>
        </div>
      </div>

      {/* 1. MASTER ALL-IN-ONE STUDIO CLEAN CARD */}
      <div className={`p-5 rounded-2xl border transition-all duration-300 ${
        isMasterCleanActive 
          ? 'vp-light-surface-card bg-gradient-to-br from-indigo-950/80 via-slate-900/90 to-emerald-950/60 border-indigo-500/60 shadow-xl shadow-indigo-950/40' 
          : 'bg-slate-900/50 border-slate-800'
      }`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 max-w-xl">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
              isMasterCleanActive 
                ? 'bg-gradient-to-tr from-indigo-500 via-indigo-600 to-emerald-500 text-white shadow-lg shadow-indigo-500/30' 
                : 'bg-slate-800 text-slate-400'
            }`}>
              <Zap className="w-5 h-5 fill-current" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-extrabold text-white">
                  {isHindi ? '1-क्लिक ऑल-इन-वन वॉइस क्लीनिंग' : '1-Click All-in-One Studio Voice Clean'}
                </h3>
                {isMasterCleanActive && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" />
                    {isHindi ? 'सक्रिय (Active)' : 'Active'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                {isHindi 
                  ? 'अलग-अलग ऑप्शन ढूँढने की ज़रूरत नहीं! जब यह चालू है, तो बैकग्राउंड का शोर, कमरे की गूँज, हॉर्न, जानवरों की आवाज़ और रोबोटिक झनझनाहट—सब कुछ ऑटोमैटिक साफ़ होकर प्रीमियम स्टूडियो माइक जैसी आवाज़ निकलती है।'
                  : 'Zero manual toggles needed. When active, background noise, room echo, horns, barking, and wire buzz are automatically removed, giving your voice pristine Shure SM7B studio quality.'}
              </p>
            </div>
          </div>

          <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-1">
            <input
              type="checkbox"
              checked={isMasterCleanActive}
              onChange={toggleMasterClean}
              disabled={isProcessing}
              className="sr-only peer"
            />
            <div className="w-13 h-7 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[3px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-6 after:w-6 after:transition-all peer-checked:bg-gradient-to-r peer-checked:from-indigo-600 via-indigo-500 peer-checked:to-emerald-500"></div>
          </label>
        </div>

        {/* Feature Badges Grid (Showing everything automatically covered in 1 click) */}
        {isMasterCleanActive && (
          <div className="mt-4 pt-4 border-t border-slate-800/80">
            <p className="text-[11px] font-semibold text-indigo-300/90 mb-2.5 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>{isHindi ? 'इस 1 क्लिक में यह सब अपने आप साफ़ होता है:' : 'Everything automatically processed in this 1 click:'}</span>
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2 text-xs">
              <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/60 border border-slate-800/90 text-slate-200">
                <span className="text-sm">🔇</span>
                <span className="text-[11px] leading-tight font-medium">
                  {isHindi ? 'पंखा, कूलर व एसी' : 'Fan & AC Noise'}
                </span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/60 border border-slate-800/90 text-slate-200">
                <span className="text-sm">🏛️</span>
                <span className="text-[11px] leading-tight font-medium">
                  {isHindi ? 'कमरे की गूँज (Room Echo)' : 'Room Reverb Echo'}
                </span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/60 border border-slate-800/90 text-slate-200">
                <span className="text-sm">🚗</span>
                <span className="text-[11px] leading-tight font-medium">
                  {isHindi ? 'हॉर्न व बाहरी ट्रैफ़िक' : 'Vehicle Horns'}
                </span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/60 border border-slate-800/90 text-slate-200">
                <span className="text-sm">⚡</span>
                <span className="text-[11px] leading-tight font-medium">
                  {isHindi ? 'तार की झनझनाहट (Wire Buzz)' : 'Anti-Robot Buzz'}
                </span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/60 border border-slate-800/90 text-slate-200">
                <span className="text-sm">🐶</span>
                <span className="text-[11px] leading-tight font-medium">
                  {isHindi ? 'जानवर व दूर का शोर' : 'Barking & Chatter'}
                </span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/60 border border-slate-800/90 text-slate-200">
                <span className="text-sm">🎙️</span>
                <span className="text-[11px] leading-tight font-medium">
                  {isHindi ? 'स्टूडियो माइक वॉर्मथ' : 'Studio Mic Tone'}
                </span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/60 border border-slate-800/90 text-slate-200">
                <span className="text-sm">🎚️</span>
                <span className="text-[11px] leading-tight font-medium">
                  {isHindi ? 'ऑटो वॉयस लेवलर' : 'Auto Voice Leveler'}
                </span>
              </div>
              <div className="flex items-center gap-2 p-2 rounded-xl bg-slate-950/60 border border-slate-800/90 text-slate-200">
                <span className="text-sm">🛡️</span>
                <span className="text-[11px] leading-tight font-medium">
                  {isHindi ? 'शून्य डिस्टॉर्शन (No Clip)' : 'Broadcast Volume'}
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. SMART GAP & SILENCE CUTTER (Requested by user: Off, 1s, 2s, 3s, 5s) */}
      <div className="p-4 sm:p-5 rounded-xl bg-slate-900/80 border border-slate-800 shadow-md space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
              <Scissors className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-slate-100">
                {isHindi ? 'सन्नाटा व खाली गैप्स कटर (Silence & Gap Cutter)' : 'Smart Silence & Gap Cutter'}
              </h4>
              <p className="text-xs text-slate-400">
                {isHindi 
                  ? 'बोलने के बीच के खाली सन्नाटे और गैप्स को कितना काटना है चुनें:' 
                  : 'Choose how long pauses/gaps between sentences should be trimmed:'}
              </p>
            </div>
          </div>
        </div>

        {/* 5 Clear Options: Off, 1s, 2s, 3s, 5s */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
          {[
            {
              id: '0',
              label: isHindi ? 'बंद (Off)' : 'Off',
              desc: isHindi ? 'सभी पॉज़ सुरक्षित' : 'Keep all pauses',
              active: !settings.silenceRemoval || settings.silenceAmount === '0',
              action: () => updateMultipleSettings({ silenceRemoval: false, silenceAmount: '0' }),
            },
            {
              id: '1.0',
              label: isHindi ? '1 सेकंड (> 1s)' : '1 Sec (> 1s)',
              desc: isHindi ? 'रील्स व शॉर्ट्स तेज़' : 'Reels / Snappy',
              active: settings.silenceRemoval && (settings.silenceAmount === '1.0' || settings.silenceAmount === '1.2' || settings.silenceAmount === 'fast'),
              action: () => updateMultipleSettings({ silenceRemoval: true, silenceAmount: '1.0' }),
            },
            {
              id: '2.0',
              label: isHindi ? '2 सेकंड (> 2s)' : '2 Sec (> 2s)',
              desc: isHindi ? 'संतुलित पॉडकास्ट' : 'Balanced podcast',
              active: settings.silenceRemoval && (settings.silenceAmount === '2.0' || settings.silenceAmount === 'balanced' || settings.silenceAmount === '50'),
              action: () => updateMultipleSettings({ silenceRemoval: true, silenceAmount: '2.0' }),
            },
            {
              id: '3.0',
              label: isHindi ? '3 सेकंड (> 3s)' : '3 Sec (> 3s)',
              desc: isHindi ? 'सामान्य बातचीत' : 'Natural speech',
              active: settings.silenceRemoval && (settings.silenceAmount === '3.0' || settings.silenceAmount === '3.5' || settings.silenceAmount === 'light' || settings.silenceAmount === '25'),
              action: () => updateMultipleSettings({ silenceRemoval: true, silenceAmount: '3.0' }),
            },
            {
              id: '5.0',
              label: isHindi ? '5 सेकंड (> 5s)' : '5 Sec (> 5s)',
              desc: isHindi ? 'सिर्फ़ लंबा सन्नाटा' : 'Long pauses only',
              active: settings.silenceRemoval && (settings.silenceAmount === '5.0' || parseFloat(settings.silenceAmount) >= 4.5),
              action: () => updateMultipleSettings({ silenceRemoval: true, silenceAmount: '5.0' }),
            },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={isProcessing}
              onClick={opt.action}
              className={`p-3 rounded-xl border text-center transition-all cursor-pointer active:scale-95 ${
                opt.active
                  ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 text-white font-bold shadow-md shadow-indigo-600/30 border-indigo-400 ring-2 ring-indigo-400/30'
                  : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
              }`}
            >
              <span className="block text-xs font-bold">{opt.label}</span>
              <span className="block text-[10px] opacity-75 mt-0.5 leading-tight">{opt.desc}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 3. OPTIONAL VOICE SPEED / TEMPO (0.8x - 1.5x) */}
      <div className="p-4 sm:p-5 rounded-xl bg-slate-900/80 border border-slate-800 shadow-md space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
              <FastForward className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-slate-100">
                  {isHindi ? 'वॉइस स्पीड (Voice Speed)' : 'Voice Speed Adjuster'}
                </h4>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  {((parseFloat(settings.speed) || 1.0)).toFixed(2)}x
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {isHindi 
                  ? 'आवाज़ की पिच बदले बिना बोलने की गति धीमी या तेज़ करें' 
                  : 'Adjust speech speed without changing voice pitch'}
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-3 pt-1">
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono text-slate-400">0.8x</span>
            <input
              type="range"
              min="0.8"
              max="1.5"
              step="0.05"
              disabled={isProcessing}
              value={parseFloat(settings.speed) || 1.0}
              onChange={(e) => updateSetting('speed', parseFloat(e.target.value))}
              className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
            />
            <span className="text-[11px] font-mono text-slate-400">1.5x</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { val: 0.85, label: isHindi ? 'धीमी (0.85x)' : 'Slow (0.85x)' },
              { val: 1.0, label: isHindi ? 'सामान्य (1.0x)' : 'Normal (1.0x)' },
              { val: 1.15, label: isHindi ? 'हल्की तेज़ (1.15x)' : 'Brisk (1.15x)' },
              { val: 1.25, label: isHindi ? 'रील्स तेज़ (1.25x)' : 'Fast (1.25x)' }
            ].map((preset) => {
              const isActive = Math.abs((parseFloat(settings.speed) || 1.0) - preset.val) < 0.02;
              return (
                <button
                  key={preset.val}
                  type="button"
                  disabled={isProcessing}
                  onClick={() => updateSetting('speed', preset.val)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
                    isActive
                      ? 'bg-indigo-600 text-white font-bold shadow-md shadow-indigo-600/20 border border-indigo-400'
                      : 'bg-slate-950/70 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Instant Apply Changes Banner when user changes Gap Cutter or Speed after cleaning */}
      {hasUnappliedChanges && typeof onApplyNow === 'function' && (
        <div className="p-3.5 sm:p-4 rounded-xl bg-gradient-to-r from-amber-500/15 via-indigo-500/15 to-rose-500/15 border border-amber-400/50 flex flex-wrap items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="font-semibold text-slate-100">
              {isHindi
                ? 'आपने सेटिंग्स (गैप कटर या स्पीड) बदली हैं — अभी लागू करने के लिए क्लिक करें!'
                : 'Settings changed (Gap Cutter / Speed) — click to apply to your cleaned file!'}
            </span>
          </div>
          <button
            type="button"
            disabled={isProcessing}
            onClick={onApplyNow}
            className="px-4 py-2 rounded-xl text-xs font-extrabold bg-gradient-to-r from-indigo-600 to-rose-600 hover:from-indigo-500 hover:to-rose-500 text-white shadow-md shadow-indigo-500/25 transition-all active:scale-95 cursor-pointer disabled:opacity-50"
          >
            {isHindi ? 'बदलाव लागू करें (Apply Now)' : 'Apply Changes Now'}
          </button>
        </div>
      )}
    </div>
  );
}
