import React, { useState, useRef } from 'react';
import { 
  X, 
  Files, 
  UploadCloud, 
  CheckCircle2, 
  AlertCircle, 
  Loader2, 
  Download, 
  FileAudio, 
  Film, 
  Trash2, 
  Sparkles, 
  ArrowRight,
  RefreshCw
} from 'lucide-react';
import { uploadMediaFile, parseServerResponseText } from '../utils/uploadHelper';

export default function BatchProcessingModal({ isOpen, onClose, t, lang, onBatchComplete, activeSettings = null }) {
  const isHindi = lang === 'hi';
  const fileInputRef = useRef(null);

  const [selectedFiles, setSelectedFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processedResults, setProcessedResults] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen) return null;

  const effectiveOptions = {
    noiseReduction: activeSettings?.noiseReduction ?? true,
    noiseStrength: activeSettings?.noiseStrength || 'strong',
    deRobot: activeSettings?.deRobot ?? true,
    deReverb: activeSettings?.deReverb ?? true,
    deEsser: activeSettings?.deEsser ?? true,
    breathReduction: false,
    voiceEnhancement: activeSettings?.voiceEnhancement ?? true,
    loudnessNormalization: activeSettings?.loudnessNormalization ?? true,
    voiceLeveler: activeSettings?.voiceLeveler ?? true,
    voiceTone: activeSettings?.voiceTone || 'cleanvoice',
    silenceRemoval: !!(activeSettings?.silenceRemoval && activeSettings?.silenceAmount && activeSettings?.silenceAmount !== '0'),
    silenceAmount: activeSettings?.silenceAmount || '0',
    speed: parseFloat(activeSettings?.speed) || 1.0,
  };

  const addFilesToQueue = (filesList) => {
    const files = Array.from(filesList || []);
    if (files.length === 0) return;

    const existingCount = selectedFiles.length;
    if (existingCount + files.length > 10) {
      setErrorMsg(isHindi ? 'आप एक बार में अधिकतम 10 फ़ाइलें चुन सकते हैं।' : 'Maximum 10 files allowed at once.');
      return;
    }

    setErrorMsg('');
    const newItems = files.map((file, idx) => ({
      rawFile: file,
      id: `batch_local_${Date.now()}_${existingCount + idx}_${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      size: file.size,
      isVideo: file.type.startsWith('video/') || /\.(mp4|mov|mkv|avi|webm)$/i.test(file.name),
      status: 'queued', // 'queued' | 'cleaning' | 'done' | 'error'
      cleanResult: null,
      error: null
    }));

    setSelectedFiles((prev) => [...prev, ...newItems]);
  };

  const handleFilesChosen = (e) => {
    addFilesToQueue(e.target.files);
    e.target.value = '';
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    if (!isProcessing) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (isProcessing) return;
    if (e.dataTransfer?.files?.length) {
      addFilesToQueue(e.dataTransfer.files);
    }
  };

  const removeFile = (id) => {
    if (isProcessing) return;
    setSelectedFiles(prev => prev.filter(f => f.id !== id));
  };

  const startBatchProcess = async () => {
    const pendingItems = selectedFiles.filter(f => f.status === 'queued' || f.status === 'error');
    if (pendingItems.length === 0 || isProcessing) return;

    setIsProcessing(true);
    setErrorMsg('');

    const completed = [];
    const snapshot = [...selectedFiles];

    for (let i = 0; i < snapshot.length; i++) {
      const currentItem = snapshot[i];
      // Skip files that are already cleaned!
      if (currentItem.status === 'done') continue;

      setCurrentIndex(i);

      // Update state to cleaning
      setSelectedFiles(prev => prev.map((item) =>
        item.id === currentItem.id ? { ...item, status: 'cleaning', error: null } : item
      ));

      try {
        // Step 1: Upload individual file (auto-chunks files > 8 MB with retry)
        const uploadedAudio = await uploadMediaFile(currentItem.rawFile, { lang });

        // Step 2: Process clean audio/video with active studio settings (including Gap Cutter & Speed)
        const procRes = await fetch('/api/process', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioId: uploadedAudio.id,
            options: effectiveOptions
          })
        });

        const procText = await procRes.text();
        const { parsed: procJson, error: parseErr } = parseServerResponseText(procText, procRes.status, lang);
        if (!procRes.ok || !procJson || !procJson.success) {
          throw new Error((procJson && procJson.error) || parseErr || (isHindi ? 'क्लीनिंग विफल रही' : 'Cleaning failed'));
        }

        const mediaResult = procJson.video || procJson.audio;
        const cleanItem = {
          ...currentItem,
          status: 'done',
          error: null,
          originalAudio: uploadedAudio,
          cleanedAudio: mediaResult,
          downloadUrl: mediaResult?.downloadUrl,
          hasVideo: !!procJson.hasVideo,
        };

        completed.push(cleanItem);

        setSelectedFiles(prev => prev.map((item) =>
          item.id === currentItem.id ? cleanItem : item
        ));
      } catch (err) {
        console.error('Batch item error:', err);
        setSelectedFiles(prev => prev.map((item) =>
          item.id === currentItem.id ? { ...item, status: 'error', error: err.message } : item
        ));
      }
    }

    setIsProcessing(false);
    setCurrentIndex(-1);
    setProcessedResults(prev => [...completed, ...prev]);
    if (completed.length > 0 && typeof onBatchComplete === 'function') {
      onBatchComplete(completed);
    }
  };

  const handleDownloadAll = () => {
    const doneItems = selectedFiles.filter(f => f.status === 'done' && f.downloadUrl);
    doneItems.forEach((item, index) => {
      setTimeout(() => {
        const a = document.createElement('a');
        a.href = item.downloadUrl;
        a.download = item.cleanedAudio?.filename || `cleaned_${item.name}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
      }, index * 450);
    });
  };

  const formatSize = (bytes) => {
    if (!bytes) return '0 B';
    const mb = bytes / (1024 * 1024);
    return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
  };

  const doneCount = selectedFiles.filter(f => f.status === 'done').length;
  const pendingCount = selectedFiles.filter(f => f.status === 'queued' || f.status === 'error').length;
  const errorCount = selectedFiles.filter(f => f.status === 'error').length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl max-h-[92vh] flex flex-col glass-panel rounded-2xl sm:rounded-3xl border border-slate-700 shadow-2xl bg-slate-900/95 overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between p-5 sm:p-6 border-b border-slate-800 bg-slate-900/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-tr from-indigo-600 to-rose-600 text-white shadow-md shadow-indigo-500/25">
              <Files className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white">
                {t.batchProcessingTitle || (isHindi ? 'मल्टी-फ़ाइल बैच क्लीन (Batch Clean)' : 'Multi-File Batch Clean')}
              </h3>
              <p className="text-xs text-slate-400">
                {t.batchProcessingSubtitle || (isHindi ? 'एक साथ 10 ऑडियो या वीडियो फ़ाइलें चुनें और 1 क्लिक में सभी को साफ़ करें' : 'Clean up to 10 voice & video files in one click')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">

          {/* Active Batch Studio Settings Summary */}
          <div className="flex flex-wrap items-center gap-2 text-[11px] px-3 py-2 rounded-xl bg-slate-950/70 border border-slate-800 text-slate-300">
            <span className="font-bold text-indigo-300">{isHindi ? 'सक्रिय सेटिंग्स:' : 'Active Settings:'}</span>
            <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold">
              {isHindi ? '1-क्लिक नॉइज़ क्लीन' : '1-Click Studio Clean'}
            </span>
            {effectiveOptions.silenceRemoval && (
              <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 font-semibold">
                {isHindi ? `गैप कटर: >${effectiveOptions.silenceAmount}s` : `Gap Cut: >${effectiveOptions.silenceAmount}s`}
              </span>
            )}
            {Math.abs(effectiveOptions.speed - 1.0) > 0.02 && (
              <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-300 border border-rose-500/30 font-semibold">
                {isHindi ? `स्पीड: ${effectiveOptions.speed.toFixed(2)}x` : `Speed: ${effectiveOptions.speed.toFixed(2)}x`}
              </span>
            )}
          </div>
          
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Upload Drop Zone / Selector */}
          {selectedFiles.length === 0 ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all space-y-3 ${
                isDragging
                  ? 'border-indigo-400 bg-indigo-950/30'
                  : 'border-slate-700 hover:border-indigo-500/60 bg-slate-950/50 hover:bg-slate-950/80'
              }`}
            >
              <input
                type="file"
                ref={fileInputRef}
                multiple
                accept="audio/*,video/*,.mp3,.wav,.m4a,.aac,.mp4,.mov,.webm"
                onChange={handleFilesChosen}
                className="hidden"
              />
              <div className="w-12 h-12 mx-auto rounded-2xl bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
                <UploadCloud className="w-6 h-6" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-200">
                  {t.batchSelectFiles || (isHindi ? '10 फ़ाइलें तक चुनें या यहाँ ड्रॉप करें (ऑडियो व वीडियो)' : 'Select or drop up to 10 Audio / Video Files')}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  {isHindi ? 'कंप्यूटर या फ़ोन से कई फ़ाइलें एक साथ सेलेक्ट करें (MP3, WAV, M4A, MP4, MOV)' : 'Select multiple voice clips or video files at once'}
                </p>
              </div>
              <button
                type="button"
                className="px-4 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-500 text-white transition-all shadow-md cursor-pointer"
              >
                {isHindi ? 'फ़ाइलें ब्राउज़ करें' : 'Browse Files'}
              </button>
            </div>
          ) : (
            <div
              className="space-y-4"
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="font-semibold">
                  {isHindi ? `कुल फ़ाइलें: ${selectedFiles.length}` : `Selected Files: ${selectedFiles.length}`}
                  {doneCount > 0 && ` • ${doneCount} ${isHindi ? 'साफ़ हुईं' : 'Cleaned'}`}
                  {isProcessing && currentIndex >= 0 && ` (${currentIndex + 1}/${selectedFiles.length})`}
                </span>
                {!isProcessing && selectedFiles.length < 10 && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-indigo-400 hover:text-indigo-300 font-medium cursor-pointer"
                  >
                    {isHindi ? '+ और फ़ाइलें जोड़ें' : '+ Add More Files'}
                  </button>
                )}
                <input
                  type="file"
                  ref={fileInputRef}
                  multiple
                  accept="audio/*,video/*,.mp3,.wav,.m4a,.aac,.mp4,.mov,.webm"
                  onChange={handleFilesChosen}
                  className="hidden"
                />
              </div>

              {/* Files Queue List */}
              <div className={`divide-y divide-slate-800/80 border rounded-xl bg-slate-950/60 max-h-72 overflow-y-auto ${
                isDragging ? 'border-indigo-400' : 'border-slate-800'
              }`}>
                {selectedFiles.map((file) => {
                  const downloadName = file.cleanedAudio?.filename || `cleaned_${file.name}`;
                  return (
                    <div key={file.id} className="p-3 sm:p-3.5 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`p-2 rounded-lg shrink-0 ${
                          file.isVideo ? 'bg-rose-500/10 text-rose-400' : 'bg-indigo-500/10 text-indigo-400'
                        }`}>
                          {file.isVideo ? <Film className="w-4 h-4" /> : <FileAudio className="w-4 h-4" />}
                        </div>
                        <div className="min-w-0">
                          <p className="font-medium text-slate-200 truncate">{file.name}</p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            {formatSize(file.size)}
                            {file.cleanedAudio?.duration ? ` • ${file.cleanedAudio.duration.toFixed(1)}s` : ''}
                          </p>
                          {file.status === 'error' && file.error && (
                            <p className="text-[11px] text-rose-400 mt-0.5 truncate" title={file.error}>
                              {file.error}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Status / Actions */}
                      <div className="flex items-center gap-2 shrink-0">
                        {file.status === 'queued' && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-800 text-slate-400">
                            {isHindi ? 'कतार में' : 'Queued'}
                          </span>
                        )}
                        {file.status === 'cleaning' && (
                          <div className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                            <Loader2 className="w-3 h-3 animate-spin" />
                            <span>{isHindi ? 'साफ़ हो रही है...' : 'Cleaning...'}</span>
                          </div>
                        )}
                        {file.status === 'done' && (
                          <div className="flex items-center gap-1.5">
                            <span className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>{isHindi ? 'साफ़' : 'Clean'}</span>
                            </span>
                            <a
                              href={file.downloadUrl}
                              download={downloadName}
                              className="p-1.5 rounded-lg bg-slate-800 hover:bg-indigo-600 text-slate-300 hover:text-white transition-colors"
                              title={isHindi ? 'साफ़ फ़ाइल डाउनलोड करें' : 'Download clean file'}
                            >
                              <Download className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        )}
                        {file.status === 'error' && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                            {isHindi ? 'त्रुटि' : 'Error'}
                          </span>
                        )}

                        {!isProcessing && file.status !== 'cleaning' && (
                          <button
                            type="button"
                            onClick={() => removeFile(file.id)}
                            className="p-1 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                            title={isHindi ? 'हटाएँ' : 'Remove'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-slate-800 bg-slate-900/90 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={isProcessing || selectedFiles.length === 0}
            onClick={() => {
              setSelectedFiles([]);
              setProcessedResults([]);
              setErrorMsg('');
            }}
            className="text-xs text-slate-400 hover:text-slate-200 transition-colors px-3 py-2 rounded-lg hover:bg-slate-800 cursor-pointer disabled:opacity-40"
          >
            {isHindi ? 'सूची खाली करें' : 'Clear All'}
          </button>

          <div className="flex items-center gap-2.5">
            {doneCount > 0 && (
              <button
                type="button"
                onClick={handleDownloadAll}
                className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white transition-all shadow-md flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isHindi ? `सभी ${doneCount} फ़ाइलें डाउनलोड करें` : `Download All (${doneCount})`}</span>
              </button>
            )}

            {pendingCount > 0 && (
              <button
                type="button"
                disabled={isProcessing}
                onClick={startBatchProcess}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-indigo-600 via-indigo-500 to-rose-600 hover:opacity-95 text-white transition-all shadow-lg shadow-indigo-600/30 flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>
                      {isHindi
                        ? `साफ़ हो रही है (${Math.max(1, currentIndex + 1)}/${selectedFiles.length})...`
                        : `Cleaning (${Math.max(1, currentIndex + 1)}/${selectedFiles.length})...`}
                    </span>
                  </>
                ) : errorCount > 0 && selectedFiles.every(f => f.status !== 'queued') ? (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>{isHindi ? `विफल ${errorCount} फ़ाइलें पुनः प्रयास करें` : `Retry Failed (${errorCount})`}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>
                      {doneCount > 0
                        ? (isHindi ? `बाकी ${pendingCount} फ़ाइलें साफ़ करें` : `Clean Remaining (${pendingCount})`)
                        : (t.batchCleanAllBtn || (isHindi ? 'सभी फ़ाइलें एक साथ साफ़ करें' : 'Clean All Files in Batch'))}
                    </span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
