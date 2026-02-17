/**
 * Popup Script v2 - Batch Open + X Share with AI comment
 */

let selectedDays = 1;
let pendingUrls = [];
let currentTab = null;

document.addEventListener('DOMContentLoaded', async () => {
  const settings = await getSettings();

  // --- Tab navigation ---
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
    });
  });

  // --- Batch Open tab ---
  if (!settings.raindropToken) {
    document.getElementById('batch-ui').style.display = 'none';
    document.getElementById('no-token').style.display = 'block';
  } else {
    loadCollections(settings.raindropToken);
  }

  document.querySelectorAll('.period-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.period-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectedDays = parseInt(btn.dataset.days, 10);
    });
  });

  document.getElementById('open-btn').addEventListener('click', handleOpen);
  document.getElementById('confirm-open').addEventListener('click', () => {
    openAllUrls(pendingUrls);
    hideWarning();
    showBatchResult(`✅ ${pendingUrls.length}件の記事を開きました`, 'success');
  });
  document.getElementById('cancel-open').addEventListener('click', hideWarning);

  // --- Share tab ---
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      currentTab = tabs[0];
      document.getElementById('page-title').textContent = tabs[0].title || '(タイトルなし)';
      document.getElementById('page-url').textContent = tabs[0].url || '';
    }
  });

  document.getElementById('ai-comment-btn').addEventListener('click', handleAiComment);
  document.getElementById('share-btn').addEventListener('click', handleShare);

  // --- Settings links ---
  document.querySelectorAll('.goto-settings').forEach(el => {
    el.addEventListener('click', (e) => { e.preventDefault(); chrome.runtime.openOptionsPage(); });
  });
});

// =====================
// Batch Open
// =====================

async function loadCollections(token) {
  const select = document.getElementById('collection-select');
  try {
    const [rootRes, childRes] = await Promise.all([
      fetch('https://api.raindrop.io/rest/v1/collections', { headers: { 'Authorization': `Bearer ${token}` } }),
      fetch('https://api.raindrop.io/rest/v1/collections/childrens', { headers: { 'Authorization': `Bearer ${token}` } }),
    ]);
    const root = rootRes.ok ? (await rootRes.json()).items || [] : [];
    const children = childRes.ok ? (await childRes.json()).items || [] : [];
    [...root, ...children].sort((a, b) => a.title.localeCompare(b.title)).forEach(col => {
      const opt = document.createElement('option');
      opt.value = col._id;
      opt.textContent = `${col.title} (${col.count})`;
      select.appendChild(opt);
    });
  } catch {}
}

async function handleOpen() {
  const btn = document.getElementById('open-btn');
  btn.disabled = true;
  btn.querySelector('.btn-text').style.display = 'none';
  btn.querySelector('.btn-loading').style.display = 'inline';
  hideBatchResult(); hideWarning();

  const settings = await getSettings();
  const collectionId = document.getElementById('collection-select').value || '0';

  try {
    const articles = await fetchRaindropBookmarks(settings.raindropToken, selectedDays, collectionId);
    const seen = new Set();
    const unique = articles.filter(a => { if (seen.has(a.url)) return false; seen.add(a.url); return true; });

    if (unique.length === 0) {
      const l = selectedDays === 1 ? '1日' : selectedDays === 3 ? '3日' : '1週間';
      showBatchResult(`過去${l}の記事が見つかりませんでした`, 'success');
      return;
    }

    showArticleList(unique);
    const maxTabs = settings.maxTabs || 30;
    if (unique.length > maxTabs) {
      showWarning(unique.length);
      pendingUrls = unique.map(a => a.url);
    } else {
      openAllUrls(unique.map(a => a.url));
      const l = selectedDays === 1 ? '1日' : selectedDays === 3 ? '3日' : '1週間';
      showBatchResult(`✅ ${unique.length}件の記事を開きました（過去${l}）`, 'success');
    }
  } catch (e) {
    showBatchResult(`エラー: ${e.message}`, 'error');
  } finally {
    btn.disabled = false;
    btn.querySelector('.btn-text').style.display = 'inline';
    btn.querySelector('.btn-loading').style.display = 'none';
  }
}

async function fetchRaindropBookmarks(token, days, collectionId) {
  const since = new Date(); since.setDate(since.getDate() - days); since.setHours(0, 0, 0, 0);
  const allItems = []; let page = 0; let hasMore = true;

  while (hasMore) {
    const res = await fetch(
      `https://api.raindrop.io/rest/v1/raindrops/${collectionId}?` +
      new URLSearchParams({ sort: '-created', perpage: '50', page: page.toString() }),
      { headers: { 'Authorization': `Bearer ${token}` } }
    );
    if (!res.ok) throw new Error(`API エラー (${res.status})`);
    const data = await res.json();
    if (!data.result || !data.items || data.items.length === 0) break;

    for (const item of data.items) {
      if (new Date(item.created) < since) { hasMore = false; break; }
      allItems.push({ title: item.title || item.link, url: item.link, domain: item.domain || '', created: item.created });
    }
    if (data.items.length < 50) hasMore = false;
    page++;
    if (page >= 10) hasMore = false;
  }
  return allItems;
}

