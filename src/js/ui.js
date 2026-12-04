// ui.js – helper animasi & tampilan
export const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const ease = (t) => 1 - Math.pow(1 - t, 3);

// Angka berubah halus dari nilai lama ke nilai baru
export function tween(el, to, format, duration = 650) {
  cancelAnimationFrame(el._raf);
  const from = el._cur ?? to;
  if (reduceMotion || from === to) {
    el._cur = to;
    el.textContent = format(to);
    return;
  }
  const t0 = performance.now();
  const step = (now) => {
    const p = Math.min(1, (now - t0) / duration);
    el._cur = from + (to - from) * ease(p);
    el.textContent = format(el._cur);
    if (p < 1) el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}

// Ulang animasi CSS pada elemen yang sama
export function restart(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

// Gauge melingkar: pct 0–100 (CSS yang menganimasikan)
const CIRC = 2 * Math.PI * 52;
export function setGauge(ring, pct) {
  const p = Math.min(Math.max(pct, 0), 100);
  ring.style.strokeDashoffset = (CIRC * (1 - p / 100)).toFixed(2);
}

// Log kejadian (terbaru di atas, maksimal 40)
export function addLog(listEl, type, message) {
  const li = document.createElement("li");
  li.className = `log-${type}`;
  const time = document.createElement("time");
  time.textContent = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const text = document.createElement("span");
  text.textContent = message;
  li.append(time, text);
  listEl.prepend(li);
  while (listEl.children.length > 40) listEl.lastChild.remove();
}
