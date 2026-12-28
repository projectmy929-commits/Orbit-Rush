export const MAP_PLACES = [
  // [Hindi label, route label, latitude, longitude, cumulative campaign metres]
  ["चारबाग़ स्टेशन", "CHARBAGH", 26.831, 80.923, 0],
  ["अमीनाबाद", "AMINABAD", 26.847, 80.928, 800],
  ["चौक", "CHOWK", 26.866, 80.907, 1800],
  ["बड़ा इमामबाड़ा", "BARA IMAMBARA", 26.869, 80.913, 3000],
  ["रूमी दरवाज़ा", "RUMI DARWAZA", 26.861, 80.913, 3700],
  ["हज़रतगंज", "HAZRATGANJ", 26.850, 80.949, 4400],
  ["गोमती नगर", "GOMTI NAGAR", 26.850, 80.999, 6000],
  ["गोमती नगर पुलिस स्टेशन", "POLICE STATION", 26.852, 80.985, 7800]
];

export const CAMPAIGN_LEVELS = [
  { name: "चारबाग़ → अमीनाबाद", from: 0, to: 1, length: 800, time: "सुबह", scene: "station", intro: "चारबाग़ स्टेशन पर अर्जुन को एक पेन ड्राइव मिलती है। उसमें Orbit गैंग के पूरे नेटवर्क के सबूत हैं। भूरा भाई को खबर मिलती है और वह अर्जुन के पीछे पड़ जाता है।", dialogue: "Lucknow so raha hai, par aaj raat tum nahi soyoge." },
  { name: "अमीनाबाद → चौक", from: 1, to: 2, length: 1000, time: "दिन", scene: "market", intro: "अमीनाबाद के बाज़ार में मीरा और कबीर अर्जुन की मदद करते हैं। वे पेन ड्राइव के सबूत सुरक्षित रखने के लिए रास्ता साफ़ करते हैं।", dialogue: "Galiyan teri, raasta mera." },
  { name: "चौक → बड़ा इमामबाड़ा", from: 2, to: 3, length: 1200, time: "दोपहर", scene: "old-city", intro: "चौक की पतली गलियों में Orbit के गुंडे रास्ता रोकने की कोशिश करते हैं। अर्जुन को भीड़ और ठेलों के बीच रास्ता बनाना होगा।", dialogue: "Bhaag le, galiyan meri hain." },
  { name: "बड़ा इमामबाड़ा → हज़रतगंज", from: 3, to: 5, length: 1400, time: "शाम", scene: "heritage", intro: "रूमी दरवाज़े के पास पीछा और तेज़ हो जाता है। मीरा और कबीर अर्जुन को सुरक्षित रास्ते का इशारा करते हैं।", dialogue: "Pakdo! Nikalne na paye!" },
  { name: "हज़रतगंज → गोमती नगर", from: 5, to: 6, length: 1600, time: "रात", scene: "night", intro: "हज़रतगंज में एक वर्दीधारी पुलिस वाला मदद का भरोसा देता है। लेकिन उसके पास Orbit गैंग का गुप्त निशान है—वह अंदर से गैंग के लिए काम कर रहा है।", dialogue: "Bhaag le, galiyan meri hain.", storyBeat: "corrupt-police-reveal" },
  { name: "गोमती नगर → पुलिस स्टेशन", from: 6, to: 7, length: 1800, time: "बारिश", scene: "rain-boss", intro: "बारिश के बीच अर्जुन, मीरा और कबीर पेन ड्राइव पुलिस स्टेशन तक पहुँचाते हैं। सबूत TV पर दिखाए जाते हैं और Orbit गैंग के लोग गिरफ्तार होते हैं।", dialogue: "Bach gaya... kahani baaki hai.", storyBeat: "evidence-on-tv" }
];

export const ROUTE_TOTAL_METRES = CAMPAIGN_LEVELS.reduce((sum, level) => sum + level.length, 0);

export const AREA_STORIES = CAMPAIGN_LEVELS.map((level, index) => ({
  title: level.name,
  text: level.intro,
  hint: ["स्टेशन, रिक्शा और कुली की ट्रॉली से बचो।", "भीड़ और ठेलों के बीच सही लेन चुनो।", "पतली गलियों और साइकिल से सावधान।", "रूमी दरवाज़े के पास तांगे से बचो।", "वर्दी पर भरोसा करने से पहले उसका निशान देखो।", "पेन ड्राइव के सबूत TV पर दिखाओ।"][index]
}));

export function getTutorial() {
  return {
    title: "पहली दौड़ · CONTROLS",
    subtitle: "रास्ता और Powers",
    text: "बाएँ/दाएँ swipe से लेन बदलो। ऊपर swipe से कूदो, नीचे swipe से फिसलो। दो तेज़ tap से Rush। Shadow King गोण्डों की chase रोकता है। Shadow Veil अस्थायी सुरक्षा देता है, Phantom Decoy दूसरी lane में भ्रम पैदा करता है और Dark Pulse पीछा पीछे धकेलता है। RUSH, SHIELD और MAGNET भी उपलब्ध हैं। मैप खोलने पर गेम pause होगा। मोड़ से 40 मीटर पहले shortcut का संकेत आएगा; आख़िरी 1.5 सेकंड में बायाँ swipe shortcut लेगा।",
    hint: "यह tutorial एक बार दिखेगा।"
  };
}

export function getLevelIntro(level = 1) {
  const index = Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, Number(level) - 1 || 0));
  const area = CAMPAIGN_LEVELS[index];
  return {
    title: "LUCKNOW RUN · LEVEL " + (index + 1),
    subtitle: area.name + " · " + area.time,
    location: ["CHARBAGH · LUCKNOW","AMINABAD MARKET","CHOWK · OLD CITY","BARA IMAMBARA · RUMI GATE","HAZRATGANJ · NIGHT","GOMTI NAGAR · POLICE HQ"][index],
    chapter: "CHAPTER 0" + (index + 1),
    scene: area.scene,
    text: area.intro,
    dialogue: area.dialogue,
    storyBeat: area.storyBeat || null,
    duration: 10000,
    hint: "← → लेन · ↑ कूदो · ↓ फिसलो · मोड़ पर shortcut चुनो।"
  };
}

export function getAreaCutscene(index) {
  const area = CAMPAIGN_LEVELS[Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, index))];
  return { title: "अगला इलाका", subtitle: area.name + " · " + area.time, location: area.name.toUpperCase(), chapter: "NEXT CHAPTER", scene: area.scene, text: area.intro, dialogue: area.dialogue, storyBeat: area.storyBeat || null, duration: 10000, hint: "रास्ते पर ध्यान रखो।" };
}

export function getEndingCutscene() {
  return {
    title: "सबूत सुरक्षित हैं",
    subtitle: "गोमती नगर पुलिस स्टेशन · Orbit Hub",
    location: "GOMTI NAGAR · POLICE HQ",
    chapter: "FINAL CHAPTER",
    scene: "rain-boss",
    dialogue: "अब सबूत छिपेंगे नहीं। पूरा शहर सच देखेगा।",
    text: "अर्जुन, मीरा और कबीर पेन ड्राइव TV पर दिखाते हैं। उसमें Orbit गैंग के अपराधों के सबूत सामने आते हैं। पुलिस भूरा भाई और उसके साथियों को गिरफ्तार कर लेती है।",
    storyBeat: "evidence-on-tv",
    duration: 10000,
    hint: "LUCKNOW RUN · कहानी पूरी हुई। अब Endless Mode खुल गया है।"
  };
}
