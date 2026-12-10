const IncomeExpenseTrendChart = (() => {
  function formatShort(num) {
    const val = Number(num) || 0;
    if (val >= 1000) {
      return `${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k`;
    }
    return String(Math.round(val));
  }

  function buildLastDaysSeries(records, daysCount = 7) {
    const now = new Date();
    const offsetMs = now.getTimezoneOffset() * 60000;
    const points = [];

    for (let i = daysCount - 1; i >= 0; i--) {
      const d = new Date(now.getTime() - offsetMs - i * 86400000);
      const iso = d.toISOString().split("T")[0];
      const label = iso.slice(5);

      const income = records
        .filter((x) => x.date === iso && x.type === "income")
        .reduce((s, x) => s + Number(x.amount || 0), 0);

      const expense = records
        .filter((x) => x.date === iso && x.type !== "income")
        .reduce((s, x) => s + Number(x.amount || 0), 0);

      points.push({ iso, label, income, expense });
    }

    return points;
  }

  function makePolyline(points, key, minX, maxX, minY, maxY, maxVal) {
    if (points.length === 0) return "";
    const stepX = points.length > 1 ? (maxX - minX) / (points.length - 1) : 0;

    return points
      .map((pt, idx) => {
        const x = minX + idx * stepX;
        const ratio = maxVal > 0 ? Number(pt[key] || 0) / maxVal : 0;
        const y = maxY - ratio * (maxY - minY);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(" ");
  }

  function makeDots(points, key, color, minX, maxX, minY, maxY, maxVal) {
    if (points.length === 0) return "";
    const stepX = points.length > 1 ? (maxX - minX) / (points.length - 1) : 0;

    return points
      .map((pt, idx) => {
        const x = minX + idx * stepX;
        const ratio = maxVal > 0 ? Number(pt[key] || 0) / maxVal : 0;
        const y = maxY - ratio * (maxY - minY);
        return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.5" fill="${color}" />`;
      })
      .join("");
  }

  function renderInto(container, records) {
    if (!container) return;

    const series = buildLastDaysSeries(records, 7);
    const totalIncome7d = series.reduce((s, p) => s + p.income, 0);
    const totalExpense7d = series.reduce((s, p) => s + p.expense, 0);

    const maxVal = Math.max(
      100,
      ...series.map((p) => Math.max(p.income, p.expense))
    );

    const width = 420;
    const height = 175;
    const padLeft = 36;
    const padRight = 14;
    const padTop = 14;
    const padBottom = 28;

    const minX = padLeft;
    const maxX = width - padRight;
    const minY = padTop;
    const maxY = height - padBottom;

    const incomeLine = makePolyline(series, "income", minX, maxX, minY, maxY, maxVal);
    const expenseLine = makePolyline(series, "expense", minX, maxX, minY, maxY, maxVal);

    const incomeDots = makeDots(series, "income", "#16a34a", minX, maxX, minY, maxY, maxVal);
    const expenseDots = makeDots(series, "expense", "#dc2626", minX, maxX, minY, maxY, maxVal);

    const stepX = series.length > 1 ? (maxX - minX) / (series.length - 1) : 0;
    const xLabels = series
      .map((pt, idx) => {
        const x = minX + idx * stepX;
        return `<text x="${x.toFixed(1)}" y="${height - 8}" text-anchor="middle" class="chart-axis-text">${pt.label}</text>`;
      })
      .join("");

    const yMid = ((minY + maxY) / 2).toFixed(1);
    const yLabels = `
      <text x="${padLeft - 6}" y="${minY + 4}" text-anchor="end" class="chart-axis-text">${formatShort(maxVal)}</text>
      <text x="${padLeft - 6}" y="${Number(yMid) + 3}" text-anchor="end" class="chart-axis-text">${formatShort(maxVal / 2)}</text>
      <text x="${padLeft - 6}" y="${maxY + 3}" text-anchor="end" class="chart-axis-text">0</text>
    `;

    const gridLines = `
      <line x1="${minX}" y1="${minY}" x2="${maxX}" y2="${minY}" class="chart-grid-line" />
      <line x1="${minX}" y1="${yMid}" x2="${maxX}" y2="${yMid}" class="chart-grid-line" />
      <line x1="${minX}" y1="${maxY}" x2="${maxX}" y2="${maxY}" class="chart-grid-line" />
    `;

    container.innerHTML = `
      <div class="trend-head">
        <div>
          <h3>Income vs Expense Trend</h3>
          <span class="trend-sub">Last 7 days dual-line comparison</span>
        </div>
        <div class="trend-legend">
          <span class="legend-chip inc"><i class="dot-inc"></i>Income</span>
          <span class="legend-chip exp"><i class="dot-exp"></i>Expense</span>
        </div>
      </div>

      <div class="trend-svg-box">
        <svg viewBox="0 0 ${width} ${height}" class="trend-svg" aria-label="Income vs Expense Dual Line Chart">
          ${gridLines}
          ${yLabels}
          ${xLabels}
          <polyline
            fill="none"
            stroke="#16a34a"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            points="${incomeLine}"
          />
          <polyline
            fill="none"
            stroke="#dc2626"
            stroke-width="2.5"
            stroke-linecap="round"
            stroke-linejoin="round"
            points="${expenseLine}"
          />
          ${incomeDots}
          ${expenseDots}
        </svg>
      </div>

      <div class="trend-totals-bar">
        <span>7d Income: <strong class="inc-text">Rs. ${totalIncome7d.toLocaleString("en-PK")}</strong></span>
        <span>7d Spent: <strong class="exp-text">Rs. ${totalExpense7d.toLocaleString("en-PK")}</strong></span>
      </div>
    `;
  }

  function openModal(records) {
    const backdrop = document.getElementById("trendChartModalBackdrop");
    const body = document.getElementById("trendChartModalBody");
    if (!backdrop || !body) return;
    renderInto(body, records);
    backdrop.classList.remove("hidden");
  }

  function closeModal() {
    const backdrop = document.getElementById("trendChartModalBackdrop");
    if (backdrop) backdrop.classList.add("hidden");
  }

  return { openModal, closeModal, renderInto };
})();
