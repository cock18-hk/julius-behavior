import { useState } from 'react'
import './App.css'

type CheckItem = { domain: string; text: string }

const checks: Record<string, CheckItem[]> = {
  '18個月': [
    { domain: '溝通', text: '會講至少 3 個單詞，例如「媽」「餅」' },
    { domain: '溝通', text: '聽到自己個名會有反應' },
    { domain: '社交', text: '會指住嘢俾你睇，一齊望' },
    { domain: '認知遊戲', text: '會疊兩層積木' },
    { domain: '動作', text: '自己行得穩' },
    { domain: '聽力', text: '聽到聲音會轉頭望' },
    { domain: '視力', text: '見到細粒嘢會去執' },
  ],
  '2歲': [
    { domain: '溝通', text: '會講兩個詞嘅組合，例如「要餅」' },
    { domain: '溝通', text: '會用手指指住想要嘅嘢' },
    { domain: '社交', text: '會望住你笑，對視' },
    { domain: '認知遊戲', text: '會玩假裝遊戲，例如餵公仔' },
    { domain: '動作', text: '行得穩，可以扶住上樓梯' },
    { domain: '自理', text: '會用匙羹食嘢' },
    { domain: '聽力', text: '喺另一個房叫佢，佢聽到' },
    { domain: '視力', text: '會跟住郁嘅嘢望' },
  ],
  '3歲': [
    { domain: '溝通', text: '會講三個詞嘅句子' },
    { domain: '溝通', text: '答到「你叫咩名」' },
    { domain: '社交', text: '會同其他小朋友一齊玩' },
    { domain: '社交', text: '識輪流，等得' },
    { domain: '認知遊戲', text: '聽得明簡單故事' },
    { domain: '動作', text: '畫到圓形，雙腳跳' },
    { domain: '聽力', text: '細聲講嘢都聽得明' },
    { domain: '視力', text: '認到圖畫入面嘅嘢係咩' },
  ],
  '4歲': [
    { domain: '溝通', text: '會講完整句子，講到今日發生咩事' },
    { domain: '社交', text: '會玩有規則嘅合作遊戲' },
    { domain: '認知遊戲', text: '數到 10，認到顏色' },
    { domain: '動作', text: '單腳企幾秒，跳到' },
    { domain: '自理', text: '自己著到簡單衫褲' },
    { domain: '自理', text: '自己去到廁所' },
    { domain: '聽力', text: '唔使望住你把口都聽得明' },
    { domain: '視力', text: '認到顏色同簡單形狀' },
  ],
  '5–6歲': [
    { domain: '溝通', text: '講故事有次序，人哋聽得明' },
    { domain: '社交', text: '識用講嘅表達感受，唔係郁手' },
    { domain: '認知遊戲', text: '可以專心聽書 10 分鐘' },
    { domain: '認知遊戲', text: '寫到自己個名' },
    { domain: '自理', text: '自己執書包，睇時間表' },
    { domain: '自理', text: '食飯、沖涼基本自己做' },
    { domain: '聽力', text: '嘈嘅環境都聽到指令' },
    { domain: '視力', text: '認到字母同簡單中文字' },
  ],
}

type Answer = 'yes' | 'sometimes' | 'no'
type Situation = { when: string; whenNot: string }
type SometimesDetail = { item: string; when: string; whenNot: string }
type SavedCheck = { date: string; age: string; missed: string[]; sometimes?: string[]; sometimesDetail?: SometimesDetail[] }

function itemLine(items: CheckItem[]) {
  return items.map((m) => `${m.domain}：${m.text}`).join('；')
}

const RECORDS_KEY = 'sen-check-records'
const CONTEXT_KEY = 'sen-sometimes-context'
const NOTES_KEY = 'sen-parent-notes'
const CONCERNS_KEY = 'sen-parent-concerns'
const TRIED_KEY = 'sen-parent-tried'
const ASKED_KEY = 'sen-parent-asked'

const FEEDBACK_URL =
  'https://docs.google.com/forms/d/e/1FAIpQLSdGTglqdimtNw7xSjySM3lKn-nDvNH44y61kIoaYX_KUVTOTQ/viewform'

const SHARE_URL =
  'https://wa.me/?text=' +
  encodeURIComponent(
    'JULIUS：懷疑小朋友有發展問題？觀察、評估、管教，一步一步嚟。廣東話寫成，唔使裝 app、唔使登記。\n' +
      (typeof window !== 'undefined' ? window.location.href : ''),
  )

const official = [
  {
    date: '2024年8月9日',
    who: '教育局',
    name: '行為篇：記一次看得到的事',
    text: '記低日期、時間、地點，同埋看得到的動作、場合、幾耐。自傷或者當刻危險，不要當沒看見。',
    href: 'https://parent.edcity.hk/zh-hant/inclusive/post/53a2b854903443b92c000000/',
  },
  {
    date: '2022年1月',
    who: '衞生署',
    name: '如何協助自閉症譜系的學齡孩子',
    text: '將要轉的事，事先講。太嘈、太光，先減低。這頁唔判斷孩子算唔算合理。',
    href: 'https://www.dhcas.gov.hk/file/factsheetII/tc/Factsheet_II_ASD_School_Age_TC_2201.pdf',
  },
  {
    date: '2021年7月',
    who: '衞生署',
    name: '如何協助專注力不足的孩子（行為）',
    text: '先記在哪、幾時、當時什麼情況、你做了什麼。指示一句，講具體要做的事。',
    href: 'https://www.dhcas.gov.hk/file/factsheetII/tc/Factsheet_II_ADHD_Behavioral_Management_TC_2107.pdf',
  },
  {
    date: '2022年9月27日',
    who: '教育局',
    name: '注意力不足／過度活躍症家長錦囊',
    text: '做功課的位子固定。一句講做什麼，例如「關電視，開始做功課」。長的工作中間有休息。',
    href: 'https://sense.edb.gov.hk/uploads/content/adhd/3.2023/Chinese_TC_No.19-24/22_ADHDP1_CHI_27.9.2022r.pdf',
  },
  {
    date: '2022年12月15日',
    who: '教育局',
    name: '如何培育有讀寫困難的子女',
    text: '懷疑就告訴學校裡負責特殊教育支援的老師、班主任或社工。這頁不是評估。',
    href: 'https://sense.edb.gov.hk/uploads/content/parent%20resource/chi%26eng/4_SPLD_CHI_15.12.2022.pdf',
  },
]

const concerns = [
  { icon: '📣', text: '叫佢名好多時冇反應' },
  { icon: '👀', text: '好少眼神接觸' },
  { icon: '👉', text: '唔會指嘢俾人睇' },
  { icon: '💬', text: '講嘢慢過同齡小朋友' },
  { icon: '🔁', text: '成日重複人哋嘅說話' },
  { icon: '🧏', text: '好似聽唔明指令' },
  { icon: '🧒', text: '唔鍾意同其他小朋友玩' },
  { icon: '🪑', text: '好難坐定定' },
  { icon: '⚡', text: '成日衝來衝去，唔怕危險' },
  { icon: '🔊', text: '怕聲，嘈會摀耳仔' },
  { icon: '👕', text: '對衫褲質料好挑剔' },
  { icon: '🍚', text: '挑食好嚴重' },
  { icon: '😴', text: '瞓覺差，好難入睡' },
  { icon: '😤', text: '情緒一爆就好難收' },
  { icon: '🔄', text: '一轉活動就喊' },
  { icon: '🤸', text: '動作唔協調，成日撞倒嘢' },
  { icon: '🧥', text: '著衫、食飯呢啲自理慢' },
  { icon: '🧱', text: '鍾意排列物件多過玩' },
]

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

