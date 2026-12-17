"use strict";
const $ = (id) => document.getElementById(id);
const money = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n || 0);
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const dateLabel = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const timestamp = (x) => new Date(x.date).toLocaleString("en-IN");
const latest = (rows) =>
  rows
    .slice()
    .sort(
      (a, b) =>
        M.dayOf(b).localeCompare(M.dayOf(a)) ||
        String(b.date).localeCompare(String(a.date)),
    );
const pages = [
  ["dashboard", "Overview"],
  ["sale", "Daily Sales"],
  ["customers", "Customer Khata"],
  ["tea", "Tea Supply"],
  ["products", "Products"],
  ["stock", "Stock"],
  ["expenses", "Expenses"],
  ["staff", "Staff"],
  ["cash", "Cash Counter"],
  ["whatsapp", "WhatsApp"],
  ["history", "History"],
];
function showPage(id) {
  pages.forEach(([p]) => {
    $(p).hidden = p !== id;
    document
      .querySelector('[data-page="' + p + '"]')
      .classList.toggle("active", p === id);
  });
}
pages.forEach(([p, label]) => {
  const b = document.createElement("button");
  b.textContent = label;
  b.dataset.page = p;
  b.onclick = () => showPage(p);
  $("nav").append(b);
});
showPage("dashboard");
function note(msg, err = false) {
  $("notice").textContent = msg;
  $("notice").classList.toggle("error", err);
}
function run(fn, msg = "Saved locally") {
  try {
    transaction(fn);
    note(msg);
    render();
    return true;
  } catch (e) {
    note(e.message, true);
    alert(e.message);
    return false;
  }
}
function bind(id, fn, reset = true) {
  $(id).addEventListener("submit", (e) => {
    e.preventDefault();
    let form = e.target,
      d = Object.fromEntries(new FormData(form));
    if (run((s) => fn(s, d)) && reset) {
      form.reset();
      defaults();
      render();
    }
  });
}
function opts(id, values) {
  const el = $(id),
    old = el.value;
  el.innerHTML = values
    .map((v) => '<option value="' + esc(v) + '">' + esc(v) + "</option>")
    .join("");
  if (values.includes(old)) el.value = old;
}
function cell(value, cls) {
  return { value, cls };
}
function table(id, heads, rows, actions) {
  const el = $(id);
  el.replaceChildren();
  if (!rows.length) {
    const p = document.createElement("div");
    p.className = "empty";
    p.textContent = "No records yet";
    el.append(p);
    return;
  }
  const wrap = document.createElement("div");
  wrap.className = "scroll";
  const t = document.createElement("table"),
    h = t.createTHead().insertRow();
  [...heads, ...(actions ? ["Actions"] : [])].forEach((k) => {
    const th = document.createElement("th");
    th.textContent = k;
    h.append(th);
  });
  const body = t.createTBody();
  rows.forEach((r, i) => {
    const tr = body.insertRow();
    r.forEach((v) => {
      let td = tr.insertCell();
      if (v && typeof v === "object") {
        td.textContent = v.value;
        td.className = v.cls || "";
      } else td.textContent = v ?? "";
    });
    if (actions) {
      let td = tr.insertCell();
      for (const a of actions(i) || []) {
        let b = document.createElement("button");
        b.className = "secondary";
        b.textContent = a[0];
        b.onclick = a[1];
        td.append(b);
      }
    }
  });
  wrap.append(t);
  el.append(wrap);
}
const tile = (name, value, cls = "") =>
  '<div class="tile"><span>' +
  esc(name) +
  '</span><strong class="' +
  cls +
  '">' +
  esc(money(value)) +
  "</strong></div>";
