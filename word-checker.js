(function () {
  const STORAGE_KEY = "toolbox_banned_words_v1";

  // 默认词库（包含金融投顾与通用营销高频违禁词）
  const DEFAULT_WORDS = [
    "保本", "保收益", "稳赚", "稳赚不赔", "零风险", "无风险", "刚性兑付",
    "承诺收益", "预期收益", "年化收益率", "翻倍", "暴涨", "涨停", "抓涨停",
    "牛股", "黑马股", "妖股", "内幕消息", "内部消息", "主力建仓", "庄家",
    "抄底", "逃顶", "必涨", "躺赚", "日赚", "月入过万", "财富自由",
    "国家级", "最高级", "最佳", "第一", "唯一", "首个", "顶级", "极品",
    "绝对", "永久", "万能", "100%", "百分百", "史上最低", "全网最低",
    "独家", "绝无仅有", "史无前例", "前无古人", "立竿见影", "药到病除",
    "根治", "包治百病", "纯天然", "无副作用", "限时抢购", "错过再无",
    "最后一天", "秒杀", "点击领钱", "免费领"
  ];

  const SAMPLE_TEXT =
    "【内部消息】老师带队精准抄底！本周布局三只黑马股，主力建仓完毕，预计暴涨翻倍！零风险、保*本保收益，跟着操作轻松实现财富自由，名额有限错过再无！";

  let wordList = loadWords();
  let dfaRoot = buildDFA(wordList);

  // DOM 元素
  const inputText = document.getElementById("input-text");
  const chkIgnorePunct = document.getElementById("chk-ignore-punct");
  const highlightResult = document.getElementById("highlight-result");
  const statChars = document.getElementById("stat-chars");
  const statHits = document.getElementById("stat-hits");
  const statUnique = document.getElementById("stat-unique");
  const dictCount = document.getElementById("dict-count");
  const newWordInput = document.getElementById("new-word-input");
  const searchWordInput = document.getElementById("search-word-input");
  const wordTagsContainer = document.getElementById("word-tags-container");
  const dictImportFile = document.getElementById("dict-import-file");

  function loadWords() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [...DEFAULT_WORDS];
  }

  function saveWords() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(wordList));
    dfaRoot = buildDFA(wordList);
    renderDictTags();
    runCheck();
  }

  // 构建 DFA 前缀树
  function buildDFA(words) {
    const root = {};
    for (const raw of words) {
      const w = raw.trim().toLowerCase();
      if (!w) continue;
      let node = root;
      for (let i = 0; i < w.length; i++) {
        const ch = w[i];
        if (!node[ch]) node[ch] = {};
        node = node[ch];
      }
      node.isEnd = true;
      node.word = raw.trim();
    }
    return root;
  }

  function isNoiseChar(ch) {
    return /[\s\p{P}\p{S}]/u.test(ch);
  }

  // 扫描文本并返回命中区间
  function scanText(text, ignorePunct) {
    const matches = [];
    const len = text.length;

    for (let i = 0; i < len; i++) {
      if (ignorePunct && isNoiseChar(text[i])) continue;

      let node = dfaRoot;
      let j = i;
      let lastMatchEnd = -1;
      let lastMatchWord = "";

      while (j < len) {
        const ch = text[j].toLowerCase();
        if (ignorePunct && isNoiseChar(ch) && j > i) {
          j++;
          continue;
        }
        if (!node[ch]) break;
        node = node[ch];
        if (node.isEnd) {
          lastMatchEnd = j;
          lastMatchWord = node.word;
        }
        j++;
      }

      if (lastMatchEnd !== -1) {
        matches.push({
          start: i,
          end: lastMatchEnd + 1,
          word: lastMatchWord
        });
        i = lastMatchEnd;
      }
    }
    return matches;
  }

  function escapeHTML(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function runCheck() {
    const text = inputText.value;
    statChars.textContent = text.length;

    if (!text) {
      highlightResult.textContent = "暂无内容，请在上方输入文案进行实时检测。";
      statHits.textContent = "0";
      statUnique.textContent = "0";
      return;
    }

    const matches = scanText(text, chkIgnorePunct.checked);
    const uniqueSet = new Set(matches.map((m) => m.word));

    statHits.textContent = matches.length;
    statUnique.textContent = uniqueSet.size;

    if (matches.length === 0) {
      highlightResult.innerHTML = escapeHTML(text);
      return;
    }

    let html = "";
    let cursor = 0;
    for (const m of matches) {
      if (m.start > cursor) {
        html += escapeHTML(text.slice(cursor, m.start));
      }
      html += `<mark class="hit-word" title="命中词库：${escapeHTML(m.word)}">${escapeHTML(
        text.slice(m.start, m.end)
      )}</mark>`;
      cursor = m.end;
    }
    if (cursor < text.length) {
      html += escapeHTML(text.slice(cursor));
    }
    highlightResult.innerHTML = html;
  }

  function renderDictTags() {
    const filter = searchWordInput.value.trim().toLowerCase();
    const filtered = filter
      ? wordList.filter((w) => w.toLowerCase().includes(filter))
      : wordList;

    dictCount.textContent = wordList.length;
    wordTagsContainer.innerHTML = "";

    filtered.forEach((word) => {
      const tag = document.createElement("span");
      tag.className = "word-tag";
      tag.innerHTML = `<span>${escapeHTML(word)}</span><button type="button" title="删除">&times;</button>`;
      tag.querySelector("button").addEventListener("click", () => {
        wordList = wordList.filter((item) => item !== word);
        saveWords();
      });
      wordTagsContainer.appendChild(tag);
    });
  }

  function triggerDownload(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
  }

  // ==================== 批量导入与导出功能 ====================
  dictImportFile.addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = ev.target.result;
      let importedWords = [];

      if (file.name.toLowerCase().endsWith(".json")) {
        try {
          const parsed = JSON.parse(content);
          if (Array.isArray(parsed)) {
            importedWords = parsed.map((item) => String(item).trim()).filter(Boolean);
          } else if (parsed && Array.isArray(parsed.words)) {
            importedWords = parsed.words.map((item) => String(item).trim()).filter(Boolean);
          } else {
            alert("JSON 格式不正确：请提供字符串数组，例如 ["词1", "词2"]");
            return;
          }
        } catch (err) {
          alert("JSON 解析失败，请检查文件格式是否正确！");
          return;
        }
      } else {
        // TXT 支持按换行、中英文逗号、顿号分隔
        importedWords = content
          .split(/[\r\n,，、]+/)
          .map((w) => w.trim())
          .filter(Boolean);
      }

      if (importedWords.length === 0) {
        alert("未在文件中检测到有效词汇！");
        return;
      }

      let addedCount = 0;
      importedWords.forEach((w) => {
        if (!wordList.includes(w)) {
          wordList.unshift(w);
          addedCount++;
        }
      });

      if (addedCount > 0) {
        saveWords();
      }
      alert(`导入完成！共读取 ${importedWords.length} 个词，新增 ${addedCount} 个不重复违禁词。`);
      dictImportFile.value = "";
    };
    reader.readAsText(file, "utf-8");
  });

  document.getElementById("btn-export-txt").addEventListener("click", () => {
    if (wordList.length === 0) {
      alert("当前词库为空，无法导出！");
      return;
    }
    triggerDownload("banned_words.txt", wordList.join("\n"), "text/plain;charset=utf-8");
  });

  document.getElementById("btn-export-json").addEventListener("click", () => {
    if (wordList.length === 0) {
      alert("当前词库为空，无法导出！");
      return;
    }
    triggerDownload("banned_words.json", JSON.stringify(wordList, null, 2), "application/json;charset=utf-8");
  });

  // 其他事件绑定
  inputText.addEventListener("input", runCheck);
  chkIgnorePunct.addEventListener("change", runCheck);
  searchWordInput.addEventListener("input", renderDictTags);

  document.getElementById("btn-add-word").addEventListener("click", () => {
    const raw = newWordInput.value.trim();
    if (!raw) return;
    const parts = raw.split(/[,，、\s\n]+/).map((s) => s.trim()).filter(Boolean);
    let added = false;
    parts.forEach((w) => {
      if (!wordList.includes(w)) {
        wordList.unshift(w);
        added = true;
      }
    });
    newWordInput.value = "";
    if (added) saveWords();
  });

  newWordInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      document.getElementById("btn-add-word").click();
    }
  });

  document.getElementById("btn-reset-dict").addEventListener("click", () => {
    if (confirm("确定要恢复为默认违禁词库吗？当前自定义修改将被覆盖。")) {
      wordList = [...DEFAULT_WORDS];
      saveWords();
    }
  });

  document.getElementById("btn-load-sample").addEventListener("click", () => {
    inputText.value = SAMPLE_TEXT;
    runCheck();
  });

  document.getElementById("btn-clear-text").addEventListener("click", () => {
    inputText.value = "";
    runCheck();
  });

  document.getElementById("btn-copy-clean").addEventListener("click", () => {
    const text = inputText.value;
    if (!text) return;
    const matches = scanText(text, chkIgnorePunct.checked);
    let clean = "";
    let cursor = 0;
    for (const m of matches) {
      clean += text.slice(cursor, m.start) + "*".repeat(m.end - m.start);
      cursor = m.end;
    }
    clean += text.slice(cursor);
    navigator.clipboard.writeText(clean).then(() => {
      const btn = document.getElementById("btn-copy-clean");
      const oldText = btn.textContent;
      btn.textContent = "已复制脱敏文案！";
      setTimeout(() => (btn.textContent = oldText), 1500);
    });
  });

  // 初始化
  renderDictTags();
  runCheck();
})();
