// chart.js – grafik daya real-time (Chart.js)
const MAX_POINTS = 30;
const LEVELS = {
  normal: { line: "#38bdf8", fill: "rgba(56, 189, 248, 0.14)" },
  warning: { line: "#f59e0b", fill: "rgba(245, 158, 11, 0.14)" },
  danger: { line: "#ef4444", fill: "rgba(239, 68, 68, 0.14)" },
};

export function initPowerChart(canvas) {
  // Kalau Chart.js gagal dimuat (offline), aplikasi tetap jalan tanpa grafik
  if (typeof Chart === "undefined") {
    canvas.parentElement.insertAdjacentHTML("beforeend", '<p class="chart-fallback">Grafik tidak dapat dimuat (Chart.js membutuhkan koneksi internet).</p>');
    canvas.remove();
    return null;
  }

  Chart.defaults.font.family = '"Segoe UI", system-ui, sans-serif';

  return new Chart(canvas.getContext("2d"), {
    type: "line",
    data: {
      labels: [],
      datasets: [
        { label: "Daya Aktif (Watt)", data: [], borderColor: LEVELS.normal.line, backgroundColor: LEVELS.normal.fill, borderWidth: 2.5, fill: true, tension: 0.4, pointRadius: 0, pointHoverRadius: 5 },
        { label: "Batas MCB (VA)", data: [], borderColor: "#ef4444", borderDash: [6, 6], borderWidth: 1.5, pointRadius: 0, fill: false },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 700, easing: "easeOutCubic" },
      interaction: { mode: "index", intersect: false },
      scales: {
        x: { ticks: { color: "#8a99b8", maxTicksLimit: 7 }, grid: { color: "rgba(138, 153, 184, 0.08)" } },
        y: { beginAtZero: true, suggestedMax: 1000, ticks: { color: "#8a99b8" }, grid: { color: "rgba(138, 153, 184, 0.08)" } },
      },
      plugins: { legend: { labels: { color: "#e8eef9", usePointStyle: true, boxWidth: 8 } } },
    },
  });
}

export function updatePowerChart(chart, timeLabel, power, mcbLimit, level = "normal") {
  if (!chart) return;
  const { labels, datasets } = chart.data;
  labels.push(timeLabel);
  datasets[0].data.push(power);
  datasets[1].data.push(mcbLimit);

  if (labels.length > MAX_POINTS) {
    labels.shift();
    datasets[0].data.shift();
    datasets[1].data.shift();
  }

  // warna garis mengikuti kondisi beban (normal / warning / overload)
  const c = LEVELS[level] || LEVELS.normal;
  datasets[0].borderColor = c.line;
  datasets[0].backgroundColor = c.fill;

  chart.options.scales.y.suggestedMax = Math.max(mcbLimit + 200, power + 100);
  chart.update();
}
