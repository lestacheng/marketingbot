const MAT = new Set("sand ceramic matte clay porcelain wooden wood marble linen cotton silk".split(" "));
/**
 * Turn an English image/video description into a short, natural Chinese phrase
 * for the on-device caption writer. Unknown words are dropped rather than
 * pasted in English, so a Chinese caption never just wraps the English prompt.
 */

const PHRASES: [string, string][] = [
  ["blue hour", "蓝调时刻"],
  ["golden hour", "黄金时刻"],
  ["pour-over", "手冲咖啡"],
  ["pour over", "手冲咖啡"],
  ["push-in", "缓缓推进的镜头"],
  ["push in", "缓缓推进的镜头"],
  ["pull-back", "缓缓拉远的镜头"],
  ["pull back", "缓缓拉远的镜头"],
  ["north light", "柔和的北向光"],
  ["window light", "窗光"],
  ["black and white", "黑白画面"],
  ["black & white", "黑白画面"],
  ["candy house", "糖果屋"],
  ["ginger bread", "姜饼"],
  ["gingerbread", "姜饼"],
  ["close-up", "特写"],
  ["close up", "特写"],
  ["soft north light", "柔和的北向光"],
  ["overhead", "俯拍"],
  ["top-down", "俯拍"],
  ["top down", "俯拍"],
  ["still life", "静物"],
  ["slow motion", "慢动作"],
  ["slow-motion", "慢动作"],
  ["morning coffee", "清晨的咖啡"],
  ["coffee cup", "咖啡杯"],
  ["coffee shop", "咖啡馆"],
  ["coffee beans", "咖啡豆"],
  ["latte art", "拉花"],
  ["pendant lamp", "吊灯"],
  ["pendant light", "吊灯"],
  ["after close", "打烊之后"],
  ["after closing", "打烊之后"],
  ["before the first pour", "第一杯开倒之前"],
];

