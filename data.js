// Data-driven content. Add a character or a world by adding one entry here.

// ---------- WORLDS ----------
// Each world: lighting, sky, road, building palette and landmarks.
export const WORLD_LEN = 650; // meters per world
export const WORLDS = [
  {
    id: 'hussein', name: 'الحسين', sub: 'عصرية دهب',
    skyTop: '#ff9a5a', skyBot: '#ffe2a8', fog: '#f6cf94', fogNear: 25, fogFar: 125,
    sun: '#fff0b8', sunY: 16, hemiSky: '#ffe1b0', hemiGround: '#a0764a', hemiI: 1.5, dirColor: '#ffd9a0', dirI: 2.3,
    road: '#4b4442', line: '#f1e2b8', sidewalk: '#c9a36b', curb: '#e2c58c',
    buildings: ['#d9b27a', '#c99a63', '#e8c994', '#b98557', '#dcbf8f'], floors: [3, 5], style: 'arched', lit: false,
    minaret: 0.55, dome: 0.25, palm: 0.15, tower: 0, stars: 0,
    awnings: ['#c0392b', '#e8a33d', '#2f7d5b', '#3b6fb6'],
  },
  {
    id: 'downtown', name: 'وسط البلد', sub: 'نهار ونور',
    skyTop: '#3d9bf2', skyBot: '#d8f1ff', fog: '#cdeaff', fogNear: 30, fogFar: 135,
    sun: '#ffffff', sunY: 30, hemiSky: '#cfe9ff', hemiGround: '#8d8a84', hemiI: 1.7, dirColor: '#fff6e2', dirI: 2.4,
    road: '#3e4147', line: '#ffffff', sidewalk: '#b9b6ae', curb: '#d8d5cc',
    buildings: ['#f1e3c8', '#e9c7c0', '#c9d9e8', '#e6dcb5', '#d8cfc3'], floors: [5, 9], style: 'modern', lit: false,
    minaret: 0.08, dome: 0.1, palm: 0.2, tower: 0.1, stars: 0,
    awnings: ['#e84a5f', '#2a9d8f', '#f4a261', '#264653'],
  },
  {
    id: 'corniche', name: 'الكورنيش', sub: 'سهرة على النيل',
    skyTop: '#090c3a', skyBot: '#4a2f86', fog: '#241a5c', fogNear: 20, fogFar: 115,
    sun: '#fff7d6', sunY: 26, hemiSky: '#6a6fd6', hemiGround: '#231a3e', hemiI: 1.3, dirColor: '#9fb4ff', dirI: 1.6,
    road: '#25262f', line: '#ffe37a', sidewalk: '#4d4a6e', curb: '#7d78a8',
    buildings: ['#4a4f86', '#5b4a8a', '#3d5a8c', '#6a4f7a', '#40507a'], floors: [5, 10], style: 'night', lit: true,
    minaret: 0.12, dome: 0.1, palm: 0.5, tower: 0.2, stars: 1,
    awnings: ['#ff5e8a', '#ffd24a', '#4adfff', '#9d6bff'],
  },
  {
    id: 'souk', name: 'سوق العتبة', sub: 'زحمة وتراب',
    skyTop: '#c78a52', skyBot: '#f3d9a6', fog: '#e8c590', fogNear: 14, fogFar: 85,
    sun: '#ffe9b0', sunY: 14, hemiSky: '#f4d8a6', hemiGround: '#8a6a45', hemiI: 1.6, dirColor: '#ffe0aa', dirI: 2.0,
    road: '#5a4f48', line: '#ece0bd', sidewalk: '#b08a5c', curb: '#d6b27a',
    buildings: ['#d98e73', '#c9a05f', '#7fa18e', '#d4a5b0', '#e0c06a'], floors: [3, 6], style: 'arched', lit: false,
    minaret: 0.2, dome: 0.1, palm: 0.1, tower: 0, stars: 0,
    awnings: ['#d62828', '#f77f00', '#fcbf49', '#2a9d8f', '#6a4c93'],
  },
  {
    id: 'ramadan', name: 'ليالي رمضان', sub: 'فوانيس وزينة',
    skyTop: '#140a3a', skyBot: '#c0562e', fog: '#4a2250', fogNear: 18, fogFar: 110,
    sun: '#ffd9a0', sunY: 20, hemiSky: '#c98a6a', hemiGround: '#2a1530', hemiI: 1.45, dirColor: '#ffb070', dirI: 1.7,
    road: '#2c2a30', line: '#ffd86a', sidewalk: '#6a4d5e', curb: '#9a7388',
    buildings: ['#8a5a6a', '#9a6a4a', '#6a5a8a', '#a07a5a', '#7a5a70'], floors: [3, 6], style: 'night', lit: true,
    minaret: 0.5, dome: 0.2, palm: 0.15, tower: 0, stars: 0.7, ramadan: true,
    awnings: ['#ff7a3d', '#ffd24a', '#35c46a', '#d84a8a', '#4adfff'],
  },
  {
    id: 'khan', name: 'خان الخليلي', sub: 'نحاس وفوانيس',
    skyTop: '#e07a2f', skyBot: '#ffd9a0', fog: '#e8b878', fogNear: 16, fogFar: 95,
    sun: '#ffe2a0', sunY: 15, hemiSky: '#f6d4a0', hemiGround: '#7a5a3a', hemiI: 1.6, dirColor: '#ffd49a', dirI: 2.1,
    road: '#5a4a40', line: '#e9d3a0', sidewalk: '#a8834f', curb: '#cfa86a',
    buildings: ['#c98b4a', '#b9733f', '#d9a766', '#a96a3a', '#e0b57a'], floors: [3, 5], style: 'arched', lit: false,
    minaret: 0.45, dome: 0.3, palm: 0.05, tower: 0, stars: 0,
    awnings: ['#b8860b', '#c0392b', '#2f7d5b', '#6a4c93'],
  },
  {
    id: 'giza', name: 'الأهرامات', sub: 'رمل وشمس',
    skyTop: '#2f8fe0', skyBot: '#ffeec4', fog: '#f4dfae', fogNear: 28, fogFar: 130,
    sun: '#fff6d0', sunY: 34, hemiSky: '#e6f0ff', hemiGround: '#b89560', hemiI: 1.7, dirColor: '#fff0c8', dirI: 2.5,
    road: '#6b5f52', line: '#f3e6c2', sidewalk: '#d6b982', curb: '#ecd7a4',
    buildings: ['#e3c58b', '#d6b377', '#ecd3a0', '#c9a266', '#dfc08a'], floors: [2, 4], style: 'arched', lit: false,
    minaret: 0.05, dome: 0.05, palm: 0.45, tower: 0, stars: 0,
    awnings: ['#2a9d8f', '#e9c46a', '#e76f51', '#264653'],
  },
];

