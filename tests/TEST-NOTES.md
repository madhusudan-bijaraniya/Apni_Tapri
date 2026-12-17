# 5.3 verification

Passed:
- Node syntax checks on all four application JavaScript files.
- Pure accounting tests: sales update, credit allocation without double counting, repayment, two tea entries totalling five, stock weighted cost and quantity, salary carry-forward, repayment validation, old model migration.
- A simulated-DOM smoke test running all actual application scripts and form handlers: customer, credit, repayment, day sales, tea summary, WhatsApp preview, product/stock list render, expense category/entry, salary, cash verification render, history render, and storage write.

Not verified:
- Real Chrome rendering or browser-native interactions: attempted using Playwright, but the local Chromium executable is absent. A browser test is supplied for a machine with Chrome/Chromium + Python Playwright installed.
- Live Google Sheets deployment, sync and server response; no credentials, network setup or customer data provided.
- WhatsApp delivery is intentionally not implemented.
- This remains a local review build, not a production accounting system. Use sample data first.

Run `node tests/model.test.js` and `node tests/ui-smoke.test.js` from the extracted folder. For browser test: set CHROMIUM_PATH to the correct installed Chromium executable and run `python tests/browser_test.py`.
