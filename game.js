// 游戏状态
let state = {
    age: 0,
    money: 0,
    health: 100,
    tags: [],
    isDead: false,
    playedEvents: new Set(), // 记录已游玩的事件，避免重复

    // 隐藏轨迹追踪
    secularism: 0, // 世俗度积分
    innerSoul: 0,  // 内心度积分

    // 危机状态倒计时 (-1 表示无危机，3 表示处于危机且剩余 3 次行动宽限期)
    healthCrisisTurns: -1,

    // 历史危机触发次数（用于最终清算判定）
    healthCrisisCount: 0,

    // 模版去重与洗牌机制追踪
    playedTemplates: {}, // 记录各分类已播放的模版索引 Set
    lastPlayedTemplate: {} // 记录各分类最近一次播放的模版索引，防止连续重复
};

// DOM 元素
const els = {
    statusBar: document.getElementById('status-bar'),
    statAge: document.getElementById('stat-age'),
    statMoney: document.getElementById('stat-money'),
    statHealth: document.getElementById('stat-health'),
    storyText: document.getElementById('story-text'),
    choicesContainer: document.getElementById('choices-container'),
    startBtn: document.getElementById('start-btn'),
    
    overlay: document.getElementById('commentary-overlay'),
    societyText: document.getElementById('society-text'),
    selfText: document.getElementById('self-text'),
    nextBtn: document.getElementById('comment-next-btn'),

    endingOverlay: document.getElementById('ending-overlay'),
    epitaphText: document.getElementById('epitaph-text'),
    finalQuestion: document.getElementById('final-question')
};

// 动态计算每个 category 的最大模版数量
const templateCounts = {};
function scanTemplateCounts() {
    if (typeof GameData !== 'undefined' && GameData.events) {
        Object.values(GameData.events).forEach(ev => {
            if (ev.category && ev.templateIndex !== undefined) {
                if (!templateCounts[ev.category] || ev.templateIndex + 1 > templateCounts[ev.category]) {
                    templateCounts[ev.category] = ev.templateIndex + 1;
                }
            }
        });
    }
}

// 核心去重与动态洗牌过滤器
function filterEventsByTemplate(events, category) {
    if (events.length === 0) return [];

    // 延迟扫描，确保 GameData 已完全加载并初始化
    if (Object.keys(templateCounts).length === 0) {
        scanTemplateCounts();
    }

    if (!state.playedTemplates) state.playedTemplates = {};
    if (!state.playedTemplates[category]) state.playedTemplates[category] = new Set();
    if (!state.lastPlayedTemplate) state.lastPlayedTemplate = {};

    const playedSet = state.playedTemplates[category];
    const lastPlayed = state.lastPlayedTemplate[category];
    const totalTemplates = templateCounts[category] || 4;

    // 1. 如果当前周期的模版已经全部播放完毕，进行洗牌 (Reshuffle)
    if (playedSet.size >= totalTemplates) {
        playedSet.clear();
    }

    // 2. 尝试使用最佳策略过滤：
    // a. templateIndex 不在 playedSet 中
    // b. 且 templateIndex 不等于 lastPlayed (绝对防止连续重复)
    let filtered = events.filter(ev => {
        if (ev.templateIndex === undefined) return true; // 静态事件无模版索引，天然唯一，直接放行
        return !playedSet.has(ev.templateIndex) && ev.templateIndex !== lastPlayed;
    });

    // 3. 多级平稳回退：
    // 回退一：如果过滤后为空，放宽“防连续重复”限制（比如该年龄段只剩这一个模版还没播）
    if (filtered.length === 0) {
        filtered = events.filter(ev => {
            if (ev.templateIndex === undefined) return true;
            return !playedSet.has(ev.templateIndex);
        });
    }

    // 回退二：如果仍为空，说明本轮模版全部抽干或冲突，立刻提前洗牌重来
    if (filtered.length === 0) {
        playedSet.clear();
        filtered = events.filter(ev => {
            if (ev.templateIndex === undefined) return true;
            return !playedSet.has(ev.templateIndex) && ev.templateIndex !== lastPlayed;
        });
    }

    // 回退三：极限兜底，使用原始事件列表
    if (filtered.length === 0) {
        filtered = events;
    }

    return filtered;
}

// 初始化事件监听
els.startBtn.addEventListener('click', startGame);

