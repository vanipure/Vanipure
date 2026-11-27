import React, { useState, useEffect } from 'react';
import { 
  X, 
  ShieldCheck, 
  FileText, 
  Lock, 
  AlertCircle, 
  Copyright, 
  CheckCircle2, 
  Sparkles,
  Server,
  Trash2,
  Cpu
} from 'lucide-react';

export default function LegalModal({ isOpen, onClose, modalType = 'privacy', lang = 'en' }) {
  const [activeTab, setActiveTab] = useState(modalType);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(modalType === 'contact' ? 'privacy' : modalType);
    }
  }, [isOpen, modalType]);

  if (!isOpen) return null;

  const isHindi = lang === 'hi';

  const tabs = [
    { id: 'privacy', label: isHindi ? 'गोपनीयता नीति' : 'Privacy Policy', icon: Lock },
    { id: 'terms', label: isHindi ? 'नियम व शर्तें' : 'Terms of Service', icon: FileText },
    { id: 'disclaimer', label: isHindi ? 'अस्वीकरण' : 'Disclaimer', icon: AlertCircle },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-700/80 rounded-3xl p-5 sm:p-7 shadow-2xl space-y-4 max-h-[88vh] flex flex-col">
        
        {/* Modal Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-500/20 to-emerald-500/20 text-cyan-400 flex items-center justify-center border border-cyan-500/30">
              <ShieldCheck className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-slate-100 text-base sm:text-lg">
                  {isHindi ? 'कानूनी व गोपनीयता केंद्र' : 'Legal & Privacy Center'}
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  {isHindi ? 'सत्यापित 2026' : 'Verified 2026'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                {isHindi ? 'VaniPure (वाणीप्योर) — क्रिएटर्स के अधिकारों की 100% सुरक्षा' : 'VaniPure — 100% Protection of Creator Rights & Data'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-950 rounded-2xl border border-slate-800 shrink-0 overflow-x-auto">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 min-w-[110px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap ${
                  isActive
                    ? 'bg-slate-800 text-cyan-300 shadow-sm border border-slate-700 font-bold'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/60'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-cyan-400' : 'text-slate-400'}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Modal Scrollable Content Body */}
        <div className="overflow-y-auto space-y-4 text-xs sm:text-sm text-slate-300 pr-1.5 leading-relaxed custom-scrollbar">
          
          {/* ================= TAB 1: PRIVACY POLICY ================= */}
          {activeTab === 'privacy' && (
            <div className="space-y-4">
              {/* Highlight Banner */}
              <div className="p-4 rounded-2xl bg-cyan-950/40 border border-cyan-800/50 text-cyan-100 space-y-2">
                <div className="flex items-center gap-2 text-cyan-300 font-bold">
                  <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>{isHindi ? '100% आपकी आवाज़, केवल आपका मालिकाना हक़ (Zero AI Training)' : '100% Your Voice, Exclusive Ownership (Zero AI Training)'}</span>
                </div>
                <p className="text-xs text-cyan-200/90 leading-relaxed">
                  {isHindi
                    ? 'आप जो भी ऑडियो या वीडियो VaniPure पर अपलोड या रिकॉर्ड करते हैं, उसके संपूर्ण बौद्धिक संपदा अधिकार और कॉपीराइट केवल आपके पास रहते हैं। हम आपकी आवाज़ को किसी भी AI मॉडल को प्रशिक्षित करने के लिए उपयोग नहीं करते हैं।'
                    : 'You retain 100% complete intellectual property and exclusive copyright over all voice recordings, video files, and audio processed through VaniPure. We NEVER use your voice or media to train commercial AI voice models.'}
                </p>
              </div>

              {/* Section 1 */}
              <div className="space-y-1.5 bg-slate-950/40 p-3.5 rounded-2xl border border-slate-800/80">
                <h4 className="font-bold text-slate-100 flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{isHindi ? '1. हम कौन सा डेटा एकत्र करते हैं?' : '1. Information We Collect'}</span>
                </h4>
                <p className="text-slate-400 text-xs leading-relaxed">
                  {isHindi
                    ? '• मीडिया डेटा: केवल वही ऑडियो/वीडियो फ़ाइल जो आप साफ़ करने के लिए अपलोड या रिकॉर्ड करते हैं।\n• खाता जानकारी: यदि आप साइन-इन करते हैं, तो आपका नाम और ईमेल सुरक्षित रहता है।\n• स्थानीय प्राथमिकताएँ: भाषा (हिन्दी/English) और ऑडियो प्रीसेट आपके अपने ब्राउज़र के LocalStorage में सुरक्षित रहते हैं।'
                    : '• Media Files: Only the audio/video recordings you explicitly record or upload for noise reduction.\n• Account Data: If you create an optional creator profile, we securely store your display name and email.\n• Local Preferences: Language choice, active audio sliders, and cleaned history are saved directly in your browser sandbox.'}
                </p>
              </div>

              {/* Section 2 */}
              <div className="space-y-1.5 bg-slate-950/40 p-3.5 rounded-2xl border border-slate-800/80">
                <h4 className="font-bold text-slate-100 flex items-center gap-2">
                  <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                  <span>{isHindi ? '2. स्वतः फ़ाइल निष्कासन व सुरक्षित स्टोरेज' : '2. Ephemeral Storage & Automatic Cleanup'}</span>
                </h4>
                <p className="text-slate-400 text-xs leading-relaxed">
                  {isHindi
                    ? 'VaniPure न्यूनतम डेटा भंडारण सिद्धांत (Data Minimization) का पालन करता है। सर्वर पर प्रोसेस की गई अस्थायी ऑडियो/वीडियो फ़ाइलें स्वचालित रूप से समय-समय पर पूरी तरह मिटा दी जाती हैं। आपकी हिस्ट्री आपके अपने फोन/कंप्यूटर के ब्राउज़र में ही सुरक्षित रहती है।'
                    : 'VaniPure adheres strictly to Data Minimization principles. Server-side temporary audio/video caches are automatically wiped clean on a periodic schedule. Downloaded history remains sandboxed inside your local device storage.'}
                </p>
              </div>

              {/* Section 3 */}
              <div className="space-y-1.5 bg-slate-950/40 p-3.5 rounded-2xl border border-slate-800/80">
                <h4 className="font-bold text-slate-100 flex items-center gap-2">
                  <Server className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{isHindi ? '3. तीसरे पक्ष के साथ डेटा साझा न करना' : '3. No Third-Party Data Selling'}</span>
                </h4>
                <p className="text-slate-400 text-xs leading-relaxed">
                  {isHindi
                    ? 'हम आपकी किसी भी व्यक्तिगत जानकारी, ऑडियो रिकॉर्डिंग या वीडियो को किसी भी विज्ञापनदाता या तीसरे पक्ष को न कभी बेचते हैं और न ही किराए पर देते हैं। पूरा प्रोसेसिंग संचार SSL/TLS एन्क्रिप्शन के ज़रिए सुरक्षित रहता है।'
                    : 'We do not sell, rent, lease, or monetize your media files or personal details with advertisers or external brokers. All data in transit is encrypted using industry-standard SSL/TLS HTTPS protocols.'}
                </p>
              </div>

              {/* Section 4 */}
              <div className="space-y-1.5 bg-slate-950/40 p-3.5 rounded-2xl border border-slate-800/80">
                <h4 className="font-bold text-slate-100 flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-indigo-400" />
                  <span>{isHindi ? '4. उपयोगकर्ता अधिकार (GDPR / DPDP अनुपालन)' : '4. User Rights (GDPR & Data Protection)'}</span>
                </h4>
                <p className="text-slate-400 text-xs leading-relaxed">
                  {isHindi
                    ? 'आपको अपनी किसी भी रिकॉर्डिंग को तुरंत हटाने, डाउनलोड करने या अपने खाते की जानकारी मिटाने का पूर्ण अधिकार है। आप किसी भी समय ऐप के "इतिहास हटाएं" बटन से अपना स्थानीय डेटा 1 क्लिक में साफ़ कर सकते हैं।'
                    : 'You have full rights to access, export, or permanently erase your media and profile at any time. Clicking "Clear History" instantly removes all local metadata from your device.'}
                </p>
              </div>
            </div>
          )}

          {/* ================= TAB 2: TERMS OF SERVICE ================= */}
          {activeTab === 'terms' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-800/50 text-emerald-100 space-y-2">
                <div className="flex items-center gap-2 text-emerald-300 font-bold">
                  <Copyright className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>{isHindi ? 'सेवा की शर्तें व क्रिएटर्स के लिए नियम' : 'Terms of Service & Creator Guidelines'}</span>
                </div>
                <p className="text-xs text-emerald-200/90 leading-relaxed">
                  {isHindi
                    ? 'VaniPure का उपयोग करके आप इन नियमों और शर्तों से सहमत होते हैं। हमारा उद्देश्य प्रत्येक क्रिएटर, पॉडकास्टर और वॉयसओवर आर्टिस्ट को मुफ़्त व विश्वस्तरीय स्टूडियो क्वालिटी प्रदान करना है।'
                    : 'By accessing or using VaniPure, you agree to be bound by these Terms of Service. Our mission is to empower content creators, podcasters, and voice artists with high-fidelity sound restoration.'}
                </p>
              </div>

              <div className="space-y-1.5 bg-slate-950/40 p-3.5 rounded-2xl border border-slate-800/80">
                <h4 className="font-bold text-slate-100 flex items-center gap-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{isHindi ? '1. उचित उपयोग (Acceptable Use)' : '1. Acceptable Use'}</span>
                </h4>
                <p className="text-slate-400 text-xs leading-relaxed">
                  {isHindi
                    ? '• आप VaniPure का उपयोग वैध ऑडियो व वीडियो जैसे पॉडकास्ट, यूट्यूब वीडियो, रील्स, इंटरव्यू और वॉयस रिकॉर्डिंग को साफ़ करने के लिए कर सकते हैं।\n• किसी भी अनाधिकृत जासूसी, बिना सहमति की रिकॉर्डिंग, या कॉपीराइट उल्लंघनकारी सामग्री को प्रोसेस करने की मनाही है।'
                    : '• You may freely process your voice notes, podcasts, YouTube videos, Instagram Reels, Shorts, and musical takes.\n• You agree not to upload content that violates privacy laws, unauthorized surveillance audio, or media that infringes on third-party intellectual property.'}
                </p>
              </div>

              <div className="space-y-1.5 bg-slate-950/40 p-3.5 rounded-2xl border border-slate-800/80">
                <h4 className="font-bold text-slate-100 flex items-center gap-2">
                  <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{isHindi ? '2. बौद्धिक संपदा अधिकार (Intellectual Property)' : '2. Intellectual Property Rights'}</span>
                </h4>
                <p className="text-slate-400 text-xs leading-relaxed">
                  {isHindi
                    ? '• उपयोगकर्ता की सामग्री: आपके द्वारा अपलोड और साफ़ किए गए सभी मीडिया का स्वामित्व 100% आपका है।\n• VaniPure की संपदा: VaniPure का नाम, "VP" लोगो, वेबसाइट डिज़ाइन, ऑडियो इंजन व कोड VaniPure के कॉपीराइट के अधीन सुरक्षित हैं।'
                    : '• User Content: You maintain sole ownership and exclusive rights to all media you create, upload, or process.\n• VaniPure Property: The VaniPure name, iconic "VP" monogram logo, user interface, and processing workflows are proprietary intellectual property © 2026 VaniPure.'}
                </p>
              </div>

              <div className="space-y-1.5 bg-slate-950/40 p-3.5 rounded-2xl border border-slate-800/80">
                <h4 className="font-bold text-slate-100 flex items-center gap-2">
                  <Server className="w-3.5 h-3.5 text-indigo-400" />
                  <span>{isHindi ? '3. सेवा की उपलब्धता (Service Uptime)' : '3. Service Availability'}</span>
                </h4>
                <p className="text-slate-400 text-xs leading-relaxed">
                  {isHindi
                    ? 'हम बिना किसी रुकावट के सेवा को 24x7 चालू रखने का प्रयास करते हैं। समय-समय पर नई सुविधाओं को जोड़ने या सुरक्षा अपडेट के लिए रखरखाव कार्य किया जा सकता है।'
                    : 'We strive for 24/7 seamless availability. Temporary maintenance windows may occasionally occur to deploy audio algorithm upgrades or security patches.'}
                </p>
              </div>
            </div>
          )}

          {/* ================= TAB 3: DISCLAIMER ================= */}
          {activeTab === 'disclaimer' && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-amber-950/40 border border-amber-800/50 text-amber-100 space-y-2">
                <div className="flex items-center gap-2 text-amber-300 font-bold">
                  <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>{isHindi ? 'तकनीकी व कानूनी अस्वीकरण (Disclaimer)' : 'Technical & Legal Disclaimer'}</span>
                </div>
                <p className="text-xs text-amber-200/90 leading-relaxed">
                  {isHindi
                    ? 'VaniPure एक उन्नत ऑडियो रेस्टोरेशन और आवाज़ संवर्धन उपकरण है। सर्वोत्तम परिणामों के लिए कृपया निम्नलिखित तकनीकी बिंदुओं को ध्यान में रखें:'
                    : 'VaniPure is an advanced acoustic noise reduction and voice mastering tool. For optimal results, please review the following technical parameters:'}
                </p>
              </div>

              <div className="space-y-1.5 bg-slate-950/40 p-3.5 rounded-2xl border border-slate-800/80">
                <h4 className="font-bold text-slate-100 flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>{isHindi ? '1. ऑडियो गुणवत्ता की सीमाएं' : '1. Acoustic Quality Bounds'}</span>
                </h4>
                <p className="text-slate-400 text-xs leading-relaxed">
                  {isHindi
                    ? 'VaniPure पंखे का शोर, एसी की हम, साँस की आवाज़ और खामोशी को अत्यंत प्रभावी ढंग से साफ़ करता है। हालांकि, यदि मूल रिकॉर्डिंग में आवाज़ अत्यधिक फटी हुई (heavily clipped/distorted) है, तो उसकी गुणवत्ता मूल इनपुट पर निर्भर करेगी।'
                    : 'VaniPure effectively suppresses fan hum, room reverberation, air conditioner noise, and breath pops. However, audio that was recorded with extreme microphone clipping or severe digital distortion cannot be 100% reconstructed.'}
                </p>
              </div>

              <div className="space-y-1.5 bg-slate-950/40 p-3.5 rounded-2xl border border-slate-800/80">
                <h4 className="font-bold text-slate-100 flex items-center gap-2">
                  <FileText className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{isHindi ? '2. गैर-फोरेंसिक उपयोग (Creative Use Only)' : '2. Creative & Social Media Use'}</span>
                </h4>
                <p className="text-slate-400 text-xs leading-relaxed">
                  {isHindi
                    ? 'यह प्लेटफ़ॉर्म विशेष रूप से सोशल मीडिया क्रिएटर्स, यूट्यूबर्स, पॉडकास्टर्स और संगीतकारों के लिए डिज़ाइन किया गया है। इसका उपयोग कानूनी अदालती फोरेंसिक साक्ष्य के रूप में करने की गारंटी नहीं दी जाती है।'
                    : 'VaniPure is crafted specifically for creators, podcasters, YouTubers, voice artists, and musicians. It is not certified for legal courtroom forensic evidence generation.'}
                </p>
              </div>

              <div className="space-y-1.5 bg-slate-950/40 p-3.5 rounded-2xl border border-slate-800/80">
                <h4 className="font-bold text-slate-100 flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{isHindi ? '3. DMCA व कॉपीराइट अनुपालन' : '3. DMCA & Copyright Compliance'}</span>
                </h4>
                <p className="text-slate-400 text-xs leading-relaxed">
                  {isHindi
                    ? 'VaniPure बौद्धिक संपदा अधिकारों का पूरा सम्मान करता है और सभी लागू डिजिटल कॉपीराइट व टेकडाउन मानकों का पालन करता है।'
                    : 'VaniPure respects intellectual property rights and adheres to digital copyright compliance and takedown standards.'}
                </p>
              </div>
            </div>
          )}

        </div>

        {/* Footer with Close Button */}
        <div className="pt-3 border-t border-slate-800 shrink-0 flex items-center justify-between">
          <p className="text-[11px] text-slate-400 hidden sm:block">
            {isHindi ? '© 2026 VaniPure (वाणीप्योर)। सर्वाधिकार सुरक्षित।' : '© 2026 VaniPure. All rights reserved.'}
          </p>
          <button
            type="button"
            onClick={onClose}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            {isHindi ? 'बंद करें' : 'Close'}
          </button>
        </div>

      </div>
    </div>
  );
}
