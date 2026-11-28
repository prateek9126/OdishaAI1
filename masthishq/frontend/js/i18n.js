/**
 * Masthishq Multilingual Localization System
 * Languages supported: English (en), Hindi (hi), Odia (or)
 */

const I18N_DICTIONARIES = {
  en: {
    // Navigation
    "nav.dashboard": "Dashboard",
    "nav.assistant": "AI Memory Assistant",
    "nav.memories": "Personal Memories",
    "nav.people": "Recognized People",
    "nav.objects": "Tracked Objects",
    "nav.timeline": "Memory Timeline",
    "nav.caregiver": "Caregiver Portal",
    "nav.settings": "Settings & Accessibility",
    "nav.demo": "Hackathon Demo",
    "nav.onboarding": "Getting Started",

    // Dashboard Quick Actions
    "dash.greeting": "Good morning",
    "dash.subtitle": "Welcome to your personal memory space",
    "dash.ask_title": "Ask Masthishq",
    "dash.ask_placeholder": "Ask about people, objects, locations, or today's routine...",
    "dash.ask_button": "Ask",
    "dash.try_asking": "Try asking:",
    "dash.action_person": "Recognize a Person",
    "dash.action_person_sub": "Identify familiar family or friends",
    "dash.action_object": "Find an Object",
    "dash.action_object_sub": "Locate glasses, keys, or belongings",
    "dash.action_memory": "Recall a Memory",
    "dash.action_memory_sub": "Relive personal life experiences",
    "dash.action_reminders": "Today's Reminders",
    "dash.action_reminders_sub": "View medication and daily care",
    "dash.action_listen": "Listen to Memory",
    "dash.action_listen_sub": "Spoken audio narration",
    "dash.action_events": "Recent Verified Events",
    "dash.action_events_sub": "Caregiver-confirmed life events",

    // Assistant & Levels
    "assist.level1": "Level 1: Subtle Orientation",
    "assist.level2": "Level 2: Relational Anchor",
    "assist.level3": "Level 3: Explicit Identification",
    "assist.listening": "Listening for your question...",
    "assist.speak": "Speak Question",
    "assist.send": "Send Query",
    "assist.verified_source": "Caregiver Verified Source",

    // Common Buttons & Badges
    "btn.save": "Save Preferences",
    "btn.cancel": "Cancel",
    "btn.close": "Close",
    "btn.verify": "Verify Memory",
    "btn.listen": "Listen",
    "btn.stop": "Stop",
    "badge.verified": "Caregiver Verified",
    "badge.evidence": "Evidence Supported",
    "badge.unverified": "Unverified",
    "badge.review": "Needs Review",

    // Offline & Network
    "offline.banner": "You are currently working offline. Locally stored records remain accessible. Cloud AI assistance and remote recognition require an active internet connection.",
    "offline.retry": "Retry Connection"
  },

  hi: {
    // Navigation
    "nav.dashboard": "डैशबोर्ड",
    "nav.assistant": "एआई मेमोरी सहायक",
    "nav.memories": "व्यक्तिगत यादें",
    "nav.people": "पहचाने गए लोग",
    "nav.objects": "वस्तुएं और सामान",
    "nav.timeline": "स्मृति समय-रेखा",
    "nav.caregiver": "देखभालकर्ता पोर्टल",
    "nav.settings": "सेटिंग्स और सुगमता",
    "nav.demo": "डेमो मोड (प्रस्तुति)",
    "nav.onboarding": "शुरुआती मार्गदर्शिका",

    // Dashboard Quick Actions
    "dash.greeting": "नमस्ते",
    "dash.subtitle": "आपके व्यक्तिगत स्मृति कक्ष में आपका स्वागत है",
    "dash.ask_title": "मस्तिष्क से पूछें",
    "dash.ask_placeholder": "अपने परिचितों, वस्तुओं, स्थानों या आज की दिनचर्या के बारे में पूछें...",
    "dash.ask_button": "पूछें",
    "dash.try_asking": "यह पूछकर देखें:",
    "dash.action_person": "व्यक्ति को पहचानें",
    "dash.action_person_sub": "परिवार के सदस्यों या परिचितों को पहचानें",
    "dash.action_object": "वस्तु खोजें",
    "dash.action_object_sub": "चश्मा, चाबियां या आवश्यक सामान ढूंढें",
    "dash.action_memory": "पुरानी यादें याद करें",
    "dash.action_memory_sub": "सुखद पारिवारिक स्मृतियों को दोबारा महसूस करें",
    "dash.action_reminders": "आज के कार्य व दवाएं",
    "dash.action_reminders_sub": "समय पर दवा और दैनिक कार्य देखें",
    "dash.action_listen": "स्मृति सुनें",
    "dash.action_listen_sub": "आवाज में यादें सुनें",
    "dash.action_events": "हाल की सत्यापित घटनाएं",
    "dash.action_events_sub": "देखभालकर्ता द्वारा पुष्टि की गई घटनाएं",

    // Assistant & Levels
    "assist.level1": "स्तर 1: हल्का संकेत",
    "assist.level2": "स्तर 2: रिश्ते और संदर्भ का संकेत",
    "assist.level3": "स्तर 3: स्पष्ट और पूरी पहचान",
    "assist.listening": "आपकी बात सुनी जा रही है...",
    "assist.speak": "बोलकर पूछें",
    "assist.send": "संदेश भेजें",
    "assist.verified_source": "देखभालकर्ता द्वारा सत्यापित स्रोत",

    // Common Buttons & Badges
    "btn.save": "प्राथमिकताएं सहेजें",
    "btn.cancel": "रद्द करें",
    "btn.close": "बंद करें",
    "btn.verify": "स्मृति सत्यापित करें",
    "btn.listen": "सुनें",
    "btn.stop": "रोकें",
    "badge.verified": "देखभालकर्ता द्वारा सत्यापित",
    "badge.evidence": "प्रमाणित साक्ष्य",
    "badge.unverified": "असत्यापित",
    "badge.review": "समीक्षा आवश्यक",

    // Offline & Network
    "offline.banner": "आप वर्तमान में ऑफ़लाइन हैं। आपकी स्थानीय यादें उपलब्ध हैं। क्लाउड एआई और कैमरा पहचान के लिए इंटरनेट आवश्यक है।",
    "offline.retry": "पुनः प्रयास करें"
  },

  or: {
    // Navigation
    "nav.dashboard": "ଡ୍ୟାସବୋର୍ଡ",
    "nav.assistant": "ଏଆଇ ସ୍ମୃତି ସହାୟକ",
    "nav.memories": "ବ୍ୟକ୍ତିଗତ ସ୍ମୃତି",
    "nav.people": "ପରିଚିତ ବ୍ୟକ୍ତିବୃନ୍ଦ",
    "nav.objects": "ଘରୋଇ ସାମଗ୍ରୀ",
    "nav.timeline": "ସ୍ମୃତି ସମୟରେଖା",
    "nav.caregiver": "ତତ୍ତ୍ୱାବଧାରକ ପୋର୍ଟାଲ",
    "nav.settings": "ସେଟିଙ୍ଗ୍ସ ଓ ସୁଗମତା",
    "nav.demo": "ହ୍ୟାକାଥନ୍ ଡେମୋ",
    "nav.onboarding": "ଆରମ୍ଭ କରନ୍ତୁ",

    // Dashboard Quick Actions
    "dash.greeting": "ନମସ୍କାର",
    "dash.subtitle": "ଆପଣଙ୍କର ବ୍ୟକ୍ତିଗତ ସ୍ମୃତି କକ୍ଷକୁ ସ୍ୱାଗତ",
    "dash.ask_title": "ମସ୍ତିଷ୍କକୁ ପଚାରନ୍ତୁ",
    "dash.ask_placeholder": "ପରିବାର, ଜିନିଷପତ୍ର, ଔଷଧ କିମ୍ବା ଆଜିର କାର୍ଯ୍ୟସୂଚୀ ବିଷୟରେ ପଚାରନ୍ତୁ...",
    "dash.ask_button": "ପଚାରନ୍ତୁ",
    "dash.try_asking": "ଉଦାହରଣ ପ୍ରଶ୍ନ:",
    "dash.action_person": "ପରିଚିତଙ୍କୁ ଚିହ୍ନନ୍ତୁ",
    "dash.action_person_sub": "ପରିବାର ସଦସ୍ୟ କିମ୍ବା ବନ୍ଧୁଙ୍କ ପରିଚୟ",
    "dash.action_object": "ଜିନିଷ ଖୋଜନ୍ତୁ",
    "dash.action_object_sub": "ଚଷମା, ଚାବି କିମ୍ବା ଅନ୍ୟାନ୍ୟ ଜିନିଷ",
    "dash.action_memory": "ସ୍ମୃତି ମନେପକାନ୍ତୁ",
    "dash.action_memory_sub": "ଅତୀତର ମଧୁର ସ୍ମୃତିଗୁଡ଼ିକ ଅନୁଭବ କରନ୍ତୁ",
    "dash.action_reminders": "ଆଜିର କାର୍ଯ୍ୟ ଓ ଔଷଧ",
    "dash.action_reminders_sub": "ଔଷଧ ଖାଇବା ସମୟ ଏବଂ ନିୟମିତ କାମ",
    "dash.action_listen": "ସ୍ମୃତି ଶୁଣନ୍ତୁ",
    "dash.action_listen_sub": "ଶ୍ରାବ୍ୟ ଧ୍ୱନିରେ ଶୁଣନ୍ତୁ",
    "dash.action_events": "ନିକଟ ଅତୀତର ଘଟଣା",
    "dash.action_events_sub": "ସତ୍ୟାପିତ ପାରିବାରିକ ଘଟଣାବଳୀ",

    // Assistant & Levels
    "assist.level1": "ସ୍ତର ୧: ସାଧାରଣ ସଙ୍କେତ",
    "assist.level2": "ସ୍ତର ୨: ସମ୍ପର୍କ ଓ ପ୍ରସଙ୍ଗ ସୂଚନା",
    "assist.level3": "ସ୍ତର ୩: ସ୍ପଷ୍ଟ ଓ ସମ୍ପୂର୍ଣ୍ଣ ପରିଚୟ",
    "assist.listening": "ଆପଣଙ୍କ କଥା ଶୁଣାଯାଉଛି...",
    "assist.speak": "କହି ପଚାରନ୍ତୁ",
    "assist.send": "ପଠାନ୍ତୁ",
    "assist.verified_source": "ତତ୍ତ୍ୱାବଧାରକ ସତ୍ୟାପିତ ତଥ୍ୟ",

    // Common Buttons & Badges
    "btn.save": "ସଂରକ୍ଷଣ କରନ୍ତୁ",
    "btn.cancel": "ବାତିଲ କରନ୍ତୁ",
    "btn.close": "ବନ୍ଦ କରନ୍ତୁ",
    "btn.verify": "ସ୍ମୃତି ସତ୍ୟାପନ କରନ୍ତୁ",
    "btn.listen": "ଶୁଣନ୍ତୁ",
    "btn.stop": "ବନ୍ଦ କରନ୍ତୁ",
    "badge.verified": "ତତ୍ତ୍ୱାବଧାରକ ସତ୍ୟାପିତ",
    "badge.evidence": "ପ୍ରମାଣିତ ସାକ୍ଷ୍ୟ",
    "badge.unverified": "ଅସତ୍ୟାପିତ",
    "badge.review": "ସମୀକ୍ଷା ଆବଶ୍ୟକ",

    // Offline & Network
    "offline.banner": "ଆପଣ ବର୍ତ୍ତମାନ ଅଫଲାଇନ ଅଛନ୍ତି। ସ୍ଥାନୀୟ ସ୍ମୃତି ତଥ୍ୟ ଉପଲବ୍ଧ ଅଛି। କ୍ଲାଉଡ଼ ଏଆଇ ଏବଂ କ୍ୟାମେରା ପାଇଁ ଇଣ୍ଟରନେଟ ଆବଶ୍ୟକ।",
    "offline.retry": "ପୁନର୍ବାର ଚେଷ୍ଟା କରନ୍ତୁ"
  }
};