function startGame() {
    // 隐藏开始按钮和结局层，移除可能留存的危机视觉类
    els.startBtn.style.display = 'none';
    els.endingOverlay.classList.add('hidden');
    els.finalQuestion.classList.add('hidden');
    document.body.classList.remove('physical-crisis');
    
    // 重置状态
    state.playedEvents.clear();
    state.tags = [];
    state.isDead = false;
    state.secularism = 0;
    state.innerSoul = 0;
    state.healthCrisisTurns = -1;
    state.healthCrisisCount = 0;
    state.playedTemplates = {};
    state.lastPlayedTemplate = {};

    // 随机动态生成荒诞出生
    const bg = GameData.generateWildBirth();
    
    // 初始化数值
    state.age = 0;
    state.money = bg.initStats.money;
    state.health = bg.initStats.health;
    
    updateStatsUI();
    els.statusBar.classList.remove('hidden');

    // 显示出生文本
    showText(bg.desc, () => {
        // 出生后直接进入第一个事件
        setTimeout(() => loadNextChaosEvent(), 3500);
    });
}

function updateStatsUI() {
    // 属性下限限制为 0 (钱可以为负，代表负债)
    state.money = Math.max(-999999, state.money);
    state.health = Math.min(100, Math.max(0, state.health));

    els.statAge.textContent = state.age;
    els.statMoney.textContent = state.money;

    if (state.healthCrisisTurns > 0) {
        els.statHealth.textContent = `0 (重病: 剩${state.healthCrisisTurns}次选择)`;
        els.statHealth.classList.add('warning-blink');
        document.body.classList.add('physical-crisis');
    } else {
        els.statHealth.textContent = state.health;
        els.statHealth.classList.remove('warning-blink');
        document.body.classList.remove('physical-crisis');
    }

    // 财富负债视觉标红
    if (state.money < 0) {
        els.statMoney.classList.add('debt-text');
    } else {
        els.statMoney.classList.remove('debt-text');
    }
}

function showText(htmlContent, callback) {
    els.storyText.classList.remove('fade-in');
    els.choicesContainer.innerHTML = ''; // 清空选项
    
    // 强制重绘以触发淡入淡出动画
    void els.storyText.offsetWidth; 
    
    els.storyText.innerHTML = htmlContent;
    els.storyText.classList.add('fade-in');

    if (callback) callback();
}

// 核心池路由器：根据 6 大生命周期精准路由
function loadNextChaosEvent() {
    if (state.isDead) {
        triggerEnding();
        return;
    }

    // 1. 根据当前岁数划分 6 大生命周期
    let currentCategory = "infancy";
    if (state.age >= 4 && state.age < 13) {
        currentCategory = "childhood";
    } else if (state.age >= 13 && state.age < 23) {
        currentCategory = "youth";
    } else if (state.age >= 23 && state.age < 36) {
        currentCategory = "adult";
    } else if (state.age >= 36 && state.age < 56) {
        currentCategory = "middle";
    } else if (state.age >= 56) {
        currentCategory = "old";
    }

    // 2. 25% 概率发生宇宙级“混乱突发事件 (Chaos)”
    const isChaosTriggered = Math.random() < 0.25;
    let targetCategory = isChaosTriggered ? "chaos" : currentCategory;

    // 3. 从未游玩池中过滤
    let eligibleEvents = Object.values(GameData.events).filter(ev => {
        return ev.category === targetCategory && !state.playedEvents.has(ev.id);
    });

    // 应用去重与洗牌筛选器
    eligibleEvents = filterEventsByTemplate(eligibleEvents, targetCategory);

    // 备用机制：如果当前分类没有事件了，就退回到常规池
    if (eligibleEvents.length === 0) {
        eligibleEvents = Object.values(GameData.events).filter(ev => {
            return ev.category === currentCategory && !state.playedEvents.has(ev.id);
        });
        eligibleEvents = filterEventsByTemplate(eligibleEvents, currentCategory);
    }

    // 极限兜底：如果所有池都空了，游戏宣告自然老死
    if (eligibleEvents.length === 0) {
        state.age = Math.max(100, state.age + 3);
        state.isDead = true;
        updateStatsUI();
        triggerEnding();
        return;
    }

    // 4. 随机抽取一个事件并标记
    const chosenEvent = eligibleEvents[Math.floor(Math.random() * eligibleEvents.length)];
    state.playedEvents.add(chosenEvent.id);

    // 登记已播放的模版索引，更新最后播放的模版记录
    if (chosenEvent.templateIndex !== undefined) {
        if (!state.playedTemplates[chosenEvent.category]) {
            state.playedTemplates[chosenEvent.category] = new Set();
        }
        state.playedTemplates[chosenEvent.category].add(chosenEvent.templateIndex);
        state.lastPlayedTemplate[chosenEvent.category] = chosenEvent.templateIndex;
    }

    // 随机增加岁数（放慢脚步，每次加 1~3 岁不等，平均一局可经历 40~60 个事件，赋予极高的人生容错率）
    let ageIncrease = 1;
    if (currentCategory === "infancy") {
        ageIncrease = 1;
    } else if (currentCategory === "childhood") {
        ageIncrease = Math.floor(Math.random() * 2) + 1; // 1-2岁
    } else if (currentCategory === "youth") {
        ageIncrease = Math.floor(Math.random() * 2) + 1; // 1-2岁
    } else if (currentCategory === "adult") {
        ageIncrease = Math.floor(Math.random() * 2) + 1; // 1-2岁
    } else if (currentCategory === "middle") {
        ageIncrease = Math.floor(Math.random() * 3) + 1; // 1-3岁
    } else if (currentCategory === "old") {
        ageIncrease = Math.floor(Math.random() * 2) + 2; // 2-3岁
    }

    state.age += ageIncrease;
    updateStatsUI();

    // 渲染事件
    showText(`<p>${chosenEvent.text}</p>`);

    // 渲染选项
    chosenEvent.choices.forEach(choice => {
        const btn = document.createElement('button');
        btn.className = 'choice-btn fade-in';
        
        // 核心改动：在 UI 层面剥离功利化、游戏化前缀标签，还原人生抉择的沉浸感
        const cleanedText = choice.text.replace(/^【[^】]+】\s*/, '');
        btn.innerHTML = cleanedText;
        
        btn.onclick = () => handleChoice(choice);
        els.choicesContainer.appendChild(btn);
    });
}