const assessmentPaths = [
  {
    icon: '🏥',
    name: '衛生署母嬰健康院',
    cost: '免費',
    text: '最穩陣嘅第一站。護士做初步檢查，有需要會轉介去兒童體能智力測驗中心做全面評估。全港 18 區都有。',
  },
  {
    icon: '🧑‍⚕️',
    name: '家庭醫生或兒科醫生',
    cost: '診金',
    text: '最快見到嘅專業人士。講出你嘅觀察，請醫生寫轉介信去兒童體能智力測驗中心或公立醫院兒科。',
  },
  {
    icon: '🔎',
    name: '私家跨專業評估',
    cost: '自費',
    text: '輪候最快。揀嘅時候問清楚：係咪全面評估（涵蓋智力、語言、動作、社交、適應）？有冇書面報告？淨做單一項就唔係全面。',
  },
]

const afterAssessment = [
  {
    icon: '🏫',
    name: '學校裡負責特殊教育支援的老師',
    text: '學校叫這位做特殊教育需要統籌主任。帶埋評估報告約佢傾。問清楚：學校而家有咩支援？我小朋友喺邊一層支援？',
  },
  {
    icon: '🤝',
    name: '非牟利機構（協康會、耀能協會等）',
    text: '按報告建議參加訓練班、家長課程。等公立服務期間，呢度通常快啲開始。',
  },
  {
    icon: '🎯',
    name: '單項治療（言語、職業、物理治療等）',
    text: '報告話你知重點喺邊，先至揀邊科。唔使自己估——睇漏咗，時間就用錯咗。',
  },
]

const attempts = [
  {
    icon: '🗯️',
    text: '鬧佢、罰佢、嚇佢',
    why: '當刻可能停一陣——但停嘅原因係驚，唔係明。長遠三個副作用：佢學你用鬧罰解決問題、佢將嘢收埋瞞住你做、你哋關係變差——而關係正正係管教嘅本錢。',
    instead: '當刻少說話、保安全；過咗先教「下次可以點做」，佢做到嗰刻即刻讚。',
  },
  {
    icon: '📢',
    text: '同佢講道理',
    why: '佢激動嗰陣，個腦處理唔到道理——唔係唔聽，係聽唔入。',
    instead: '道理留返佢平靜嗰陣先講，一次一句，講完就停。',
  },
  {
    icon: '🍬',
    text: '用獎品氹',
    why: '爆發當刻先攞獎品出嚟，等於獎勵緊「喊」——佢學到喊就有嘢，越氹越爆。獎跟錯行為，就係咁樣養大個問題。',
    instead: '獎要跟住你想要嘅行為：規則事前講定，佢做到嗰一刻即刻讚、即刻獎，讚得具體。',
  },
  {
    icon: '⛔',
    text: '沒收嘢、罰企',
    why: '後果要有效有三個條件：即時、短、有關連。沒收嘅嘢同行為冇關、罰企又長——佢連唔到「我做錯咗咩」，淨係記得嬲。',
    instead: '整亂咗，一齊執返好；打人就用下面嘅冷靜時間。講明原因，完咗唔翻舊賬。',
  },
  {
    icon: '🙈',
    text: '唔理佢',
    why: '如果佢係想你望住佢，唔理有時有用；但如果係聲、光、觸摸太多，或者佢未識講，唔理會令佢更崩。',
    instead: '先問自己「佢想用行為話我知咩」，先至揀回應方法。',
  },
  {
    icon: '🎈',
    text: '轉移視線',
    why: '短期有效，但次次都用，佢永遠冇機會學識面對。',
    instead: '留返緊急先用。平時用預告（「再玩五分鐘」）同逐步練習。',
  },
  {
    icon: '🕊️',
    text: '好聲好氣勸，但最後都係就咗佢',
    why: '間唔中就一次，係最強嘅訓練——佢唔知邊次會成功，所以次次都試到底（同賭錢同一個原理）。你嘅溫柔佢收到，但「堅持得耐就有」佢都收到。',
    instead: '語氣溫柔，界線企穩：「我知你想要，但係唔得。我陪你。」次次都一樣。',
  },
  {
    icon: '📅',
    text: '堅持咗一兩日，冇效就放棄',
    why: '行為改變頭幾日好多時仲會差咗——唔係方法錯，係佢喺度試「以前得，而家再勁啲得唔得」。呢個係必經階段，一般兩至三個禮拜先開始見效。',
    instead: '揀一個方法，全家人一致做兩至三星期，先至評估有冇效。',
  },
]

const tools = [
  {
    icon: '🍎',
    title: '發爛之前，先問三條問題',
    steps: [
      '肚餓？攰？壓力大？呢三樣未搞掂，教咩、鬧咩都冇用。',
      '黃昏最易爆——因為又餓又攰。放學後、瞓前係高危時段。',
      '先滿足需要：食啲嘢、唞一陣，先至講規矩。',
      '如果佢長期喺某個時段爆，咁係規律，唔係曳——提早安排食同休息。',
    ],
    note: '行為背後有原因。基本需要未滿足嗰陣，佢冇能力聽你講。',
  },
  {
    icon: '🔎',
    title: '搵出佢想話你知咩（之前、當刻、之後）',
    steps: [
      '記低三樣——之前：發生咩事？邊度？有咩人？你講咗咩？',
      '當刻：佢具體做咗咩？喊、打、走、攞？',
      '之後：你點反應？佢最後得到咩、避開咗咩？',
      '記幾次，規律會浮現：佢想攞嘢？想你陪？定想走？',
      '方法跟住佢想講嘅嘢：想走嘅，教佢講「我想休息」；想你陪嘅，唔好等佢喊先陪。',
    ],
    note: '呢啲紀錄可以寫喺第 1 步嘅筆記度，評估嗰陣專業人士直接用得。',
  },
  {
    icon: '🌟',
    title: '貼紙表，點貼先有效',
    steps: [
      '一次淨係追一個目標，目標要具體：「自己著鞋」，唔係「乖」。',
      '做到即刻貼，唔好等到夜晚——拖太耐，佢連唔返係邊個行為。',
      '一開始要易儲：三個貼紙就有獎。成功咗先慢慢加難。',
      '獎品要跟佢而家嘅興趣——獎品會失效，要定期換。',
      '唔好扣貼紙。扣會令佢放棄成個制度。',
    ],
    note: '貼紙表做咗一排冇效？多數係目標太多、獎太遲、或者儲太耐。',
  },
  {
    icon: '🪑',
    title: '冷靜時間，唔係罰企',
    steps: [
      '原理：帶離「有嘢玩、有人睇」嘅地方——唔係羞辱佢。',
      '短：每歲大約一分鐘（四歲就四分鐘）。',
      '期間唔好鬧、唔好講道理——靜。',
      '完咗唔好翻舊賬，返去原來嘅活動。',
      '攻擊、打人先至用。佢唔開心、驚嗰陣唔啱用。',
    ],
    note: '如果佢好享受這段安靜時間（例如佢本來就想走），咁對佢嚟講係獎勵，唔係後果——先用「之前、當刻、之後」諗清楚。',
  },
  {
    icon: '😨',
    title: '佢無端端怕某啲嘢？唔好逼',
    steps: [
      '怕，好多時係學返嚟：打針痛，之後見白袍都喊；俾狗追過，之後怕晒所有狗。',
      '唔係曳，係身體記住咗。',
      '幫法係逐步接觸：由佢頂得順嘅最細步開始（怕狗：睇相 → 睇片 → 遠遠睇 → 慢慢行近）。',
      '唔好一次過逼佢面對最驚嗰樣。要專業人士陪住先安全，自己亂用多數更驚。',
    ],
    note: '每一步都喺佢放鬆嘅狀態下做，急唔嚟。',
  },
]

