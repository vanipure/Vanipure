import React, { useState, useRef } from 'react';
import { UploadCloud, Music, FileAudio, AlertCircle, Sparkles, CheckCircle2, Mic, FolderOpen, Loader2, Film, Files } from 'lucide-react';
import AudioRecorder from './AudioRecorder';
import { uploadMediaFile } from '../utils/uploadHelper';

const ALLOWED_EXTENSIONS = [
  '.mp3', '.wav', '.m4a', '.aac', '.ogg', '.oga', '.ogv', '.flac', '.webm', '.weba',
  '.mp4', '.m4v', '.m4b', '.m4r', '.mpeg', '.mpg', '.mp2', '.opus', '.3gp', '.3gpp',
  '.3g2', '.amr', '.wma', '.wmv', '.caf', '.alac', '.aiff', '.aif', '.mov', '.mkv',
  '.mka', '.avi', '.flv', '.ts', '.mts', '.ac3', '.spx'
];
const BLOCKED_EXTENSIONS = new Set([
  '.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.bmp', '.heic',
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.csv',
  '.zip', '.rar', '.7z', '.tar', '.gz', '.apk', '.exe', '.dmg', '.html', '.json'
]);
const MAX_SIZE_BYTES = 4 * 1024 * 1024 * 1024; // 4 GB capacity