function handleChoice(choice) {
    // 1. 隐藏轨迹追踪：根据选项文本的前缀关键字，秘密计算玩家的价值取向
    const textPrefix = choice.text;
    if (textPrefix.includes("功利")) {
        state.secularism += 2;
    } else if (textPrefix.includes("理想") || textPrefix.includes("圣母")) {
        state.innerSoul += 2;
    } else if (textPrefix.includes("摆烂")) {
        state.innerSoul += 1;
    }

    // 2. 更新属性
    state.money += choice.effect.money || 0;
    state.health += choice.effect.health || 0;
    
    if (choice.tags) {
        state.tags = state.tags.concat(choice.tags);
    }

    // 3. 容错与危机判定（容错率高：健康为 0 不立刻死亡，而是进入 3 回合危机挣扎状态）
    if (state.health <= 0) {
        if (state.healthCrisisTurns === -1) {
            state.healthCrisisTurns = 3; // 开启 3 回合宽限期
            state.healthCrisisCount++;
        } else {
            state.healthCrisisTurns--;
        }
    } else {
        // 通过调理或就医重获健康值，解脱肉体危机
        state.healthCrisisTurns = -1;
    }

    updateStatsUI();

    // 4. 终极死亡条件检测
    if (state.healthCrisisTurns === 0 || state.age >= 100) {
        state.isDead = true;
    }

    // 5. 拦截弹出冲突评价
    showCommentary(choice.societyComment, choice.selfComment, () => {
        loadNextChaosEvent();
    });
}

function showCommentary(societyText, selfText, onNext) {
    els.societyText.textContent = societyText || "（社会各界冷眼旁观，表示毫无波澜）";
    els.selfText.textContent = selfText || "（你的内心已进化为一块抗造的顽石）";
    
    // 重置并触发 CSS 动画
    const societyBox = document.getElementById('society-comment');
    const selfBox = document.getElementById('self-comment');
    societyBox.style.animation = 'none';
    selfBox.style.animation = 'none';
    els.nextBtn.style.animation = 'none';
    
    els.overlay.classList.remove('hidden');

    setTimeout(() => {
        societyBox.style.animation = '';
        selfBox.style.animation = '';
        els.nextBtn.style.animation = '';
    }, 10);

    els.nextBtn.onclick = () => {
        els.overlay.classList.add('hidden');
        onNext();
    };
}

