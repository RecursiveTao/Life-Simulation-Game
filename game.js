// 游戏状态
let state = {
    age: 0,
    money: 0,
    mental: 100,
    health: 100,
    tags: [],
    isDead: false,
    playedEvents: new Set() // 记录已游玩的事件，避免重复
};

// DOM 元素
const els = {
    statusBar: document.getElementById('status-bar'),
    statAge: document.getElementById('stat-age'),
    statMoney: document.getElementById('stat-money'),
    statMental: document.getElementById('stat-mental'),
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

// 初始化事件监听
els.startBtn.addEventListener('click', startGame);

function startGame() {
    // 隐藏开始按钮和结局层
    els.startBtn.style.display = 'none';
    els.endingOverlay.classList.add('hidden');
    els.finalQuestion.classList.add('hidden');
    
    // 重置状态
    state.playedEvents.clear();
    state.tags = [];
    state.isDead = false;

    // 随机动态生成荒诞出生
    const bg = GameData.generateWildBirth();
    
    // 初始化数值
    state.age = 0;
    state.money = bg.initStats.money;
    state.mental = bg.initStats.mental;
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
    // 属性下限限制为 0
    state.money = Math.max(-99999, state.money);
    state.mental = Math.min(100, Math.max(0, state.mental));
    state.health = Math.min(100, Math.max(0, state.health));

    els.statAge.textContent = state.age;
    els.statMoney.textContent = state.money;
    els.statMental.textContent = state.mental;
    els.statHealth.textContent = state.health;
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

    // 备用机制：如果当前分类没有事件了，就退回到常规池
    if (eligibleEvents.length === 0) {
        eligibleEvents = Object.values(GameData.events).filter(ev => {
            return ev.category === currentCategory && !state.playedEvents.has(ev.id);
        });
    }

    // 极限兜底：如果常规池都空了，游戏宣告自然老死
    if (eligibleEvents.length === 0) {
        state.age = Math.max(100, state.age + 5);
        state.isDead = true;
        updateStatsUI();
        triggerEnding();
        return;
    }

    // 4. 随机抽取一个事件并标记
    const chosenEvent = eligibleEvents[Math.floor(Math.random() * eligibleEvents.length)];
    state.playedEvents.add(chosenEvent.id);

    // 随机增加岁数（婴儿期和童年期长得慢点，中老年长得快点）
    let ageIncrease = Math.floor(Math.random() * 2) + 1; // 1-2岁
    if (currentCategory === "childhood") ageIncrease = Math.floor(Math.random() * 2) + 1; // 1-2岁
    if (currentCategory === "youth") ageIncrease = Math.floor(Math.random() * 2) + 2; // 2-3岁
    if (currentCategory === "adult") ageIncrease = Math.floor(Math.random() * 3) + 2; // 2-4岁
    if (currentCategory === "middle") ageIncrease = Math.floor(Math.random() * 3) + 3; // 3-5岁
    if (currentCategory === "old") ageIncrease = Math.floor(Math.random() * 4) + 3; // 3-6岁

    state.age += ageIncrease;
    updateStatsUI();

    // 渲染事件
    showText(`<p>${chosenEvent.text}</p>`);

    // 渲染选项
    chosenEvent.choices.forEach(choice => {
        const btn = document.createElement('button');
        btn.className = 'choice-btn fade-in';
        btn.innerHTML = choice.text;
        btn.onclick = () => handleChoice(choice);
        els.choicesContainer.appendChild(btn);
    });
}

function handleChoice(choice) {
    // 1. 更新属性
    state.money += choice.effect.money || 0;
    state.mental += choice.effect.mental || 0;
    state.health += choice.effect.health || 0;
    
    if (choice.tags) {
        state.tags = state.tags.concat(choice.tags);
    }
    
    updateStatsUI();

    // 2. 死亡条件检测
    if (state.health <= 0 || state.mental <= 0 || state.age >= 100) {
        state.isDead = true;
    }

    // 3. 拦截弹出冲突评价
    showCommentary(choice.societyComment, choice.selfComment, () => {
        loadNextChaosEvent();
    });
}

function showCommentary(societyText, selfText, onNext) {
    els.societyText.textContent = societyText || "（社会各界沉默，表示懒得点赞）";
    els.selfText.textContent = selfText || "（你的内心已进化为一块顽石）";
    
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
    els.endingOverlay.classList.remove('hidden');
    
    let reason = "你无力再呼吸，安详（或绝望）地老死了。享年" + state.age + "岁，功德圆满（或碌碌无为）。";
    if (state.health <= 0) reason = "你的肉体机能彻底罢工，死于突发的器官衰竭或某次意外打击。享年" + state.age + "岁，肉身报销。";
    if (state.mental <= 0) reason = "你的灵魂不堪重负，精神完全崩溃，陷入了无尽的黑暗。享年" + state.age + "岁，精神先于肉体升天。";
    if (state.age >= 100 && state.health > 0 && state.mental > 0) reason = "你活到了整整一百岁，见证了历史的变迁，也见证了无数个荒诞与绝望。终于，时间对你说：'行了，差不多够了。'你在床上安详地升天，没有留下遗言，因为该说的你都已经用人生说完了。";

    // 标签去重
    const uniqueTags = Array.from(new Set(state.tags));
    const tagsStr = uniqueTags.length > 0 ? `你一生被贴上了这些标签：【${uniqueTags.join("、")}】。` : "你这一生平淡如水，连打标签的人都嫌累。";
    
    const epitaph = `
        <h2>【墓志铭清算报告】</h2>
        <br>
        <p>${reason}</p>
        <br>
        <p>${tagsStr}</p>
        <br>
        <p>你最终的账户余额是：<strong>${state.money}</strong> 块钱。</p>
        <p>你的老板用你贡献的青春和无偿加班的利润，换了第四套海景别墅；而你的骨灰盒，可能还需要你的家人去凑单买满减。</p>
    `;
    
    els.epitaphText.innerHTML = epitaph;

    // 延迟显示终极拷问，重置开始按钮以便重来
    setTimeout(() => {
        els.finalQuestion.classList.remove('hidden');
        els.startBtn.textContent = "再次投胎";
        els.startBtn.style.display = 'block';
    }, 4500);
}