const amountCell = (x, cls) => cell(money(x), cls);
function ask(label, v) {
  const x = prompt(label, v ?? "");
  if (x === null) throw Error("Cancelled");
  return x.trim();
}
function editSafely(fn) {
  try {
    fn();
  } catch (e) {
    if (e.message !== "Cancelled") {
      note(e.message, true);
      alert(e.message);
    }
  }
}
function findLog(s, id) {
  const x = s.log.find((x) => x.id === id);
  if (!x) throw Error("Record not found");
  return x;
}
function delLog(x) {
  if (confirm("Delete this transaction? Balances will be recalculated."))
    run((s) => {
      s.log = s.log.filter((v) => v.id !== x.id);
    });
}
function editLog(x) {
  editSafely(() => {
    const next = {};
    if (["stock", "consumption", "tea"].includes(x.type)) {
      next.qty = M.number(ask("Quantity", x.qty), "quantity", true);
      if (x.type === "tea") {
        if (!Number.isInteger(next.qty))
          throw Error("Enter a whole chai quantity");
        next.rate = M.number(ask("Price per chai", x.rate), "price");
        next.credit = x.charged ? M.fix(next.qty * next.rate) : 0;
        next.amount = next.credit;
      }
      if (x.type === "stock") {
        next.rate = M.number(ask("Price per unit", x.rate), "price");
      }
    } else next.amount = M.number(ask("Amount", x.amount), "amount", true);
    if (x.pay) {
      let p = ask("Payment (Cash or UPI)", x.pay);
      if (!["Cash", "UPI"].includes(p)) throw Error("Choose Cash or UPI");
      if (["Cash in", "Cash out", "UPI in", "UPI out"].includes(x.type)) {
        next.type = p + " " + x.type.split(" ")[1];
      }
      next.pay = p;
    }
    run((s) => Object.assign(findLog(s, x.id), next));
  });
}
const logActions = (x) => [
  ["Edit", () => editLog(x)],
  ["Delete", () => delLog(x)],
];
function categoryActions(k, field, refType) {
  return [
    [
      "Edit",
      () =>
        editSafely(() => {
          const name = ask("Category name", k);
          if (!name) throw Error("Enter a name");
          run((s) => {
            if (s[field].some((v) => v !== k && M.norm(v) === M.norm(name)))
              throw Error("Category exists");
            s[field] = s[field].map((v) => (v === k ? name : v));
            if (refType === "expense")
              s.log.forEach((x) => {
                if (x.type === "expense" && x.category === k) x.category = name;
              });
            else
              Object.values(s.stockItems).forEach((v) => {
                if (v.category === k) v.category = name;
              });
          });
        }),
    ],
    [
      "Delete",
      () => {
        if (confirm("Remove unused category?"))
          run((s) => {
            if (
              refType === "expense"
                ? s.log.some((x) => x.type === "expense" && x.category === k)
                : Object.values(s.stockItems).some((v) => v.category === k)
            )
              throw Error("Category is in use; rename instead");
            s[field] = s[field].filter((v) => v !== k);
          });
      },
    ],
  ];
}
function renderDashboard() {
  const end = M.today(),
    p = $("period").value,
    start =
      p === "week"
        ? M.offset(end, -6)
        : p === "month"
          ? end.slice(0, 7) + "-01"
          : p === "year"
            ? end.slice(0, 4) + "-01-01"
            : end;
  const v = M.metrics(data, start, end);
  $("metrics").innerHTML = [
    ["Total sales", v.total],
    ["Cash sales", v.cash],
    ["UPI sales", v.upi],
    ["Udhaar sales", v.credit],
    ["Repayments", v.repayment],
    ["Consumed stock cost", v.cost],
    ["Expenses", v.expense],
    ["Salary accrual", v.wages],
    ["Est. net profit", v.profit, v.profit < 0 ? "red" : "green"],
  ]
    .map((x) => tile(...x))
    .join("");
  $("profitFormula").textContent =
    money(v.total) +
    " sales − " +
    money(v.cost) +
    " consumed cost − " +
    money(v.expense) +
    " expenses − " +
    money(v.wages) +
    " estimated salary = " +
    money(v.profit);
  let rows = v.dailyRows;
  if (p === "year")
    rows = M.monthsBetween(M.month(start), M.month(end)).map((m) => ({
      day: m + "-01",
      total: M.sum(
        v.dailyRows.filter((x) => M.month(x.day) === m),
        (x) => x.total,
      ),
    }));
  const max = Math.max(1, ...rows.map((x) => x.total)),
    pts = rows.map((x, i) => [
      44 + (rows.length === 1 ? 310 : (i * 620) / (rows.length - 1)),
      145 - (x.total / max) * 105,
    ]);
  const path = pts
    .map(([x, y], i) =>
      i
        ? "C " +
          (pts[i - 1][0] + x) / 2 +
          " " +
          pts[i - 1][1] +
          ", " +
          (pts[i - 1][0] + x) / 2 +
          " " +
          y +
          ", " +
          x +
          " " +
          y
        : "M " + x + " " + y,
    )
    .join(" ");
  $("chart").innerHTML =
    '<svg viewBox="0 0 700 180" role="img" aria-label="Sales trend"><path d="M44 145H664 M44 92H664 M44 40H664" stroke="#e6d9c9" stroke-dasharray="4 5" fill="none"/><text x="3" y="147" fill="#826b5c" font-size="9">₹0</text><text x="3" y="42" fill="#826b5c" font-size="9">' +
    esc(money(max)) +
    '</text><path d="' +
    path +
    '" fill="none" stroke="#16804a" stroke-width="3"/>' +
    pts
      .map(
        ([x, y], i) =>
          '<circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="3" fill="#16804a"><title>' +
          esc(dateLabel(rows[i].day) + " " + money(rows[i].total)) +
          "</title></circle>",
      )
      .join("") +
    "</svg>";
  $("chartDays").innerHTML =
    '<div class="chartDays">' +
    v.dailyRows
      .map(
        (x) =>
          "<div><span>" +
          esc(dateLabel(x.day)) +
          "</span><b>" +
          esc(money(x.total)) +
          "</b></div>",
      )
      .join("") +
    "</div>";
  const alerts = [];
  Object.entries(M.stock(data)).forEach(([n, v]) => {
    if (Number(v.minimum) > 0 && v.qty <= Number(v.minimum))
      alerts.push(
        n +
          " low stock: " +
          v.qty +
          " " +
          v.unit +
          " (minimum " +
          v.minimum +
          ")",
      );
  });
  const m = M.month(end);
  Object.keys(data.staff).forEach((n) => {
    const a = M.salary(data, n, m),
      c = M.carry(data, n, m);
    if (c > 0) alerts.push(n + " previous salary due: " + money(c));
    if (a.remaining > 0 && Number(end.slice(8)) >= a.due - 3)
      alerts.push(
        n +
          " salary due " +
          m +
          "-" +
          String(a.due).padStart(2, "0") +
          ": " +
          money(a.remaining),
      );
  });
  const target =
      data.settings.notifyDay === "Next day" ? M.offset(end, -1) : end,
    time = new Date().toTimeString().slice(0, 5);
  if (
    time >= data.settings.notifyTime &&
    Object.entries(data.customers).some(
      ([n, c]) =>
        c.consent &&
        data.log.some((x) => x.customer === n && M.dayOf(x) === target),
    )
  )
    alerts.push("Daily WhatsApp preview ready for " + dateLabel(target));
  $("alerts").innerHTML = alerts.length
    ? alerts.map((a) => '<div class="alert">' + esc(a) + "</div>").join("")
    : '<div class="empty">No current alerts</div>';
  $("bell").textContent = "🔔 " + alerts.length;
  $("bell").onclick = () => {
    showPage("dashboard");
    $("alerts").scrollIntoView({ behavior: "smooth" });
  };
}
function loadSale(d) {
  const a = M.daily(data, d),
    f = $("saleForm").elements;
  f.date.value = d;
  f.cash.value = a.cash;
  f.upi.value = a.upi;
  f.credit.value = a.entered;
  previewSale();
}
function previewSale() {
  const f = $("saleForm").elements,
    d = f.date.value || M.today(),
    a = M.daily(data, d),
    c = Math.max(Number(f.credit.value) || 0, a.allocated);
  $("saleTotal").textContent =
    "Total: " +
    money((Number(f.cash.value) || 0) + (Number(f.upi.value) || 0) + c) +
    " · Linked credit: " +
    money(a.allocated);
}
function renderSales() {
  const ds = [
    ...new Set(
      data.log
        .filter((x) => x.type === "sale" || M.creditOf(x) > 0)
        .map(M.dayOf),
    ),
  ]
    .sort()
    .reverse();
  table(
    "daySalesHistory",
    ["Date", "Cash", "UPI", "Udhaar", "Total", "Linked credit"],
    ds.map((d) => {
      const a = M.daily(data, d);
      return [
        dateLabel(d),
        money(a.cash),
        money(a.upi),
        money(a.credit),
        money(a.total),
        money(a.allocated),
      ];
    }),
    (i) => [
      [
        "Edit day",
        () => {
          loadSale(ds[i]);
          showPage("sale");
        },
      ],
      [
        "Clear day totals",
        () => {
          if (confirm("Remove day sales totals? Customer credits remain."))
            run((s) => {
              s.log = s.log.filter(
                (x) =>
                  !(x.type === "sale" && !x.customer && M.dayOf(x) === ds[i]),
              );
            });
        },
      ],
    ],
  );
  previewSale();
}
function renderCustomers() {
  const names = Object.keys(data.customers);
  $("customerNames").innerHTML = names
    .map((n) => '<option value="' + esc(n) + '"></option>')
    .join("");
  table(
    "customerList",
    ["Name", "WhatsApp", "Consent", "Outstanding"],
    names.map((n) => [
      n,
      data.customers[n].phone || "—",
      data.customers[n].consent ? "On" : "Off",
      money(M.debt(data, n)),
    ]),
    (i) => [
      [
        "Edit",
        () => {
          const n = names[i],
            f = $("customerForm").elements;
          f.name.value = n;
          f.phone.value = data.customers[n].phone || "";
          f.consent.checked = data.customers[n].consent;
        },
      ],
      [
        "Toggle",
        () =>
          run((s) => {
            s.customers[names[i]].consent = !s.customers[names[i]].consent;
          }),
      ],
    ],
  );
  const rows = latest(
    data.log.filter(
      (x) =>
        x.type === "credit" ||
        x.type === "repay" ||
        (x.type === "tea" && x.credit > 0),
    ),
  );
  table(
    "khataHistory",
    ["Date", "Customer", "Entry", "Amount", "Mode"],
    rows.map((x) => [
      timestamp(x),
      x.customer,
      x.type === "repay"
        ? "Repayment"
        : x.type === "tea"
          ? "Tea credit"
          : "Credit",
      amountCell(
        x.type === "repay" ? x.amount : M.creditOf(x),
        x.type === "repay" ? "red" : "green",
      ),
      x.pay || "—",
    ]),
    (i) => logActions(rows[i]),
  );
}
function renderTea() {
  const d = $("teaDate").value,
    rows = latest(data.log.filter((x) => x.type === "tea")),
    names = [
      ...new Set(rows.filter((x) => M.dayOf(x) === d).map((x) => x.customer)),
    ];
  table(
    "teaTotals",
    ["Customer", "Total chai", "Credit added"],
    names.map((n) => {
      const a = rows.filter((x) => M.dayOf(x) === d && x.customer === n);
      return [n, M.sum(a, (x) => x.qty), money(M.sum(a, (x) => x.credit))];
    }),
  );
  table(
    "teaHistory",
    ["Time", "Customer", "Chai", "Rate", "Khata credit"],
    rows.map((x) => [
      timestamp(x),
      x.customer,
      x.qty,
      money(x.rate),
      money(x.credit),
    ]),
    (i) => logActions(rows[i]),
  );
}
function renderProducts() {
  const names = Object.keys(data.products);
  table(
    "productList",
    ["Product", "Cost", "Selling", "Profit / unit", "Margin"],
    names.map((n) => {
      const v = data.products[n];
      return [
        n,
        money(v.cost),
        money(v.price),
        money(v.price - v.cost),
        v.price ? (((v.price - v.cost) / v.price) * 100).toFixed(1) + "%" : "—",
      ];
    }),
    (i) => [
      [
        "Edit",
        () => {
          const n = names[i],
            p = data.products[n],
            f = $("productForm").elements;
          f.item.value = n;
          f.cost.value = p.cost;
          f.price.value = p.price;
        },
      ],
      [
        "Delete",
        () => {
          if (confirm("Remove product?"))
            run((s) => delete s.products[names[i]]);
        },
      ],
    ],
  );
}
function stockPreview() {
  const f = $("stockForm").elements,
    v = M.stock(data)[f.item.value],
    out = f.direction.value === "Out";
  f.rate.readOnly = out;
  f.pay.disabled = out;
  if (out) f.rate.value = v?.rate?.toFixed(4) || "0";
  $("stockTotal").textContent =
    "Amount: " + money((+f.qty.value || 0) * (+f.rate.value || 0));
}
function renderStock() {
  opts("stockCategories", data.stockCategories);
  const cats = data.stockCategories;
  table(
    "stockCategoryList",
    ["Category"],
    cats.map((n) => [n]),
    (i) => categoryActions(cats[i], "stockCategories", "stock"),
  );
  const balances = M.stock(data),
    names = Object.keys(balances);
  opts("stockNames", names);
  table(
    "stockList",
    [
      "Item",
      "Category",
      "Brand",
      "Remaining",
      "Sold / used",
      "Stock value",
      "Used cost",
      "Alert",
    ],
    names.map((n) => {
      const v = balances[n];
      return [
        n,
        v.category,
        v.brand || "—",
        v.qty + " " + v.unit,
        v.sold,
        money(v.value),
        money(v.soldValue),
        cell(
          v.minimum > 0 && v.qty <= v.minimum ? "Low stock" : "OK",
          v.minimum > 0 && v.qty <= v.minimum ? "red" : "green",
        ),
      ];
    }),
    (i) => [
      [
        "Edit item",
        () => {
          const n = names[i],
            v = data.stockItems[n],
            f = $("itemForm").elements;
          f.item.value = n;
          f.category.value = v.category;
          f.brand.value = v.brand || "";
          f.unit.value = v.unit;
          f.minimum.value = v.minimum || 0;
        },
      ],
    ],
  );
  const rows = latest(
    data.log.filter((x) => ["stock", "consumption"].includes(x.type)),
  );
  table(
    "stockHistory",
    [
      "Time",
      "Item",
      "Direction",
      "Quantity",
      "Unit price",
      "Payment",
      "Amount",
    ],
    rows.map((x) => [
      timestamp(x),
      x.item,
      x.type === "stock" ? "In" : "Out",
      x.qty + " " + x.unit,
      money(x.rate),
      x.pay || "—",
      money(x.amount),
    ]),
    (i) => logActions(rows[i]),
  );
  stockPreview();
}
function renderExpenses() {
  opts("expenseCategories", data.expenseCategories);
  const cs = data.expenseCategories;
  table(
    "categoryList",
    ["Category"],
    cs.map((n) => [n]),
    (i) => categoryActions(cs[i], "expenseCategories", "expense"),
  );
  const r = latest(data.log.filter((x) => x.type === "expense"));
  table(
    "expenseHistory",
    ["Date", "Category", "Period", "Payment", "Amount"],
    r.map((x) => [timestamp(x), x.category, x.period, x.pay, money(x.amount)]),
    (i) => logActions(r[i]),
  );
}
function renderStaff() {
  const names = Object.keys(data.staff),
    m = $("salaryMonth").value;
  opts("staffNames", names);
  table(
    "staffList",
    [
      "Employee",
      "Salary",
      "Advance / paid",
      "Remaining",
      "Carried balance",
      "Total due",
      "Due date",
    ],
    names.map((n) => {
      const a = M.salary(data, n, m),
        c = M.carry(data, n, m);
      return [
        n,
        money(a.total),
        money(a.paid),
        money(a.remaining),
        money(c),
        money(a.remaining + c),
        m + "-" + String(a.due).padStart(2, "0"),
      ];
    }),
    (i) => [
      [
        "Edit rate",
        () =>
          editSafely(() => {
            if (!m || m > M.month(M.today()))
              throw Error("Select a valid salary month");
            const n = names[i],
              p = data.staff[n],
              v = M.number(ask("New salary / wage", p.rate), "rate", true),
              due = Number(ask("Due day 1–31", p.due)),
              mode = ask("Monthly or Daily wage", p.mode);
            if (
              !Number.isInteger(due) ||
              due < 1 ||
              due > 31 ||
              !["Monthly", "Daily wage"].includes(mode)
            )
              throw Error("Invalid salary details");
            run((s) => {
              const q = s.staff[n];
              q.rate = v;
              q.due = due;
              q.mode = mode;
              q.rates = (q.rates || []).filter((x) => x.from !== m);
              q.rates.push({ from: m, rate: v, due, mode });
            });
          }),
      ],
    ],
  );
  const r = latest(data.log.filter((x) => x.type === "salary"));
  table(
    "staffHistory",
    ["Date", "Employee", "Salary month", "Type", "Payment", "Amount"],
    r.map((x) => [
      timestamp(x),
      x.name,
      x.salaryMonth,
      x.kind,
      x.pay,
      money(x.amount),
    ]),
    (i) => logActions(r[i]),
  );
}
function verifyCash() {
  const v = ["Cash", "UPI"].map((k) => {
    const val = $(k === "Cash" ? "actualCash" : "actualUpi").value,
      b = M.cashBalance(data, k);
    return (
      k +
      " expected " +
      money(b) +
      (val !== "" ? " · difference " + money(Number(val) - b) : "")
    );
  });
  $("verification").textContent = v.join(" | ");
}
function renderCash() {
  $("cashMetrics").innerHTML =
    tile("Expected cash", M.cashBalance(data, "Cash")) +
    tile("Expected UPI", M.cashBalance(data, "UPI"));
  verifyCash();
  const r = latest(
    data.log.filter((x) =>
      ["Cash in", "Cash out", "UPI in", "UPI out"].includes(x.type),
    ),
  );
  table(
    "cashHistory",
    ["Date", "Type", "Amount"],
    r.map((x) => [timestamp(x), x.type, money(x.amount)]),
    (i) => logActions(r[i]),
  );
}
function renderWhatsapp() {
  const d = $("summaryDate").value;
  const el = $("messagePreview");
  el.replaceChildren();
  let count = 0;
  Object.entries(data.customers).forEach(([n, c]) => {
    if (
      !c.consent ||
      !/^\+?[0-9]{10,15}$/.test(String(c.phone || "").replace(/[ -]/g, ""))
    )
      return;
    const a = M.customerSummary(data, n, d);
    if (!a.tea && !a.credit && !a.repayment) return;
    count++;
    const card = document.createElement("div");
    card.className = "panel";
    const h = document.createElement("h3");
    h.textContent = n;
    card.append(h);
    const p = document.createElement("div");
    p.className = "message";
    p.textContent =
      "Day Night Cafe\nDaily summary · " +
      dateLabel(d) +
      "\nHello " +
      n +
      ",\nTea supplied: " +
      a.tea +
      " chai\nCredit: " +
      money(a.credit) +
      "\nRepayment: " +
      money(a.repayment) +
      "\nOutstanding: " +
      money(a.outstanding) +
      "\nThank you!";
    card.append(p);
    const status = document.createElement("small");
    status.textContent = "Status: Preview only · Not sent";
    card.append(status);
    el.append(card);
  });
  if (!count)
    el.innerHTML =
      '<div class="empty">No eligible customer activity for this date. Add a valid WhatsApp number and enable consent.</div>';
}
function renderHistory() {
  const p = $("historyPeriod").value;
  $("oldDateWrap").hidden = p !== "Older records";
  const d =
    p === "Today"
      ? M.today()
      : p === "Yesterday"
        ? M.offset(M.today(), -1)
        : $("oldDate").value;
  const rows = latest(
    data.log.filter((x) =>
      d ? M.dayOf(x) === d : M.dayOf(x) <= M.offset(M.today(), -2),
    ),
  );
  table(
    "records",
    ["Date", "Type", "Details", "Quantity", "Amount", "Payment"],
    rows.map((x) => [
      timestamp(x),
      x.type,
      x.customer || x.item || x.name || x.category || "—",
      x.qty ?? "—",
      money(x.type === "tea" ? x.credit : x.amount),
      x.pay || "—",
    ]),
    (i) => (rows[i].type === "sale" ? [] : logActions(rows[i])),
  );
}
function render() {
  renderDashboard();
  renderSales();
  renderCustomers();
  renderTea();
  renderProducts();
  renderStock();
  renderExpenses();
  renderStaff();
  renderCash();
  renderWhatsapp();
  renderHistory();
}
