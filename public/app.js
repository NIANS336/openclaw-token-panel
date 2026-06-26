const $ = (id) => document.getElementById(id);

function fmt(n) {
  return Number(n || 0).toLocaleString('zh-CN');
}

function short(s) {
  if (!s) return '--';
  return String(s).length > 52 ? String(s).slice(0, 49) + '…' : String(s);
}

function setText(id, value) {
  $(id).textContent = value || '--';
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function renderList(rootId, items, emptyMsg, renderItem) {
  const root = $(rootId);
  root.innerHTML = '';
  if (!items.length) {
    root.innerHTML = `<div class="muted">${emptyMsg}</div>`;
    return;
  }
  items.forEach(item => root.appendChild(renderItem(item)));
}

function toast(text) {
  const t = el('div', 'toast', text);
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

function renderTrend(items) {
  const max = Math.max(...items.map(x => x.total), 1);
  renderList('trend-chart', items, '还没有可展示的 token 趋势数据', item => {
    const wrap = el('div', 'bar-wrap');
    const bar = el('div', 'bar');
    bar.style.height = `${Math.max(6, (item.total / max) * 180)}px`;
    wrap.append(
      el('div', 'bar-value', fmt(item.total)),
      bar,
      el('div', 'bar-label', item.date.slice(5))
    );
    return wrap;
  });
}

function renderRecent(items) {
  renderList('recent-usage', items, '暂无最近 token 记录', item => {
    const card = el('div', 'usage-item');
    card.innerHTML = `
      <div class="row"><div class="model">${item.model || '--'}</div><div class="tokens">${fmt(item.totalTokens)} tk</div></div>
      <div class="row muted"><span>${item.timestamp ? new Date(item.timestamp).toLocaleString('zh-CN') : '--'}</span><span>in ${fmt(item.input)} / out ${fmt(item.output)}</span></div>
    `;
    return card;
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
  $('active-sessions').textContent = fmt(st.activeSessions || 0);
  $('lan-address').textContent = pickLan(data.network);

  setText('listening', st.listening);
  setText('current-model', st.currentModel);
  setText('default-model', st.defaultModel);
  setText('host', data.host);
  setText('platform', data.platform);
  setText('node-version', data.nodeVersion);

  const statBindings = [
    ['today-total', usage.today?.total],
    ['today-input', usage.today?.input],
    ['today-output', usage.today?.output],
    ['week-total', usage.week?.total],
    ['week-count', usage.week?.count],
    ['month-total', usage.month?.total],
    ['month-cache', usage.month?.cacheRead],
    ['all-total', usage.total?.total],
    ['all-count', usage.total?.count]
  ];
  statBindings.forEach(([id, val]) => { $(id).textContent = fmt(val); });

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
