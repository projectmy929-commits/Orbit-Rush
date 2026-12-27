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
  { name: "चारबाग़ → अमीनाबाद", from: 0, to: 1, length: 800, time: "सुबह", scene: "station", intro: "चारबाग़ स्टेशन पर अर्जुन को एक पेन ड्राइव मिलती है। उसमें शहर के गैंग के खिलाफ सबूत हैं। स्टेशन के बाहर रिक्शे और कुली की ट्रॉलियाँ हैं—ड्राइव लेकर अमीनाबाद की ओर भागो।" },
  { name: "अमीनाबाद → चौक", from: 1, to: 2, length: 1000, time: "दिन", scene: "market", intro: "अमीनाबाद के बाज़ार में भीड़, ठेले और कपड़ों की कतारें हैं। मीरा और कबीर तुम्हारी मदद के लिए रास्ता साफ़ करने की कोशिश कर रहे हैं।" },
  { name: "चौक → बड़ा इमामबाड़ा", from: 2, to: 3, length: 1200, time: "दोपहर", scene: "old-city", intro: "चौक की पतली गलियों में चिकन की दुकानों और साइकिलों के बीच से निकलो। हर मोड़ पर रास्ता बदल सकता है।" },
  { name: "बड़ा इमामबाड़ा → हज़रतगंज", from: 3, to: 5, length: 1400, time: "शाम", scene: "heritage", intro: "रूमी दरवाज़ा रास्ते में है। तांगे और पुराने शहर की गलियों से बचते हुए हज़रतगंज की ओर बढ़ो।" },
  { name: "हज़रतगंज → गोमती नगर", from: 5, to: 6, length: 1600, time: "रात", scene: "night", intro: "हज़रतगंज की सफ़ेद दुकानों और स्ट्रीट लैंप के बीच रात गहरा रही है। कारों से बचकर गोमती नगर की सड़क पकड़ो।" },
  { name: "गोमती नगर → पुलिस स्टेशन", from: 6, to: 7, length: 1800, time: "बारिश", scene: "rain-boss", intro: "बारिश तेज़ हो गई है। पुल के पास भूरा भाई आख़िरी बार रास्ता रोकता है। तीन बार उसे पीछे छोड़ो और पेन ड्राइव पुलिस स्टेशन पहुँचाओ।" }
];

export const ROUTE_TOTAL_METRES = CAMPAIGN_LEVELS.reduce((sum, level) => sum + level.length, 0);

export const AREA_STORIES = CAMPAIGN_LEVELS.map((level, index) => ({
  title: level.name,
  text: level.intro,
  hint: ["स्टेशन, रिक्शा और कुली की ट्रॉली से बचो।", "भीड़ और ठेलों के बीच सही लेन चुनो।", "पतली गलियों और साइकिल से सावधान।", "रूमी दरवाज़े के पास तांगे से बचो।", "स्ट्रीट लैंप और कारों पर नज़र रखो।", "बाइक की चेतावनी और बॉस के ढोल की छाया देखो।"][index]
}));

export function getTutorial() {
  return {
    title: "पहली दौड़ · CONTROLS",
    subtitle: "रास्ता और Powers",
    text: "बाएँ/दाएँ swipe से लेन बदलो। ऊपर swipe से कूदो, नीचे swipe से फिसलो। दो तेज़ tap से Rush। तीनों powers हर character के पास हैं। मैप खोलने पर गेम pause होगा। मोड़ से 40 मीटर पहले shortcut का संकेत आएगा; आख़िरी 1.5 सेकंड में बायाँ swipe shortcut लेगा।",
    hint: "यह tutorial एक बार दिखेगा।"
  };
}

export function getLevelIntro(level = 1) {
  const index = Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, Number(level) - 1 || 0));
  const area = CAMPAIGN_LEVELS[index];
  return {
    title: "LUCKNOW RUN · LEVEL " + (index + 1),
    subtitle: area.name + " · " + area.time,
    text: area.intro,
    hint: "← → लेन · ↑ कूदो · ↓ फिसलो · मोड़ पर shortcut चुनो।"
  };
}

export function getAreaCutscene(index) {
  const area = CAMPAIGN_LEVELS[Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, index))];
  return { title: "अगला इलाका", subtitle: area.name + " · " + area.time, text: area.intro, hint: "रास्ते पर ध्यान रखो।" };
}

export function getEndingCutscene() {
  return {
    title: "सबूत सुरक्षित हैं",
    subtitle: "गोमती नगर पुलिस स्टेशन",
    text: "अर्जुन, मीरा और कबीर पेन ड्राइव पुलिस को सौंप देते हैं। पुलिस भूरा भाई और उसके साथियों को पकड़ लेती है। शहर के लोग सुरक्षित हैं—मिशन पूरा!",
    hint: "LUCKNOW RUN · कहानी पूरी हुई। अब Endless Mode खुल गया है।"
  };
}