const I18n = {
  currentLang: 'en',

  init() {
    this.currentLang = localStorage.getItem('masthishq_lang') || 'en';
    if (!I18N_DICTIONARIES[this.currentLang]) {
      this.currentLang = 'en';
    }
    this.apply();
  },

  getLanguage() {
    return this.currentLang;
  },

  setLanguage(lang) {
    if (!I18N_DICTIONARIES[lang]) return;
    this.currentLang = lang;
    localStorage.setItem('masthishq_lang', lang);
    document.documentElement.lang = lang;
    this.apply();
    window.dispatchEvent(new CustomEvent('languageChanged', { detail: { language: lang } }));
  },

  t(key, fallback = '') {
    const dict = I18N_DICTIONARIES[this.currentLang] || I18N_DICTIONARIES['en'];
    return dict[key] || I18N_DICTIONARIES['en'][key] || fallback || key;
  },

  apply() {
    // 1. Text elements with data-i18n attribute
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      const translation = this.t(key, el.textContent.trim());
      if (translation) {
        el.textContent = translation;
      }
    });

    // 2. Placeholder attributes with data-i18n-placeholder
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      const translation = this.t(key, el.getAttribute('placeholder'));
      if (translation) {
        el.setAttribute('placeholder', translation);
      }
    });

    // 3. Update any language selector dropdowns
    document.querySelectorAll('.lang-selector-select').forEach(select => {
      select.value = this.currentLang;
    });
  },

  /**
   * Returns a speech synthesis voice that matches the current language
   */
  getVoiceForLanguage(langCode = this.currentLang) {
    if (!('speechSynthesis' in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;

    const code = langCode.toLowerCase();
    // Specific match
    let match = voices.find(v => v.lang && v.lang.toLowerCase().startsWith(code));
    if (match) return match;

    // Odia might map to standard Indian voices
    if (code === 'or' || code === 'odi') {
      match = voices.find(v => v.lang && (v.lang.includes('IN') || v.lang.startsWith('hi')));
      if (match) return match;
    }

    return voices[0] || null;
  }
};

window.I18n = I18n;

document.addEventListener('DOMContentLoaded', () => {
  I18n.init();
});
