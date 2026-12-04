// storage.js – simpan & muat pengaturan (localStorage)
const KEY = "powerguard-config";

export const uid = () => "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

const DEFAULT_APPLIANCES = [
  { id: "lamp", name: "Lampu Ruangan LED", watt: 45, active: true, custom: false },
  { id: "fridge", name: "Kulkas 1 Pintu", watt: 120, active: true, custom: false },
  { id: "pc", name: "Komputer & Monitor", watt: 160, active: false, custom: false },
  { id: "ac", name: "AC 1/2 PK", watt: 400, active: false, custom: false },
  { id: "iron", name: "Setrika Listrik", watt: 350, active: false, custom: false },
  { id: "pump", name: "Pompa Air Sumur", watt: 250, active: false, custom: false },
];

export const defaults = () => ({
  mcbLimit: 900,
  speed: 60, // detik simulasi per 1 detik nyata
  tripDelay: 2, // detik overload sebelum trip
  tariff: 1444.7, // tarif dasar listrik R1 (Rp/kWh)
  appliances: DEFAULT_APPLIANCES.map((a) => ({ ...a })),
});

export function loadConfig() {
  const cfg = defaults();
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (!s) return cfg;
    const oneOf = (v, list, fb) => (list.includes(+v) ? +v : fb);
    cfg.mcbLimit = oneOf(s.mcbLimit, [450, 900, 1300, 2200], cfg.mcbLimit);
    cfg.speed = oneOf(s.speed, [1, 60, 600, 3600], cfg.speed);
    cfg.tripDelay = oneOf(s.tripDelay, [1, 2, 3, 5], cfg.tripDelay);
    if (+s.tariff >= 100 && +s.tariff <= 100000) cfg.tariff = +s.tariff;
    if (Array.isArray(s.appliances) && s.appliances.length) {
      cfg.appliances = s.appliances
        .filter((a) => a && typeof a.name === "string" && +a.watt >= 1)
        .slice(0, 30)
        .map((a) => ({ id: String(a.id || uid()), name: a.name.slice(0, 30), watt: Math.min(Math.round(+a.watt), 5000), active: !!a.active, custom: !!a.custom }));
    }
  } catch {
    /* data rusak → pakai default */
  }
  return cfg;
}

export function saveConfig(cfg) {
  try {
    localStorage.setItem(KEY, JSON.stringify(cfg));
  } catch {
    /* penyimpanan penuh / diblokir – simulator tetap jalan */
  }
}