const WORDS: Record<string, string> = {
  morning: "清晨",
  dawn: "黎明",
  sunrise: "日出",
  florist: "花店",
  plaster: "灰泥",
  apron: "围裙",
  sunset: "日落",
  dusk: "黄昏",
  evening: "傍晚",
  night: "夜晚",
  noon: "正午",
  afternoon: "午后",
  midnight: "午夜",
  winter: "冬日",
  summer: "夏日",
  spring: "春日",
  autumn: "秋日",
  fall: "秋日",
  rain: "雨",
  rainy: "雨天",
  snow: "雪",
  snowy: "雪天",
  fog: "雾",
  foggy: "起雾的",
  mist: "薄雾",
  misty: "薄雾中的",
  cloud: "云",
  cloudy: "多云的",
  sky: "天空",
  sun: "阳光",
  sunlight: "阳光",
  moonlight: "月光",
  moon: "月亮",
  star: "星星",
  stars: "星空",
  wind: "风",
  breeze: "微风",
  coffee: "咖啡",
  espresso: "浓缩咖啡",
  latte: "拿铁",
  cappuccino: "卡布奇诺",
  tea: "茶",
  cup: "杯子",
  cups: "杯子",
  mug: "马克杯",
  bowl: "碗",
  plate: "盘子",
  saucer: "碟子",
  spoon: "勺子",
  kettle: "水壶",
  glass: "玻璃",
  glasses: "玻璃杯",
  bottle: "瓶子",
  jar: "罐子",
  cake: "蛋糕",
  pastry: "糕点",
  croissant: "可颂",
  bread: "面包",
  cookie: "饼干",
  cookies: "饼干",
  candy: "糖果",
  chocolate: "巧克力",
  fruit: "水果",
  orange: "橙子",
  lemon: "柠檬",
  berry: "浆果",
  berries: "浆果",
  flower: "花",
  flowers: "花朵",
  bouquet: "花束",
  plant: "植物",
  plants: "绿植",
  leaf: "叶子",
  leaves: "叶子",
  tree: "树",
  trees: "树",
  garden: "花园",
  courtyard: "庭院",
  cafe: "咖啡馆",
  café: "咖啡馆",
  shop: "小店",
  bakery: "面包店",
  kitchen: "厨房",
  room: "房间",
  table: "桌子",
  desk: "书桌",
  counter: "吧台",
  chair: "椅子",
  bench: "长椅",
  window: "窗边",
  windows: "窗",
  door: "门",
  wall: "墙",
  floor: "地面",
  street: "街道",
  alley: "小巷",
  market: "市集",
  city: "城市",
  town: "小镇",
  harbour: "港口",
  harbor: "港口",
  sea: "海",
  ocean: "海面",
  beach: "海滩",
  coast: "海岸",
  wave: "海浪",
  waves: "海浪",
  river: "河流",
  lake: "湖",
  mountain: "山",
  mountains: "群山",
  forest: "森林",
  stone: "石材",
  stones: "石头",
  limestone: "石灰岩",
  marble: "大理石",
  concrete: "混凝土",
  wood: "木",
  wooden: "木质",
  ceramic: "陶瓷",
  clay: "陶土",
  porcelain: "瓷",
  linen: "亚麻",
  cotton: "棉",
  silk: "丝绸",
  paper: "纸",
  book: "书",
  books: "书",
  candle: "蜡烛",
  lamp: "灯",
  light: "光",
  lighting: "光影",
  shadow: "影子",
  shadows: "影子",
  steam: "热气",
  smoke: "烟",
  pour: "注入",
  pouring: "正在注入",
  drip: "滴落",
  dripping: "滴落",
  splash: "水花",
  hand: "手",
  hands: "双手",
  barista: "咖啡师",
  person: "人物",
  people: "人群",
  woman: "女子",
  man: "男子",
  girl: "女孩",
  boy: "男孩",
  child: "孩子",
  cat: "猫",
  dog: "狗",
  bird: "鸟",
  horse: "马",
  studio: "工作室",
  product: "产品",
  packaging: "包装",
  label: "标签",
  box: "盒子",
  bag: "袋子",
  ribbon: "丝带",
  gift: "礼物",
  christmas: "圣诞",
  festival: "节日",
  birthday: "生日",
  wedding: "婚礼",
  camera: "镜头",
  shot: "画面",
  frame: "画面",
  scene: "画面",
  view: "景色",
  detail: "细节",
  texture: "质感",
  mood: "氛围",
  calm: "平静",
  quiet: "安静",
  soft: "柔和",
  warm: "温暖",
  cold: "清冷",
  cool: "清冷",
  dark: "暗调",
  bright: "明亮",
  minimal: "极简",
  minimalist: "极简",
  cinematic: "电影感",
  editorial: "杂志感",
  rustic: "质朴",
  vintage: "复古",
  modern: "现代",
  cozy: "温暖",
  cosy: "温暖",
  gentle: "轻柔",
  black: "黑色",
  white: "白色",
  blue: "蓝色",
  red: "红色",
  green: "绿色",
  yellow: "黄色",
  gold: "金色",
  golden: "金色",
  silver: "银色",
  grey: "灰色",
  gray: "灰色",
  brown: "棕色",
  pink: "粉色",
  purple: "紫色",
  cream: "奶油色",
  beige: "米色",
  sand: "沙色",
  matte: "哑光",
  glossy: "亮面",
  empty: "空无一人的",
  alone: "独处的",
  pendant: "吊灯",
  overhead: "俯拍",
  drizzle: "细雨",
  puddle: "水洼",
  reflection: "倒影",
  glow: "微光",
  neon: "霓虹",
  neonlights: "霓虹灯",
  raindrops: "雨滴",
  droplet: "水珠",
  droplets: "水珠",
  condensation: "凝结的水珠",
  ice: "冰",
  iced: "冰的",
  hot: "热的",
  fresh: "新鲜的",
  homemade: "手作",
  handmade: "手作",
  baker: "烘焙师",
  chef: "厨师",
  pourer: "手冲",
  beam: "一束",
  beams: "光束",
  interior: "室内",
  exterior: "室外",
  facade: "外立面",
  sign: "招牌",
  menu: "菜单",
  notebook: "笔记本",
  pen: "笔",
  letter: "信件",
  envelope: "信封",
  bike: "自行车",
  bicycle: "自行车",
  train: "火车",
  tram: "电车",
  ferry: "渡轮",
  boat: "小船",
  umbrella: "伞",
  coat: "外套",
  scarf: "围巾",
  shoes: "鞋子",
  hat: "帽子",
  watch: "手表",
  ring: "戒指",
  necklace: "项链",
  perfume: "香水",
  soap: "香皂",
  towel: "毛巾",
  bed: "床",
  pillow: "枕头",
  blanket: "毯子",
  morninglight: "晨光",
};

