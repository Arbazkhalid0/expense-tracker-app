const CategoryRings = (() => {
  const PALETTE = [
    "#2563eb", // Blue
    "#16a34a", // Green
    "#d97706", // Amber
    "#dc2626", // Red
    "#7c3aed", // Violet
    "#0891b2", // Cyan
    "#db2777", // Pink
    "#4b5563"  // Slate
  ];

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
  }

  function formatMoney(num) {
    const val = Number(num) || 0;
    return `Rs. ${val.toLocaleString("en-PK", { maximumFractionDigits: 0 })}`;
  }

  function render(container, records, categories) {
    if (!container) return;

    const expenses = records.filter((x) => x.type !== "income");
    const incomes = records.filter((x) => x.type === "income");

    const totalExpense = expenses.reduce((s, x) => s + Number(x.amount || 0), 0);
    const totalIncome = incomes.reduce((s, x) => s + Number(x.amount || 0), 0);

    const activeCats = categories.filter((c) => c !== "Income");

    const stats = activeCats
      .map((cat, idx) => {
        const spent = expenses
          .filter((x) => x.category === cat)
          .reduce((s, x) => s + Number(x.amount || 0), 0);
        const pct = totalExpense > 0 ? Math.round((spent / totalExpense) * 100) : 0;
        const ringPct = totalExpense > 0 ? Math.min(Math.round((spent / Math.max(totalExpense, 1)) * 100), 100) : 0;
        return {
          cat,
          spent,
          pct,
          ringPct,
          color: PALETTE[idx % PALETTE.length]
        };
      })
      .filter((item) => item.spent > 0)
      .sort((a, b) => b.spent - a.spent);

    // SVG concentric rings inside a circular frame
    const size = 184;
    const cx = size / 2;
    const cy = size / 2;
    const ringsToDraw = stats.slice(0, 4);
    const maxRadius = 76;
    const strokeWidth = 9;
    const gap = 4;

    const svgCircles = ringsToDraw
      .map((item, i) => {
        const r = maxRadius - i * (strokeWidth + gap);
        if (r <= 14) return "";
        const circumference = 2 * Math.PI * r;
        const dashOffset = circumference - (item.ringPct / 100) * circumference;

        return `
          <circle
            cx="${cx}"
            cy="${cy}"
            r="${r}"
            fill="none"
            stroke="#e5e7eb"
            stroke-width="${strokeWidth}"
          />
          <circle
            cx="${cx}"
            cy="${cy}"
            r="${r}"
            fill="none"
            stroke="${item.color}"
            stroke-width="${strokeWidth}"
            stroke-linecap="round"
            stroke-dasharray="${circumference.toFixed(1)}"
            stroke-dashoffset="${dashOffset.toFixed(1)}"
            transform="rotate(-90 ${cx} ${cy})"
          />
        `;
      })
      .join("");

    const legendHtml = ringsToDraw
      .map(
        (item) => `
        <div class="ring-legend-item">
          <span class="ring-dot" style="background-color: ${item.color};"></span>
          <div class="ring-legend-text">
            <strong>${escapeHTML(item.cat)}</strong>
            <small>${item.pct}% • ${formatMoney(item.spent)}</small>
          </div>
        </div>
      `
      )
      .join("");

    container.innerHTML = `
      <div class="rings-card">
        <div class="rings-head">
          <div>
            <h3>Category Rings</h3>
            <span class="rings-sub">Share of total expense & income overview</span>
          </div>
          <span class="rings-income-tag">Income: ${formatMoney(totalIncome)}</span>
        </div>

        <div class="rings-body">
          <div class="rings-circle-wrap">
            <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-label="Category Rings">
              ${svgCircles}
            </svg>
            <div class="rings-center-label">
              <span>Spent</span>
              <strong>${formatMoney(totalExpense)}</strong>
            </div>
          </div>

          <div class="rings-legend">
            ${legendHtml || `<p class="rings-empty">Add expenses to see category rings.</p>`}
          </div>
        </div>
      </div>
    `;
  }

  return { render };
})();
