/* MY KHATA — visible screens for the existing Core modules */
(function () {
  "use strict";
  const $ = (s, root=document) => root.querySelector(s);
  const $$ = (s, root=document) => Array.from(root.querySelectorAll(s));
  const money = n => `Rs. ${(Number(n || 0)/100).toLocaleString("en-PK", {maximumFractionDigits:2})}`;
  const amount = n => `Rs. ${Number(n || 0).toLocaleString("en-PK", {maximumFractionDigits:2})}`;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const today = () => AppUtils.getToday();
  function toast(msg) { const el=$("#toast"); if(el){el.textContent=msg;el.classList.remove("hidden");setTimeout(()=>el.classList.add("hidden"),2600);} else alert(msg); }
  function ask(label, fallback="") { const v=prompt(label, fallback); return v===null?null:v.trim(); }
  function accounts(){ return AppAccountService.getAll(); }
  function accountPrompt(label="Choose account number") { const a=accounts(); if(!a.length) throw new Error("Pehle Accounts mein kam az kam aik account banayein."); const list=a.map((x,i)=>`${i+1}. ${x.name} (${amount(AppAccountService.getBalance(x.id).balanceMinor/100)})`).join("\n"); const v=ask(`${label}\n${list}`); if(v===null)return null; const i=Number(v)-1; if(!Number.isInteger(i)||!a[i])throw new Error("Invalid account selection."); return a[i]; }
  const definitions = [
    ["accounts","Accounts","💳","Cash, bank aur wallets"],
    ["loans","Loans / Udhaar","🤝","Borrowed aur lent amounts"],
    ["savings","Savings","🎯","Savings goals aur progress"],
    ["transfers","Transfers","⇄","Accounts ke darmiyan transfer"],
    ["credit","Shop Udhaar","🧾","Credit purchases aur payments"],
    ["members","Members","👥","Khata members aur access"]
  ];
  function addFeatureLinks(){
    const home=$("#screen-home"); if(!home||$("#khataFeatureHub"))return;
    const section=document.createElement("section"); section.id="khataFeatureHub"; section.className="section-block khata-feature-hub";
    section.innerHTML=`<div class="section-header"><h2>Khata Management</h2><span class="module-tag">MORE FEATURES</span></div><div class="module-grid">${definitions.map(d=>`<button class="module-tile" type="button" data-module="${d[0]}"><span class="module-emoji">${d[2]}</span><strong>${d[1]}</strong><small>${d[3]}</small></button>`).join("")}</div>`;
    const quick=home.querySelector(".section-block"); if(quick)quick.after(section); else home.prepend(section);
  }
  function addScreens(){
    const main=$(".screens-wrapper"); if(!main)return;
    definitions.forEach(([id,title,emoji,desc])=>{
      if($("#screen-module-"+id))return;
      const sec=document.createElement("section"); sec.id="screen-module-"+id; sec.className="screen khata-module-screen";
      sec.innerHTML=`<div class="module-screen-head"><div><span>${emoji}</span><h2>${title}</h2><p>${desc}</p></div><button class="secondary-btn module-back" type="button">← Home</button></div><div class="module-actions" id="${id}Actions"></div><div class="module-content" id="${id}Content"></div>`;
      main.append(sec);
      $(".module-back",sec).addEventListener("click",()=>go("home"));
    });
  }
  function go(id){
    $$(".screen").forEach(s=>s.classList.toggle("active",s.id===(id.startsWith("module-")?"screen-"+id:"screen-"+id)));
    // legacy screen IDs are screen-home/history/analytics/settings; module IDs use screen-module-*
    if(definitions.some(d=>d[0]===id)) $$(".screen").forEach(s=>s.classList.toggle("active",s.id==="screen-module-"+id));
    $$(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.screen===id));
    const title=$("#screenTitle"); if(title)title.textContent=(definitions.find(d=>d[0]===id)||[])[1]||({home:"My Khata",history:"History",analytics:"Report",settings:"Settings"}[id]||"My Khata");
    if(id==="home")title.textContent="My Khata";
    if(definitions.some(d=>d[0]===id))render(id);
  }
  function card(html){return `<article class="module-card">${html}</article>`;}
  function action(id,label,fn){const b=document.createElement("button");b.type="button";b.className="primary-btn";b.textContent=label;b.addEventListener("click",()=>{try{fn();render(id);}catch(e){toast(e.message||"Action failed");}});$("#"+id+"Actions").append(b);}
  function render(id){
    const out=$("#"+id+"Content"), acts=$("#"+id+"Actions"); if(!out||!acts)return; acts.innerHTML="";
    try{
      if(id==="accounts"){
        action(id,"+ Add Account",()=>{const name=ask("Account name (e.g. Cash, Bank, Easypaisa):");if(!name)return;const type=(ask("Type: cash / bank / easypaisa / jazzcash / wallet / other","cash")||"cash").toLowerCase();const bal=Number(ask("Opening balance (Rs.)","0"));if(!Number.isFinite(bal)||bal<0)throw Error("Invalid opening balance");AppAccountService.create({name,type,openingBalance:bal});});
        const list=AppAccountService.getAllBalances();out.innerHTML=list.length?list.map(x=>card(`<h3>${esc(x.account.name)}</h3><p>${esc(x.account.type)}</p><strong>${money(x.balance.balanceMinor)}</strong>`)).join(""):card("No accounts found.");
      } else if(id==="loans"){
        action(id,"+ Record Loan",()=>{const person=ask("Person / party name:");if(!person)return;const direction=(ask("Type: borrowed or lent","lent")||"").toLowerCase();const amount=Number(ask("Amount (Rs.):"));if(!["borrowed","lent"].includes(direction))throw Error("Type borrowed ya lent hona chahiye.");const account=accountPrompt("Cash kis account mein receive / pay hua? Number enter karein:");if(!account)return;AppLoanService.create({personName:person,direction,amount,accountId:account.id,startDate:today()});});
        const loans=AppLoanService.getAll(undefined,true);out.innerHTML=loans.length?loans.map(x=>{const b=AppLoanService.getBalance(x.id);return card(`<h3>${esc(x.personName)} <small>${x.direction}</small></h3><strong>${money(b.remainingMinor)}</strong><p>Original: ${money(b.totalMinor)} · Settled: ${money(b.settledMinor)}</p>${b.remainingMinor>0?`<button class="secondary-btn loan-pay" data-id="${esc(x.id)}" type="button">Record payment</button>`:"<p>Settled</p>"}`);}).join(""):card("No loan records yet.");
        $$(".loan-pay",out).forEach(btn=>btn.addEventListener("click",()=>{try{const a=accountPrompt("Payment / receipt account number:");if(!a)return;const v=Number(ask("Payment amount (Rs.):"));AppLoanService.recordPayment(btn.dataset.id,v,{accountId:a.id,date:today()});render(id);}catch(e){toast(e.message);}}));
      } else if(id==="savings"){
        action(id,"+ Create Savings Goal",()=>{const name=ask("Goal name:");if(!name)return;const target=Number(ask("Target amount (Rs.):"));if(!Number.isFinite(target)||target<=0)throw Error("Enter a valid target.");AppSavingsService.create({name,targetAmount:target});});
        action(id,"+ Add Savings",()=>{const goals=AppSavingsService.getAll();if(!goals.length)throw Error("Create a savings goal first.");const idx=Number(ask("Goal number:\n"+goals.map((g,i)=>`${i+1}. ${g.name}`).join("\n")))-1;const g=goals[idx];if(!g)throw Error("Invalid goal.");const value=Number(ask("Deposit amount (Rs.):"));const a=accountPrompt("Deposit kis account se hoga? Account number:");if(!a)return;AppSavingsService.addMoney(g.id,value,{accountId:a.id,date:today()});});
        const goals=AppSavingsService.getAll(true);out.innerHTML=goals.length?goals.map(g=>{const p=AppSavingsService.getProgress(g.id);return card(`<h3>${esc(g.name)}</h3><strong>${money(p.savedMinor)} / ${money(p.targetMinor)}</strong><div class="module-progress"><i style="width:${p.percentage}%"></i></div><p>${p.percentage}% complete</p>`);}).join(""):card("No savings goals yet.");
      } else if(id==="transfers"){
        action(id,"⇄ New Transfer",()=>{const from=accountPrompt("From account number:");if(!from)return;const to=accountPrompt("To account number:");if(!to)return;const value=Number(ask("Transfer amount (Rs.):"));AppTransferService.create({fromAccountId:from.id,toAccountId:to.id,amount:value,date:today(),title:"Account Transfer"});});
        const tx=AppTransferService.getAll();out.innerHTML=tx.length?tx.slice().reverse().map(t=>card(`<h3>${esc(t.title||"Account Transfer")}</h3><strong>${money(t.amountMinor)}</strong><p>${esc(t.date||"")}</p>`)).join(""):card("No transfers yet.");
      } else if(id==="credit"){
        action(id,"+ Add Shop / Credit Account",()=>{const name=ask("Shop / creditor name:");if(!name)return;AppUdhaarService.createAccount({name,type:"shop",openingBalance:0});});
        action(id,"+ Add Credit Purchase",()=>{const list=AppUdhaarService.getAccountsList();if(!list.length)throw Error("Add a shop account first.");const i=Number(ask("Shop number:\n"+list.map((a,n)=>`${n+1}. ${a.name}`).join("\n")))-1;const a=list[i];if(!a)throw Error("Invalid shop.");const value=Number(ask("Purchase amount (Rs.):"));const title=ask("Purchase details:");if(!title)return;AppUdhaarService.addEntry({udhaarAccountId:a.id,type:"purchase",amount:value,title,date:today()});});
        const list=AppUdhaarService.getAccountsList();out.innerHTML=list.length?list.map(a=>{const b=AppUdhaarService.getBalance(a.id);return card(`<h3>${esc(a.name)}</h3><strong>${money(b.remainingMinor)}</strong><p>Outstanding balance</p><button class="secondary-btn udhaar-pay" data-id="${esc(a.id)}" type="button">Record payment</button>`);}).join(""):card("No shop credit accounts yet.");
        $$(".udhaar-pay",out).forEach(btn=>btn.addEventListener("click",()=>{try{const a=accountPrompt("Payment kis account se hoga? Account number:");if(!a)return;const v=Number(ask("Payment amount (Rs.):"));AppUdhaarService.addEntry({udhaarAccountId:btn.dataset.id,type:"payment",amount:v,paymentAccountId:a.id,date:today()});render(id);}catch(e){toast(e.message);}}));
      } else if(id==="members"){
        const ctx=AppKhataContext.getContext();const members=AppMemberService.getAll(ctx.khataId);out.innerHTML=members.length?members.map(m=>card(`<h3>${esc(m.name||m.userName||m.email||"Khata Member")}</h3><p>Role: ${esc(m.role||"member")} · Status: ${esc(m.status||"active")}</p>`)).join(""):card("No members found.");
        acts.innerHTML=`<p class="module-note">Member invitations require a registered user ID. Existing members and their roles are shown here.</p>`;
      }
    }catch(e){out.innerHTML=card(`<p class="module-error">${esc(e.message||"Could not load this section")}</p>`);}
  }
  let initialized=false;
  function init(){if(initialized)return;initialized=true;addFeatureLinks();addScreens();$$('[data-module]').forEach(b=>b.addEventListener("click",()=>go(b.dataset.module)));if(window.AppCoreReady)definitions.forEach(d=>render(d[0]));}
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init);else init();
  window.addEventListener("mykhata:core-ready",()=>{init();definitions.forEach(d=>render(d[0]));});
})();
