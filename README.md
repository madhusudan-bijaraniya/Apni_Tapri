# Apni Tapri 5.3

1. Extract the ZIP completely. Open **index.html** in Chrome. No server or internet is needed for daily entries.
2. Keep using the same extracted location and browser profile. Browser storage is local to the origin/file. The new build attempts to migrate the 5.2 storage key only if the browser exposes that old storage at this location; changing folders or browser profiles may prevent migration. Keep the original 5.2 folder and records untouched. Do not delete browser data.
3. Start by adding customer records, stock items, and employees. Set opening cash/UPI balance with Cash in / UPI in.

## Accounting rules
- Daily Sales is one full-day total for Cash, UPI and a single text amount for Udhaar. Re-saving the date updates, not duplicates. Customer-level credit is linked by date: recognised udhaar = max(manual total, customer credit allocated that day). Always enter the full day's aggregate, including customer credit. Cash/UPI repayment increases cash/UPI balance but is not additional revenue. This avoids duplicate revenue.
- Tea Supply: enter “Sohan 2”, then “Sohan 3”. Daily quantity becomes 5. A customer's name is created if new. Supply quantity is separate; only ticking **Add to customer credit** charges the quantity × price into khata. Do not tick if the same charge was already recorded.
- Stock In adds purchase cost to cash outflow; Stock Out consumes moving weighted-average stock cost; stock transactions can be corrected and recalculate balances. Use Stock Out for consumed goods. Do not also add the same stock cost as an expense.
- Net profit is estimated sales minus consumed stock cost, expenses booked in the selected period and estimated salary accrual. Daily-wage staff are estimated for active calendar days (no attendance module). Monthly salary is full month from starting month; rate edits apply to the selected month. Payment is attributed to the selected salary month, and earlier remaining salary is carried forward. Payments are cash movements, not duplicate profit expenses.
- History: Today, Yesterday and Older records, with older data kept locally even after sync. Date-specific sales corrections available from Daily Sales. Green is credit, red repayment. Customer message preview does not send messages. Only customers with permission and valid phone numbers appear; the summary is branded Day Night Cafe, not the rest of the app.

## Optional Google Sheets history connection
No Google or WhatsApp account has been connected or deployed with this ZIP. The integration is a setup-ready example, not a verified live sync.
1. Create a private Google Sheet, go to Extensions > Apps Script, and paste the provided `integrations/Google-Sheets-History.gs`.
2. In Apps Script project settings, set script property **SYNC_TOKEN** to a long random secret that is not reused. Deploy as a web app executing as yourself; select an access setting compatible with browser requests, keeping the spreadsheet itself private. Only the token-authorised script accepts snapshots. Anyone with this token and endpoint can submit history, so keep both private and rotate the token if disclosed.
3. Copy the deployed /exec URL into History > Google Sheets history, enter the access key, and save settings. Key remains in memory for that open session only. Click **Sync older history**. The app confirms success only if the server returns the expected count. Older records are copied from two days ago and before; today's and yesterday's records are excluded. Re-sync replaces the same app instance's previous history snapshot, preventing duplicate rows and reflecting corrections/deletions.
4. A browser/CORS restriction, Apps Script deployment or access issue may block live sync. The app retains local data and shows sync not confirmed. Test with non-sensitive sample records before relying on live setup. No CSV/JSON export.

## Limitations
- No WhatsApp automation or AI agent. Preview/status is local, no sent/delivered claims. Reminder only appears when app is open.
- Offline browser storage is not a secure database or guaranteed backup. The lock is a convenience screen lock, not authentication. Single-device use only. No attendance-based salary, tax or complete accounting reconciliation.
- No network assets; supplied banner is retained. Source uses separate HTML/CSS/JS. Test notes are included under tests.
