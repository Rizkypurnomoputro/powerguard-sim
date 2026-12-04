# ⚡ PowerGuard IoT Simulator

Simulator monitoring daya & proteksi overload otomatis (MCB) — HTML, CSS, JavaScript murni + Chart.js.

## Fitur

- Gauge beban realtime, angka bergerak halus, grafik daya yang warnanya mengikuti kondisi (normal / warning / overload)
- Auto cut-off (TRIP) dengan animasi banner + flash, tombol Reset MCB
- Tambah / hapus peralatan sendiri (nama + watt), skenario cepat (Semua mati, Rumah normal, Uji overload)
- Pengaturan: batas MCB (450–2200 VA), kecepatan waktu simulasi, jeda sebelum trip, tarif listrik
- Jeda / lanjutkan simulasi, log kejadian, reset energi
- Semua pengaturan tersimpan otomatis di `localStorage`

## Struktur

```
powerguard-iot/
├── index.html
├── readme.md
└── src/
    ├── css/style.css
    └── js/
        ├── main.js      # mesin simulasi + event
        ├── ui.js        # animasi angka, gauge, log
        ├── chart.js     # grafik Chart.js
        └── storage.js   # simpan/muat pengaturan
```
