// E1 音频合成：暗调环境垫 + 打字声 + 界面音（无外部素材，确定性）
import fs from 'fs';
const SR = 44100, DUR = 210, N = SR * DUR;
const L = new Float32Array(N), R = new Float32Array(N);
eval(fs.readFileSync('events.js', 'utf8').replace('window.E1 =', 'globalThis.E1 =').replace('window.READY_E1 = true;', ''));
const E = globalThis.E1;
const TAU = Math.PI * 2;

function add(t0, len, fn, g = 1) { // 写入样本
  const s = Math.max(0, Math.floor(t0 * SR)), e = Math.min(N, Math.floor((t0 + len) * SR));
  for (let i = s; i < e; i++) { const tt = (i - s) / SR; const v = fn(tt) * g; L[i] += v; R[i] += v * 0.96; }
}
function env(t, a, d) { return t < a ? t / a : Math.exp(-(t - a) / d); }
function noise() { let z = 12345; return () => { z = (z * 1103515245 + 12345) & 0x7fffffff; return z / 0x3fffffff - 1; }; }

// 1) 暗调 drone：55Hz 双失谐 + 110Hz + 低通噪声，随场景起伏
const nzw = noise();
add(9, DUR - 9, tt => {
  let g = 0.05 + 0.02 * Math.sin(tt * 0.13);
  if (tt > 86 && tt < 90) g += 0.10 * Math.exp(-(tt - 86) * 0.5);           // 故障涌起
  if (tt > 101 && tt < 108) g += 0.035;                                     // 长思考
  if (tt > 163 && tt < 178) g += 0.045;                                     // 名册
  if (tt > 181 && tt < 190) g += 0.075;                                     // 9 秒思考（张力顶点）
  if (tt > 202) g *= Math.exp(-(tt - 202) * 1.2);                           // 片尾收
  const f = 55 + (tt > 181 && tt < 190 ? 2.2 : 0);
  return g * (Math.sin(TAU * f * tt) + Math.sin(TAU * (f + 0.7) * tt) * 0.8 + Math.sin(TAU * f * 2 * tt) * 0.35
    + nzw() * 0.12);
});

// 2) 心跳：关键时刻 40Hz 双跳
[[86, 4], [87.4, 4], [138.5, 3], [140, 3], [188, 5], [189.3, 5], [199, 4], [200.3, 4]]
  .forEach(([t0, g]) => add(t0, 0.4, tt => Math.sin(TAU * 42 * tt) * env(tt, 0.005, 0.09) * 0.22 * g / 4));

// 3) 打字声（用户输入，逐字）
for (const m of E.messages) {
  if (m.role !== 'u' || !m.type) continue;
  const [s, e] = m.type, n = m.text.length, step = (e - s) / n;
  for (let i = 0; i < n; i++) {
    const t0 = s + i * step, hz = 1400 + ((i * 2654435761) % 500);
    add(t0, 0.05, tt => (noise()()) * env(tt, 0.001, 0.012) * 0.5 + Math.sin(TAU * hz * tt) * env(tt, 0.001, 0.015) * 0.12);
  }
  add(m.send, 0.15, tt => Math.sin(TAU * (700 - 2500 * tt) * tt) * env(tt, 0.002, 0.05) * 0.3); // 发送 pop
}
// 4) Claude 流式轻 tick（每 2 字）
for (const m of E.messages) {
  if (m.role !== 'c' || !m.resp) continue;
  const n = (m.text || '').length, step = (m.resp[1] - m.resp[0]) / Math.max(n, 1);
  for (let i = 0; i < n; i += 2) {
    const t0 = m.resp[0] + i * step;
    add(t0, 0.03, tt => Math.sin(TAU * 2400 * tt) * env(tt, 0.001, 0.008) * 0.05);
  }
  if (m.mono) { // mono 块：低沉 tick（异常感）
    const mn = m.mono, st2 = (mn.end - mn.start) / mn.text.length;
    for (let i = 0; i < mn.text.length; i++) {
      const t0 = mn.start + i * st2;
      add(t0, 0.06, tt => Math.sin(TAU * 190 * tt) * env(tt, 0.002, 0.03) * 0.28);
    }
  }
}
// 5) 名册划名（红笔重划：摩擦噪声 + 低击）
for (const t0 of E.overlayRoster.strikes) {
  add(t0, 0.5, tt => (noise()()) * Math.min(1, tt * 12) * (tt > 0.35 ? Math.exp(-(tt - 0.35) * 8) : 1) * 0.16);
  add(t0 + 0.42, 0.25, tt => Math.sin(TAU * 70 * tt) * env(tt, 0.004, 0.07) * 0.3);
}
// 6) 键盘节奏（片头三短一长 + 点击声）
for (const t0 of E.intro.keys) {
  const len = t0 > 5 ? 0.22 : 0.06;
  add(t0, len, tt => (noise()()) * env(tt, 0.001, len < 0.1 ? 0.015 : 0.09) * (len < 0.1 ? 0.5 : 0.65));
}
for (const t0 of E.clicks) add(t0, 0.04, tt => (noise()()) * env(tt, 0.001, 0.008) * 0.4);
// 7) 窗口/浮层 whoosh
[[19.2, 0.5], [31.5, 0.4], [38.7, 0.6], [163.2, 0.8]]
  .forEach(([t0, g]) => add(t0, 0.7, tt => Math.sin(TAU * (300 + 900 * tt) * tt) * Math.sin(Math.PI * tt / 0.7) * 0.1 * g));

// 归一化 + 简单限幅 + 写 WAV（立体声 16bit）
let peak = 0;
for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
const g = 0.85 / peak;
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVEfmt ', 8);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) {
  let l = Math.tanh(L[i] * g * 1.2), r = Math.tanh(R[i] * g * 1.2);
  buf.writeInt16LE(Math.max(-32768, Math.min(32767, l * 32767)), 44 + i * 4);
  buf.writeInt16LE(Math.max(-32768, Math.min(32767, r * 32767)), 44 + i * 4 + 2);
}
fs.mkdirSync('audio', { recursive: true });
fs.writeFileSync('audio/final.wav', buf);
console.log('audio/final.wav written', DUR + 's', (buf.length / 1e6).toFixed(1) + 'MB');
