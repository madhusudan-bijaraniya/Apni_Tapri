"""Run with Python Playwright and installed Chromium. Uses a temporary profile."""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright
from tempfile import TemporaryDirectory
app = Path(__file__).resolve().parents[1] / 'index.html'
with sync_playwright() as p, TemporaryDirectory() as tmp:
    ctx = p.chromium.launch_persistent_context(tmp, executable_path=os.environ.get('CHROMIUM_PATH', '/usr/bin/chromium'), headless=True, args=['--no-sandbox'])
    page = ctx.pages[0]
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    dialogs=[]
    def handle(d):
        dialogs.append(d.message)
        if d.type=='confirm': d.accept()
        elif d.type=='prompt': d.dismiss()
        else: d.accept()
    page.on('dialog',handle)
    page.goto(app.as_uri()); page.wait_for_selector('#metrics .tile')
    def nav(id):page.locator(f'[data-page="{id}"]').click()
    def fill(form,**values):
        for k,v in values.items():
            loc=page.locator(f'#{form} [name="{k}"]')
            if isinstance(v,bool):loc.set_checked(v)
            elif loc.evaluate('(e)=>e.tagName')=='SELECT':loc.select_option(str(v))
            else:loc.fill(str(v))
    def submit(form):page.locator(f'#{form} button').first.click()
    nav('customers')
    fill('customerForm',name='Sohan',phone='+919876543210',consent=True);submit('customerForm')
    fill('creditForm',customer='Sohan',amount=80);submit('creditForm')
    fill('repayForm',customer='Sohan',amount=30,pay='Cash');submit('repayForm')
    nav('sale')
    fill('saleForm',cash=100,upi=200,credit=80);submit('saleForm')
    assert '380.00' in page.locator('#daySalesHistory').inner_text()
    fill('saleForm',cash=110,upi=200,credit=80);submit('saleForm')
    assert '390.00' in page.locator('#daySalesHistory').inner_text()
    nav('tea')
    fill('teaForm',quick='Sohan 2',rate=10,charge=False);submit('teaForm')
    fill('teaForm',quick='Sohan 3',rate=10,charge=True);submit('teaForm')
    assert '5' in page.locator('#teaTotals').inner_text()
    nav('whatsapp')
    summary=page.locator('#messagePreview').inner_text()
    assert all(s in summary for s in ['Day Night Cafe','5 chai','110.00','30.00','80.00','Not sent']),summary
    nav('dashboard'); assert '420.00' in page.locator('#metrics').inner_text()
    nav('stock');fill('itemForm',item='Milk',category='Milk',brand='Local',unit='Litre',minimum=7);submit('itemForm')
    fill('stockForm',item='Milk',direction='In',qty=10,rate=50,pay='Cash');submit('stockForm')
    fill('stockForm',item='Milk',direction='Out',qty=4);submit('stockForm')
    assert '6 Litre' in page.locator('#stockList').inner_text() and 'Low stock' in page.locator('#stockList').inner_text(),page.locator('#stockList').inner_text()
    nav('expenses');fill('categoryForm',name='Maintenance');submit('categoryForm')
    fill('expenseForm',category='Maintenance',period='Daily',amount=50,pay='Cash');submit('expenseForm')
    assert 'Maintenance' in page.locator('#expenseHistory').inner_text()
    nav('staff'); start=page.locator('#staffForm [name=start]').input_value()
    fill('staffForm',name='Ravi',mode='Monthly',rate=3000,due=25,start=start[:7]+'-01');submit('staffForm')
    fill('paymentForm',name='Ravi',amount=1000,kind='Advance',pay='Cash');submit('paymentForm')
    assert '2,000.00' in page.locator('#staffList').inner_text()
    nav('cash');fill('cashForm',kind='Cash in',amount=2000);submit('cashForm')
    assert '590.00' in page.locator('#cashMetrics').inner_text(),page.locator('#cashMetrics').inner_text()
    nav('history');assert 'Sohan' in page.locator('#records').inner_text()
    page.reload();page.wait_for_selector('#metrics .tile');nav('tea')
    assert '5' in page.locator('#teaTotals').inner_text()
    nav('customers');assert '80.00' in page.locator('#customerList').inner_text()
    assert not errors,errors
    assert not dialogs,dialogs
    ctx.close()
print('Chromium offline-file browser tests passed: customer, sales, tea, preview, stock, expense, staff, cash, history, reload.')