// ---------- CHARACTERS ----------
// cover: 'cap' | 'tarha' | 'turban' | 'taqiya'. robe = galabeya.
// style: run animation (cadence, leg/arm swing, bounce, lean, sway, armOut, waddle)
// perk: applied in game.js via perk id.
export const CHARACTERS = [
  {
    id: 'lembi', name: 'اللمبي', cost: 0,
    perk: 'magnet', perkText: 'مغناطيس: بيسحب اللحاليح من بعيد',
    skin: '#d9a06b', shirt: '#f4c20d', pants: '#2c4a8a', shoe: '#e8e8e8',
    cover: 'cap', coverColor: '#c0392b', hair: true, teeth: true,
    style: { cadence: 11, leg: 1.0, arm: 1.6, bounce: 0.14, lean: 0.15, sway: 0.16, armOut: 0.7 },
    quotes: ['إيه الدوشة دي!', 'اللمبي وصل يا ولاد!', 'أنا مش ناقص!'],
  },
  {
    id: 'atata', name: 'الحاجة اطاطا', cost: 120,
    perk: 'shield', perkText: 'جامدة: بتستحمل خبطة واحدة وتكمّل',
    skin: '#e0b088', shirt: '#6a3f9c', pants: '#6a3f9c', shoe: '#5b3a22', robe: '#5a2f8a', hairColor: '#cfcfcf',
    cover: 'granny', coverColor: '#f1e6cf', granny: true,
    style: { cadence: 12, leg: 0.5, arm: 0.5, bounce: 0.1, lean: 0.14, sway: 0.2, armOut: 0.1 },
    quotes: ['الشبشب جاي يا ولاد!', 'وراكم وراكم!', 'عيب يا ولاد عيب!', 'أنا ست كبيرة وبحبكم', 'هاتولي الشبشب!'],
  },
  {
    id: 'bouha', name: 'بوحه', cost: 250,
    perk: 'boots', perkText: 'الجزمة السحرية بتفضل أطول',
    skin: '#c98d5a', shirt: '#1f9d8b', pants: '#3b3b46', shoe: '#e84a5f',
    cover: 'cap', coverColor: '#1f1f2a', mustache: true, glasses: true,
    style: { cadence: 9, leg: 0.8, arm: 0.4, bounce: 0.3, lean: 0.0, sway: 0.05, armOut: 0.15 },
    quotes: ['بوحه جاي يا جماعة!', 'خلّيها على الله', 'أنا بوحه وأنا أقدر!'],
  },
  {
    id: 'hassan', name: 'الأسطى حسن', cost: 400,
    perk: 'score', perkText: 'نقط زيادة: كل حاجة ×١.٢٥',
    skin: '#b97a4a', shirt: '#2f6fb3', pants: '#c7c7c7', shoe: '#2b2b2b',
    cover: 'cap', coverColor: '#e87a1e', mustache: true,
    style: { cadence: 13, leg: 1.15, arm: 1.1, bounce: 0.1, lean: 0.32, sway: 0.03, armOut: 0.1 },
    quotes: ['سيبها على الأسطى!', 'صنعة يا باشا!', 'هظبطها!'],
  },
  {
    id: 'salma', name: 'سلمى', cost: 650,
    perk: 'slide', perkText: 'سريعة: انزلاقة أطول وقفزة أعلى',
    skin: '#e3b08a', shirt: '#e85d9a', pants: '#2f2f4a', shoe: '#ffffff',
    cover: 'tarha', coverColor: '#7a4bd1', tight: true,
    style: { cadence: 12, leg: 1.0, arm: 0.9, bounce: 0.09, lean: 0.22, sway: 0.04, armOut: 0.0 },
    quotes: ['ورايا يا شباب!', 'أنا سابقاكم!', 'مفيش حاجة تقفني'],
  },
  {
    id: 'salah', name: 'عم صلاح', cost: 900,
    perk: 'start', perkText: 'بيبدأ بجزمة سحرية لمدة ٥ ثواني',
    skin: '#c08a5e', shirt: '#e9e3d3', pants: '#e9e3d3', shoe: '#4a3a2a', robe: '#d8d0bd',
    cover: 'turban', coverColor: '#f7f3ea',
    style: { cadence: 9.5, leg: 0.9, arm: 0.7, bounce: 0.06, lean: 0.1, sway: 0.08, armOut: 0.05 },
    quotes: ['الصبر طيب يا ولاد', 'إحنا ولاد سكة', 'على مهلك يا واد'],
  },
  {
    id: 'atata2', name: 'أطاطا', cost: 700, art: './card-atata.jpg', faceImg: './face-atata.jpg', voice: { pitch: 0.55, rate: 0.9 },
    perk: 'shield2', perkText: 'ست جامدة: بتستحمل خبطتين وتكمّل',
    skin: '#e3b08c', shirt: '#3b2166', pants: '#3b2166', shoe: '#4a3426', robe: '#3b2166', dots: '#a77be0', sash: '#efe9df',
    hairColor: '#8b6b4d', cover: 'none', longHair: true, necklace: '#e0b43a', wide: 1.18,
    style: { cadence: 12, leg: 0.6, arm: 1.0, bounce: 0.1, lean: 0.16, sway: 0.2, armOut: 0.2 },
    quotes: ['جتك صاروخ ف معاميعك'],
    phrases: ['جتك صاروخ ف معاميعك', 'يا ابن بنتي يا غالي', 'نحس من يومك'],
  },
  {
    id: 'lembi2', name: 'اللمبي', cost: 950, art: './card-lembi.jpg', faceImg: './face-lembi.jpg', voice: { pitch: 0.85, rate: 1.05 },
    perk: 'startmag', perkText: 'بيبدأ بمغناطيس ٨ ثواني يلمّ اللحاليح',
    skin: '#c4875a', shirt: '#a8461f', pants: '#2b2725', shoe: '#3a2c22',
    hairColor: '#2a2420', cover: 'none', bald: true, goatee: true, scarf: '#e9bcc8',
    style: { cadence: 11, leg: 1.0, arm: 1.4, bounce: 0.13, lean: 0.18, sway: 0.1, armOut: 0.5 },
    quotes: ['الصياعه ادب'],
    phrases: ['هسدد فلوسك يا نعيم', 'الكراسه الصفرا', 'الصياعه ادب', 'فين ال ١٥ جنيه اللي عليك'],
  },
  {
    id: 'hdabour', name: 'إتش دبور', cost: 1200, art: './card-hdabour.jpg', faceImg: './face-hdabour.jpg', voice: { pitch: 1.45, rate: 1.15 },
    perk: 'startmult', perkText: 'بيبدأ بلحاليح بالضعف ٨ ثواني',
    skin: '#d6a070', shirt: '#c9202b', pants: '#5d6b86', shoe: '#e9e9ee',
    hairColor: '#15110f', cover: 'none', afro: true, beard: true, medal: '#c8cdd6',
    style: { cadence: 12, leg: 1.1, arm: 1.3, bounce: 0.16, lean: 0.14, sway: 0.12, armOut: 0.6 },
    quotes: ['كووول'],
    phrases: ['يو يو يو', 'بتاخد فيزا', 'كووول', 'كبر الG', 'روق ال D', 'جاب ورااا', 'بتعملوها فين يا كفار'],
  },
];

