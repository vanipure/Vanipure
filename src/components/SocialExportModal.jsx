import React, { useState } from 'react';
import { 
  X, 
  Share2, 
  Smartphone, 
  Youtube, 
  Headphones, 
  MessageSquare, 
  Download, 
  Loader2, 
  CheckCircle2, 
  AlertCircle,
  Sparkles
} from 'lucide-react';

export default function SocialExportModal({
  isOpen,
  onClose,
  media,
  lang = 'en'
}) {
  const [selectedTarget, setSelectedTarget] = useState('reels_9_16');
  const [isExporting, setIsExporting] = useState(false);
  const [error, setError] = useState(null);
  const [downloadInfo, setDownloadInfo] = useState(null);

  if (!isOpen || !media) return null;

  const presets = [
    {
      id: 'reels_9_16',
      title: 'Instagram Reels / Shorts / TikTok',
      desc: lang === 'hi' ? '9:16 वर्टिकल वीडियो (ब्लर्ड बैकग्राउंड या वेवफ़ॉर्म)' : '9:16 vertical full HD format with blurred canvas',
      icon: Smartphone,
      color: 'from-pink-500 to-rose-600',
      badge: '9:16 Video'
    },
    {
      id: 'youtube_16_9',
      title: 'YouTube 1080p Video',
      desc: lang === 'hi' ? '16:9 स्टैंडर्ड वाइडस्क्रीन यूट्यूब वीडियो' : '16:9 HD standard widescreen video',
      icon: Youtube,
      color: 'from-red-500 to-rose-700',
      badge: '16:9 1080p'
    },
    {
      id: 'podcast_mp3',
      title: 'Podcast Master (320kbps)',
      desc: lang === 'hi' ? 'Spotify और Apple Podcasts के लिए 320kbps MP3' : 'Ultra high quality 320kbps 48kHz broadcast master',
      icon: Headphones,
      color: 'from-purple-500 to-indigo-600',
      badge: '320k Audio'
    },
    {
      id: 'whatsapp_audio',
      title: 'WhatsApp Audio Note',
      desc: lang === 'hi' ? 'सुपर फ़ास्ट शेयरिंग के लिए अल्ट्रा-लाइटवेट (<1MB)' : 'Compressed lightweight voice note for instant chat share',
      icon: MessageSquare,
      color: 'from-emerald-500 to-teal-600',
      badge: 'Fast Share'
    },
  ];

  const handleExport = async () => {
    setIsExporting(true);
    setError(null);
    setDownloadInfo(null);

    try {
      const res = await fetch('/api/export/social', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mediaId: media.id,
          target: selectedTarget
        })
      });

      const data = await res.json();
      if (!data.success) {
        throw new Error(data.error || 'Export failed');
      }

      setDownloadInfo(data);

      // Trigger download
      if (data.downloadUrl) {
        const link = document.createElement('a');
        link.href = data.downloadUrl;
        link.download = data.media?.filename || 'export';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-xl overflow-hidden shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/90 sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-tr from-pink-500 to-indigo-600 text-white shadow-lg shadow-pink-500/20">
              <Share2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                {lang === 'hi' ? 'सोशल मीडिया 1-क्लिक एक्सपोर्ट' : '1-Click Social Media Export'}
              </h2>
              <p className="text-xs text-slate-400">
                {lang === 'hi' 
                  ? 'Reels, YouTube, पॉडकास्ट व WhatsApp के लिए तुरंत सही फ़ॉर्मेट में बदलें' 
                  : 'Instantly convert and export tailored presets for social platforms'}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            disabled={isExporting}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Presets List */}
        <div className="p-6 space-y-4">
          <div className="space-y-2.5">
            {presets.map((p) => {
              const isSelected = selectedTarget === p.id;
              const Icon = p.icon;

              return (
                <div
                  key={p.id}
                  onClick={() => setSelectedTarget(p.id)}
                  className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                    isSelected 
                      ? 'bg-slate-800 border-indigo-500 shadow-md ring-1 ring-indigo-500/50' 
                      : 'bg-slate-800/40 border-slate-700/60 hover:bg-slate-800/80 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1 pr-3">
                    <div className={`w-10 h-10 rounded-xl bg-gradient-to-tr ${p.color} text-white flex items-center justify-center shrink-0 shadow-md`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-white truncate">
                          {p.title}
                        </p>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-700 text-slate-300">
                          {p.badge}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 truncate mt-0.5">
                        {p.desc}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0">
                    <div className={`w-5 h-5 rounded-full border flex items-center justify-center ${
                      isSelected ? 'border-indigo-500 bg-indigo-500 text-white' : 'border-slate-600'
                    }`}>
                      {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Error Notice */}
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Success Notice */}
          {downloadInfo && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2.5 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'hi' ? 'फ़ाइल तैयार हो गई और डाउनलोड शुरू हो गया!' : 'File exported and download initiated!'}
              </span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-slate-900 border-t border-slate-800 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            className="px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800 rounded-xl transition-colors"
          >
            {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
          </button>

          <button
            type="button"
            onClick={handleExport}
            disabled={isExporting}
            className="px-5 py-2.5 bg-gradient-to-r from-pink-600 to-indigo-600 hover:from-pink-500 hover:to-indigo-500 text-white font-semibold text-sm rounded-xl shadow-lg shadow-pink-600/30 transition-all flex items-center gap-2 disabled:opacity-50"
          >
            {isExporting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{lang === 'hi' ? 'एक्सपोर्ट हो रहा है...' : 'Exporting Media...'}</span>
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                <span>{lang === 'hi' ? 'एक्सपोर्ट करें (Export & Download)' : 'Export & Download'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
