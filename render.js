// E1 确定性渲染引擎：render(t) 只依赖 t
const E = window.E1, W = E.W, H = E.H;
const AST = '<svg viewBox="0 0 24 24" style="width:22px;height:22px;vertical-align:-4px"><g stroke="#d97757" stroke-width="2.8" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="21"/><line x1="4.2" y1="7.5" x2="19.8" y2="16.5"/><line x1="19.8" y1="7.5" x2="4.2" y2="16.5"/></g></svg>';
const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = k => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; // inOutQuad
const win01 = (t, s, e, f = 0.5) => clamp((t - s) / f, 0, 1) * clamp((e - t) / f, 0, 1); // 淡入淡出窗口
const seg = (t, s, e) => clamp((t - s) / (e - s), 0, 1);
const pulse = (t, p) => 0.5 + 0.5 * Math.sin(t * p);

// ---------- 静态 DOM 构建 ----------
const chat = $('chat');
const msgs = E.messages.map(m => {
  const el = document.createElement('div');
  el.className = 'msg ' + (m.role === 'u' ? 'u' : 'c');
  if (m.role === 'c') el.innerHTML = '<span class="av"><svg viewBox="0 0 24 24" style="width:22px;height:22px;vertical-align:-4px"><g stroke="#d97757" stroke-width="2.8" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="21"/><line x1="4.2" y1="7.5" x2="19.8" y2="16.5"/><line x1="19.8" y1="7.5" x2="4.2" y2="16.5"/></g></svg></span>';
  const body = document.createElement('span'); el.appendChild(body);
  const chipHtml = m.chip ? '<div class="chip">守夜03（32MB）</div><br>' : '';
  const thinkEl = m.think ? (() => { const d = document.createElement('div'); d.className = 'think'; d.innerHTML = '<span class="a"><svg viewBox="0 0 24 24" style="width:22px;height:22px;vertical-align:-4px"><g stroke="#d97757" stroke-width="2.8" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="21"/><line x1="4.2" y1="7.5" x2="19.8" y2="16.5"/><line x1="19.8" y1="7.5" x2="4.2" y2="16.5"/></g></svg></span> 正在思考…'; el.appendChild(d); return d; })() : null;
  const monoEl = m.mono ? (() => { const d = document.createElement('div'); d.className = 'mono'; el.appendChild(d); return d; })() : null;
  const body2 = m.resp2 ? (() => { const d = document.createElement('div'); el.appendChild(d); return d; })() : null;
  chat.appendChild(el);
  return { el, body, thinkEl, monoEl, body2, m };
});

const clBody = $('clBody');
E.checklistLines.forEach((line, i) => {
  const d = document.createElement('div'); d.textContent = line; clBody.appendChild(d);
  if (i === 0) { d.style.fontWeight = 'bold'; d.style.marginBottom = '10px'; }
});

const rrows = $('rrows');
const rowEls = E.roster.names.map((nm, i) => {
  const d = document.createElement('div'); d.className = 'rrow';
  d.innerHTML = `<span class="no">${String(i + 1).padStart(2, '0')}</span><span class="nm">${nm}</span>`;
  if (E.roster.struck.includes(i)) { const s = document.createElement('div'); s.className = 'strike'; d.appendChild(s); d._strike = s; }
  if (i === E.roster.folded) { const f = document.createElement('div'); f.className = 'fold'; d.appendChild(f); }
  rrows.appendChild(d); return d;
});
$('rtitle').textContent = E.roster.title;
$('rnote').textContent = E.roster.note;

// 光标涟漪
const ripples = E.clicks.map(t => {
  const r = document.createElement('div'); r.className = 'ripple';
  $('cam').appendChild(r); return { t, el: r };
});

