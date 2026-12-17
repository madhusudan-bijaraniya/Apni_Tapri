"use strict";
const KEY = "apni-tapri-53";
let persisted = true,
  data,
  storageReadError = false;
try {
  const stored = localStorage.getItem(KEY);
  data = M.migrate(
    JSON.parse(stored || localStorage.getItem("apni-tapri-review52") || "null"),
  );
  if (!stored) {
    data.settings.notifyTime =
      localStorage.getItem("tapri-time") || data.settings.notifyTime;
    data.settings.notifyDay =
      localStorage.getItem("tapri-day") || data.settings.notifyDay;
    data.settings.ownerPhone = localStorage.getItem("tapri-owner-phone") || "";
  }
} catch (e) {
  data = M.fresh();
  persisted = false;
  storageReadError = true;
  console.error("Storage unavailable or invalid", e);
}
function persist(next) {
  if (storageReadError)
    throw Error(
      "Existing storage could not be read. No records overwritten; resolve browser storage before entering data.",
    );
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    persisted = true;
  } catch (e) {
    persisted = false;
    throw Error(
      "Storage failed. Changes were not saved. Check browser storage.",
    );
  }
  data = next;
}
function transaction(fn) {
  const next = JSON.parse(JSON.stringify(data));
  fn(next);
  M.validate(next);
  persist(next);
}
