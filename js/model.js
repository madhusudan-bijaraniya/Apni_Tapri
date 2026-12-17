// Apni Tapri 5.3 — data model and deterministic accounting.
"use strict";
const M = (() => {
  const fix = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const number = (v, label = "Amount", positive = false) => {
    if (
      String(v).trim() === "" ||
      !Number.isFinite(Number(v)) ||
      Number(v) < 0 ||
      (positive && Number(v) <= 0)
    )
      throw Error("Enter a valid " + label);
    return fix(v);
  };
  const date = (d = new Date()) => {
    const x = new Date(d);
    return (
      x.getFullYear() +
      "-" +
      String(x.getMonth() + 1).padStart(2, "0") +
      "-" +
      String(x.getDate()).padStart(2, "0")
    );
  };
  const dayOf = (x) => x.day || date(x.date);
  const today = () => date();
  const offset = (d, n) => {
    const x = new Date(d + "T12:00:00");
    x.setDate(x.getDate() + n);
    return date(x);
  };
  const month = (d) => (d || today()).slice(0, 7);
  const uid = () =>
    globalThis.crypto?.randomUUID?.() ||
    Date.now().toString(36) + Math.random().toString(36).slice(2);
  const sum = (rows, fn = (x) => x.amount) =>
    fix(rows.reduce((a, x) => a + (Number(fn(x)) || 0), 0));
  const norm = (x) =>
    String(x ?? "")
      .trim()
      .toLowerCase();
  const key = (obj, n) =>
    Object.keys(obj).find((k) => norm(k) === norm(n)) || String(n ?? "").trim();
  const fresh = () => ({
    version: 53,
    products: { Chai: { cost: 0, price: 10 }, Biscuit: { cost: 0, price: 10 } },
    customers: {},
    stockItems: {},
    staff: {},
    expenseCategories: [
      "Rent",
      "Electricity",
      "Water Bill",
      "Gas",
      "Cleaning",
      "Other",
    ],
    stockCategories: ["Tea", "Milk", "Sugar", "Cups", "Snacks", "Other"],
    log: [],
    settings: {
      notifyTime: "20:00",
      notifyDay: "Same day",
      ownerPhone: "",
      sheetsUrl: "",
    },
    messageStatus: {},
  });
  const event = (type, values = {}, d = today()) => ({
    id: uid(),
    type,
    date: new Date().toISOString(),
    day: d,
    ...values,
  });
  function migrate(old) {
    if (!old) return fresh();
    if (old.version === 53) return old;
    const s = fresh();
    s.products = old.products || s.products;
    s.customers = old.customers || {};
    s.staff = old.staff || {};
    s.expenseCategories = old.categories || s.expenseCategories;
    s.log = (old.log || []).map((x) => ({
      ...x,
      id: x.id || uid(),
      day: dayOf(x),
    }));
    Object.entries(old.stock || {}).forEach(
      ([item, v]) =>
        (s.stockItems[item] = {
          unit: v.unit,
          category: "Other",
          brand: "",
          minimum: 0,
        }),
    );
    s.log
      .filter((x) => ["stock", "consumption"].includes(x.type))
      .forEach((x) => {
        s.stockItems[x.item] ||= {
          unit: x.unit,
          category: "Other",
          brand: "",
          minimum: 0,
        };
      });
    Object.entries(s.staff).forEach(([n, v]) => {
      v.start =
        v.start ||
        s.log
          .filter((x) => x.type === "salary" && x.name === n)
          .map((x) => x.salaryMonth + "-01")
          .sort()[0] ||
        today().slice(0, 7) + "-01";
      v.rates = v.rates || [
        {
          from: month(v.start),
          rate: Number(v.rate),
          mode: v.mode,
          due: Number(v.due),
        },
      ];
    });
    return s;
  }
  const creditOf = (x) =>
    x.type === "credit"
      ? x.amount
      : x.type === "tea"
        ? Number(x.credit) || 0
        : x.type === "sale" && x.customer && x.pay === "Udhaar"
          ? x.amount
          : 0;
  const debt = (s, n, through = "9999-12-31") =>
    sum(
      s.log.filter((x) => x.customer === n && dayOf(x) <= through),
      (x) => creditOf(x) - (x.type === "repay" ? x.amount : 0),
    );
  const daily = (s, d) => {
    const a = s.log.filter((x) => dayOf(x) === d),
      sales = a.filter((x) => x.type === "sale");
    const cash = sum(sales.filter((x) => x.pay === "Cash")),
      upi = sum(sales.filter((x) => x.pay === "UPI"));
    const entered = sum(sales.filter((x) => x.pay === "Udhaar" && !x.customer)),
      allocated = sum(a, creditOf);
    const credit = Math.max(entered, allocated);
    return {
      cash,
      upi,
      entered,
      allocated,
      credit,
      total: fix(cash + upi + credit),
      repayment: sum(a.filter((x) => x.type === "repay")),
      tea: sum(
        a.filter((x) => x.type === "tea"),
        (x) => x.qty,
      ),
    };
  };
  function saveSales(s, d, cash, upi, credit) {
    if (!d || d > today()) throw Error("Choose a valid date");
    // Day sales are full-day totals. Only unallocated aggregate sale rows are replaced.
    s.log = s.log.filter(
      (x) => !(x.type === "sale" && !x.customer && dayOf(x) === d),
    );
    [
      ["Cash", cash],
      ["UPI", upi],
      ["Udhaar", credit],
    ].forEach(([pay, amount]) =>
      s.log.push(
        event("sale", { pay, amount, item: "Day Sales", aggregate: true }, d),
      ),
    );
  }
  function stock(s) {
    const balances = {};
    Object.entries(s.stockItems).forEach(
      ([n, m]) =>
        (balances[n] = {
          ...m,
          qty: 0,
          rate: 0,
          sold: 0,
          soldValue: 0,
          value: 0,
        }),
    );
    const movements = s.log
      .filter((x) => ["stock", "consumption"].includes(x.type))
      .slice()
      .sort(
        (a, b) =>
          dayOf(a).localeCompare(dayOf(b)) ||
          String(a.date).localeCompare(String(b.date)),
      );
    for (const x of movements) {
      const v = (balances[x.item] ||= {
        unit: x.unit,
        category: "Other",
        brand: "",
        minimum: 0,
        qty: 0,
        rate: 0,
        sold: 0,
        soldValue: 0,
        value: 0,
      });
      if (norm(v.unit) !== norm(x.unit))
        throw Error("Stock unit mismatch: " + x.item);
      if (!(x.qty > 0) || !Number.isFinite(x.qty))
        throw Error("Invalid stock quantity");
      if (x.type === "stock") {
        x.amount = fix(x.qty * x.rate);
        v.value = fix(v.value + x.amount);
        v.qty = fix(v.qty + x.qty);
        v.rate = v.qty ? v.value / v.qty : 0;
      } else {
        if (x.qty > v.qty + 0.000001)
          throw Error("Not enough stock: " + x.item);
        x.rate = v.rate;
        x.amount = fix(x.qty * v.rate);
        v.qty = fix(v.qty - x.qty);
        v.value = v.qty ? fix(v.value - x.amount) : 0;
        v.rate = v.qty ? v.value / v.qty : 0;
        v.sold = fix(v.sold + x.qty);
        v.soldValue = fix(v.soldValue + x.amount);
      }
    }
    return balances;
  }
  function salary(s, n, m) {
    const p = s.staff[n];
    if (!p || !m || m < month(p.start || today()))
      return { total: 0, paid: 0, remaining: 0, due: 1 };
    const [y, k] = m.split("-").map(Number),
      days = new Date(y, k, 0).getDate();
    const r =
      (p.rates || [])
        .filter((x) => x.from <= m)
        .sort((a, b) => b.from.localeCompare(a.from))[0] || p;
    const activeDays =
      month(p.start) === m ? days - Number(p.start.slice(8)) + 1 : days;
    const total = fix(
      Number(r.rate) * (r.mode === "Daily wage" ? activeDays : 1),
    );
    const paid = sum(
      s.log.filter(
        (x) => x.type === "salary" && x.name === n && x.salaryMonth === m,
      ),
    );
    return {
      total,
      paid,
      remaining: fix(total - paid),
      due: Math.min(Number(r.due) || 1, days),
    };
  }
  function monthsBetween(from, to) {
    const a = [];
    if (!from || !to) return a;
    let x = new Date(from + "-01T12:00:00");
    for (
      let i = 0;
      i < 1200 && month(date(x)) <= to;
      i++, x.setMonth(x.getMonth() + 1)
    )
      a.push(month(date(x)));
    return a;
  }
  const carry = (s, n, m) =>
    sum(
      monthsBetween(month(s.staff[n]?.start || today()), m).filter(
        (x) => x < m,
      ),
      (x) => salary(s, n, x).remaining,
    );
  const cashBalance = (s, mode) =>
    sum(
      s.log.filter((x) => x.pay === mode),
      (x) =>
        ["sale", "repay", "Cash in", "UPI in"].includes(x.type)
          ? x.amount
          : ["stock", "expense", "salary", "Cash out", "UPI out"].includes(
                x.type,
              )
            ? -x.amount
            : 0,
    );
  function metrics(s, start, end) {
    const dailyRows = [];
    for (let d = start; d <= end && dailyRows.length < 366; d = offset(d, 1))
      dailyRows.push({ day: d, ...daily(s, d) });
    const a = s.log.filter((x) => dayOf(x) >= start && dayOf(x) <= end);
    const cost =
      sum(a.filter((x) => x.type === "consumption")) +
      sum(
        a.filter((x) => x.type === "sale"),
        (x) => x.cost,
      );
    const expense = sum(a.filter((x) => x.type === "expense"));
    // Salary accrual apportioned across active calendar days; not double counted on payment.
    let wages = 0;
    for (const m of monthsBetween(month(start), month(end))) {
      const days = new Date(
        Number(m.slice(0, 4)),
        Number(m.slice(5)),
        0,
      ).getDate();
      Object.entries(s.staff).forEach(([n, p]) => {
        const first = Math.max(
          month(p.start) === m ? Number(p.start.slice(8)) : 1,
          month(start) === m ? Number(start.slice(8)) : 1,
        );
        const last = month(end) === m ? Number(end.slice(8)) : days;
        const active =
          month(p.start) === m ? days - Number(p.start.slice(8)) + 1 : days;
        if (m >= month(p.start) && last >= first)
          wages +=
            (salary(s, n, m).total * (last - first + 1)) / Math.max(1, active);
      });
    }
    wages = fix(wages);
    const total = sum(dailyRows, (x) => x.total);
    return {
      dailyRows,
      total,
      cash: sum(dailyRows, (x) => x.cash),
      upi: sum(dailyRows, (x) => x.upi),
      credit: sum(dailyRows, (x) => x.credit),
      repayment: sum(dailyRows, (x) => x.repayment),
      cost: fix(cost),
      expense,
      wages,
      profit: fix(total - cost - expense - wages),
    };
  }
  function customerSummary(s, n, d) {
    const rows = s.log.filter((x) => x.customer === n && dayOf(x) === d);
    return {
      tea: sum(
        rows.filter((x) => x.type === "tea"),
        (x) => x.qty,
      ),
      credit: sum(rows, creditOf),
      repayment: sum(rows.filter((x) => x.type === "repay")),
      outstanding: debt(s, n, d),
    };
  }
  function validate(s) {
    stock(s);
    for (const n of Object.keys(s.customers)) {
      const ds = [
        ...new Set(s.log.filter((x) => x.customer === n).map(dayOf)),
      ].sort();
      for (const d of ds)
        if (debt(s, n, d) < -0.005)
          throw Error("Repayment exceeds credit for " + n + " on " + d);
    }
    for (const x of s.log.filter((x) => x.type === "salary"))
      if (salary(s, x.name, x.salaryMonth).remaining < -0.005)
        throw Error(
          "Salary payment exceeds amount due for " +
            x.name +
            " in " +
            x.salaryMonth,
        );
    return s;
  }
  return {
    fix,
    number,
    date,
    dayOf,
    today,
    offset,
    month,
    uid,
    sum,
    norm,
    key,
    fresh,
    migrate,
    event,
    creditOf,
    debt,
    daily,
    saveSales,
    stock,
    salary,
    monthsBetween,
    carry,
    cashBalance,
    metrics,
    customerSummary,
    validate,
  };
})();
if (typeof module !== "undefined") module.exports = M;