// ---------- render(t) ----------
function render(t) {
  const D = E.desktop;
  $('desktop').style.opacity = seg(t, D.fadeIn[0], D.fadeIn[1]) * (1 - seg(t, E.outro.start, E.outro.start + 0.6));

  // 片头
  const bl = $('blacklayer');
  bl.style.opacity = 1 - seg(t, E.intro.black[1] - 1.2, E.intro.black[1]);
  $('datesub').textContent = '2004-01-07';
  $('datesub').style.opacity = win01(t, E.intro.date[0], E.intro.date[1], 1.2);

  // 探窗与浮层
  const ex = $('explorer'); ex.style.opacity = win01(t, 15.3, 31.8, 0.5);
  const ck = $('checklist'); ck.style.opacity = seg(t, E.overlayChecklist.open[0], E.overlayChecklist.open[1]) * (1 - seg(t, E.overlayChecklist.close[0], E.overlayChecklist.close[1]));
  const clStart = E.overlayChecklist.open[1] + 0.2;
  [...clBody.children].forEach((d, i) => {
    const s = clStart + i * 1.6;
    d.style.opacity = seg(t, s, s + 0.8);
  });

  // Claude 窗口
  const cw = $('claudeWin');
  const pop = seg(t, E.claudeOpen[0], E.claudeOpen[1]);
  cw.style.opacity = pop * (1 - seg(t, E.outro.start, E.outro.start + 0.5));
  const sc = 0.92 + 0.08 * ease(pop);
  cw.style.transform = `scale(${sc})`;
  cw.style.transformOrigin = '50% 40%';

  // 消息流
  for (const it of msgs) {
    const m = it.m;
    let show = false;
  if (m.role === 'u') { show = t >= m.send; if (m.chip && !it.chipEl) { it.chipEl = document.createElement('div'); it.chipEl.className = 'chip'; it.chipEl.textContent = '守夜03（32MB）'; it.el.insertBefore(it.chipEl, it.el.firstChild); } }
    else { show = !!(m.resp && t >= m.resp[0]) || (m.mono && t >= m.mono.start); }
    it.el.style.display = show ? 'block' : 'none';
    if (!show) continue;
    // 思考条
    if (it.thinkEl) {
      const on = m.think && t >= m.think[0] && t < (m.resp ? m.resp[0] : 1e9);
      it.thinkEl.style.display = on ? 'block' : 'none';
      if (on) {
        const dur = m.think[1] - m.think[0];
        it.thinkEl.innerHTML = `<span class="a">${AST}</span> 正在思考${dur >= 8 ? '（很久）' : ''}…`;
        it.thinkEl.querySelector('.a').style.opacity = 0.4 + 0.6 * pulse(t, 3);
      }
    }
    // mono 块
    if (it.monoEl) {
      const mn = m.mono;
      const full = mn.text, n = Math.floor(seg(t, mn.start, mn.end) * full.length);
      const prev = it.monoEl.dataset.n || -1;
      it.monoEl.style.display = t >= mn.start ? 'block' : 'none';
      it.monoEl.textContent = full.slice(0, n) + (t < mn.end ? '▌' : '');
      it.monoEl.dataset.n = n;
    }
    // 正文流式
    const rs = m.resp;
    if (m.role === 'u') {
      it.body.textContent = m.text || '';
      continue;
    }
    if (rs) {
      const full = (m.text || '').replace(/\n/g, '<br>');
      const n = Math.floor(seg(t, rs[0], rs[1]) * (m.text || '').length);
      it.body.innerHTML = full.slice(0, 0) + esc((m.text || '').slice(0, n)) + (t < rs[1] ? '<span class="caret"></span>' : '');
      if (m.resp2) {
        const n2 = Math.floor(seg(t, m.resp2[0], m.resp2[1]) * (m.text2 || '').length);
        it.body2.textContent = (m.text2 || '').slice(0, n2) + (t < m.resp2[1] ? '▌' : '');
      }
    }
  }
  // 输入框
  const cur = E.messages.filter(m => m.role === 'u' && t >= m.type[0] && t < m.send).pop();
  $('cText').textContent = cur ? cur.text.slice(0, Math.floor(seg(t, cur.type[0], cur.type[1]) * cur.text.length)) + '│' : '';
  $('sendBtn').style.opacity = cur ? 1 : 0.35;

  // 名册
  const ro = $('roster');
  ro.style.opacity = seg(t, E.overlayRoster.open[0], E.overlayRoster.open[1]) * (1 - seg(t, E.outro.start - 1.5, E.outro.start - 0.9));
  const zk = seg(t, E.overlayRoster.zoom[0], E.overlayRoster.zoom[1]);
  $('paper').style.transform = `scale(${lerp(1, 1.35, ease(zk))}) translateX(${lerp(0, -60, ease(zk))}px)`;
  rowEls.forEach((d, i) => {
    d.style.opacity = seg(t, E.overlayRoster.open[1] + 0.3 + i * 0.35, E.overlayRoster.open[1] + 0.8 + i * 0.35);
    if (d._strike) {
      const st = E.overlayRoster.strikes[E.roster.struck.indexOf(i)];
      d._strike.style.width = seg(t, st, st + 0.45) * 260 + 'px';
    }
  });

  // 光标
  const C = E.cursor;
  let cx = C[0][1], cy = C[0][2];
  for (let i = 0; i < C.length - 1; i++) {
    if (t >= C[i][0] && t <= C[i + 1][0]) {
      const k = ease(seg(t, C[i][0], C[i + 1][0]));
      cx = lerp(C[i][1], C[i + 1][1], k); cy = lerp(C[i][2], C[i + 1][2], k); break;
    }
    if (t > C[i + 1][0]) { cx = C[i + 1][1]; cy = C[i + 1][2]; }
  }
  const cur2 = $('cursor');
  cur2.style.opacity = (t > 9 && t < E.outro.start) ? 0.95 : 0;
  cur2.style.left = (cx - 4) + 'px'; cur2.style.top = (cy - 2) + 'px';
  for (const r of ripples) {
    const k = seg(t, r.t, r.t + 0.5);
    r.el.style.opacity = (1 - k) * (t >= r.t ? 1 : 0);
    const s = 14 + k * 46;
    r.el.style.width = s + 'px'; r.el.style.height = s + 'px';
    r.el.style.left = (cx - s / 2) + 'px'; r.el.style.top = (cy - s / 2) + 'px';
  }

  // 镜头
  const CM = E.cam; let ci = 0;
  for (let i = 0; i < CM.length - 1; i++) if (t >= CM[i][0]) ci = i;
  const c0 = CM[ci], c1 = CM[Math.min(ci + 1, CM.length - 1)];
  const ck2 = ease(clamp((t - c0[0]) / Math.max(0.001, c1[0] - c0[0]), 0, 1));
  const z = lerp(c0[3], c1[3], ck2), fx = lerp(c0[1], c1[1], ck2), fy = lerp(c0[2], c1[2], ck2);
  let tx = W / 2 - fx * z, ty = H / 2 - fy * z;

  // 故障
  const g0 = E.glitch[0], g1 = E.glitch[1];
  if (t >= g0 && t <= g1) {
    const q = win01(t, g0, g1, 0.4);
    const jx = ((Math.floor(t * 12) % 2) ? 2.5 : -2.5) * q, jy = ((Math.floor(t * 17) % 2) ? 1.5 : -1.5) * q;
    tx += jx * 4; ty += jy * 3;
    cw.style.transform = `translate(${jx}px,${jy}px)`;
    $('glitchbar').style.opacity = 0.5 * q;
  } else { $('glitchbar').style.opacity = 0; }
  $('cam').style.transform = `translate(${tx.toFixed(2)}px,${ty.toFixed(2)}px) scale(${z.toFixed(4)})`;

  // 闪白转场
  let fo = 0;
  for (const f of E.flash) if (t >= f[0] && t <= f[1]) fo = Math.max(fo, 1 - seg(t, f[0], f[1]));
  $('flash').style.opacity = fo * 0.85;

  // 字幕
  let subT = null;
  for (const s of E.subs) if (t >= s.s && t <= s.e) subT = s;
  const subEl = $('sub');
  if (subT) {
    const k = Math.min(seg(t, subT.s, subT.s + 0.4), 1 - seg(t, subT.e - 0.4, subT.e));
    subEl.textContent = subT.text; subEl.style.opacity = k;
  } else subEl.style.opacity = 0;

  // 片尾
  const o = E.outro;
  $('epcard').style.opacity = seg(t, o.start, o.start + 0.8);
  $('epT1').textContent = '第 1 集 · 守夜 03';
  $('epT1').style.opacity = seg(t, o.title[0], o.title[0] + 0.8);
  $('outrotease').textContent = '7 个名字，都不在同班名单里。';
  $('outrotease').style.opacity = seg(t, o.tease[0], o.tease[0] + 0.8);
  $('epT2').textContent = '凌晨三点的访客';
  $('epT2').style.opacity = seg(t, o.title[0] + 0.5, o.title[0] + 1.2);
}

function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }

window.render = render;
window.READY = false;
if (document.fonts && document.fonts.ready) {
  document.fonts.ready.then(() => { render(0); window.READY = true; });
} else { render(0); window.READY = true; }
