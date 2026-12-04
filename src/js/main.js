import { initPowerChart, updatePowerChart } from "./chart.js";
import { loadConfig, saveConfig, defaults, uid } from "./storage.js";
import { tween, restart, setGauge, addLog } from "./ui.js";

const $ = (id) => document.getElementById(id);
const el = {
  list: $("appliance-list"), mcb: $("mcb-limit"), status: $("system-status"), banner: $("trip-banner"),
  reset: $("reset-mcb-btn"), pause: $("pause-btn"), flash: $("flash"),
  voltage: $("val-voltage"), current: $("val-current"), power: $("val-power"), headroom: $("val-headroom"),
  cost: $("val-cost"), kwh: $("val-kwh"),
  gauge: $("gauge"), ring: $("gauge-ring"), gaugePct: $("gauge-percent"), gaugeSub: $("val-load-percent"),
  log: $("event-log"), clearLog: $("clear-log"),
  form: $("add-form"), addName: $("add-name"), addWatt: $("add-watt"),
  speed: $("speed"), delay: $("trip-delay"), tariff: $("tariff"),
  resetEnergy: $("reset-energy"), resetSettings: $("reset-settings"), scenarios: $("scenarios"),
};

const SPEED_LABEL = { 1: "1 dtk = 1 dtk", 60: "1 dtk = 1 mnt", 600: "1 dtk = 10 mnt", 3600: "1 dtk = 1 jam" };
const SCENARIOS = { off: [], normal: ["lamp", "fridge", "pc"], overload: null }; // null = semua alat
const STATUS = {
  normal: { pill: "normal", text: "NORMAL", gauge: "normal", chart: "normal" },
  warning: { pill: "warning", text: "WARNING (>85%)", gauge: "warning", chart: "warning" },
  overload: { pill: "trip", text: "", gauge: "danger", chart: "danger" },
  trip: { pill: "trip", text: "TRIP / CUT-OFF", gauge: "danger", chart: "danger" },
};

// ---------- state ----------
let cfg = loadConfig();
let tripped = false;
let overload = 0;
let kwh = 0;
let voltage = 220;
let paused = false;
let timer = null;
let lastLevel = null;
const rows = new Map(); // id -> { el, input, share, del, name, watt }

const chart = initPowerChart($("powerChart"));
const save = () => saveConfig(cfg);
const fmtRp = (n) => `Rp ${Math.round(n).toLocaleString("id-ID")}`;

// ---------- daftar peralatan (dibuat sekali, lalu hanya di-update) ----------
function mountRow(a, animate = false) {
  const item = document.createElement("div");
  item.className = "appliance-item" + (animate ? " enter" : "");
  item.dataset.id = a.id;
  item.innerHTML = `
    <div class="appliance-info"><strong></strong><span></span><i class="share"><b></b></i></div>
    <div class="appliance-actions">
      <button type="button" class="del" aria-label="Hapus peralatan" hidden>✕</button>
      <label class="switch"><input type="checkbox" /><span class="slider"></span></label>
    </div>`;
  const row = {
    el: item,
    input: item.querySelector("input"),
    share: item.querySelector(".share b"),
    del: item.querySelector(".del"),
  };
  item.querySelector("strong").textContent = a.name;
  item.querySelector(".appliance-info span").textContent = `Daya: ${a.watt} Watt`;
  row.input.setAttribute("aria-label", `Nyalakan ${a.name}`);
  rows.set(a.id, row);
  el.list.appendChild(item);
  syncRow(a);
}

function syncRow(a) {
  const r = rows.get(a.id);
  if (!r) return;
  r.el.classList.toggle("active", a.active);
  r.input.checked = a.active;
  r.input.disabled = tripped;
  r.del.hidden = !a.custom;
  r.share.style.width = `${Math.min(100, (a.watt / cfg.mcbLimit) * 100)}%`;
}

function syncAll() {
  cfg.appliances.forEach(syncRow);
  el.scenarios.querySelectorAll("button").forEach((b) => (b.disabled = tripped));
}

