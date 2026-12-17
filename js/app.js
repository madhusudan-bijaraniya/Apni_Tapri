"use strict";
function defaults() {
  const t = M.today();
  $("saleDate").max = t;
  $("saleDate").value ||= t;
  $("teaDate").max = t;
  $("teaDate").value ||= t;
  $("summaryDate").max = t;
  $("summaryDate").value ||=
    data.settings.notifyDay === "Next day" ? M.offset(t, -1) : t;
  $("salaryMonth").max = M.month(t);
  $("salaryMonth").value ||= M.month(t);
  $("staffForm").elements.start.max = t;
  $("staffForm").elements.start.value ||= t;
  $("oldDate").max = M.offset(t, -2);
  $("teaForm").elements.rate.value =
    data.products[M.key(data.products, "Chai")]?.price ?? 10;
}
const nonempty = (x, label) => {
  const v = String(x || "").trim();
  if (!v) throw Error("Enter " + label);
  return v;
};
function customer(s, name, create = false) {
  const n = M.key(s.customers, nonempty(name, "customer name"));
  if (!s.customers[n]) {
    if (!create) throw Error("Add customer first");
    s.customers[n] = { phone: "", consent: false };
  }
  return n;
}
$("saleForm").addEventListener("input", previewSale);
$("saleDate").onchange = () => loadSale($("saleDate").value);
bind(
  "saleForm",
  (s, d) => {
    M.saveSales(
      s,
      d.date,
      M.number(d.cash, "cash"),
      M.number(d.upi, "UPI"),
      M.number(d.credit, "udhaar"),
    );
  },
  false,
);
bind("customerForm", (s, d) => {
  const n = M.key(s.customers, nonempty(d.name, "customer name"));
  const phone = String(d.phone || "")
    .trim()
    .replace(/[ -]/g, "");
  if (phone && !/^\+?[0-9]{10,15}$/.test(phone))
    throw Error("Enter a valid WhatsApp number with country code");
  s.customers[n] = { phone, consent: !!d.consent };
});
bind("creditForm", (s, d) => {
  const n = customer(s, d.customer, true);
  s.log.push(
    M.event("credit", {
      customer: n,
      amount: M.number(d.amount, "amount", true),
    }),
  );
});
bind("repayForm", (s, d) => {
  const n = customer(s, d.customer),
    amount = M.number(d.amount, "amount", true);
  if (amount > M.debt(s, n))
    throw Error("Repayment exceeds outstanding balance");
  s.log.push(M.event("repay", { customer: n, amount, pay: d.pay }));
});
bind("teaForm", (s, d) => {
  const m = String(d.quick)
    .trim()
    .match(/^(.+?)\s+(\d+)$/);
  if (!m) throw Error("Enter customer and whole chai quantity, e.g. Sohan 2");
  const n = customer(s, m[1], true),
    qty = M.number(m[2], "quantity", true),
    rate = M.number(d.rate || "0", "price"),
    credit = d.charge ? M.fix(qty * rate) : 0;
  s.log.push(
    M.event("tea", {
      customer: n,
      qty,
      rate,
      charged: !!d.charge,
      credit,
      amount: credit,
    }),
  );
});
bind("productForm", (s, d) => {
  const n = M.key(s.products, nonempty(d.item, "product name"));
  s.products[n] = {
    cost: M.number(d.cost, "cost"),
    price: M.number(d.price, "price"),
  };
});
bind("itemForm", (s, d) => {
  const n = M.key(s.stockItems, nonempty(d.item, "item name"));
  if (
    s.log.some(
      (x) => x.item === n && ["stock", "consumption"].includes(x.type),
    ) &&
    s.stockItems[n].unit !== d.unit
  )
    throw Error("Cannot change unit after recording stock movements");
  if (!s.stockCategories.includes(d.category))
    throw Error("Add a stock category");
  s.stockItems[n] = {
    category: d.category,
    brand: String(d.brand || "").trim(),
    unit: d.unit,
    minimum: M.number(d.minimum, "minimum stock"),
  };
});
function addCategory(field, d, s) {
  const n = nonempty(d.name, "category name");
  if (s[field].some((x) => M.norm(x) === M.norm(n)))
    throw Error("Category already exists");
  s[field].push(n);
}
bind("stockCategoryForm", (s, d) => addCategory("stockCategories", d, s));
bind("categoryForm", (s, d) => addCategory("expenseCategories", d, s));
$("stockForm").oninput = stockPreview;
bind("stockForm", (s, d) => {
  const item = s.stockItems[d.item];
  if (!item) throw Error("Add a stock item first");
  const q = M.number(d.qty, "quantity", true),
    out = d.direction === "Out",
    b = M.stock(s)[d.item],
    rate = out ? b.rate : M.number(d.rate, "unit price");
  if (out && q > b.qty) throw Error("Not enough stock");
  s.log.push(
    M.event(out ? "consumption" : "stock", {
      item: d.item,
      unit: item.unit,
      qty: q,
      rate,
      amount: M.fix(q * rate),
      pay: out ? "" : d.pay,
    }),
  );
});
bind("expenseForm", (s, d) => {
  if (!s.expenseCategories.includes(d.category))
    throw Error("Select expense category");
  s.log.push(
    M.event("expense", {
      category: d.category,
      period: d.period,
      amount: M.number(d.amount, "expense", true),
      pay: d.pay,
    }),
  );
});
bind("staffForm", (s, d) => {
  const n = M.key(s.staff, nonempty(d.name, "employee name"));
  if (s.staff[n]) throw Error("Employee already exists");
  const rate = M.number(d.rate, "salary", true),
    due = Number(d.due);
  if (
    !d.start ||
    d.start > M.today() ||
    !Number.isInteger(due) ||
    due < 1 ||
    due > 31
  )
    throw Error("Check start date and due day");
  s.staff[n] = {
    mode: d.mode,
    rate,
    due,
    start: d.start,
    rates: [{ from: M.month(d.start), mode: d.mode, rate, due }],
  };
});
bind("paymentForm", (s, d) => {
  const m = $("salaryMonth").value;
  if (!s.staff[d.name] || !m || m > M.month(M.today()))
    throw Error("Select employee and valid salary month");
  const amount = M.number(d.amount, "salary payment", true);
  if (amount > M.salary(s, d.name, m).remaining)
    throw Error("Payment exceeds selected month due");
  s.log.push(
    M.event("salary", {
      name: d.name,
      kind: d.kind,
      pay: d.pay,
      salaryMonth: m,
      amount,
    }),
  );
});
bind("cashForm", (s, d) =>
  s.log.push(
    M.event(d.kind, {
      amount: M.number(d.amount, "amount", true),
      pay: d.kind.split(" ")[0],
    }),
  ),
);
[
  "period",
  "teaDate",
  "summaryDate",
  "salaryMonth",
  "historyPeriod",
  "oldDate",
].forEach((id) => ($(id).onchange = render));
$("actualCash").oninput = $("actualUpi").oninput = verifyCash;
["notifyTime", "notifyDay", "ownerPhone"].forEach((id) => {
  $(id).value = data.settings[id];
  $(id).onchange = () =>
    run((s) => {
      s.settings[id] = $(id).value;
    });
});
$("sheetUrl").value = data.settings.sheetsUrl || "";
let accessKey = "";
$("sheetForm").onsubmit = (e) => {
  e.preventDefault();
  const url = $("sheetUrl").value.trim();
  if (
    url &&
    !/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(
      url,
    )
  ) {
    note("Use your deployed Google Apps Script web app /exec URL", true);
    return;
  }
  if (
    run((s) => {
      s.settings.sheetsUrl = url;
      s.settings.sourceId ||= M.uid();
    }, "Sheets settings saved. Connection not tested.")
  ) {
    accessKey = $("sheetToken").value;
    $("sheetToken").value = "";
    $("syncStatus").textContent = url
      ? "Configured · not verified"
      : "Not connected";
  }
};
$("syncHistory").onclick = async () => {
  const url = data.settings.sheetsUrl;
  if (!url || !accessKey) {
    $("syncStatus").textContent =
      "Save the Apps Script URL and access key first.";
    return;
  }
  if (!navigator.onLine) {
    $("syncStatus").textContent = "Offline. Local records remain safe.";
    return;
  }
  const cutoff = M.offset(M.today(), -2);
  const rows = data.log
    .filter((x) => M.dayOf(x) <= cutoff)
    .map((x) => ({
      id: x.id,
      day: M.dayOf(x),
      time: x.date,
      type: x.type,
      details: x.customer || x.item || x.name || x.category || "",
      amount: x.type === "tea" ? x.credit : x.amount,
      quantity: x.qty || 0,
      payment: x.pay || "",
      period: x.period || x.salaryMonth || "",
    }));
  if (
    !confirm(
      "Sync " +
        rows.length +
        " older transaction records to the configured Google Sheet? Today and yesterday will stay local only.",
    )
  )
    return;
  $("syncHistory").disabled = true;
  $("syncStatus").textContent = "Syncing…";
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        token: accessKey,
        source: data.settings.sourceId,
        cutoff,
        records: rows,
      }),
      redirect: "follow",
      signal: AbortSignal.timeout(30000),
    });
    const result = await response.json();
    if (!response.ok || result.ok !== true || result.count !== rows.length)
      throw Error(result.error || "Server did not confirm all records");
    $("syncStatus").textContent =
      "Confirmed: " +
      result.count +
      " older records synced · " +
      new Date().toLocaleTimeString();
    note("Older history synced to Google Sheets.");
  } catch (e) {
    $("syncStatus").textContent =
      "Sync not confirmed: " + e.message + " · Local history retained.";
  } finally {
    $("syncHistory").disabled = false;
  }
};
// Convenience screen lock, not authentication or encrypted storage.
$("lock").onclick = () => {
  const pin = prompt(
    "Set a temporary screen-lock PIN (not secure authentication)",
  );
  if (pin) {
    sessionStorage.setItem("tapri-session-lock", pin);
    lockScreen();
  }
};
function lockScreen() {
  let pin = sessionStorage.getItem("tapri-session-lock");
  if (!pin) return;
  const o = document.createElement("div");
  o.className = "lockOverlay";
  o.innerHTML =
    '<div class="panel"><h3>Apni Tapri locked</h3><input aria-label="PIN" type="password" placeholder="PIN"><button>Unlock</button><small>Convenience lock only.</small></div>';
  document.body.append(o);
  o.querySelector("button").onclick = () => {
    if (o.querySelector("input").value === pin) {
      sessionStorage.removeItem("tapri-session-lock");
      o.remove();
    } else alert("Wrong PIN");
  };
}
defaults();
try {
  M.validate(data);
  persist(data);
} catch (e) {
  note(e.message, true);
}
render();
loadSale(M.today());
try {
  lockScreen();
} catch (e) {
  console.warn("Session lock unavailable", e);
}
setInterval(() => renderDashboard(), 60000);