const faqs = [
  {
    q: '會唔會大個就自然好？',
    a: '有啲小朋友會慢慢追返上嚟，但冇人保證。2 至 6 歲留意得早，支援來得及。做個檢查唔會蝕底：冇事，你安心；有事，你贏咗時間。',
  },
  {
    q: '係咪我教得唔好？',
    a: '唔係。發展差異唔係父母造成嘅。你而家留意到、開始搵資料，已經係幫緊佢。',
  },
  {
    q: '評估會唔會幫小朋友貼標籤？',
    a: '評估嘅目的係搵到合適嘅支援，唔係貼標籤。每個小朋友都有強弱項，知道佢需要咩，先至教得啱。',
  },
  {
    q: '公營評估要輪幾耐？',
    a: '視乎地區同服務，可能幾個月至更長。所以一邊輪候，一邊可以用下面「屋企可以點做」嘅方法開始幫小朋友，唔使乜都唔做咁等。',
  },
  {
    q: '點解唔直接搵言語治療／職業治療？',
    a: '因為你見到嘅情況，未必就係原因。講嘢慢，可能係聽力、未聽明說話，或者整體發展慢。去單一部門，淨係睇到佢嗰一科。先做全面評估，一隊專業睇晒，報告會話你知邊方面最需要幫，時間先唔會用錯。',
  },
]