function rebuildList() {
  rows.clear();
  el.list.replaceChildren();
  cfg.appliances.forEach((a) => mountRow(a));
  syncAll();
}

function setActive(a, on) {
  if (tripped || a.active === on) return;
  a.active = on;
  save();
  syncRow(a);
  addLog(el.log, on ? "on" : "off", `${a.name} ${on ? "dinyalakan" : "dimatikan"} (${a.watt} W)`);
  tick(false);
}

el.list.addEventListener("change", (e) => {
  const id = e.target.closest(".appliance-item")?.dataset.id;
  const a = cfg.appliances.find((x) => x.id === id);
  if (a) setActive(a, e.target.checked);
});

el.list.addEventListener("click", (e) => {
  if (!e.target.closest(".del")) return;
  const item = e.target.closest(".appliance-item");
  const a = cfg.appliances.find((x) => x.id === item.dataset.id);
  if (!a) return;
  cfg.appliances = cfg.appliances.filter((x) => x !== a);
  rows.delete(a.id);
  save();
  item.style.height = `${item.offsetHeight}px`; // supaya bisa dianimasikan menutup
  requestAnimationFrame(() => item.classList.add("leaving"));
  setTimeout(() => item.remove(), 400);
  addLog(el.log, "off", `${a.name} dihapus dari daftar`);
  tick(false);
});

el.form.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = el.addName.value.trim().slice(0, 30);
  const watt = Math.round(+el.addWatt.value);
  if (!name || !(watt >= 1 && watt <= 5000)) {
    restart(el.form, "shake");
    return;
  }
  const a = { id: uid(), name, watt, active: false, custom: true };
  cfg.appliances.push(a);
  mountRow(a, true);
  save();
  addLog(el.log, "info", `Peralatan baru: ${name} (${watt} W)`);
  el.form.reset();
  el.addName.focus();
});

el.scenarios.addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || tripped) return;
  const ids = SCENARIOS[b.dataset.scenario];
  cfg.appliances.forEach((a) => (a.active = ids === null || ids.includes(a.id)));
  save();
  syncAll();
  addLog(el.log, "info", `Skenario: ${b.textContent}`);
  tick(false);
});

// ---------- simulasi ----------
function measure() {
  if (tripped) return { voltage: 0, current: 0, power: 0 };
  // tegangan PLN naik-turun pelan (random walk) di sekitar 220 V
  voltage += (Math.random() - 0.5) * 0.8 + (220 - voltage) * 0.1;
  voltage = Math.min(222.5, Math.max(218.5, voltage));
  const v = +voltage.toFixed(1);
  const base = cfg.appliances.reduce((s, a) => s + (a.active ? a.watt : 0), 0);
  const noise = base > 0 ? Math.round(Math.random() * 4 - 2) : 0;
  const power = Math.max(0, base + noise);
  return { voltage: v, current: +(power / v).toFixed(2), power };
}

function trip() {
  tripped = true;
  overload = 0;
  cfg.appliances.forEach((a) => (a.active = false));
  save();
  syncAll();
  document.body.classList.add("tripped");
  el.banner.classList.add("show");
  el.banner.inert = false;
  restart(el.flash, "go");
  addLog(el.log, "danger", "MCB TRIP! Beban melebihi batas, listrik diputus otomatis");
}

el.reset.addEventListener("click", () => {
  tripped = false;
  overload = 0;
  document.body.classList.remove("tripped");
  el.banner.classList.remove("show");
  el.banner.inert = true;
  syncAll();
  addLog(el.log, "on", "MCB di-reset, listrik tersambung kembali");
  tick(false);
});