const SKIP = new Set(
  "a an the and or but with without of in on at by for from to into onto over under above below through across against between among during before after about around near next beside behind front back inside outside our your their its his her my this that these those some any one two three a's is are was were be been being as it its there here very more most just only also too than then so such own same other another each every both few many much".split(
    " ",
  ),
);

function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9\u00c0-\u024f\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Returns a Chinese rendering of an English description, or null when nothing
 * recognisable could be translated.
 */
type Piece = { zh: string; kind: "noun" | "adj" | "other" };

const ADJ = new Set(
  "quiet calm soft warm cold cool dark bright minimal minimalist cinematic editorial rustic vintage modern cozy cosy slow gentle empty alone matte glossy fresh homemade handmade foggy misty rainy snowy cloudy iced hot slow".split(" "),
);

function kindOf(token: string, zh: string): Piece["kind"] {
  if (ADJ.has(token) || zh.endsWith("的")) return "adj";
  return "noun";
}

/**
 * Returns a Chinese rendering of an English description, or null when nothing
 * recognisable could be translated. Words are kept in the order they appear.
 */
export function englishToChinese(prompt: string): string | null {
  const text = normalize(prompt);
  if (!text) return null;
  const phrases = [...PHRASES].sort((a, b) => b[0].length - a[0].length).map(([phrase, zh]) => ({
    needle: normalize(phrase),
    zh,
  }));

  const pieces: Piece[] = [];
  let i = 0;
  const src = text;
  while (i < src.length) {
    if (src[i] === " " || src[i] === "-") { i++; continue; }
    let hit: { needle: string; zh: string } | null = null;
    for (const phrase of phrases) {
      if (!phrase.needle) continue;
      if (src.startsWith(phrase.needle, i)) {
        const beforeOk = i === 0 || src[i - 1] === " " || src[i - 1] === "-";
        const end = i + phrase.needle.length;
        const afterOk = end === src.length || src[end] === " " || src[end] === "-";
        if (beforeOk && afterOk && (!hit || phrase.needle.length > hit.needle.length)) hit = phrase;
      }
    }
    if (hit) {
      pieces.push({ zh: hit.zh, kind: hit.zh === "俯拍" ? "other" : "noun" });
      i += hit.needle.length;
      continue;
    }
    let j = i;
    while (j < src.length && src[j] !== " " && src[j] !== "-") j++;
    const token = src.slice(i, j);
    i = j;
    if (!token || SKIP.has(token) || /^\d+$/.test(token)) continue;
    const zh = WORDS[token];
    if (!zh) continue;
    pieces.push({ zh, kind: MAT.has(token) ? "adj" : kindOf(token, zh) });
  }

  const unique: Piece[] = [];
  for (const piece of pieces) {
    if (unique.some((item) => item.zh === piece.zh)) continue;
    unique.push(piece);
  }
  const kept = unique.slice(0, 8);
  if (!kept.length) return null;

  // Glue a run of adjectives onto the noun that follows.
  const groups: string[] = [];
  let k = 0;
  while (k < kept.length) {
    const run: string[] = [];
    while (k < kept.length && kept[k]!.kind === "adj") {
      let word = kept[k]!.zh;
      if (word.endsWith("的")) word = word.slice(0, -1);
      run.push(word);
      k++;
    }
    if (k < kept.length) {
      const noun = kept[k]!.zh;
      k++;
      groups.push(run.length ? run.join("") + "的" + noun : noun);
    } else if (run.length) {
      groups.push(run.join(""));
    }
  }
  if (groups.length === 1) return groups[0]!;
  return groups.join("，");
}

export function chineseLead(prompt: string): string {
  const translated = englishToChinese(prompt);
  if (translated) return translated;
  return "工作室里的这一刻";
}
