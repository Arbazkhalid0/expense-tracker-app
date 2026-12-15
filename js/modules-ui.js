/* My Khata — integrated management screens (accountless cash-ledger model). */
(function () {
  "use strict";
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => Array.from(root.querySelectorAll(s));
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fmt = n => `Rs. ${(Number(n || 0) / 100).toLocaleString("en-PK", {maximumFractionDigits:2})}`;
  const today = () => AppUtils.getToday();
  const defs = [
    ["loans", "Loans & Udhaar", "🤝", "Borrowed and lent money"],
    ["savings", "Savings Goals", "🎯", "Set aside money and track progress"],
    ["credit", "Shop Khata", "🏪", "Purchases, outstanding and payments"]
  ];
  let loanTab = "borrowed";
  let shopOpen = null;
  let modal = null;

  function toast(message) {
    const el = $("#toast");
    if (!el) return;
    el.textContent = message;
    el.classList.remove("hidden");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => el.classList.add("hidden"), 2800);
  }
  function ensureModal() {
    if (modal) return modal;
    modal = document.createElement("div");
    modal.className = "mk-modal-backdrop hidden";
    modal.innerHTML = `<section class="mk-modal" role="dialog" aria-modal="true" aria-labelledby="mkModalTitle"><header><h2 id="mkModalTitle"></h2><button type="button" class="mk-modal-close" aria-label="Close">×</button></header><form><div class="mk-modal-fields"></div><p class="mk-modal-error" aria-live="polite"></p><footer><button type="button" class="mk-btn mk-btn-quiet mk-cancel">Cancel</button><button type="submit" class="mk-btn mk-btn-primary">Save</button></footer></form></section>`;
    document.body.append(modal);
    modal.addEventListener("click", e => { if (e.target === modal || e.target.closest(".mk-modal-close,.mk-cancel")) closeModal(); });
    return modal;
  }
  function closeModal() { if (modal) { modal.classList.add("hidden"); modal.querySelector("form").onsubmit = null; } }
  function dialog(title, fields, onSave, saveLabel="Save") {
    const el = ensureModal(), form = $("form", el), host = $(".mk-modal-fields", el);
    $("#mkModalTitle", el).textContent = title;
    $(".mk-modal-error", el).textContent = "";
    $(".mk-btn-primary", el).textContent = saveLabel;
    host.innerHTML = fields.map(f => {
      const id = `mkf-${f.name}`;
      if (f.type === "textarea") return `<label class="mk-field" for="${id}">${esc(f.label)}<textarea id="${id}" name="${esc(f.name)}" rows="3" ${f.required?"required":""} placeholder="${esc(f.placeholder||"")}">${esc(f.value||"")}</textarea></label>`;
      if (f.type === "select") return `<label class="mk-field" for="${id}">${esc(f.label)}<select id="${id}" name="${esc(f.name)}" ${f.required?"required":""}>${(f.options||[]).map(o=>`<option value="${esc(o.value)}" ${String(o.value)===String(f.value)?"selected":""}>${esc(o.label)}</option>`).join("")}</select></label>`;
      return `<label class="mk-field" for="${id}">${esc(f.label)}<input id="${id}" name="${esc(f.name)}" type="${f.type||"text"}" value="${esc(f.value??"")}" placeholder="${esc(f.placeholder||"")}" ${f.required?"required":""} ${f.min!==undefined?`min="${f.min}"`:""} ${f.step?`step="${f.step}"`:""}></label>`;
    }).join("");
    form.onsubmit = async e => {
      e.preventDefault();
      const data = Object.fromEntries(new FormData(form).entries());
      try { await onSave(data); closeModal(); renderActive(); }
      catch (err) { $(".mk-modal-error", el).textContent = err.message || "Could not save. Please try again."; }
    };
    el.classList.remove("hidden");
    const first = $("input,select,textarea", host); if (first) setTimeout(() => first.focus(), 40);
  }
  function addAction(host, label, handler, style="primary") {
    const b = document.createElement("button"); b.type="button"; b.className=`mk-btn mk-btn-${style}`; b.textContent=label;
    b.addEventListener("click", () => { try { handler(); } catch(e) { toast(e.message); } }); host.append(b); return b;
  }
  function addShell() {
    const home=$("#screen-home"), main=$(".screens-wrapper"); if (!home || !main) return;
    if (!$("#khataFeatureHub")) {
      const hub=document.createElement("section"); hub.id="khataFeatureHub"; hub.className="section-block mk-feature-hub";
      hub.innerHTML=`<div class="section-header"><h2>Manage Khata</h2><span class="mk-eyebrow">YOUR LEDGERS</span></div><div class="mk-feature-grid">${defs.map(d=>`<button class="mk-feature-tile" type="button" data-module="${d[0]}"><span>${d[2]}</span><strong>${d[1]}</strong><small>${d[3]}</small></button>`).join("")}</div>`;
      const quick=home.querySelector(".section-block"); if(quick) quick.after(hub); else home.append(hub);
    }
    defs.forEach(([id,title,emoji,desc])=>{
      if ($(`#screen-module-${id}`)) return;
      const sec=document.createElement("section"); sec.id=`screen-module-${id}`; sec.className="screen mk-module-screen";
      sec.innerHTML=`<div class="mk-screen-heading"><div><span>${emoji}</span><h2>${title}</h2><p>${desc}</p></div><button type="button" class="mk-btn mk-btn-quiet mk-back">← Home</button></div><div class="mk-module-actions" id="${id}Actions"></div><div class="mk-module-content" id="${id}Content"></div>`;
      main.append(sec); $(".mk-back",sec).addEventListener("click",()=>go("home"));
    });
    $$("[data-module]").forEach(b=>b.addEventListener("click",()=>go(b.dataset.module)));
  }
  function go(id) {
    $$(".screen").forEach(s=>s.classList.toggle("active",s.id===(defs.some(d=>d[0]===id)?`screen-module-${id}`:`screen-${id}`)));
    $$(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.screen===id));
    const title=$("#screenTitle"); if(title) title.textContent=(defs.find(d=>d[0]===id)||[])[1]||({home:"My Khata",history:"History",analytics:"Reports",settings:"Settings"}[id]||"My Khata");
    if(defs.some(d=>d[0]===id)) render(id);
  }
  function card(html, extra="") { return `<article class="mk-card ${extra}">${html}</article>`; }
  function renderLoans(out, acts) {
    addAction(acts,"＋ Add Loan Record",()=>dialog("New loan record",[
      {name:"personName",label:"Person / party name",required:true,placeholder:"Name"},
      {name:"direction",label:"This money is",type:"select",value:loanTab,options:[{value:"borrowed",label:"Borrowed — I received money"},{value:"lent",label:"Lent — I gave money"}]},
      {name:"amount",label:"Amount (Rs.)",type:"number",required:true,min:"0.01",step:"0.01"},
      {name:"phone",label:"Phone (optional)"},{name:"dueDate",label:"Due date (optional)",type:"date"},{name:"description",label:"Details",type:"textarea"}
    ],d=>AppLoanService.create({...d,amount:Number(d.amount),startDate:today()})));
    const loans=AppLoanService.getAll(loanTab,true), total=loans.reduce((n,x)=>n+AppLoanService.getBalance(x.id).remainingMinor,0);
    const loanCards = loans.map(x => {
      const b = AppLoanService.getBalance(x.id);
      const payButton = b.remainingMinor > 0 ? `<button class="mk-btn mk-btn-primary loan-pay" data-id="${esc(x.id)}">${loanTab === "borrowed" ? "Record repayment" : "Record money received"}</button>` : `<span class="mk-settled">Fully settled</span>`;
      const html = `<div class="mk-card-top"><div><h3>${esc(x.personName)}</h3><small>${esc(x.startDate || "")} ${x.dueDate ? "· Due " + esc(x.dueDate) : ""}</small></div><strong class="mk-money ${loanTab}">${fmt(b.remainingMinor)}</strong></div><p>${esc(x.description || x.phone || "No extra details")}</p><div class="mk-card-meta">Original ${fmt(b.totalMinor)} · Settled ${fmt(b.settledMinor)}</div><div class="mk-card-actions">${payButton}<button class="mk-btn mk-btn-quiet loan-history" data-id="${esc(x.id)}">Payment history</button><button class="mk-btn mk-btn-quiet loan-edit" data-id="${esc(x.id)}">Edit</button><button class="mk-btn mk-btn-quiet loan-archive" data-id="${esc(x.id)}" ${b.remainingMinor>0?"disabled":""}>Remove person</button></div><div class="mk-inline-history hidden" id="loan-history-${esc(x.id)}"></div>`;
      return card(html, loanTab);
    }).join("");
    out.innerHTML = `<div class="mk-tabs"><button type="button" data-loan-tab="borrowed" class="${loanTab === "borrowed" ? "active" : ""}">Money I Borrowed</button><button type="button" data-loan-tab="lent" class="${loanTab === "lent" ? "active" : ""}">Money I Lent</button></div><div class="mk-total-strip"><span>${loanTab === "borrowed" ? "Total I Owe" : "Total Owed to Me"}</span><strong>${fmt(total)}</strong></div>${loanCards || `<div class="mk-empty">No ${loanTab} records yet. Add your first record above.</div>`}`;
    $$('[data-loan-tab]',out).forEach(b=>b.addEventListener("click",()=>{loanTab=b.dataset.loanTab;render("loans")}));
    $$(".loan-pay",out).forEach(b=>b.addEventListener("click",()=>{const x=AppLoanService.getById(b.dataset.id);dialog(loanTab==="borrowed"?"Record repayment":"Record amount received",[{name:"amount",label:"Amount (Rs.)",type:"number",required:true,min:"0.01",step:"0.01"},{name:"date",label:"Date",type:"date",value:today()},{name:"note",label:"Note"}],d=>AppLoanService.recordPayment(x.id,Number(d.amount),{date:d.date,note:d.note}))}));
    $$(".loan-history",out).forEach(b=>b.addEventListener("click",()=>{const h=$(`#loan-history-${b.dataset.id}`,out);if(!h.classList.contains("hidden")){h.classList.add("hidden");h.innerHTML="";return;}const rows=AppLoanService.getPaymentHistory(b.dataset.id);h.innerHTML=rows.length?rows.map(r=>`<div class="mk-ledger-row"><span>${esc(r.date)} ${esc(r.note||"")}</span><strong>${fmt(r.amountMinor)}</strong></div>`).join(""):`<small>No payments recorded.</small>`;h.classList.remove("hidden")}));
    $$(".loan-edit",out).forEach(b=>b.addEventListener("click",()=>{const x=AppLoanService.getById(b.dataset.id);dialog("Edit person / loan",[
      {name:"personName",label:"Person name",required:true,value:x.personName},
      {name:"amount",label:"Original amount (Rs.)",type:"number",required:true,min:"0.01",step:"0.01",value:String(x.amountMinor/100)},
      {name:"phone",label:"Phone",value:x.phone||""},{name:"dueDate",label:"Due date",type:"date",value:x.dueDate||""},{name:"description",label:"Details",type:"textarea",value:x.description||""}
    ],d=>AppLoanService.update(x.id,{...d,amount:Number(d.amount),dueDate:d.dueDate||null}))}));
    $$(".loan-archive",out).forEach(b=>b.addEventListener("click",async()=>{const x=AppLoanService.getById(b.dataset.id);const ok=window.MyKhataConfirm?await MyKhataConfirm.ask(`Remove ${x.personName} from the active list? Settled records and payment history will be kept.`,"Remove person"):false;if(ok){AppLoanService.archive(x.id);render("loans");toast("Person archived; old history kept")}}));
  }
  function renderSavings(out, acts) {
    addAction(acts,"＋ Add Goal",()=>dialog("Create savings goal",[{name:"name",label:"Goal name",required:true,placeholder:"e.g. Emergency fund"},{name:"targetAmount",label:"Target amount (Rs.)",type:"number",required:true,min:"0.01",step:"0.01"},{name:"targetDate",label:"Target date (optional)",type:"date"},{name:"description",label:"Description",type:"textarea"}],d=>AppSavingsService.create({...d,targetAmount:Number(d.targetAmount)})));
    const goals=AppSavingsService.getAll(true).filter(g=>g.status!=="archived");
    out.innerHTML=goals.length?goals.map(g=>{const p=AppSavingsService.getProgress(g.id);return card(`<div class="mk-card-top"><div><h3>${esc(g.name)}</h3><small>Savings goal</small></div><div class="mk-goal-top-actions"><strong>${p.percentage}%</strong><button type="button" class="mk-btn mk-btn-quiet save-reveal" data-id="${esc(g.id)}" aria-label="Show goal details" title="Show details">◉</button></div></div><div class="mk-progress"><i style="width:${p.percentage}%"></i></div><div class="mk-goal-details hidden" id="save-details-${esc(g.id)}"><div class="mk-savings-amount"><strong>${fmt(p.savedMinor)}</strong><span>of ${fmt(p.targetMinor)}</span></div><p class="mk-card-meta">${fmt(p.remainingMinor)} remaining · Target ${esc(g.targetDate||"Not set")}</p></div><div class="mk-card-actions"><button class="mk-btn mk-btn-primary save-deposit" data-id="${esc(g.id)}">＋ Add money</button><button class="mk-btn mk-btn-quiet save-withdraw" data-id="${esc(g.id)}" ${p.savedMinor<=0?"disabled":""}>Withdraw</button><button class="mk-btn mk-btn-quiet save-history" data-id="${esc(g.id)}">History</button><button class="mk-btn mk-btn-quiet save-edit" data-id="${esc(g.id)}">Edit</button><button class="mk-btn mk-btn-quiet save-archive" data-id="${esc(g.id)}" ${p.savedMinor>0?"disabled":""}>Delete goal</button></div><div class="mk-inline-history hidden" id="save-history-${esc(g.id)}"></div>`) }).join(""):`<div class="mk-empty">No savings goals yet. Use Add Goal to get started.</div>`;
    $$(".save-reveal",out).forEach(b=>b.addEventListener("click",()=>{const box=$(`#save-details-${b.dataset.id}`,out);box.classList.toggle("hidden");b.textContent=box.classList.contains("hidden")?"◉":"◎"}));
    $$(".save-deposit,.save-withdraw",out).forEach(b=>b.addEventListener("click",()=>{const isIn=b.classList.contains("save-deposit"),g=AppSavingsService.getById(b.dataset.id);dialog(isIn?"Add money to goal":"Withdraw from goal",[{name:"amount",label:"Amount (Rs.)",type:"number",required:true,min:"0.01",step:"0.01"},{name:"date",label:"Date",type:"date",value:today()},{name:"note",label:"Note"}],d=>isIn?AppSavingsService.addMoney(g.id,Number(d.amount),{date:d.date,note:d.note}):AppSavingsService.withdrawMoney(g.id,Number(d.amount),{date:d.date,note:d.note}))}));
    $$(".save-history",out).forEach(b=>b.addEventListener("click",()=>{const h=$(`#save-history-${b.dataset.id}`,out);if(!h.classList.contains("hidden")){h.classList.add("hidden");h.innerHTML="";return;}const rows=AppSavingsService.getHistory(b.dataset.id);h.innerHTML=rows.length?rows.map(r=>`<div class="mk-ledger-row"><span>${esc(r.date)} · ${esc(r.metadata?.movement||r.title)}</span><strong>${fmt(r.amountMinor)}</strong></div>`).join(""):`<small>No movements yet.</small>`;h.classList.remove("hidden")}));
    $$(".save-edit",out).forEach(b=>b.addEventListener("click",()=>{const g=AppSavingsService.getById(b.dataset.id);dialog("Edit savings goal",[{name:"name",label:"Goal name",required:true,value:g.name},{name:"targetAmount",label:"Target amount (Rs.)",type:"number",required:true,min:"0.01",step:"0.01",value:String(g.targetAmountMinor/100)},{name:"targetDate",label:"Target date",type:"date",value:g.targetDate||""},{name:"description",label:"Description",type:"textarea",value:g.description||""}],d=>AppSavingsService.update(g.id,{...d,targetAmount:Number(d.targetAmount),targetDate:d.targetDate||null}))}));
    $$(".save-archive",out).forEach(b=>b.addEventListener("click",async()=>{const g=AppSavingsService.getById(b.dataset.id);const ok=window.MyKhataConfirm?await MyKhataConfirm.ask(`Delete goal ${g.name}? Its saved amount must be withdrawn first. Existing savings history will be retained.`,"Delete savings goal"):false;if(ok){AppSavingsService.archive(g.id);render("savings");toast("Goal archived; history kept")}}));
  }
  function renderShops(out, acts) {
    addAction(acts,"＋ Add Shop",()=>dialog("Add shop",[{name:"name",label:"Shop name",required:true},{name:"phone",label:"Phone (optional)"},{name:"address",label:"Address (optional)"},{name:"openingBalance",label:"Existing balance (Rs.)",type:"number",min:"0",step:"0.01",value:"0"}],d=>AppUdhaarService.createAccount({...d,type:"shop",openingBalance:Number(d.openingBalance||0)})));
    const shops=AppUdhaarService.getAccountsList().filter(s=>s.type==="shop");
    out.innerHTML=shops.length?shops.map(s=>{const b=AppUdhaarService.getBalance(s.id),open=shopOpen===s.id;return card(`<button class="mk-shop-summary" type="button" data-shop="${esc(s.id)}"><span class="mk-shop-icon">🏪</span><span class="mk-shop-name"><strong>${esc(s.name)}</strong><small>${b.purchasesMinor/100?`${fmt(b.purchasesMinor)} purchases`:"Shop ledger"}</small></span><span class="mk-shop-balance"><strong>${fmt(b.remainingMinor)}</strong><small>Outstanding</small></span><span class="mk-chevron">${open?"⌃":"⌄"}</span></button><div class="mk-card-actions"><button class="mk-btn mk-btn-quiet shop-edit" data-id="${esc(s.id)}">Edit shop</button><button class="mk-btn mk-btn-quiet shop-archive" data-id="${esc(s.id)}" ${b.remainingMinor>0?"disabled":""}>Delete shop</button></div>${open?`<div class="mk-shop-detail"><div class="mk-shop-totals"><span>Purchases <b>${fmt(b.purchasesMinor)}</b></span><span>Payments <b>${fmt(b.paymentsMinor)}</b></span><span>Due <b>${fmt(b.remainingMinor)}</b></span></div><div class="mk-card-actions"><button class="mk-btn mk-btn-primary shop-purchase" data-id="${esc(s.id)}">＋ Add purchase</button><button class="mk-btn mk-btn-pay shop-pay" data-id="${esc(s.id)}" ${b.remainingMinor<=0?"disabled":""}>Pay</button></div><div class="mk-shop-ledger">${AppUdhaarService.getHistory(s.id).map(r=>`<div class="mk-ledger-row"><span><b>${r.type==="purchase"?"Purchase":"Payment"}</b> · ${esc(r.title||r.description||"")}<small>${esc(r.date)}</small></span><strong class="${r.type==="payment"?"mk-paid":""}">${r.type==="payment"?"−":"+"}${fmt(r.amountMinor)}</strong></div>`).join("")||"<small>No shop entries yet.</small>"}</div></div>`:""}`,"mk-shop-card")}).join(""):`<div class="mk-empty">No shops added yet. Add a shop to start its separate ledger.</div>`;
    $$(".mk-shop-summary",out).forEach(b=>b.addEventListener("click",()=>{shopOpen=shopOpen===b.dataset.shop?null:b.dataset.shop;render("credit")}));
    $$(".shop-edit",out).forEach(b=>b.addEventListener("click",()=>{const x=AppUdhaarService.getAccount(b.dataset.id);dialog("Edit shop",[{name:"name",label:"Shop name",required:true,value:x.name},{name:"phone",label:"Phone",value:x.phone||""},{name:"address",label:"Address",value:x.address||""}],d=>AppUdhaarService.updateAccount(x.id,d))}));
    $$(".shop-archive",out).forEach(b=>b.addEventListener("click",async()=>{const x=AppUdhaarService.getAccount(b.dataset.id);const ok=window.MyKhataConfirm?await MyKhataConfirm.ask(`Remove ${x.name} from the active shop list? Its old ledger will remain saved.`,"Remove shop"):false;if(ok){AppUdhaarService.archiveAccount(x.id);shopOpen=null;render("credit");toast("Shop archived; ledger kept")}}));
    $$(".shop-purchase",out).forEach(b=>b.addEventListener("click",()=>dialog("Add shop purchase",[{name:"title",label:"Items / details",required:true,placeholder:"Monthly groceries, tea, etc."},{name:"amount",label:"Amount (Rs.)",type:"number",required:true,min:"0.01",step:"0.01"},{name:"date",label:"Date",type:"date",value:today()},{name:"description",label:"Note"}],d=>AppUdhaarService.addEntry({udhaarAccountId:b.dataset.id,type:"purchase",title:d.title,amount:Number(d.amount),date:d.date,description:d.description}))));
    $$(".shop-pay",out).forEach(b=>b.addEventListener("click",()=>{const balance=AppUdhaarService.getBalance(b.dataset.id);dialog("Record shop payment",[{name:"amount",label:`Payment (up to ${fmt(balance.remainingMinor)})`,type:"number",required:true,min:"0.01",max:String(balance.remainingMinor/100),step:"0.01"},{name:"date",label:"Payment date",type:"date",value:today()},{name:"description",label:"Payment note"}],d=>AppUdhaarService.addEntry({udhaarAccountId:b.dataset.id,type:"payment",amount:Number(d.amount),date:d.date,description:d.description}))}));
  }
  function render(id) {
    const out=$(`#${id}Content`),acts=$(`#${id}Actions`);if(!out||!acts)return;acts.innerHTML="";
    try { if(id==="loans")renderLoans(out,acts);else if(id==="savings")renderSavings(out,acts);else if(id==="credit")renderShops(out,acts); }
    catch(e){out.innerHTML=card(`<p class="mk-error">${esc(e.message||"Could not load this section")}</p>`)}
  }
  function renderActive(){const active=$(".mk-module-screen.active");if(active){const id=active.id.replace("screen-module-","");render(id)}}
  window.MyKhataConfirm = window.MyKhataConfirm || {
    ask(message, title="Please confirm") {
      return new Promise(resolve => {
        let box = document.getElementById("mkActionConfirm");
        if (!box) {
          box = document.createElement("div"); box.id = "mkActionConfirm"; box.className = "mk-confirm-backdrop";
          box.innerHTML = `<section class="mk-confirm-card" role="dialog" aria-modal="true"><h2 class="mk-confirm-title"></h2><p class="mk-confirm-message"></p><div><button type="button" class="mk-btn mk-btn-quiet" data-no>Cancel</button><button type="button" class="mk-btn mk-btn-primary" data-yes>Continue</button></div></section>`;
          document.body.append(box);
        }
        box.querySelector(".mk-confirm-title").textContent = title;
        box.querySelector(".mk-confirm-message").textContent = message;
        box.classList.remove("hidden");
        const finish = value => { box.classList.add("hidden"); box.querySelector("[data-no]").onclick = null; box.querySelector("[data-yes]").onclick = null; resolve(value); };
        box.querySelector("[data-no]").onclick = () => finish(false);
        box.querySelector("[data-yes]").onclick = () => finish(true);
        box.onclick = e => { if (e.target === box) finish(false); };
      });
    }
  };
  function init(){addShell();}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
  window.addEventListener("mykhata:core-ready",init);
  window.MyKhataModules={open:go,refresh:renderActive};
})();