const problems = [
  {
    icon: '😤',
    title: '一唔順意就喊到停唔到',
    keywords: '發脾氣 喊 尖叫 打人 咬人 踢人 發爛 情緒 失控 撞頭',
    steps: [
      '當刻：行近，蹲低，少講嘢。一句就夠：「你好嬲，媽媽喺度。」',
      '佢最激動嗰陣，唔好講道理、唔好鬧、唔好即刻屈服。',
      '安全第一：搬開危險嘢，靜靜哋陪住，等個浪過咗。',
      '過咗先傾：「頭先你想要乜？下次可以點講？」',
    ],
    note: '爆發唔係曳，係佢未識處理感受。你先穩，佢先學到穩。想搵出佢點解爆，用下面「之前、當刻、之後」記低。',
    stepFix: [
      { fail: '有啲小朋友激動嗰陣，你埋身佢仲更激——佢需要嘅係空間，唔係陪伴。', fix: '退後兩步，佢睇到你但唔逼佢。唔出聲都得，睇住安全就得。' },
      { fail: '忍唔住加多句「乖啦」「唔好喊」——呢啲已經係講道理，佢聽唔入。', fix: '真係唔出聲。自己忍唔住就數呼吸，等個浪過咗先算。' },
      { fail: '次次爆超過十五分鐘、一日幾次、或者會整親自己（撞頭、咬手）——唔係普通發爛。', fix: '記低每次爆幾耐、咩事觸發。呢個規律要帶去評估，唔使自己硬食。' },
      { fail: '佢太細個或者未夠語言，答唔到「你想要乜」，問等於白問。', fix: '你幫佢講：「頭先你係想要餅。」再示範一句佢講到嘅：「下次講『要餅』。」' },
    ],
  },
  {
    icon: '🍚',
    title: '挑食、唔肯食飯',
    keywords: '食飯 唔食 揀飲擇食 餵飯 零食 嘔 吞 蔬菜 肉',
    steps: [
      '固定食飯時間同座位，20–30 分鐘就完，唔好拉長。',
      '份量細啲，食完再加，成功感先會嚟。',
      '新食物擺喺隔離就得，唔逼食——見得多先肯試。',
      '唔好用甜品做交易，唔好追住餵。',
      '佢自己食到，讚具體：「你自己攞匙羹食，叻。」',
    ],
    note: '如果連質感都完全接受唔到（例如唔肯吞有渣嘅嘢），記低佢，評估時講俾專業聽。',
    stepFix: [
      { fail: '時間一到收嘢，佢喊，你心軟開返——佢學到「喊可以推翻規矩」。', fix: '收就真係收。兩餐之間冇零食，下一餐佢自然餓啲、肯食啲。' },
      { fail: '份量已經好細都唔肯食——可能唔係量嘅問題，係質感同味道接受唔到。', fix: '由佢肯食嘅嘢入手改少少（煎蛋變炒蛋），每次改一樣，慢慢擴闊。' },
      { fail: '擺咗幾個禮拜，佢都當啲新食物冇到。', fix: '新食物見十幾次先肯試係正常。俾佢幫手洗、擺碟——肯摸、肯聞，已經係進展。' },
      { fail: '你一個人守，但屋企其他人照餵照氹——規矩即刻崩。', fix: '先同屋企人傾好同一套做法，邊個睇餐都一樣規矩。' },
      { fail: '讚極都唔食，越嚟越瘦、或者吞都吞唔到。', fix: '唔再係行為問題，可能係口腔肌肉或感官。記低佢肯食嘅質地清單，評估時提出。' },
    ],
  },
  {
    icon: '😴',
    title: '唔肯瞓覺',
    keywords: '瞓覺 失眠 夜晚 半夜 起身 噩夢 發夢 攰 賴床',
    steps: [
      '每日同一個睡前程序：沖涼 → 刷牙 → 講故仔 → 熄燈。次序唔變。',
      '睡前一個鐘唔玩平板、電視。',
      '房間暗、靜、涼快。',
      '佢出房，靜靜哋帶返入去，唔傾偈、唔好玩，重複幾次都一樣。',
    ],
    note: '要堅持一至兩個禮拜先見效，半途放棄就重新嚟過。',
    stepFix: [
      { fail: '程序有做，但做嗰陣全家都好趕、好忟——佢收到嘅係緊張，唔係放鬆。', fix: '程序提早半個鐘開始，慢住做。你慢，佢先慢得落。' },
      { fail: '好難戒，因為平時係靠電視「氹」佢安靜。', fix: '換低刺激嘅嘢：聽故仔、砌簡單拼圖。頭幾晚會嘈啲，頂得住先過到。' },
      { fail: '環境乜都啱，佢都係碌一兩個鐘。', fix: '睇日間：係咪瞓太多、放電唔夠？下晝三四點後唔好再瞓，日間多啲戶外跑。' },
      { fail: '帶返入去十幾次佢都仲出嚟，你攰到破例陪瞓——一夜回到起點。', fix: '第一晚出嚟廿次係正常。邊晚破例，就等於話佢知「堅持耐啲就有」。' },
    ],
  },
  {
    icon: '🚽',
    title: '戒片好難',
    keywords: '廁所 片 尿片 濑尿 濑屎 大便 小便 如廁 痾',
    steps: [
      '先等信號：片乾爽兩個鐘、會講或會指、對廁所有興趣，先開始。',
      '固定時間帶佢坐：起身後、食完飯、瞓覺前。',
      '坐到就讚；濑咗唔好鬧，靜靜哋換咗就算。',
      '廁所貼步驟圖，俾佢跟住做。',
    ],
    note: '可以配埋下面嘅貼紙表，一次淨係追一個目標。五歲後仍完全控制唔到，記低佢，評估時提出。',
    stepFix: [
      { fail: '等咗好耐信號都未出現，隔籬屋細佬都戒咗，你好急。', fix: '每個小朋友時間表唔同，四歲前未 ready 唔係慢。硬開始，反而拉長成件事。' },
      { fail: '一叫坐廁所就喊、掙扎。', fix: '唔逼坐。先著住褲坐喺廁板玩一分鐘，習慣咗先除褲。坐到一分鐘已經要讚。' },
      { fail: '佢明明識，但玩得太投入就瀨；或者喺學校瀨、屋企唔瀨。', fix: '玩得投入會唔記得係正常，定時提佢去。問老師學校點處理，兩邊做法對齊。' },
      { fail: '圖貼咗，佢當冇到。', fix: '你照住圖講出聲做一次，之後次次指住圖問「下一步係咩」——圖係一齊用，唔係佢自己識睇。' },
    ],
  },
  {
    icon: '🛒',
    title: '出街衝走、唔肯拖手',
    keywords: '出街 衝 走甩 走失 拖手 危險 馬路 唔聽指令 走開',
    steps: [
      '出門前講定：「我哋去買嘢，要拖住手。」一句講晒。',
      '俾個任務佢：「你幫手攞住個袋。」',
      '佢一衝：即刻停低，唔好追。等佢返轉頭，先繼續行。',
      '做到拖手，即刻讚。',
    ],
    note: '人多車多嘅地方，用手帶或背囊帶——唔係羞家，係安全。想知佢點解衝（想走？想追嘢？），用下面「之前、當刻、之後」記低幾次。',
    stepFix: [
      { fail: '講極都好似聽唔明，出到去照衝。', fix: '未出門先練：喺屋企拖手行一圈，做到就讚。先喺冇誘惑嘅地方練熟。' },
      { fail: '任務攞兩分鐘就掉低唔玩。', fix: '任務要啱佢興趣：推車仔、拎住圖卡搵嘢買。唔啱興趣嘅任務等於冇任務。' },
      { fail: '佢根本唔會返轉頭，越跑越遠，唔敢唔追。', fix: '呢招只喺安全地方用（商場、公園）；馬路邊直接用手帶。佢跑走唔回頭望你，係要記低嘅觀察。' },
      { fail: '讚極佢都冇反應，讚對佢唔係獎勵。', fix: '換實際啲嘅：拖手行到前面間舖，就入去睇一分鐘佢鍾意嘅嘢。獎勵要跟佢嘅興趣。' },
    ],
  },
  {
    icon: '📺',
    title: '一關電視就發爛',
    keywords: '電視 平板 電話 手機 屏幕 打機 關機 ipad 睇片 上癮',
    steps: [
      '開之前講定規則：「睇兩集，睇完就關。」',
      '關之前 5 分鐘預告一次。',
      '用計時器——「叮」聲話關，唔係你話關。',
      '關咗即刻有下一件嘢：「關咗我哋去食生果。」',
      '佢喊都照做。幾次之後，佢就知規矩唔會變。',
    ],
    note: '預告加計時器，係將「你嘅決定」變成「時間嘅決定」，少咗拉鋸。',
    stepFix: [
      { fail: '佢口應「哦」，到時照爆——佢根本唔知「兩集」係幾耐。', fix: '細路對時間冇概念。用睇得見嘅提示：計時器、沙漏，「沙漏完就關」。' },
      { fail: '你喺廚房嗌「仲有五分鐘」，佢當冇聽到。', fix: '預告要埋身：行到佢面前，望住佢講，要佢應句「知」先算。' },
      { fail: '叮完佢嗌「仲要一集」，你一讓就破功。', fix: '響就真係關。想鬆動，事前講：「今日特別，睇三集。」規矩你定，唔係佢喊出嚟。' },
      { fail: '你提嘅下一件嘢佢冇興趣（「關咗去沖涼」唔係獎勵）。', fix: '關機後接嘅活動要佢真係鍾意：食生果、出街、玩水。' },
      { fail: '做咗成星期，次次都仲係喊到拆天。', fix: '睇下係咪次次都喺佢攰或餓嗰陣關（黃昏最易爆）。將屏幕時間搬去佢精神好嘅時段。' },
    ],
  },
  {
    icon: '🧒',
    title: '唔肯同其他小朋友玩',
    keywords: '朋友 社交 分享 搶嘢 孤獨 獨自 排隊 輪流 合作',
    steps: [
      '唔使急。先由「喺隔離各玩各」開始，已經係第一步。',
      '你示範俾佢睇：「弟弟，我哋一齊疊積木好唔好？」',
      '一開始 10 分鐘就得，慢慢加長。',
      '揀佢熟嘅活動，成功感大啲。',
      '一有互動就讚：「你俾咗架車佢，佢好開心。」',
    ],
    note: '社交係練返嚟，唔係迫返嚟。次次有好經驗，先會想再玩。',
    stepFix: [
      { fail: '佢連隔離有其他小朋友都接受唔到，一定要走。', fix: '再退後一步：先去「有人但唔使互動」嘅地方（圖書館、公園長椅），習慣咗人嘅存在先。' },
      { fail: '你示範佢齋望，一叫佢試就縮。', fix: '示範完唔好即刻叫佢做。返屋企同佢玩返同一個遊戲，你先做佢對手。' },
      { fail: '次次未到十分鐘就喊住要走。', fix: '縮到五分鐘，喺佢未爆之前就走——次次都喺開心嗰刻完，佢先想再嚟。' },
      { fail: '熟嘅活動都唔肯參與，淨係黐住你。', fix: '睇下係咪感官問題：嗰度太嘈、太多人跑。揀靜啲、人少啲嘅時段同場地。' },
      { fail: '練咗幾個月，佢對其他小朋友都仲係完全冇興趣。', fix: '唔再係「唔敢」咁簡單。記低佢（對邊個都係咁？由幾時開始？），帶去評估。' },
    ],
  },
  {
    icon: '🗣️',
    title: '問佢嘢唔答',
    keywords: '唔講嘢 唔答 沉默 問嘢 表達 寡言 唔肯講 回應',
    steps: [
      '問完，心入面數五下先再出聲——俾時間佢諗。',
      '問題簡單啲：「今日開唔開心？」好過「今日喺學校做咗啲乜？」',
      '用選擇題：「你今日食飯定食麵？」',
      '並肩做嘢嗰陣（砌圖、坐車）先傾，唔使眼對眼。',
      '佢講一句，你接住講，唔好變咗考佢。',
    ],
    note: '答唔到，好多時係組織緊，唔係唔想答。',
    stepFix: [
      { fail: '等極唔答，你忍唔住再問，變咗追問，佢更縮。', fix: '數五下冇答就唔好再問同一條。改做評論：「哦，今日你玩咗積木喎。」冇壓力先開口。' },
      { fail: '已經問到最簡單（「開唔開心？」）都唔答。', fix: '可能唔係唔想答，係答唔到。唔使用口：「開心定唔開心？指俾我睇。」指都得。' },
      { fail: '佢淨係重複你最後嗰個詞（「食麵」），其實唔係真答。', fix: '重複你個詞係重要訊號，唔係曳。記低呢個情況，評估時一定要講。' },
      { fail: '並肩做嘢佢都係靜。', fix: '你唔問嘢，淨係講你見到嘅：「架車行得好快喎。」你講得多、佢壓力少，先會接。' },
      { fail: '佢講嘅你好多時聽唔明，唔知點接。', fix: '唔使句句明。跟佢語氣接：「係呀！跟住呢？」聽唔明唔好扮明，叫佢指俾你睇。' },
    ],
  },
  {
    icon: '🧥',
    title: '朝早著衫日日嗌交',
    keywords: '著衫 朝早 出門 趕時間 換衫 鞋 襪 返學 遲到',
    steps: [
      '前一晚揀好：俾佢喺兩套入面揀一套。',
      '著衫步驟貼圖喺房：內衣 → 衫 → 褲 → 襪。',
      '早 15 分鐘開始，唔趕就唔會嘈。',
      '做漏咗唔好即刻幫，問：「下一步係咩？」',
      '自己著到，大大力讚。',
    ],
    note: '選擇權喺佢度，但選項由你定——兩件都得，件件都著得出去。配埋下面嘅貼紙表，朝早會順好多。',
    stepFix: [
      { fail: '琴晚揀好，朝早又話唔著。', fix: '揀完掛喺當眼位。朝早唔再問「著咩」，直接攞：「你琴日揀咗呢套，聽日再揀過。」' },
      { fail: '佢唔跟圖，著極都亂。', fix: '圖之外你口頭逐步提：「而家著咩？」熟咗先慢慢收口，唔好期望貼咗佢自己識。' },
      { fail: '早十五分鐘都唔夠，因為佢著一著就走咗去玩。', fix: '唔係時間問題，係專注問題。喺冇玩具嘅地方著，著完先出房。' },
      { fail: '趕時間根本等唔到佢諗「下一步」。', fix: '平日趕就幫手，星期六日先練。練習同趕時間分開——唔好喺最趕嗰陣教。' },
      { fail: '佢件衫成日著反、扣錯鈕、綁唔到鞋帶。', fix: '五歲後長期咁，可能係動作協調問題，唔係懶。記低佢，評估時提出。' },
    ],
  },
  {
    icon: '😢',
    title: '好似唔開心，但講唔出',
    keywords: '唔開心 悶悶不樂 擔心 驚 焦慮 喊 驚慌 唔願意返學',
    steps: [
      '唔好逼問「你做咩唔開心」。越逼，越收。',
      '並肩做嘢嗰陣最容易開口：坐車、砌嘢、散步。',
      '用第三者：「呢隻熊今日喺學校俾人鬧，你估佢點？」',
      '你講自己先：「我今日都有啲攰。」',
      '佢講咩，你接住先，唔好即刻教、即刻糾正。',
    ],
    note: '佢肯講，已經係信任。點回應，決定佢下次講唔講。',
    stepFix: [
      { fail: '冇逼佢，但佢連主動講都冇。', fix: '有啲小朋友唔係用口講嘅。觀察行為：食唔食得落？瞓唔瞓到？突然唔肯返學？行為係佢嘅語言。' },
      { fail: '並肩做嘢佢都係唔講。', fix: '唔使佢講。俾公仔或畫紙佢：「熊熊今日唔開心，你畫吓佢點？」有啲細路用畫講嘢。' },
      { fail: '講公仔故事佢冇反應。', fix: '用佢熟嘅真人：「表哥話今日俾同學搶嘢，你有冇試過？」越近佢生活越入到耳。' },
      { fail: '你講自己，佢冇接話。', fix: '唔使佢接。你示範緊「講感受係正常」，次數多咗，佢有一日會跟。' },
      { fail: '佢肯講你都有接，但情況持續幾星期——唔食、唔瞓、咩都唔願玩。', fix: '持續兩星期以上嘅低落，唔好再自己處理。帶埋觀察紀錄，搵醫生或心理學家。' },
    ],
  },
]