function triggerEnding() {
    // 强制关闭所有的身体危机视觉指示器
    document.body.classList.remove('physical-crisis');

    els.endingOverlay.classList.remove('hidden');
    
    // 1. 深度冷酷判词生成：根据死亡的根本导因
    let deathReason = "";
    if (state.age >= 100) {
        deathReason = `你活到了整整一百岁。你的肉体在无数次被撞击与撕扯后表现出了惊人的生命韧性。终于，时光的大限降临。你在床上安详而虚无地合眼，没有留下半句遗言——因为该说的一切，你都已经用这满是妥协和挣扎的一百年向人间彻底证明完毕。享年 100 岁，寿终正寝。`;
    } else if (state.healthCrisisTurns === 0) {
        deathReason = `你的肉体机能彻底宣告破产。你在一张冰冷的病榻上迎来了终结，心电图化为一条没有波折的直线。回首你的一生，你为了所谓的世俗指标，无数次透支自己的肝脏、心脏与脊柱，身体终于对你发起了终极的弹劾。享年 ${state.age} 岁，因病过劳身亡。`;
    } else {
        deathReason = `你在一场充满随机和荒谬的意外事件中告别了人间。享年 ${state.age} 岁，因命运的冷酷玩笑草草收尾。`;
    }

    // 2. 隐藏成长轨迹与灵魂画像判定
    let archetype = "【挣扎的凡人】";
    let archetypeDesc = "";

    if (state.secularism >= 20 && state.innerSoul < 15) {
        archetype = "【驯服的齿轮】";
        archetypeDesc = "你是这个体制最喜欢的‘成熟人士’。你完美地掐灭了内心所有不安分的理想火花，极其顺从地听取每一句社会评价，追逐金钱、名利与职级。你获得了世俗颁发给你的道德奖章与存折余额，但你的灵魂永远地死在了青春期的某个深夜。";
    } else if (state.innerSoul >= 20 && state.secularism < 12) {
        archetype = "【清贫的殉道者】";
        archetypeDesc = "你是不折不扣的‘灵魂逆行者’。你对社会大喇叭宣扬的成功嗤之以鼻，固执地坚守着内心的底线与荒诞的浪漫。你穷极一生，在世俗功利的评级里一败涂地，你的余额寒酸，但在你的内心深处，某些崇高的东西从未被染灰。";
    } else {
        archetype = "【挣扎的凡人】";
        archetypeDesc = "你是最真实、最大多数的凡人。你在贪婪与良知之间反复撕裂，在向金钱滑跪的深夜里拷问自己，又在坚守理想的清贫里怀疑人生。你活得不够纯粹，也死得不够轰烈，但你一直在挣扎——你痛苦，是因为你还醒着；你挣扎，证明你还想活着。";
    }

    // 3. 韧性历程（危机重合）清算
    let resilienceText = "";
    if (state.healthCrisisCount > 0) {
        resilienceText = `<p>你在这一生中曾历经了 <strong>${state.healthCrisisCount}</strong> 次重度身体危机。但神奇的是，每次你都在死亡的门槛前顽强地爬了回来。你的容错率极其惊人，你是一个高超的求生大师。</p><br>`;
    } else {
        resilienceText = `<p>你这一生出奇地平顺，从未体验过生命垂危的惊险，但这同时也意味着你从不敢轻易跳出社会的轨道去做出哪怕一次出格的尝试。</p><br>`;
    }

    // 4. 财富总结
    let financeSummary = "";
    if (state.money < 0) {
        financeSummary = `你最终死于赤字。你不仅没有为这个社会创造可见的资本，还倒欠了 <strong>${Math.abs(state.money)}</strong> 块钱。银行的大数据系统已经将你拉入黑名单，但这无所谓了，因为他们再也没法催收一个已经升天的灵魂。`;
    } else {
        financeSummary = `你最终积攒了 <strong>${state.money}</strong> 块钱的世俗资产。你的老板用你贡献的无偿加班利润，换了高档海景别墅里的第四个私人游艇；而你的骨灰盒，可能还需要你的家人在拼多多上凑单才能享受满减。`;
    }

    // 5. 标签去重
    const uniqueTags = Array.from(new Set(state.tags));
    const tagsStr = uniqueTags.length > 0 ? `你这一生积累的灵魂标签：【${uniqueTags.join("、")}】。` : "你这一生平淡如水，连打标签的算法都懒得为你分类。";

    const epitaph = `
        <h2>【 墓 碑 终 极 清 算 报 告 】</h2>
        <br>
        <p class="epitaph-main">${deathReason}</p>
        <br>
        <div class="archetype-box">
            <span class="archetype-title">生平灵魂肖像：${archetype}</span>
            <p class="archetype-desc">${archetypeDesc}</p>
        </div>
        <br>
        ${resilienceText}
        <p>${tagsStr}</p>
        <br>
        <p class="finance-critique">${financeSummary}</p>
    `;
    
    els.epitaphText.innerHTML = epitaph;

    // 延迟显示终极拷问，重置开始按钮以便重来
    setTimeout(() => {
        els.finalQuestion.classList.remove('hidden');
        
        // 按钮文本根据一生进行幽默动态调整
        if (archetype.includes("殉道者")) {
            els.startBtn.textContent = "再次挑战凡尘";
        } else if (archetype.includes("齿轮")) {
            els.startBtn.textContent = "重开并赎回灵魂";
        } else {
            els.startBtn.textContent = "再次投胎";
        }
        
        els.startBtn.style.display = 'block';
    }, 5500); // 稍微延长玩家静静阅读的时间
}