export default function UploadSection({
  onUploadSuccess,
  isUploading,
  setIsUploading,
  onError,
  t,
  lang,
  externalActiveTab,
  onTabChange,
  uploadInputRef,
  onOpenBatchModal
}) {
  const [internalTab, setInternalTab] = useState('record'); // 'record' or 'upload'
  const activeTab = externalActiveTab !== undefined ? externalActiveTab : internalTab;
  const setActiveTab = (tab) => {
    setInternalTab(tab);
    if (onTabChange) onTabChange(tab);
  };

  const [isDragging, setIsDragging] = useState(false);
  const [isLoadingSample, setIsLoadingSample] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatusText, setUploadStatusText] = useState('');
  const localFileInputRef = useRef(null);
  const fileInputRef = uploadInputRef || localFileInputRef;

  const validateFile = (file) => {
    const hasDot = typeof file.name === 'string' && file.name.includes('.');
    const ext = hasDot ? ('.' + file.name.split('.').pop().toLowerCase()) : '';
    const isMediaType = file.type && (
      file.type.startsWith('audio/') ||
      file.type.startsWith('video/') ||
      file.type === 'application/octet-stream' ||
      file.type === 'application/ogg'
    );

    if (ext && BLOCKED_EXTENSIONS.has(ext) && !isMediaType) {
      throw new Error(
        lang === 'hi'
          ? `अमान्य फ़ाइल (${ext})। कृपया ऑडियो या वीडियो फ़ाइल (MP3, WAV, M4A, MP4, MOV आदि) चुनें।`
          : `Unsupported file (${ext}). Please upload an audio or video file (MP3, WAV, M4A, MP4, MOV, etc.).`
      );
    }

    // Only reject unknown non-empty extensions when browser also reports a non-media MIME type
    if (ext && !ALLOWED_EXTENSIONS.includes(ext) && !isMediaType && file.type && file.type.trim() !== '') {
      throw new Error(
        lang === 'hi'
          ? `असमर्थित फ़ॉर्मेट (${ext})। कृपया ऑडियो या वीडियो फ़ाइल अपलोड करें।`
          : `Unsupported format: "${ext}". Please upload MP3, WAV, M4A, AAC, OGG, OPUS, WEBM, MP4, or MOV.`
      );
    }

    if (file.size === 0) {
      throw new Error(lang === 'hi' ? 'चुनी गई फ़ाइल खाली (0 bytes) है।' : 'Selected file is empty (0 bytes).');
    }
    if (file.size > MAX_SIZE_BYTES) {
      throw new Error(lang === 'hi' ? 'फ़ाइल 4 GB की अधिकतम सीमा से अधिक है।' : 'File exceeds the 4 GB maximum size limit.');
    }
    return true;
  };

  const uploadFile = async (file) => {
    try {
      if (onError) onError(null);
      validateFile(file);
      setIsUploading(true);
      setUploadProgress(0);
      setUploadStatusText(lang === 'hi' ? 'फ़ाइल अपलोड हो रही है...' : 'Uploading media...');

      const audio = await uploadMediaFile(file, {
        lang,
        onProgress: (pct) => setUploadProgress(pct),
        onStatusText: (txt) => setUploadStatusText(txt),
      });

      onUploadSuccess(audio);
    } catch (err) {
      console.error('Upload error:', err);
      onError(err?.message || (lang === 'hi' ? 'फ़ाइल अपलोड नहीं हो पाई।' : 'Failed to upload media.'));
    } finally {
      setIsUploading(false);
      setUploadProgress(0);
      setUploadStatusText('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      uploadFile(files[0]);
    }
  };

  const handleFileSelect = (e) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      uploadFile(files[0]);
    }
  };

  const handleLoadSample = async () => {
    try {
      if (onError) onError(null);
      setIsLoadingSample(true);
      const res = await fetch('/api/sample', { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not load demo sample.');
      }
      onUploadSuccess(data.audio);
    } catch (err) {
      onError(err.message);
    } finally {
      setIsLoadingSample(false);
    }
  };

  return (
    <div className="w-full space-y-4">
      {/* Tab Switcher: Direct Phone/Laptop Mic vs File Upload + Batch Clean */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5">
        <div className="inline-flex p-1.5 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-xl max-w-md w-full">
          <button
            type="button"
            onClick={() => setActiveTab('record')}
            className={`flex-1 py-2.5 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
              activeTab === 'record'
                ? 'bg-gradient-to-r from-indigo-600 via-indigo-500 to-rose-600 text-white shadow-md shadow-indigo-500/25'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            <Mic className="w-4 h-4 fill-current" />
            <span>{t.tabRecord}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('upload')}
            className={`flex-1 py-2.5 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-all ${
              activeTab === 'upload'
                ? 'bg-gradient-to-r from-indigo-600 via-indigo-500 to-rose-600 text-white shadow-md shadow-indigo-500/25'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            <FolderOpen className="w-4 h-4" />
            <span>{t.tabUpload}</span>
          </button>
        </div>

        {onOpenBatchModal && (
          <button
            type="button"
            onClick={onOpenBatchModal}
            className="w-full sm:w-auto py-2.5 px-4 rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-indigo-500/40 hover:border-indigo-400 text-indigo-300 hover:text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
          >
            <Files className="w-4 h-4 text-indigo-400" />
            <span>{t.batchUploadBtn || (lang === 'hi' ? 'बैच क्लीन (कई फ़ाइलें)' : 'Batch Clean')}</span>
          </button>
        )}
      </div>

      {/* TAB 1: DIRECT MIC RECORDER */}
      {activeTab === 'record' && (
        <div className="p-4 sm:p-6 rounded-2xl bg-slate-900/60 border border-slate-800/80 shadow-xl">
          <AudioRecorder
            onRecordingComplete={onUploadSuccess}
            onError={onError}
            isProcessingUpload={isUploading}
            setIsProcessingUpload={setIsUploading}
            t={t}
            lang={lang}
          />
        </div>
      )}

      {/* TAB 2: FILE UPLOAD SECTION (Audio + Video Supported) */}
      {activeTab === 'upload' && (
        <div className="space-y-4">
          {/* Hidden File Input */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileSelect}
            accept=".mp3,.wav,.m4a,.aac,.ogg,.oga,.flac,.webm,.weba,.mp4,.m4v,.mpeg,.mpg,.opus,.3gp,.3gpp,.amr,.wma,.mov,.mkv,.avi,.ts,audio/*,video/*"
            className="hidden"
            disabled={isUploading || isLoadingSample}
          />

          {/* Main Drag-and-Drop Area */}
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => !isUploading && !isLoadingSample && fileInputRef.current?.click()}
            className={`relative group cursor-pointer rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center transition-all duration-300 ${
              isDragging
                ? 'border-indigo-400 bg-indigo-950/20 scale-[1.01] shadow-2xl shadow-indigo-500/20'
                : 'border-slate-700/80 bg-slate-900/40 hover:border-indigo-500/50 hover:bg-slate-900/70 shadow-lg'
            } ${isUploading || isLoadingSample ? 'pointer-events-none opacity-60' : ''}`}
          >
            <div className="flex flex-col items-center justify-center">
              {/* Animated upload icon */}
              <div className={`w-16 h-16 sm:w-20 sm:h-20 rounded-2xl flex items-center justify-center mb-5 transition-transform group-hover:scale-110 ${
                isDragging 
                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-400/40' 
                  : 'bg-slate-800/80 text-indigo-400 border border-slate-700/80'
              }`}>
                <UploadCloud className="w-8 h-8 sm:w-10 sm:h-10" />
              </div>

              <h3 className="text-lg sm:text-xl font-bold text-slate-100 mb-2">
                {t.uploadDragDrop}
              </h3>
              <p className="text-sm text-slate-400 max-w-sm mb-4">
                {t.uploadOrClick}
              </p>

              {/* Video & Audio badge pills */}
              <div className="flex flex-wrap items-center justify-center gap-2 mb-5">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-300 border border-indigo-500/30">
                  <Music className="w-3.5 h-3.5" />
                  <span>MP3, WAV, M4A, AAC</span>
                </span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-500/10 text-rose-300 border border-rose-500/30">
                  <Film className="w-3.5 h-3.5" />
                  <span>MP4, MOV, MKV (1080p/4K Video)</span>
                </span>
              </div>

              <button
                type="button"
                className="px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs sm:text-sm font-semibold border border-slate-700 transition-colors shadow-md"
              >
                {t.uploadBtn}
              </button>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[11px] text-slate-400 font-mono">
                <span>{t.uploadFormats}</span>
              </div>
            </div>

            {/* Upload Spinner & Progress Overlay */}
            {isUploading && (
              <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center p-6 text-center space-y-3.5 z-20">
                <div className="relative flex items-center justify-center">
                  <Loader2 className="w-10 h-10 text-indigo-400 animate-spin" />
                  {uploadProgress > 0 && uploadProgress < 100 && (
                    <span className="absolute text-[10px] font-mono font-bold text-white">
                      {uploadProgress}%
                    </span>
                  )}
                </div>
                <div className="w-full max-w-xs space-y-2">
                  <div className="flex justify-between text-xs font-semibold text-slate-200">
                    <span>{uploadStatusText || t.uploading}</span>
                    <span className="font-mono text-indigo-300">{uploadProgress}%</span>
                  </div>
                  <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
                    <div
                      className="h-full bg-gradient-to-r from-indigo-500 via-rose-500 to-emerald-400 rounded-full transition-all duration-150"
                      style={{ width: `${Math.max(5, uploadProgress)}%` }}
                    ></div>
                  </div>
                </div>
                <p className="text-[11px] text-slate-400 max-w-xs">
                  {lang === 'hi' 
                    ? 'कृपया इंतज़ार करें, ध्वनि व वीडियो की जांच हो रही है...'
                    : 'Please wait, analyzing audio stream and video tracks...'}
                </p>
              </div>
            )}
          </div>

          {/* Quick Demo Voice Sample option */}
          <div className="flex items-center justify-center text-xs text-slate-400">
            <span>{t.orTrySample}</span>
            <button
              type="button"
              disabled={isUploading || isLoadingSample}
              onClick={handleLoadSample}
              className="ml-1.5 font-bold text-indigo-400 hover:text-indigo-300 underline underline-offset-2 disabled:opacity-50"
            >
              {isLoadingSample ? t.loadingSample : t.demoVoiceSample}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
