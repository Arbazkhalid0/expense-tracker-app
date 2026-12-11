/* Centralized financial calculations for My Khata. */
const FinanceCore = (() => {
  const roundMoney = (value) => {
    const number = Number(value);
    if (!Number.isFinite(number)) return 0;
    return Math.round((number + Number.EPSILON) * 100) / 100;
  };

  const sum = (items) => roundMoney(items.reduce((total, item) => total + Number(item.amount || 0), 0));
  const isIncome = (item) => item && item.type === "income";
  const isExpense = (item) => item && item.type !== "income";
  const monthOf = (date) => typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.slice(0, 7) : "";

  function summarize(records, monthKey = null) {
    const source = Array.isArray(records) ? records : [];
    const scoped = monthKey ? source.filter((item) => monthOf(item.date) === monthKey) : source;
    const incomes = scoped.filter(isIncome);
    const expenses = scoped.filter(isExpense);
    const income = sum(incomes);
    const expense = sum(expenses);
    return {
      income,
      expense,
      net: roundMoney(income - expense),
      transactionCount: scoped.length,
      incomeCount: incomes.length,
      expenseCount: expenses.length
    };
  }

  function categoryTotals(records, monthKey = null) {
    const totals = new Map();
    (Array.isArray(records) ? records : []).filter(isExpense).forEach((item) => {
      if (monthKey && monthOf(item.date) !== monthKey) return;
      const category = String(item.category || "Other");
      totals.set(category, roundMoney((totals.get(category) || 0) + Number(item.amount || 0)));
    });
    return [...totals.entries()]
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));
  }

  function budgetStatus(records, budget, monthKey) {
    const safeBudget = roundMoney(Math.max(0, Number(budget) || 0));
    const expense = summarize(records, monthKey).expense;
    const usedPercent = safeBudget > 0 ? Math.round((expense / safeBudget) * 100) : 0;
    return {
      budget: safeBudget,
      expense,
      remaining: roundMoney(safeBudget - expense),
      usedPercent,
      hasBudget: safeBudget > 0,
      exceeded: safeBudget > 0 && expense > safeBudget
    };
  }

  return { roundMoney, summarize, categoryTotals, budgetStatus, monthOf };
})();