async function openAllUrls(urls) {
  const s = await getSettings();
  const active = !(s.openInBackground ?? true);
  for (const url of urls) chrome.tabs.create({ url, active });
}

// =====================
// X Share + AI Comment
// =====================

async function handleAiComment() {
  const btn = document.getElementById('ai-comment-btn');
  const status = document.getElementById('ai-status');
  const textarea = document.getElementById('share-comment');
  const settings = await getSettings();

  if (!settings.anthropicKey) {
    status.textContent = '⚙️ APIキーを設定してください';
    status.style.color = '#ef4444';
    return;
  }

  if (!currentTab?.url) return;

  btn.disabled = true;
  btn.querySelector('.ai-btn-text').style.display = 'none';
  btn.querySelector('.ai-btn-loading').style.display = 'inline';
  status.textContent = '生成中...';
  status.style.color = '#71717a';

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': settings.anthropicKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 300,
        messages: [{
          role: 'user',
          content: `あなたはUI/UXデザイナーであり、デザイン組織運営（DesignOps）にも携わっている人です。以下のWebページを読んで、独り言のようにつぶやいてください。

ページタイトル: ${currentTab.title}
URL: ${currentTab.url}

要件:
- 1〜2文の短いつぶやき（ツイート向け、100文字程度）
- 記事の著者に話しかけるのではなく、自分の中で考えている独り言のトーン
- この記事から得られる示唆や気づきについて、UI/UXデザインの実務やデザイン組織の運営にどう活かせそうかを考えている感じ
- 例:「〇〇という視点、デザインレビューのプロセスにも応用できそう」「これ、チームのナレッジ共有の仕組みを考えるときのヒントになるな」
- 専門的すぎず、デザインに興味がある人にも伝わる言葉で
- 絵文字は使わない
- コメント本文だけを返してください（余計な前置きや説明なし）`
        }],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`API エラー (${res.status})`);
    }

    const data = await res.json();
    const comment = data.content?.[0]?.text || '';
    textarea.value = comment;
    status.textContent = '✅ 生成完了';
    status.style.color = '#22c55e';
  } catch (e) {
    status.textContent = `❌ ${e.message}`;
    status.style.color = '#ef4444';
  } finally {
    btn.disabled = false;
    btn.querySelector('.ai-btn-text').style.display = 'inline';
    btn.querySelector('.ai-btn-loading').style.display = 'none';
  }
}

function handleShare() {
  if (!currentTab?.url) return;

  const comment = document.getElementById('share-comment').value.trim();
  const text = comment ? `${comment}` : '';
  const params = new URLSearchParams();
  if (text) params.set('text', text);
  params.set('url', currentTab.url);

  const intentUrl = `https://x.com/intent/tweet?${params.toString()}`;
  chrome.tabs.create({ url: intentUrl });
}

// =====================
// UI Helpers
// =====================

function showBatchResult(msg, type) {
  const area = document.getElementById('batch-result');
  const el = document.getElementById('batch-message');
  area.style.display = 'block';
  el.className = `result-message ${type}`;
  el.textContent = msg;
}

function hideBatchResult() { document.getElementById('batch-result').style.display = 'none'; }

function showArticleList(articles) {
  const area = document.getElementById('batch-result');
  const list = document.getElementById('article-list');
  area.style.display = 'block';
  list.innerHTML = '';
  const count = Math.min(articles.length, 15);
  for (let i = 0; i < count; i++) {
    const a = articles[i];
    const div = document.createElement('div');
    div.className = 'article-item';
    div.innerHTML = `<span class="article-domain">${esc(a.domain)}</span><span class="article-title" title="${esc(a.title)}">${esc(a.title)}</span>`;
    list.appendChild(div);
  }
  if (articles.length > count) {
    const more = document.createElement('div');
    more.className = 'article-item';
    more.innerHTML = `<span style="color:#52525b;font-size:11px;">…他 ${articles.length - count}件</span>`;
    list.appendChild(more);
  }
}

function showWarning(count) {
  document.getElementById('warning-area').style.display = 'block';
  document.getElementById('warning-count').textContent = count;
}

function hideWarning() { document.getElementById('warning-area').style.display = 'none'; }

function esc(str) { const d = document.createElement('div'); d.textContent = str || ''; return d.innerHTML; }

function getSettings() {
  return new Promise(resolve => {
    chrome.storage.sync.get({
      raindropToken: '',
      anthropicKey: '',
      maxTabs: 30,
      openInBackground: true,
    }, resolve);
  });
}