function App() {
  const [age, setAge] = useState<keyof typeof checks>('2歲')
  const [answers, setAnswers] = useState<Record<string, Answer | null>>({})
  const [contexts, setContexts] = useState<Record<string, Situation>>(() => load(CONTEXT_KEY, {}))
  const [records, setRecords] = useState<SavedCheck[]>(() => load(RECORDS_KEY, []))
  const [saved, setSaved] = useState(false)
  const [notes, setNotes] = useState<string>(() => load(NOTES_KEY, ''))
  const [picked, setPicked] = useState<string[]>(() => load(CONCERNS_KEY, []))
  const [openFaq, setOpenFaq] = useState<number | null>(null)
  const [openProblem, setOpenProblem] = useState<number | null>(null)
  const [stepHelp, setStepHelp] = useState<number | null>(null)
  const [openTool, setOpenTool] = useState<number | null>(null)
  const [query, setQuery] = useState('')
  const [tried, setTried] = useState<string[]>(() => load(TRIED_KEY, []))
  const [asked, setAsked] = useState<string[]>(() => load(ASKED_KEY, []))

  const toggleTried = (text: string) =>
    setTried((p) => {
      const next = p.includes(text) ? p.filter((t) => t !== text) : [...p, text]
      localStorage.setItem(TRIED_KEY, JSON.stringify(next))
      return next
    })

  const rememberAsked = (title: string) =>
    setAsked((p) => {
      const next = [title, ...p.filter((t) => t !== title)].slice(0, 10)
      localStorage.setItem(ASKED_KEY, JSON.stringify(next))
      return next
    })

  const forgetAsked = (title: string) =>
    setAsked((p) => {
      const next = p.filter((t) => t !== title)
      localStorage.setItem(ASKED_KEY, JSON.stringify(next))
      return next
    })

  const openAsked = (title: string) => {
    const i = problems.findIndex((p) => p.title === title)
    if (i < 0) return
    setQuery('')
    setOpenProblem(i)
    setStepHelp(null)
    requestAnimationFrame(() =>
      document.getElementById(`problem-${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
    )
  }

  const q = query.trim()
  const visible = problems
    .map((p, i) => ({ p, i }))
    .filter(({ p }) => !q || (p.title + p.keywords + p.note + p.steps.join('') + p.stepFix.map((f) => f.fail + f.fix).join('')).includes(q))

  const toggleConcern = (text: string) => {
    setPicked((p) => {
      const next = p.includes(text) ? p.filter((t) => t !== text) : [...p, text]
      localStorage.setItem(CONCERNS_KEY, JSON.stringify(next))
      return next
    })
  }

  const missed = checks[age].filter((_, i) => answers[`${age}-${i}`] === 'no')
  const sometimes = checks[age].filter((_, i) => answers[`${age}-${i}`] === 'sometimes')
  const answeredAll = checks[age].every((_, i) => answers[`${age}-${i}`] != null)

  const pickAnswer = (key: string, value: Answer) => {
    setAnswers((p) => ({ ...p, [key]: p[key] === value ? null : value }))
    setSaved(false)
  }

  const setSituation = (key: string, field: keyof Situation, value: string) => {
    setContexts((p) => {
      const next = {
        ...p,
        [key]: { when: p[key]?.when ?? '', whenNot: p[key]?.whenNot ?? '', [field]: value },
      }
      localStorage.setItem(CONTEXT_KEY, JSON.stringify(next))
      return next
    })
    setSaved(false)
  }

  const sometimesDetail: SometimesDetail[] = sometimes.map((m) => {
    const key = `${age}-${checks[age].indexOf(m)}`
    const c = contexts[key]
    return { item: `${m.domain}：${m.text}`, when: c?.when.trim() ?? '', whenNot: c?.whenNot.trim() ?? '' }
  })

  const saveCheck = () => {
    const rec: SavedCheck = {
      date: new Date().toISOString().slice(0, 10),
      age,
      missed: missed.map((m) => `${m.domain}：${m.text}`),
      sometimes: sometimes.map((m) => `${m.domain}：${m.text}`),
      sometimesDetail,
    }
    const next = [rec, ...records].slice(0, 20)
    setRecords(next)
    localStorage.setItem(RECORDS_KEY, JSON.stringify(next))
    setSaved(true)
  }

  const saveNotes = (v: string) => {
    setNotes(v)
    localStorage.setItem(NOTES_KEY, JSON.stringify(v))
  }

  const clearPortrait = () => {
    setPicked([])
    setNotes('')
    setRecords([])
    setAsked([])
    setTried([])
    setContexts({})
    setAnswers({})
    setSaved(false)
    localStorage.removeItem(CONCERNS_KEY)
    localStorage.removeItem(NOTES_KEY)
    localStorage.removeItem(RECORDS_KEY)
    localStorage.removeItem(ASKED_KEY)
    localStorage.removeItem(TRIED_KEY)
    localStorage.removeItem(CONTEXT_KEY)
  }

  return (
    <div className="app">
      <header className="top">
        <div className="brand">JULIUS</div>
        <h1>懷疑小朋友有發展問題？</h1>
        <p>好多家長都有呢一刻。唔使怕，一步一步嚟。</p>
      </header>

      <main>
        <div className="card notice">
          <p>這頁有三樣：官方特殊教育資料、一次篩查、日常可以跟住做的意見。</p>
          <p>發展只去到篩查線，唔話你知合理定不合理。</p>
          <p>2 至 6 歲留意得早，支援來得及。這裡唔係診斷。</p>
        </div>

        <div className="card step-card" id="official">
          <div className="step-head"><h2>官方說明</h2></div>
          <p className="step-text">下面幾份是教育局、衞生署給家長的說明。日期寫在文件上。這裡只摘一句可以用的。</p>
          <div className="list">
            {official.map((row) => (
              <div className="contact" key={row.href}>
                <div className="c-body">
                  <div className="c-head"><strong>{row.name}</strong></div>
                  <p>{row.who}　{row.date}</p>
                  <p>{row.text}</p>
                  <a href={row.href} target="_blank" rel="noreferrer">打開原件</a>
                </div>
              </div>
            ))}
          </div>
        </div>

        {(picked.length > 0 || notes.trim() || records.length > 0 || asked.length > 0 || tried.length > 0) && (
          <div className="card step-card portrait">
            <div className="step-head">
              <span className="num">📌</span>
              <h2>你記低咗嘅原貌</h2>
              <button type="button" className="clear portrait-clear" onClick={clearPortrait}>清除</button>
            </div>
            <p className="step-text">
              上次你見過、問過、試過嘅嘢都喺度。帶住呢個先同專業人士傾，先睇到個情況。
            </p>
            {picked.length > 0 && (
              <div className="portrait-row">
                <strong>你見過</strong>
                <span>{picked.join('、')}</span>
              </div>
            )}
            {notes.trim() && (
              <div className="portrait-row">
                <strong>你寫低</strong>
                <span>{notes.trim()}</span>
              </div>
            )}
            {records[0] && (
              <div className="portrait-row">
                <strong>最近觀察</strong>
                <span>
                  {records[0].date}　{records[0].age}　{records[0].missed.length} 項未做到
                  {(records[0].sometimes?.length ?? 0) > 0 ? `、${records[0].sometimes!.length} 項有時做到` : ''}
                </span>
                {(records[0].sometimesDetail ?? []).some((d) => d.when || d.whenNot) && (
                  <div className="portrait-detail">
                    {records[0].sometimesDetail!.filter((d) => d.when || d.whenNot).map((d) => (
                      <div key={d.item}>
                        <div>{d.item}</div>
                        {d.when && <div>做得到嘅時候：{d.when}</div>}
                        {d.whenNot && <div>做唔到嘅時候：{d.whenNot}</div>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            {asked.length > 0 && (
              <div className="portrait-row">
                <strong>你問過</strong>
                <div className="portrait-pills">
                  {asked.map((title) => {
                    const problem = problems.find((p) => p.title === title)
                    return (
                      <span key={title} className="pill">
                        <button type="button" onClick={() => openAsked(title)}>
                          {problem ? `${problem.icon} ${title}` : title}
                        </button>
                        <button type="button" className="pill-x" aria-label={`唔再記 ${title}`} onClick={() => forgetAsked(title)}>×</button>
                      </span>
                    )
                  })}
                </div>
              </div>
            )}
            {tried.length > 0 && (
              <div className="portrait-row">
                <strong>你試過</strong>
                <span>{tried.join('、')}</span>
              </div>
            )}
          </div>
        )}

        {/* 第一步 */}
        <div className="card step-card">
          <div className="step-head"><span className="num">1</span><h2>記低你見到嘅嘢</h2></div>
          <p className="step-text">
            先揀你有見過嘅情況（可揀多項），再補充細節。專業人士最需要嘅係日常觀察，唔係一次測驗。
          </p>
          <div className="chips">
            {concerns.map((c) => (
              <button
                key={c.text}
                className={`chip ${picked.includes(c.text) ? 'on' : ''}`}
                onClick={() => toggleConcern(c.text)}
              >
                <span className="chip-icon">{c.icon}</span>
                {c.text}
              </button>
            ))}
          </div>
          {picked.length > 0 && <div className="hint">揀咗 {picked.length} 項，自動記低</div>}
          <textarea
            className="notes"
            placeholder="再寫低細節：幾時開始、幾耐一次、咩情況會好啲……"
            value={notes}
            onChange={(e) => saveNotes(e.target.value)}
            rows={4}
          />
          <div className="hint">你揀過、寫過、問過嘅問題都會記喺呢部機。下次打開，最上面睇到個原貌。</div>
        </div>

        {/* 第二步 */}
        <div className="card step-card" id="check">
          <div className="step-head"><span className="num">2</span><h2>做一個簡單記錄</h2></div>
          <p className="step-text">
            揀返小朋友嘅年齡，逐項揀一個。「做到」係多數時候做得到。
            「有時做到」係做得到，只係唔穩定。揀咗呢個，寫低做得到同做唔到嘅時候——見人嗰陣，呢兩格比一個分數有用。
            「未做到」係而家做唔到。
          </p>
          <div className="ages" id="ages" role="group" aria-label="揀年齡">
            {(Object.keys(checks) as (keyof typeof checks)[]).map((a) => (
              <button key={a} className={`age ${a === age ? 'on' : ''}`} onClick={() => { setAge(a); setSaved(false) }}>
                {a}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="back-link"
            onClick={() => document.getElementById('ages')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          >
            ← 返去揀年齡
          </button>
          <div className="list">
            {checks[age].map((c, i) => {
              const key = `${age}-${i}`
              const v = answers[key]
              return (
                <div key={key} className={`check ${v === 'yes' ? 'yes' : ''} ${v === 'sometimes' ? 'sometimes' : ''} ${v === 'no' ? 'no' : ''}`}>
                  <div className="q">
                    <span className="domain">{c.domain}</span>
                    <span className="text">{c.text}</span>
                  </div>
                  <div className="ans">
                    <button className={v === 'yes' ? 'pick yes' : ''} onClick={() => pickAnswer(key, 'yes')}>做到</button>
                    <button className={v === 'sometimes' ? 'pick sometimes' : ''} onClick={() => pickAnswer(key, 'sometimes')}>有時做到</button>
                    <button className={v === 'no' ? 'pick no' : ''} onClick={() => pickAnswer(key, 'no')}>未做到</button>
                  </div>
                  {v === 'sometimes' && (
                    <div className="when">
                      <label>
                        <span>做得到嘅時候</span>
                        <input
                          value={contexts[key]?.when ?? ''}
                          placeholder="例如：喺屋企、你喺隔離、唔趕時間"
                          onChange={(e) => setSituation(key, 'when', e.target.value)}
                        />
                      </label>
                      <label>
                        <span>做唔到嘅時候</span>
                        <input
                          value={contexts[key]?.whenNot ?? ''}
                          placeholder="例如：出街、人多、趕時間"
                          onChange={(e) => setSituation(key, 'whenNot', e.target.value)}
                        />
                      </label>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
          <div className="card result">
            {!answeredAll ? (
              <span className="hint">逐項答完，先至話你知點睇今次觀察。</span>
            ) : missed.length === 0 && sometimes.length === 0 ? (
              <>而家未見到特別要留意嘅位。可以隔幾個月再睇一次。</>
            ) : missed.length === 0 ? (
              <>
                有 <strong>{sometimes.length}</strong> 項「有時做到」：{itemLine(sometimes)}。
                做得到，只係唔穩定。兩格就喺嗰項下面，見人嗰陣帶呢兩格，隔幾個月再睇一次。
              </>
            ) : missed.length === 1 ? (
              <>
                只有 <strong>1</strong> 項「未做到」：{itemLine(missed)}。
                先記低實際情況（幾時、邊度），隔幾個月再睇。如果到時仍然未做到，或者再多其他項，先帶住紀錄去下一步。
                {sometimes.length > 0 && <> 另外有 {sometimes.length} 項「有時做到」：{itemLine(sometimes)}。兩格就喺嗰項下面。</>}
              </>
            ) : (
              <>
                有 <strong>{missed.length}</strong> 項「未做到」：{itemLine(missed)}。
                多過一項，值得帶住呢個紀錄去下一步傾。呢度係觀察，唔係診斷。
                {sometimes.length > 0 && <> 另外有 {sometimes.length} 項「有時做到」：{itemLine(sometimes)}。兩格就喺嗰項下面。</>}
              </>
            )}
            <div className="save-row">
              <button className="save" onClick={saveCheck} disabled={!answeredAll || saved}>
                {saved ? '儲低咗 ✓' : '💾 儲低今次'}
              </button>
              {!answeredAll && <span className="hint">答晒全部先可以儲</span>}
            </div>
          </div>
          {records.length > 0 && (
            <div className="card history">
              <div className="h-title">
                <strong>過往紀錄</strong>
                <button className="clear" onClick={() => { setRecords([]); localStorage.removeItem(RECORDS_KEY) }}>清除全部</button>
              </div>
              {records.map((r, i) => {
                const prev = records[i + 1]
                const better = prev && r.age === prev.age && r.missed.length < prev.missed.length
                return (
                  <div key={r.date + i} className="h-row">
                    <span className="h-date">{r.date}</span>
                    <span className="h-age">{r.age}</span>
                    <span className="h-count">
                      {r.missed.length} 項未做到
                      {(r.sometimes?.length ?? 0) > 0 ? `、${r.sometimes!.length} 項有時做到` : ''}
                    </span>
                    {better && <span className="h-better">少咗，好事</span>}
                    {i === 0 && (r.missed.length > 0 || (r.sometimes?.length ?? 0) > 0) && (
                      <div className="h-detail">
                        {r.missed.length > 0 && <div>未做到：{r.missed.join('；')}</div>}
                        {(r.sometimesDetail?.length ?? 0) > 0
                          ? r.sometimesDetail!.map((d) => (
                              <div key={d.item}>
                                有時做到：{d.item}
                                {d.when && <>。做得到嘅時候：{d.when}</>}
                                {d.whenNot && <>。做唔到嘅時候：{d.whenNot}</>}
                              </div>
                            ))
                          : (r.sometimes?.length ?? 0) > 0 && <div>有時做到：{r.sometimes!.join('；')}</div>}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <div className="card step-card" id="screen">
          <div className="step-head"><h2>就一方面記錄</h2></div>
          <p className="step-text">
            觀察完，如果想就一方面再問二十題，呢度有個分數。
            結果只話你知有冇到篩查線，唔代替下面嘅全面評估。
          </p>
          <a className="save screen-go" href="assess.html">開始篩查</a>
        </div>

        {/* 第三步 */}
        <div className="card step-card">
          <div className="step-head"><span className="num">3</span><h2>先做全面評估</h2></div>
          <p className="step-text">
            唔使自己估「去邊一科」。你見到嘅同一個情況，可以有好多原因——「聽唔明指令」可能係聽力、
            語言理解、專注，或者整體發展。全面評估由一隊專業（兒科醫生、心理學家、
            言語同職業治療師等）一齊睇晒各個範疇，報告先會話你知重點喺邊。
          </p>
          <div className="sub-title">點樣去做全面評估：</div>
          <div className="list">
            {assessmentPaths.map((c) => (
              <div key={c.name} className="contact">
                <span className="c-icon">{c.icon}</span>
                <div className="c-body">
                  <div className="c-head">
                    <strong>{c.name}</strong>
                    <span className="c-cost">{c.cost}</span>
                  </div>
                  <p>{c.text}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="sub-title">攞到報告之後：</div>
          <div className="list">
            {afterAssessment.map((c) => (
              <div key={c.name} className="contact">
                <span className="c-icon">{c.icon}</span>
                <div className="c-body">
                  <div className="c-head"><strong>{c.name}</strong></div>
                  <p>{c.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 第四步：管教 */}
        <div className="card step-card">
          <div className="step-head"><span className="num">4</span><h2>管教，點做先有效？</h2></div>
          <p className="step-text">
            唔使等報告先開始。揀一條你日日面對緊嘅問題，或者打關鍵字搜尋，即刻有具體做法；
            跟住做都幫唔到，撳「逐項幫你分析」。
          </p>
          <input
            className="search"
            type="search"
            placeholder="🔍 打關鍵字，例如：咬人、電視、瞓覺……"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="搜尋問題"
          />
          {q && visible.length > 0 && <div className="hint">搵到 {visible.length} 條</div>}
          {q && visible.length === 0 && (
            <div className="card result">
              搵唔到「{q}」。試下其他關鍵字，或者將情況寫喺第 1 步，評估時問專業人士。
            </div>
          )}
          <div className="list">
            {visible.map(({ p, i }) => (
              <div key={p.title} id={`problem-${i}`} className={`faq ${openProblem === i ? 'open' : ''} ${asked.includes(p.title) ? 'asked' : ''}`}>
                <button className="faq-q" onClick={() => { setOpenProblem(openProblem === i ? null : i); setStepHelp(null); rememberAsked(p.title) }}>
                  <span><span className="p-icon">{p.icon}</span> {p.title}</span>
                  <span className="faq-arrow">{openProblem === i ? '−' : '+'}</span>
                </button>
                {openProblem === i && (
                  <div className="faq-a">
                    <ol className="steps">
                      {p.steps.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ol>
                    <div className="remember">💡 {p.note}</div>
                    <button className="help-toggle" onClick={() => setStepHelp(stepHelp === i ? null : i)}>
                      {stepHelp === i ? '▲ 收起分析' : '🔎 跟住做都幫唔到忙？逐項幫你分析'}
                    </button>
                    {stepHelp === i && (
                      <div className="step-analysis">
                        {p.steps.map((s, si) => (
                          <div key={si} className="sa-item">
                            <div className="sa-step"><span className="sa-num">{si + 1}</span><span>{s}</span></div>
                            <p><span className="a-tag">點解可能冇效</span>{p.stepFix[si].fail}</p>
                            <p><span className="a-tag go">可以點調整</span>{p.stepFix[si].fix}</p>
                          </div>
                        ))}
                        <div className="sa-end">
                          調整咗做法，全家一致做兩至三星期都仲係咁——
                          帶埋你嘅觀察紀錄，返去第 3 步做全面評估，搵出背後原因。
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>

          <div className="sub-title">試過好多方法都冇用？</div>
          <p className="step-text">
            揀返你試過嘅做法，睇下點解——多數唔係你做得錯，而係時機、一致性、獎勵唔啱，或者方法同原因唔夾：
          </p>
          <div className="chips">
            {attempts.map((a) => (
              <button
                key={a.text}
                className={`chip ${tried.includes(a.text) ? 'on' : ''}`}
                onClick={() => toggleTried(a.text)}
              >
                <span className="chip-icon">{a.icon}</span>
                {a.text}
              </button>
            ))}
          </div>
          {tried.length === 0 ? (
            <div className="hint">揀一項或多項你試過嘅做法</div>
          ) : (
            attempts
              .filter((a) => tried.includes(a.text))
              .map((a) => (
                <div key={a.text} className="analysis">
                  <div className="a-head"><span className="chip-icon">{a.icon}</span><strong>{a.text}</strong></div>
                  <p><span className="a-tag">點解多數無效</span>{a.why}</p>
                  <p><span className="a-tag go">試下咁做</span>{a.instead}</p>
                </div>
              ))
          )}
          <div className="card result">
            <strong>失效通常得四個原因</strong>
            <ol className="steps">
              <li>時機錯——教同獎都要即時。佢激動嗰陣教，等於冇教；夜晚先獎朝早嘅嘢，佢連唔返。</li>
              <li>唔一致——間唔中就一次，係最強嘅「繼續試」訓練。全家要企同一條線。</li>
              <li>未對症——佢可能想攞嘢、想走、想你陪，或者聲、光、觸摸頂唔順。用下面「之前、當刻、之後」記低幾次，方法先會啱。</li>
              <li>獎唔啱——你覺得係獎，佢未必覺得；獎品仲會隨時間失效，要換。</li>
            </ol>
            呢四個原因，對應嘅做法就喺下面五件工具。
          </div>
          <div className="sub-title">五件工具，點用先有效：</div>
          <div className="list">
            {tools.map((t, i) => (
              <div key={t.title} className={`faq ${openTool === i ? 'open' : ''}`}>
                <button className="faq-q" onClick={() => setOpenTool(openTool === i ? null : i)}>
                  <span><span className="p-icon">{t.icon}</span> {t.title}</span>
                  <span className="faq-arrow">{openTool === i ? '−' : '+'}</span>
                </button>
                {openTool === i && (
                  <div className="faq-a">
                    <ol className="steps">
                      {t.steps.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ol>
                    <div className="remember">💡 {t.note}</div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* 常見疑問 */}
        <div className="card step-card">
          <div className="step-head"><span className="num">?</span><h2>家長最常問</h2></div>
          <div className="list">
            {faqs.map((f, i) => (
              <div key={f.q} className="faq">
                <button className="faq-q" onClick={() => setOpenFaq(openFaq === i ? null : i)}>
                  <span>{f.q}</span>
                  <span className="faq-arrow">{openFaq === i ? '−' : '+'}</span>
                </button>
                {openFaq === i && <p className="faq-a">{f.a}</p>}
              </div>
            ))}
          </div>
        </div>

        {/* 關於 */}
        <div className="card step-card">
          <div className="step-head"><span className="num">i</span><h2>關於呢個 app</h2></div>
          <div className="list">
            <div className="contact">
              <span className="c-icon">📚</span>
              <div className="c-body">
                <div className="c-head"><strong>內容有根據</strong></div>
                <p>根據約五十條特殊教育文獻同行為治療課程講義整理，再用家長語言寫成——唔係網上炒埋一碟嘅貼士。</p>
              </div>
            </div>
            <div className="contact">
              <span className="c-icon">🔎</span>
              <div className="c-body">
                <div className="c-head"><strong>觀察唔係診斷</strong></div>
                <p>呢度全部係觀察方法同資訊，唔會話你知小朋友有冇問題。懷疑，就帶埋紀錄去做全面評估。</p>
              </div>
            </div>
            <div className="contact">
              <span className="c-icon">🔒</span>
              <div className="c-body">
                <div className="c-head"><strong>你嘅資料唔上網</strong></div>
                <p>你揀嘅關注、寫嘅筆記、做嘅觀察，全部只儲喺你呢部機。冇帳戶、冇收集、冇廣告。</p>
              </div>
            </div>
          </div>
        </div>

        {/* 分享 */}
        <div className="card step-card">
          <div className="step-head"><span className="num">📤</span><h2>幫到下一個家長</h2></div>
          <p className="step-text">
            如果呢度幫到你，分享俾其他家長。好多人都係一個人擔，唔知由邊度開始——你一次轉發，可能係佢嘅第一步。
          </p>
          <a className="feedback" href={SHARE_URL} target="_blank" rel="noreferrer">
            📤 WhatsApp 分享俾其他家長
          </a>
        </div>

        {/* 意見 */}
        <div className="card step-card">
          <div className="step-head"><span className="num">💬</span><h2>你嘅意見</h2></div>
          <p className="step-text">
            用呢個 app 嗰陣，有咩睇唔明、想多啲講邊方面、或者你嘅情況入面冇——話我知。
            你一句意見，幫到下一個家長。
          </p>
          {FEEDBACK_URL ? (
            <a className="feedback" href={FEEDBACK_URL} target="_blank" rel="noreferrer">
              📝 填意見表（大約兩分鐘）
            </a>
          ) : (
            <div className="hint">意見表整緊，快啲開通。想講嘅嘢，可以先記喺第 1 步嘅筆記。</div>
          )}
        </div>

        <div className="footer">
          記住：留意到、肯去問，已經係幫緊小朋友。唔使一個人擔。
        </div>
      </main>
    </div>
  )
}

export default App
