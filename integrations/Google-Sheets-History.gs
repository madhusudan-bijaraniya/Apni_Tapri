// OPTIONAL: install in your private Google Sheet via Extensions > Apps Script.
// Set script property SYNC_TOKEN to a long random secret; deploy as web app.
function doPost(e) {
  const result = value => ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
  const lock = LockService.getScriptLock();
  let acquired = false;
  try {
    const body = JSON.parse(e.postData.contents);
    const token = PropertiesService.getScriptProperties().getProperty('SYNC_TOKEN');
    if (!token || token !== body.token) return result({ok:false,error:'Unauthorized'});
    if (!/^[a-zA-Z0-9-]{8,100}$/.test(body.source) || !/^\d{4}-\d{2}-\d{2}$/.test(body.cutoff) || !Array.isArray(body.records) || body.records.length > 20000) return result({ok:false,error:'Invalid snapshot'});
    if (body.records.some(r=>typeof r.id!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.day)||r.day>body.cutoff)) return result({ok:false,error:'Invalid record date'});
    lock.waitLock(20000); acquired = true;
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Apni_Tapri_History') || SpreadsheetApp.getActiveSpreadsheet().insertSheet('Apni_Tapri_History');
    const head = ['Source','Record ID','Day','Timestamp','Type','Details','Amount','Quantity','Payment','Period'];
    const safe = v => { let s=String(v==null?'':v); return /^[=+\-@]/.test(s)?"'"+s:s; };
    const existing = sheet.getLastRow()>1?sheet.getRange(2,1,sheet.getLastRow()-1,head.length).getValues().filter(r=>r[0]!==body.source):[];
    const rows=body.records.map(r=>[body.source,safe(r.id),safe(r.day),safe(r.time),safe(r.type),safe(r.details),Number(r.amount)||0,Number(r.quantity)||0,safe(r.payment),safe(r.period)]);
    const all=[head,...existing,...rows]; sheet.getRange(1,1,all.length,head.length).setValues(all);
    if(sheet.getLastRow()>all.length)sheet.getRange(all.length+1,1,sheet.getLastRow()-all.length,head.length).clearContent();
    return result({ok:true,count:rows.length});
  } catch (err) { return result({ok:false,error:String(err.message||err)}); }
  finally { if(acquired)lock.releaseLock(); }
}
