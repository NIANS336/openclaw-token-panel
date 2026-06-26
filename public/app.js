const $ = (id) => document.getElementById(id);

function fmt(n) {
  return Number(n || 0).toLocaleString('zh-CN');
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
      <div class="row"><div class="model">${item.model || '--'}</div><div class="tokens">${fmt(item.totalTokens)} tk</div></div>
      <div class="row muted"><span>${item.timestamp ? new Date(item.timestamp).toLocaleString('zh-CN') : '--'}</span><span>in ${fmt(item.input)} / out ${fmt(item.output)}</span></div>
    `;
    root.appendChild(el);
  });
}

function pickLan(network) {
  if (!Array.isArray(network) || !network.length) return '--';
  return network.map(x => `${x.address}:3188`).join(' · ');
}

function safeSet(id, text) {
  const el = $(id);
  if (el) el.textContent = text;
}

function render(data) {
  const st = data.status || {};
  const usage = data.usage || {};
  safeSet('runtime-pill', st.gatewayRuntime || (st.ok ? '运行中' : '异常'));
  safeSet('service-status', st.gatewayRuntime?.includes('running') ? 'Running' : (st.ok ? 'Ready' : 'Stopped'));
  safeSet('listening', st.listening || '--');
  safeSet('current-model', st.currentModel || '--');
  safeSet('default-model', st.defaultModel || '--');
  safeSet('active-sessions', fmt(st.activeSessions || 0));
  safeSet('lan-address', pickLan(data.network));
  safeSet('today-total', fmt(usage.today?.total));
  safeSet('today-input', fmt(usage.today?.input));
  safeSet('today-output', fmt(usage.today?.output));
  safeSet('week-total', fmt(usage.week?.total));
  safeSet('week-count', fmt(usage.week?.count));
  safeSet('month-total', fmt(usage.month?.total));
  safeSet('month-cache', fmt(usage.month?.cacheRead));
  safeSet('all-total', fmt(usage.total?.total));
  safeSet('all-count', fmt(usage.total?.count));
  safeSet('host', data.host || '--');
  safeSet('platform', data.platform || '--');
  safeSet('node-version', data.nodeVersion || '--');
  safeSet('gateway-dashboard', short(st.dashboard));
  safeSet('log-file', short(data.logs?.file || st.logPath));
  safeSet('updated-at', `更新于 ${new Date(data.generatedAt).toLocaleTimeString('zh-CN')}`);
  safeSet('logs', (data.logs?.lines || []).join('\n') || '暂无日志');
  renderTrend(usage.trend || []);
  renderRecent(usage.recent || []);
}

async function refresh() {
  try {
    const res = await fetch('/api/status');
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      console.error(`[refresh] Server returned ${res.status}: ${errBody}`);
      toast(`刷新失败：服务器返回 ${res.status}`);
      return;
    }
    const data = await res.json();
    render(data);
  } catch (err) {
    console.error(`[refresh] ${err.message || err}`);
    toast(`刷新失败：${err.message || '网络错误'}`);
  }
}

async function sendAction(action) {
  const buttons = Array.from(document.querySelectorAll('.action'));
  buttons.forEach(b => b.disabled = true);
  try {
    const res = await fetch('/api/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action })
    });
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
