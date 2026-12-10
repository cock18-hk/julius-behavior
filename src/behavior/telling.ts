const PLACES: [RegExp, string][] = [
  [/客廳|living room/i, '客廳'],
  [/房間|bedroom/i, '房間'],
  [/廁所|洗手間|bathroom|washroom|\btoilet\b/i, '廁所'],
  [/課室|classroom/i, '課室'],
  [/走廊|corridor|hallway/i, '走廊'],
  [/操場|playground/i, '操場'],
  [/港鐵|\bmtr\b|地鐵/i, '港鐵'],
  [/小巴|minibus/i, '小巴'],
  [/巴士|\bbus\b/i, '巴士'],
  [/茶樓|酒樓|yum cha/i, '茶樓'],
  [/飯堂|canteen/i, '飯堂'],
  [/火鍋|hot\s*pot/i, '火鍋'],
  [/商場|\bmall\b|shopping centre|shopping center/i, '商場'],
  [/街市|wet market|\bmarket\b/i, '街市'],
  [/診所|clinic/i, '診所'],
  [/理髮|haircut|barber|\bsalon\b/i, '理髮'],
  [/車上|私家車|in the car|\bcar\b/i, '車上'],
  [/屋企|在家|at home|\bhome\b/i, '屋企'],
]
const PEOPLE: [RegExp, string][] = [
  [/媽咪|媽媽|mommy|mummy|\bmum\b|\bmom\b|\bmother\b|\bmama\b/i, '媽媽'],
  [/爹哋|爸爸|daddy|\bdad\b|\bpapa\b/i, '爸爸'],
  [/家姐|姐姐/i, '姐姐'],
  [/細佬|弟弟/i, '弟弟'],
  [/細妹|妹妹/i, '妹妹'],
  [/哥哥/i, '哥哥'],
  [/老師|\bteacher\b/i, '老師'],
  [/同學|classmate/i, '同學'],
  [/親戚/i, '親戚'],
  [/公公/i, '公公'],
  [/婆婆|grandma|granny/i, '婆婆'],
  [/爺爺|grandpa/i, '爺爺'],
  [/奶奶/i, '奶奶'],
  [/陌生人|stranger/i, '陌生人'],
]
const BODIES: [RegExp, string][] = [
  [/肚肚餓|肚餓|好餓|hungry|starving|餓/i, '肚餓'],
  [/冇瞓|沒睡|眼瞓|瞓得少|瞓唔着|did not sleep|didn't sleep|no sleep|sleepy/i, '冇瞓好'],
  [/唔舒服|不舒服|uncomfortable|unwell|\bpain\b|\bhurt\b|痛/i, '痛或不舒服'],
  [/太熱|好熱|濕衫|濕身|too hot|very hot|好 hot|wet clothes/i, '太熱或濕'],
  [/屙尿|屙屎|想去廁所|要去廁所|想去 ?toilet|\bpee\b|\bpoo\b|\bwee\b/i, '想去廁所'],
]
const EVENTS: [RegExp, string][] = [
  [/停打機|關機|停電腦|熄機|收埋機|打機唔得|停平板|關平板|收平板|收起平板|關 ?ipad|停 ?ipad|收 ?ipad|收起 ?ipad|關 ?tablet|停 ?tablet|turn off(?: the)? (ipad|tablet|computer|game)|switch off(?: the)? (ipad|tablet)|stop(?: the)? (ipad|tablet|game|computer)|no more (ipad|tablet|game)/i, '孩子打緊機，我叫孩子關機'],
  [/收玩具|put away the toys|pack up the toys|tidy the toys/i, '收玩具'],
  [/沖涼|洗澡|\bshower\b|\bbath\b/i, '沖涼'],
  [/食飯|吃飯|開飯|\bdinner\b|\blunch\b/i, '食飯'],
  [/出門|出街|going out|go out/i, '出門'],
  [/做功課|功課|作業|\bhomework\b/i, '功課'],
  [/零食|\bsnack\b/i, '零食'],
  [/轉場|轉去|轉活動|\btransition\b/i, '轉去下一件'],
]
const EMOTIONS: [RegExp, string][] = [
  [/喊|哭|\bcry(?:ing)?\b|\bcried\b/i, '喊'],
  [/推|\bpush(?:ed)?\b/i, '推'],
  [/掉|掟|扔|\bthr(?:ow|ew)\b/i, '掉'],
  [/掩耳|cover (?:his |her |their )?ears/i, '掩耳'],
  [/嬲|\bangry\b|\bmad\b/i, '嬲'],
  [/打人|打咗|打我|打佢|\bhit (?:me|him|her|them)\b/i, '打'],
]

export type Telling = {
  lead: string
  story: string
  place: string
  people: string
  body: string
  emotion: string
  after: string
}

export function knownEvent(text: string): boolean {
  const value = text.trim()
  return EVENTS.some(([, label]) => label === value)
}

export function readTelling(text: string): Telling {
  const story = text.trim()
  const event = EVENTS.find(([pattern]) => pattern.test(story))?.[1] ?? ''
  const sentence = story.split(/[。！？.!?\n]/).map((item) => item.trim()).find(Boolean) ?? story.slice(0, 40)
  const lead = event || sentence
  const place = PLACES.find(([pattern]) => pattern.test(story))?.[1] ?? ''
  const people = [...new Set(PEOPLE.filter(([pattern]) => pattern.test(story)).map(([, label]) => label))].join('、')
  const body = BODIES.find(([pattern]) => pattern.test(story))?.[1] ?? ''
  const emotion = EMOTIONS.filter(([pattern]) => pattern.test(story)).map(([, label]) => `孩子${label}`).join('、')
  const after = story.split(/之後|然後|跟住|完咗|完了|after that|and then|\bthen\b/i).slice(1).join('').trim()
  return { lead, story, place, people, body, emotion, after }
}