// ---------- OBSTACLE META (shapes are built in game.js by `build`) ----------
// kind: 'jump' (clear by jumping), 'slide' (go under), 'block' (change lane)
export const OBSTACLE_META = {
  tuktuk:  { name: 'توك توك', kind: 'jump', weight: 3, minD: 0 },
  barrier: { name: 'حاجز', kind: 'jump', weight: 3, minD: 0 },
  pit:     { name: 'حفرة', kind: 'jump', weight: 2, minD: 0 },
  sign:    { name: 'لافتة', kind: 'slide', weight: 2, minD: 40 },
  karo:    { name: 'كارو', kind: 'jump', weight: 2, minD: 100 },
  kebda:   { name: 'عربية كبدة', kind: 'jump', weight: 2, minD: 150 },
  microbus:{ name: 'ميكروباص', kind: 'block', weight: 3, minD: 60 },
  driver:  { name: 'سواق بيجري ورا التباع', kind: 'block', weight: 2, minD: 300 },
  mother:  { name: 'ست بتجري ورا طفلها', kind: 'block', weight: 2, minD: 200 },
};

export const TEXT = {
  start: ['يلا بينا!', 'بسم الله!', 'ربنا يستر', 'شد حيلك'],
  jump: ['هوب!', 'أوبا!', 'طيارة!', 'اطلع يا واد!', 'فوق يا باشا!'],
  slide: ['تحت يا أسطى!', 'انزلاقة!'],
  coin: ['لحلوح!', 'الله ينور!', 'بالهنا!', 'خير ورزق!', 'يا سلام على الفلوس!', 'ربنا يزيدك!'],
  near: ['عدّت بالمعجزة!', 'يا نهار أبيض!', 'لطف ربنا!'],
  boots: ['الجزمة السحرية!', 'طيرنا يا باشا!', 'أنا طاير!'],
  hit: ['يا نهار أسود!', 'آه يا ضهري!', 'ماشي يا عم!', 'ما كانش ينفع كده!', 'حسبي الله!'],
  smash: ['ولا تتقدر!', 'فيها إيه يعني!', 'وسّع!'],
  near2: ['الحمد لله عدّت', 'قلبي وقع!'],
  shield: ['معلش، كمّل!', 'ولا يهمك!'],
};

