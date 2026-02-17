document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  document.getElementById('save-btn').addEventListener('click', saveSettings);
  document.getElementById('test-btn').addEventListener('click', testConnections);

  document.querySelectorAll('.toggle-visibility').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = document.getElementById(btn.dataset.target);
      input.type = input.type === 'password' ? 'text' : 'password';
      btn.textContent = input.type === 'password' ? '👁' : '🙈';
    });
  });
});

function loadSettings() {
  chrome.storage.sync.get({
    raindropToken: '', anthropicKey: '', maxTabs: 30, openInBackground: true,
  }, (s) => {
    document.getElementById('raindrop-token').value = s.raindropToken;
    document.getElementById('anthropic-key').value = s.anthropicKey;
    document.getElementById('max-tabs').value = s.maxTabs;
    document.getElementById('open-in-background').checked = s.openInBackground;
  });
}

function saveSettings() {
  chrome.storage.sync.set({
    raindropToken: document.getElementById('raindrop-token').value.trim(),
    anthropicKey: document.getElementById('anthropic-key').value.trim(),
    maxTabs: parseInt(document.getElementById('max-tabs').value, 10) || 30,
    openInBackground: document.getElementById('open-in-background').checked,
  }, () => showStatus('✅ 設定を保存しました', 'success'));
}

async function testConnections() {
  showStatus('🔍 接続テスト中...', 'info');
  const results = [];

  // Raindrop
  const rdToken = document.getElementById('raindrop-token').value.trim();
  if (rdToken) {
    try {
      const res = await fetch('https://api.raindrop.io/rest/v1/user', { headers: { 'Authorization': `Bearer ${rdToken}` } });
      if (res.ok) {
        const d = await res.json();
        results.push(`💧 Raindrop.io: ✅ ${d.user?.fullName || d.user?.name || '接続成功'}`);
      } else {
        results.push(`💧 Raindrop.io: ❌ (${res.status})`);
      }
    } catch (e) { results.push(`💧 Raindrop.io: ❌ ${e.message}`); }
  } else { results.push('💧 Raindrop.io: ⏭️ 未設定'); }

  // Anthropic
  const aiKey = document.getElementById('anthropic-key').value.trim();
  if (aiKey) {
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': aiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-20250514',
          max_tokens: 10,
          messages: [{ role: 'user', content: 'Hi' }],
        }),
      });
      if (res.ok) {
        results.push('✨ Anthropic API: ✅ 接続成功');
      } else {
        results.push(`✨ Anthropic API: ❌ (${res.status})`);
      }
    } catch (e) { results.push(`✨ Anthropic API: ❌ ${e.message}`); }
  } else { results.push('✨ Anthropic API: ⏭️ 未設定'); }

  const ok = results.every(r => r.includes('✅') || r.includes('⏭️'));
  showStatus(results.join('\n'), ok ? 'success' : 'error');
}

function showStatus(msg, type) {
  const el = document.getElementById('status-message');
  el.style.display = 'block';
  el.className = `status-message ${type}`;
  el.textContent = msg;
  el.style.whiteSpace = 'pre-line';
  if (type === 'success') setTimeout(() => { el.style.display = 'none'; }, 4000);
}
