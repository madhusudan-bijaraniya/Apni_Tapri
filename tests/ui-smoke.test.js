// Minimal DOM adapter: exercises all real application scripts and form handlers.
// Does not emulate browser layout, native validation, CSS or actual browser storage.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'..'),html=fs.readFileSync(path.join(root,'index.html'),'utf8');
class El{
  constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.classList={toggle(){}};this.value='';this.textContent='';this.disabled=false;this.checked=false;this.listeners={};}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  insertRow(){const el=new El('tr');this.append(el);return el;}
  insertCell(){const el=new El('td');this.append(el);return el;}
  createTHead(){const el=new El('thead');this.append(el);return el;}
  createTBody(){const el=new El('tbody');this.append(el);return el;}
  addEventListener(k,fn){this.listeners[k]=fn;}
  querySelector(){return new El();}
  scrollIntoView(){}
  set innerHTML(v){this._html=v;if(this.tagName==='SELECT'){this.value=(v.match(/<option value="([^"]*)"/)||[])[1]||'';}}
  get innerHTML(){return this._html||'';}
}
const ids={};for(const m of html.matchAll(/<([a-z]+)\b[^>]*\bid="([^"]+)"/gi))ids[m[2]]=new El(m[1]);
function parseControl(tag,attrs,body=''){
  const el=new El(tag);const type=(attrs.match(/\btype="([^"]+)"/)||[])[1]||'';
  const value=(attrs.match(/\bvalue="([^"]+)"/)||[])[1]||'';
  el.type=type;el.value=tag==='select'?((body.match(/<option(?: value="([^"]+)")?>([^<]+)/)||[]).slice(1).find(Boolean)||''):value;
  el.defaultValue=el.value;return el;
}
for(const f of html.matchAll(/<form\b[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/form>/g)){
  const form=ids[f[1]];form.elements={};
  for(const m of f[2].matchAll(/<input\b([^>]*\bname="([^"]+)"[^>]*)>/g)){
    const el=parseControl('input',m[1]);form.elements[m[2]]=el;const id=(m[1].match(/\bid="([^"]+)"/)||[])[1];if(id)ids[id]=el;
  }
  for(const m of f[2].matchAll(/<select\b([^>]*\bname="([^"]+)"[^>]*)>([\s\S]*?)<\/select>/g)){
    const el=parseControl('select',m[1],m[3]);form.elements[m[2]]=el;const id=(m[1].match(/\bid="([^"]+)"/)||[])[1];if(id)ids[id]=el;
  }
  form.reset=()=>Object.values(form.elements).forEach(el=>{el.value=el.defaultValue;el.checked=false;});
}
for(const m of html.matchAll(/<select\b([^>]*\bid="([^"]+)"[^>]*)>([\s\S]*?)<\/select>/g)){if(!ids[m[2]].defaultValue&&!m[1].includes('name=')){ids[m[2]].value=parseControl('select',m[1],m[3]).value;}}
const document={getElementById:id=>ids[id]||(()=>{throw Error('Missing ID '+id)})(),createElement:t=>new El(t),querySelector:q=>ids.nav.children.find(b=>b.dataset.page===q.match(/"([^"]+)"/)[1]),body:new El('body')};
const mem=new Map(),storage={getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)};
const alerts=[];
const c=vm.createContext({console,document,localStorage:storage,sessionStorage:storage,FormData:class{constructor(form){this.rows=Object.entries(form.elements).filter(([k,v])=>!v.disabled&&(v.type!=='checkbox'||v.checked)).map(([k,v])=>[k,v.type==='checkbox'?'on':v.value]);}[Symbol.iterator](){return this.rows[Symbol.iterator]();}},alert:x=>alerts.push(x),confirm:()=>true,prompt:()=>null,setInterval:()=>0,navigator:{onLine:false},crypto:globalThis.crypto});
for(const file of ['model.js','storage.js','ui.js','app.js'])vm.runInContext(fs.readFileSync(path.join(root,'js',file),'utf8'),c,{filename:file});
const run=(form,values)=>{const f=ids[form];for(const[k,v]of Object.entries(values)){if(typeof v==='boolean')f.elements[k].checked=v;else f.elements[k].value=String(v);}f.listeners.submit({target:f,preventDefault(){}});};
const result=expr=>vm.runInContext(expr,c);
run('customerForm',{name:'Sohan',phone:'+919876543210',consent:true});
run('creditForm',{customer:'Sohan',amount:80});run('repayForm',{customer:'Sohan',amount:30,pay:'Cash'});
run('saleForm',{cash:100,upi:200,credit:80});assert.equal(result('M.daily(data,M.today()).total'),380);
run('saleForm',{cash:110,upi:200,credit:80});assert.equal(result('M.daily(data,M.today()).total'),390);
run('teaForm',{quick:'Sohan 2',rate:10,charge:false});run('teaForm',{quick:'Sohan 3',rate:10,charge:true});
assert.equal(result('M.customerSummary(data,"Sohan",M.today()).tea'),5);assert.equal(result('M.debt(data,"Sohan")'),80);
assert(ids.messagePreview.children[0].children.some(el=>el.textContent.includes('Day Night Cafe')));
run('itemForm',{item:'Milk',category:'Milk',brand:'Local',unit:'Litre',minimum:7});
run('stockForm',{item:'Milk',direction:'In',qty:10,rate:50,pay:'Cash'});
run('stockForm',{item:'Milk',direction:'Out',qty:4,rate:50});assert.equal(result('M.stock(data).Milk.qty'),6);
run('categoryForm',{name:'Maintenance'});run('expenseForm',{category:'Maintenance',period:'Daily',amount:50,pay:'Cash'});
run('staffForm',{name:'Ravi',mode:'Monthly',rate:3000,due:25,start:result('M.month(M.today())+"-01"')});
run('paymentForm',{name:'Ravi',amount:1000,kind:'Advance',pay:'Cash'});assert.equal(result('M.salary(data,"Ravi",M.month(M.today())).remaining'),2000);
run('cashForm',{kind:'Cash in',amount:2000});assert.equal(result('M.cashBalance(data,"Cash")'),590);
assert.equal(JSON.parse(mem.get('apni-tapri-53')).log.length,result('data.log.length'));
assert.deepEqual(alerts,[]);
console.log('UI smoke test passed using simulated DOM and localStorage: all core entry forms, renders, calculations and persistence calls.');