// advance=false → hanya segarkan tampilan (tanpa menambah waktu/kWh/grafik)
function tick(advance = true) {
  let m = measure();
  const limit = cfg.mcbLimit;

  if (!tripped) {
    if (m.power > limit) {
      if (advance) overload++;
      if (overload >= cfg.tripDelay) {
        trip();
        m = measure();
      }
    } else overload = 0;
  }

  const pct = (m.power / limit) * 100;
  const level = tripped ? "trip" : m.power > limit ? "overload" : pct >= 85 ? "warning" : "normal";
  const s = STATUS[level];

  if (lastLevel && level !== lastLevel && level !== "trip") {
    if (level === "warning") addLog(el.log, "warn", "Beban mendekati batas MCB (>85%)");
    else if (level === "overload") addLog(el.log, "danger", "Beban melewati batas MCB!");
    else if (lastLevel !== "trip") addLog(el.log, "on", "Beban kembali normal");
  }
  lastLevel = level;

  el.status.dataset.state = s.pill;
  el.status.textContent = level === "overload" ? `OVERLOAD (${overload}/${cfg.tripDelay}s)` : s.text;
  el.gauge.dataset.state = s.gauge;

  if (advance) kwh += (m.power / 1000) * (cfg.speed / 3600);

  tween(el.voltage, m.voltage, (v) => `${v.toFixed(1)} V`);
  tween(el.current, m.current, (v) => `${v.toFixed(2)} A`);
  tween(el.power, m.power, (v) => `${Math.round(v)} W`);
  tween(el.cost, kwh * cfg.tariff, fmtRp);
  tween(el.gaugePct, pct, (v) => `${Math.round(v)}%`);
  setGauge(el.ring, pct);
  el.gaugeSub.textContent = `dari ${limit} VA`;
  el.headroom.textContent = tripped ? "MCB terputus" : m.power <= limit ? `Sisa kapasitas: ${limit - m.power} W` : `Melebihi batas ${m.power - limit} W`;
  el.kwh.textContent = `${kwh.toFixed(4)} kWh (${SPEED_LABEL[cfg.speed]})`;

  if (advance) {
    const label = new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    updatePowerChart(chart, label, m.power, limit, s.chart);
  }
}

const startTimer = () => (timer = setInterval(() => tick(), 1000));

// ---------- kontrol ----------
el.pause.addEventListener("click", () => {
  paused = !paused;
  el.pause.textContent = paused ? "▶ Lanjut" : "⏸ Jeda";
  el.pause.setAttribute("aria-pressed", paused);
  if (paused) clearInterval(timer);
  else startTimer();
  addLog(el.log, "info", paused ? "Simulasi dijeda" : "Simulasi dilanjutkan");
});

el.mcb.addEventListener("change", () => {
  cfg.mcbLimit = +el.mcb.value;
  overload = 0;
  save();
  syncAll();
  addLog(el.log, "info", `Batas MCB diubah ke ${cfg.mcbLimit} VA`);
  tick(false);
});
el.speed.addEventListener("change", () => { cfg.speed = +el.speed.value; save(); tick(false); });
el.delay.addEventListener("change", () => { cfg.tripDelay = +el.delay.value; save(); tick(false); });
el.tariff.addEventListener("change", () => {
  const v = +el.tariff.value;
  if (v >= 100 && v <= 100000) { cfg.tariff = v; save(); tick(false); }
  else el.tariff.value = cfg.tariff;
});

el.resetEnergy.addEventListener("click", () => {
  kwh = 0;
  addLog(el.log, "info", "Energi & biaya sesi di-reset");
  tick(false);
});

function applyConfigToControls() {
  el.mcb.value = cfg.mcbLimit;
  el.speed.value = cfg.speed;
  el.delay.value = cfg.tripDelay;
  el.tariff.value = cfg.tariff;
}

el.resetSettings.addEventListener("click", () => {
  cfg = defaults();
  save();
  applyConfigToControls();
  rebuildList();
  kwh = 0;
  overload = 0;
  addLog(el.log, "info", "Pengaturan dikembalikan ke awal");
  tick(false);
});

el.clearLog.addEventListener("click", () => el.log.replaceChildren());

// ---------- mulai ----------
applyConfigToControls();
rebuildList();
addLog(el.log, "info", "Simulator PowerGuard siap");
tick();
startTimer();
