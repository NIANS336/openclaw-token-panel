const $ = (id) => document.getElementById(id);

function fmt(n) {
  return Number(n || 0).toLocaleString('zh-CN');
}

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getApiKey() {
  return localStorage.getItem('openclaw_api_key') || '';
}

function short(s) {
  if (!s) return '--';
  return String(s).length > 52 ? String(s).slice(0, 49) + '…' : String(s);
}

function toast(text) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2200);
}

function renderTrend(items) {
  const root = $('trend-chart');
  root.innerHTML = '';
  if (!items.length) {
    root.innerHTML = '<div class="muted">还没有可展示的 token 趋势数据</div>';
    return;
  }
  const max = Math.max(...items.map(x => x.total), 1);
  items.forEach(item => {
    const wrap = document.createElement('div');
    wrap.className = 'bar-wrap';
    const value = document.createElement('div');
    value.className = 'bar-value';
    value.textContent = fmt(item.total);
    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.style.height = `${Math.max(6, (item.total / max) * 180)}px`;
    const label = document.createElement('div');
    label.className = 'bar-label';
    label.textContent = item.date.slice(5);
    wrap.append(value, bar, label);
    root.appendChild(wrap);
  });
}

function renderRecent(items) {
  const root = $('recent-usage');
  root.innerHTML = '';
  if (!items.length) {
    root.innerHTML = '<div class="muted">暂无最近 token 记录</div>';
    return;
  }
  items.forEach(item => {
    const el = document.createElement('div');
    el.className = 'usage-item';
    el.innerHTML = `
      <div class="row"><div class="model">${esc(item.model || '--')}</div><div class="tokens">${fmt(item.totalTokens)} tk</div></div>
      <div class="row muted"><span>${item.timestamp ? esc(new Date(item.timestamp).toLocaleString('zh-CN')) : '--'}</span><span>in ${fmt(item.input)} / out ${fmt(item.output)}</span></div>
    `;
    root.appendChild(el);
  });
}

function pickLan(network) {
  if (!Array.isArray(network) || !network.length) return '--';
  return network.map(x => `${x.address}:3188`).join(' · ');
}

function render(data) {
  const st = data.status || {};
  const usage = data.usage || {};
  $('runtime-pill').textContent = st.gatewayRuntime || (st.ok ? '运行中' : '异常');
  $('service-status').textContent = st.gatewayRuntime?.includes('running') ? 'Running' : (st.ok ? 'Ready' : 'Stopped');
  $('listening').textContent = st.listening || '--';
  $('current-model').textContent = st.currentModel || '--';
  $('default-model').textContent = st.defaultModel || '--';
  $('active-sessions').textContent = fmt(st.activeSessions || 0);
  $('lan-address').textContent = pickLan(data.network);
  $('today-total').textContent = fmt(usage.today?.total);
  $('today-input').textContent = fmt(usage.today?.input);
  $('today-output').textContent = fmt(usage.today?.output);
  $('week-total').textContent = fmt(usage.week?.total);
  $('week-count').textContent = fmt(usage.week?.count);
  $('month-total').textContent = fmt(usage.month?.total);
  $('month-cache').textContent = fmt(usage.month?.cacheRead);
  $('all-total').textContent = fmt(usage.total?.total);
  $('all-count').textContent = fmt(usage.total?.count);
  $('host').textContent = data.host || '--';
  $('platform').textContent = data.platform || '--';
  $('node-version').textContent = data.nodeVersion || '--';
  $('gateway-dashboard').textContent = short(st.dashboard);
  $('log-file').textContent = short(data.logs?.file || st.logPath);
  $('updated-at').textContent = `更新于 ${new Date(data.generatedAt).toLocaleTimeString('zh-CN')}`;
  $('logs').textContent = (data.logs?.lines || []).join('\n') || '暂无日志';
  renderTrend(usage.trend || []);
  renderRecent(usage.recent || []);
}

async function refresh() {
  const res = await fetch('/api/status');
  const data = await res.json();
  render(data);
}

async function sendAction(action) {
  const buttons = Array.from(document.querySelectorAll('.action'));
  buttons.forEach(b => b.disabled = true);
  try {
    const headers = { 'Content-Type': 'application/json' };
    const key = getApiKey();
    if (key) headers['Authorization'] = `Bearer ${key}`;
    const res = await fetch('/api/action', {
      method: 'POST',
      headers,
      body: JSON.stringify({ action })
    });
    if (res.status === 401) {
      const newKey = prompt('API key required. Enter your API_KEY:');
      if (newKey) {
        localStorage.setItem('openclaw_api_key', newKey);
        buttons.forEach(b => b.disabled = false);
        return sendAction(action);
      }
      throw new Error('Authentication required');
    }
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || data.result?.stderr || '操作失败');
    toast(`${action} 已执行`);
    await refresh();
  } catch (err) {
    toast(`失败：${err.message || err}`);
  } finally {
    buttons.forEach(b => b.disabled = false);
  }
}

document.querySelectorAll('[data-action]').forEach(btn => {
  btn.addEventListener('click', () => sendAction(btn.dataset.action));
});
$('refresh-btn').addEventListener('click', refresh);
refresh();
setInterval(refresh, 15000);
