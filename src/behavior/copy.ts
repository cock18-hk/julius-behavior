/** 家長見到嘅固定句子。改用字只改呢度，畫面同驗收清單跟住。 */

export const COPY = {
  brand: '爆發紀錄',

  welcome: {
    kicker: '很高興見到你',
    title: '今天，想由邊度開始？',
    lead: '由一次小小嘅紀錄開始。孩子爆發嗰陣，幫你錄低、答幾句；同一句再出現，一起搵可以跟住做嘅做法。',
    privacy: '片同答案只留喺呢部機。唔診斷，亦唔代替醫生或治療師。',
    start: '開始用',
  },

  install: {
    open: '想加手機圖標？（可選）',
    why: '加咗之後，手機第一頁會有「爆發紀錄」圖標，下次撳圖標就開，唔使再開 Safari。唔加都照樣用；你記低嘅資料都留喺呢部機。',
    done: '圖標已加好。之後喺手機第一頁撳「爆發紀錄」就開到。',
    title: '點樣加圖標',
    hide: '收起',
    skip: '唔使，多謝',
    finished: '加好咗',
    androidDo: '加圖標',
    iosPadShare: '撳上面分享掣',
    iosPhoneShare: '撳下面中間分享掣',
    iosMoreBefore: '再撳',
    iosMoreLabel: '檢視較多',
    iosNextBefore: '然後揀',
    iosNextLabel: '加至主畫面',
    iosJoin: '最後撳「加入」',
    fallback: '如果未彈出安裝，請用 Chrome 再開一次呢個網址。',
  },

  comfort: {
    withPhoto: ['陪住你。', '慢慢望住呢張。'] as [string, string],
    withoutPhoto: ['你喺孩子身邊。', '肩膊放鬆啲。你陪住佢。'] as [string, string],
  },

  firstRecord: {
    title: '準備好就錄低今次。',
    support: '慢慢嚟。錄完再答幾句就得。',
  },

  home: {
    hello: '很高興見到你',
    ask: '而家可以做咩？',
    helpTitle: '我可以幫你',
    topicsTitle: '亦都可以由呢啲開始',
    topics: ['關機／停遊戲時爆發？', '轉場好難？'] as const,
    record: '錄低今次',
    recordHint: '爆發嗰陣錄低，之後答五條就得。',
    history: '之前記低嘅',
    historyHint: '翻睇舊紀錄，同埋孩子靜咗之後可以跟住做嘅。',
    footer: '片同答案只留喺呢部機。唔代替醫生或治療師。有即時危險，打 999。',
    profile: '孩子資料',
    firstLabel: '今次呢一句',
    triggerLabel: '爆發點',
    againHint: '再出現一次，就寫成爆發點。',
    countHint: (n: number) => `已經 ${n} 次。`,
    laterHint: '孩子靜咗之後點做，入「之前記低嘅」睇。',
    savedOnce: '你記低咗。同一句再出現，就寫成爆發點。',
    mixed: '呢幾次各有一句。見到同一句，就寫成爆發點。',
    affirm: '你即刻記低，已經好叻。',
    nextAsk: '想再問你一句：平時係事先講定時間，定多數臨時叫停？',
  },

  wait: {
    hold: '你已經錄咗。呢三十秒，慢慢嚟。',
    lines: ['肩膊放鬆啲。', '慢慢望住呢張。', '陪住你。'] as const,
    tap: '撳一下',
    tapped: '好。',
    ready: '可以開始答幾句喇。唔急。',
    startAsk: '開始答',
    back: '返去',
    seconds: 30,
  },

  record: {
    hint: '一次可以有多過一個動作。錄完再答。',
    notice: '片只留喺呢部機。呢個唔係評估。',
    openCam: '開鏡頭',
    stop: '停',
    pick: '揀已有嘅片',
    use: '用呢條片',
    redo: '再錄',
    camFail: '開唔到鏡頭。可以揀手機入面已有嘅片。',
  },

  ask: {
    lead: '想問你幾句，一次一句。',
    notice: '呢啲題只係幫你記清楚今次。唔診斷，亦唔代替醫生或治療師。',
    progress: (done: number, total: number) => `已完成 ${done} / ${total} 題`,
    remaining: (n: number) => (n <= 0 ? '' : `仲有 ${n} 題未答。`),
    next: '下一題',
    review: '睇返一次',
    prev: '上一題',
    other: '其他',
    speak: '講一句',
    hearing: '聽緊',
    showClip: '睇呢條片',
    hideClip: '收起片',
    cancel: '唔儲存',
    hintA: '唔記得就揀最似嗰件，或者自己寫。寫清楚邊個、做咗咩。',
    hintB: '只寫你睇到嘅。例如孩子喊、孩子掉玩具。',
    hintBSilent: '只寫睇到嘅身體、手、面、聲。',
    hintC: '你當時即刻做咗咩？例如我鬧咗、我留低陪住。',
    hintO: '完咗之後發生咗咩？例如孩子又攞返平板。',
    hintR: '係就用上次嗰件。',
  },

  review: {
    title: '睇返一次',
    hint: '對住條片睇一次就得。唔啱先改。寫「可留空」嘅，唔記得就留空。',
    save: '儲存',
    cancel: '唔儲存',
  },

  history: {
    title: '之前記低嘅',
    empty: '未有紀錄。',
    afterCalm: '孩子靜咗之後',
    duringHint: '爆發緊嗰陣，先做主頁嗰句。',
  },

  detail: {
    now: '而家可以咁做',
  },
} as const
