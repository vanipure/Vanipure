import React, { useState, useEffect } from 'react';
import { History, Download, Trash2, Play, Pause, FileAudio, Clock, HardDrive, Sparkles, X, ArrowRight, CheckCircle2, Film, Music } from 'lucide-react';

export default function HistoryDrawer({
  historyItems,
  onClearHistory,
  onDeleteItem,
  onLoadIntoWorkspace,
  isOpen,
  onClose,
  t,
  lang,
}) {
  const [playingId, setPlayingId] = useState(null);
  const [audioElements, setAudioElements] = useState({});

  // Stop playback when modal is closed
  useEffect(() => {
    if (!isOpen) {
      if (playingId && audioElements[playingId]) {
        try {
          audioElements[playingId].pause();
        } catch (_) {}
      }
      setPlayingId(null);
    }
  }, [isOpen]);

  // Toggle playback of a history item
  const togglePlayHistory = (item) => {
    if (playingId === item.id) {
      if (audioElements[item.id]) {
        audioElements[item.id].pause();
      }
      setPlayingId(null);
    } else {
      if (playingId && audioElements[playingId]) {
        audioElements[playingId].pause();
      }

      let audio = audioElements[item.id];
      if (!audio) {
        audio = new Audio(item.url);
        audio.onended = () => setPlayingId(null);
        setAudioElements((prev) => ({ ...prev, [item.id]: audio }));
      }
      audio.play().catch((err) => console.warn('History audio play error:', err));
      setPlayingId(item.id);
    }
  };

  // Format file size
  const formatBytes = (bytes) => {
    if (!bytes || bytes <= 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  // Format seconds to mm:ss
  const formatDuration = (sec) => {
    if (!sec || isNaN(sec)) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  // Format date to local friendly format
  const formatDate = (isoString) => {
    if (!isoString) return '';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl max-h-[88vh] flex flex-col bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 flex items-center justify-center">
              <History className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base sm:text-lg text-white">
                  {t.historyTitle}
                </h3>
                <span className="px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  {historyItems.length}
                </span>
              </div>
              <p className="text-xs text-slate-400">{t.historySubtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-100 rounded-xl hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
          {historyItems.length === 0 ? (
            <div className="py-12 text-center text-slate-400 space-y-3">
              <div className="w-12 h-12 rounded-full bg-slate-800 text-slate-500 flex items-center justify-center mx-auto">
                <History className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-slate-300">{t.historyEmpty}</p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {t.historyEmptySub}
              </p>
            </div>
          ) : (
            historyItems.map((item) => {
              const isPlaying = playingId === item.id;
              return (
                <div
                  key={item.id}
                  className="p-3.5 sm:p-4 rounded-xl bg-slate-950/50 border border-slate-800/80 hover:border-indigo-500/40 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 group"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => togglePlayHistory(item)}
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                        isPlaying
                          ? 'bg-rose-500 text-white shadow-md shadow-rose-500/25'
                          : 'bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 border border-indigo-500/20'
                      }`}
                      title={isPlaying ? 'Pause' : 'Play'}
                    >
                      {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                    </button>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {item.hasVideo && (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1">
                            <Film className="w-3 h-3" />
                            <span>Video</span>
                          </span>
                        )}
                        <h4 className="font-semibold text-sm text-slate-200 truncate max-w-xs sm:max-w-sm">
                          {item.filename || item.cleanedFilename || 'Voice Media'}
                        </h4>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-400 font-mono">
                        <span className="text-indigo-400 font-bold uppercase">{item.hasVideo ? 'MP4' : 'MP3'}</span>
                        <span>•</span>
                        <span>{formatDuration(item.duration)}</span>
                        <span>•</span>
                        <span>{formatBytes(item.sizeBytes)}</span>
                        {parseFloat(item.silenceAmount) > 0 && !item.hasVideo && (
                          <>
                            <span>•</span>
                            <span className="text-emerald-400">&gt;{item.silenceAmount}s gap cut</span>
                          </>
                        )}
                        {item.timestamp && (
                          <>
                            <span>•</span>
                            <span className="text-slate-500">{formatDate(item.timestamp)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex items-center gap-2 ml-auto sm:ml-0">
                    <button
                      type="button"
                      onClick={() => {
                        onLoadIntoWorkspace(item);
                        onClose();
                      }}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-semibold border border-slate-700 transition-colors flex items-center gap-1.5"
                      title="Load in workspace"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>{t.loadInWorkspace}</span>
                    </button>

                    <a
                      href={item.downloadUrl || item.url}
                      download={item.cleanedFilename || item.filename}
                      className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-indigo-300 hover:text-white border border-slate-700 transition-colors"
                      title="Download clean file"
                    >
                      <Download className="w-4 h-4" />
                    </a>

                    <button
                      type="button"
                      onClick={() => onDeleteItem(item.id)}
                      className="p-2 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-950/30 transition-colors"
                      title="Delete from history"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        {historyItems.length > 0 && (
          <div className="p-4 border-t border-slate-800 bg-slate-950/40 flex items-center justify-between">
            <button
              type="button"
              onClick={onClearHistory}
              className="text-xs text-rose-400 hover:text-rose-300 hover:underline flex items-center gap-1 font-medium"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.clearHistory}</span>
            </button>
            <span className="text-[11px] text-slate-500">
              {lang === 'hi' ? 'केवल आपके ब्राउज़र में सुरक्षित' : 'Saved only in your local browser'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