export const SIGN_TEXTS = ['حاسب! مطب', 'ممنوع الوقوف', 'ورشة مفتوحة', 'خد بالك!', 'السرعة قاتلة',
  'اللي ملوش كبير يشتري كبير', 'على قد لحافك مد رجليك', 'العين بصيرة والإيد قصيرة', 'الصبر مفتاح الفرج', 'إيدك على قلبك وارفع رجلك',
  'اللي يعوزه البيت يحرم عالجامع', 'امشي عدل يحتار عدوك فيك', 'يا ميكروباص يا غالي', 'الأجرة بالتراضي', 'مفيش فكة يا ريس',
  'اللي فات مات', 'ركّب يا أسطى هنوصل', 'الزحمة رحمة', 'خليك رايق يا معلم', 'كل تأخير فيه خير',
  'القرد ف عين أمه غزال', 'ورينا عرض كتافك', 'جات تكحلها عمتها', 'البحر مالح والناس مصالح', 'محدش سالك',
  'بحاول اهندل لكن الوضع متقندل', 'الحلوة تفاحه', 'احسدوني لما اسدد ديوني', 'اللي فات تسخين واللي جاي الله المعين'];
export const SHOP_TEXTS = ['كشري', 'ورشة الأمل', 'مكوجي الهنا', 'كشري التحرير', 'فول وطعمية', 'عصير قصب', 'ورشة', 'حلويات', 'مكوجي', 'سوبر ماركت', 'حلاق'];
