/* Free, read-only SEO drafting and Google Indexing CSV tools.
   This file never writes post data or calls the Apps Script backend. */
(function(){
  'use strict';
  const ORIGIN='https://alamingazi533.github.io';
  const $=id=>document.getElementById(id);
  const posts=()=>((window.__adminPostsLast&&Array.isArray(window.__adminPostsLast.posts))?window.__adminPostsLast.posts:[]);
  const esc=s=>String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
  const plain=s=>String(s||'').replace(/!\[[^\]]*\]\([^)]*\)/g,' ').replace(/<[^>]*>/g,' ').replace(/https?:\/\/\S+/g,' ').replace(/[#*_\x60>()[\]{}|]/g,' ').replace(/\s+/g,' ').trim();
  const words=s=>{const t=plain(s);return t?t.split(/\s+/).length:0;};
  const slug=id=>String(id||'').replace(/[^a-zA-Z0-9]/g,'').slice(0,8).toLowerCase();
  const isPublic=p=>p&&!p.draft&&!p.private&&p.published!==false&&!(p.publishAt&&p.published===false);
  const btnCss='padding:7px 12px;border:1px solid var(--forest);border-radius:7px;background:var(--card-bg);color:var(--forest);font-weight:700;font-size:12.5px;';
  const inputCss='width:100%;box-sizing:border-box;padding:7px 8px;border:1px solid var(--line);border-radius:7px;background:var(--card-bg);color:var(--ink);font:inherit;font-size:12.5px;';
  const toast=(m,k)=>{try{if(typeof window.__adminToast==='function')window.__adminToast(m,k||'ok');}catch(_){}};
  function panel(id){
    let box=$(id);if(box)box.remove();
    box=document.createElement('section');box.id=id;
    box.style.cssText='margin:10px 0;padding:12px;border:1.5px solid var(--forest,#1f4d3a);border-radius:12px;background:var(--card-bg,#fff);color:var(--ink,#222);font-size:13px;line-height:1.6;';
    const anchor=$('bulkTools')||$('postsList');if(anchor)anchor.after(box);
    return box;
  }
  function button(text,fn){const b=document.createElement('button');b.type='button';b.textContent=text;b.style.cssText=btnCss;b.addEventListener('click',fn);return b;}
  function download(name,content,type){const u=URL.createObjectURL(new Blob([content],{type:type+';charset=utf-8;'}));const a=document.createElement('a');a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1200);}
  function csvCell(v){return '"'+String(v==null?'':v).replace(/"/g,'""')+'"';}
  function csv(rows){return '\uFEFF'+rows.map(r=>r.map(csvCell).join(',')).join('\r\n');}

  function runBulkSeo(){
    const source=posts().filter(isPublic).sort((a,b)=>String(a.title||'').localeCompare(String(b.title||''),'bn'));
    const box=panel('bulkSeoDraftPanel');
    if(!source.length){box.textContent='প্রকাশিত পোস্টের তালিকা এখনো লোড হয়নি। পোস্ট ট্যাব খুলে আবার চেষ্টা করুন।';return;}
    const drafts=source.map(p=>{
      const text=plain(p.content);
      const description=text.slice(0,155).replace(/\s+\S*$/,'').trim();
      return {p,title:String(p.title||''),description,words:words(p.content),url:ORIGIN+'/p/'+slug(p.id)+'.html'};
    });
    let page=0,filter='';
    const pageSize=20;
    const head=document.createElement('div');
    head.innerHTML='<b>📝 Bulk SEO Editor — Draft Mode</b><div style="color:var(--muted);margin:3px 0 9px;">প্রকাশিত পোস্টের SEO title ও meta description-এর খসড়া সম্পাদনা করুন। কোনো পরিবর্তন নিজে থেকে সেভ হবে না।</div>';
    box.appendChild(head);
    const note=document.createElement('div');
    note.style.cssText='padding:8px 10px;border-radius:8px;background:rgba(138,97,0,.10);margin-bottom:9px;font-size:12px;';
    note.textContent='গুরুত্বপূর্ণ: এই সাইটে meta description পোস্টের শুরুর লেখা থেকে তৈরি হয়। এখানে আলাদা meta description সেভ করার Apps Script API নেই। খসড়া CSV হিসেবে নামানো যাবে, আর শিরোনাম পরিবর্তনের জন্য “এডিট খুলুন” ব্যবহার করুন।';
    box.appendChild(note);
    const controls=document.createElement('div');controls.style.cssText='display:flex;gap:7px;flex-wrap:wrap;align-items:center;margin-bottom:9px;';
    const search=document.createElement('input');search.type='search';search.placeholder='পোস্টের শিরোনাম খুঁজুন';search.style.cssText=inputCss;search.style.flex='1 1 220px';
    const exportBtn=button('⬇️ সব SEO খসড়া CSV',()=>download('bulk-seo-drafts.csv',csv([['Post ID','Current Title','SEO Title Draft','Meta Description Draft','Words','URL'],...drafts.map(d=>[d.p.id,d.p.title,d.title,d.description,d.words,d.url])]),'text/csv'));
    controls.append(search,exportBtn);box.appendChild(controls);
    const summary=document.createElement('div');summary.style.cssText='font-size:12px;color:var(--muted);margin-bottom:7px;';box.appendChild(summary);
    const list=document.createElement('div');box.appendChild(list);
    const nav=document.createElement('div');nav.style.cssText='display:flex;gap:7px;align-items:center;justify-content:space-between;margin-top:9px;';box.appendChild(nav);
    function render(){
      const rows=drafts.filter(d=>(d.p.title||'').toLowerCase().includes(filter));
      const totalPages=Math.max(1,Math.ceil(rows.length/pageSize));page=Math.min(page,totalPages-1);
      const shown=rows.slice(page*pageSize,(page+1)*pageSize);
      summary.textContent='মোট '+drafts.length+'টি প্রকাশিত পোস্ট · ফিল্টার ফল '+rows.length+'টি · পৃষ্ঠা '+(page+1)+'/'+totalPages;
      list.replaceChildren();
      shown.forEach((d)=>{
        const card=document.createElement('div');card.style.cssText='border-top:1px solid var(--line);padding:9px 0;';
        const label=document.createElement('div');label.style.cssText='font-weight:700;margin-bottom:5px;';label.textContent=d.p.title||'(শিরোনাম নেই)';
        const meta=document.createElement('div');meta.style.cssText='font-size:11.5px;color:var(--muted);margin-bottom:5px;';meta.textContent=d.words+' শব্দ · '+d.url;
        const title=document.createElement('input');title.type='text';title.value=d.title;title.setAttribute('aria-label','SEO title draft');title.style.cssText=inputCss;
        title.addEventListener('input',()=>{d.title=title.value;});
        const desc=document.createElement('textarea');desc.rows=3;desc.value=d.description;desc.setAttribute('aria-label','Meta description draft');desc.style.cssText=inputCss+'margin-top:5px;resize:vertical;';
        desc.addEventListener('input',()=>{d.description=desc.value;});
        const actions=document.createElement('div');actions.style.cssText='display:flex;gap:6px;flex-wrap:wrap;margin-top:6px;';
        actions.append(
          button('📋 Title কপি',()=>navigator.clipboard&&navigator.clipboard.writeText(d.title).then(()=>toast('SEO title কপি হয়েছে')).catch(()=>toast('কপি করা যায়নি','err'))),
          button('📋 Description কপি',()=>navigator.clipboard&&navigator.clipboard.writeText(d.description).then(()=>toast('Description কপি হয়েছে')).catch(()=>toast('কপি করা যায়নি','err'))),
          button('✏️ এডিট খুলুন',()=>{
            const rowIndex=Number(d.p&&d.p.rowIndex);
            if(!Number.isSafeInteger(rowIndex)||rowIndex<1||typeof window.startEditPost!=='function'){toast('এই পোস্টের বিদ্যমান এডিটর খোলা যায়নি','err');return;}
            window.startEditPost(rowIndex);
            setTimeout(()=>{const field=$('editTitle'+rowIndex);if(field){field.value=d.title;field.dispatchEvent(new Event('input',{bubbles:true}));field.focus();}},250);
          })
        );
        card.append(label,meta,title,desc,actions);list.appendChild(card);
      });
      nav.replaceChildren();
      const prev=button('← আগের',()=>{page=Math.max(0,page-1);render();});
      const next=button('পরের →',()=>{page=Math.min(totalPages-1,page+1);render();});
      prev.disabled=page===0;next.disabled=page>=totalPages-1;
      nav.append(prev,next);
    }
    search.addEventListener('input',()=>{filter=search.value.trim().toLowerCase();page=0;render();});
    const close=button('বন্ধ করুন',()=>box.remove());close.style.marginTop='10px';box.appendChild(close);
    render();box.scrollIntoView({behavior:'smooth',block:'start'});
  }

  function parseCsv(text){
    const rows=[];let row=[],cell='',quoted=false;
    text=String(text||'').replace(/^\uFEFF/,'');
    for(let i=0;i<text.length;i++){
      const ch=text[i];
      if(quoted){if(ch==='"'&&text[i+1]==='"'){cell+='"';i++;}else if(ch==='"')quoted=false;else cell+=ch;}
      else if(ch==='"')quoted=true;
      else if(ch===','){row.push(cell);cell='';}
      else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);cell='';if(row.some(x=>x.trim()))rows.push(row);row=[];}
      else cell+=ch;
    }
    if(cell!==''||row.length){row.push(cell);if(row.some(x=>x.trim()))rows.push(row);}
    return rows;
  }
  function classify(reason,name){
    const s=(String(reason||'')+' '+String(name||'')).toLowerCase().replace(/\s+/g,' ').trim();
    if(/\bindexed\b/.test(s)&&!/(not indexed|currently not indexed|excluded)/.test(s))return 'Indexed';
    if(/crawled\s*-\s*currently\s+not\s+indexed/.test(s))return 'Crawled - currently not indexed';
    if(/discovered\s*-\s*currently\s+not\s+indexed/.test(s))return 'Discovered - currently not indexed';
    if(/not found\s*\(404\)|\b404\b|not found/.test(s))return 'Not found (404)';
    if(/page with redirect|\bredirect\b/.test(s))return 'Page with redirect';
    if(/excluded by.*noindex|noindex(?:\s+tag)?/.test(s))return 'Excluded by noindex';
    if(/excluded|duplicate|soft 404|blocked|server error|alternate page/.test(s))return 'Other excluded reason';
    if(/pending|started|in progress|validation/.test(s))return 'Validation pending';
    return 'Needs review';
  }
  function runIndexingCsv(text,name){
    const rows=parseCsv(text);
    if(rows.length<2){toast('CSV ফাইলে প্রয়োজনীয় সারি পাওয়া যায়নি','err');return;}
    const headers=rows[0].map(x=>x.trim().toLowerCase());
    const urlIndex=headers.findIndex(x=>/^(page|url|পৃষ্ঠা|page url|affected url)$/.test(x)||/^(page|url|পৃষ্ঠা)/.test(x));
    if(urlIndex<0){toast('CSV-তে Page বা URL কলাম পাওয়া যায়নি','err');return;}
    const reasonIndex=headers.findIndex(x=>/why|reason|status|indexing|state|কারণ|অবস্থা/.test(x));
    const data=rows.slice(1).filter(r=>r[urlIndex]&&/^https?:\/\//i.test(r[urlIndex].trim())).map(r=>{
      const reason=reasonIndex>=0?(r[reasonIndex]||''):r.filter((v,i)=>i!==urlIndex).join(' · ');
      return {url:r[urlIndex].trim(),reason:reason.trim(),status:classify(reason,name),raw:r};
    });
    const counts=data.reduce((a,x)=>(a[x.status]=(a[x.status]||0)+1,a),{});
    const box=panel('googleIndexCsvPanel');
    const title=document.createElement('b');title.textContent='🔎 Google Search Console — Page Indexing CSV রিপোর্ট';box.appendChild(title);
    const info=document.createElement('div');info.style.cssText='color:var(--muted);margin:4px 0 8px;font-size:12px;';info.textContent='ফাইল: '+(name||'CSV')+' · URL পাওয়া গেছে '+data.length+'টি · এটি Search Console থেকে রপ্তানি করা রিপোর্ট, লাইভ API ফল নয়।';box.appendChild(info);
    const totals=document.createElement('div');totals.style.cssText='display:flex;gap:7px;flex-wrap:wrap;margin-bottom:9px;';
    Object.keys(counts).sort().forEach(k=>{const chip=document.createElement('span');chip.style.cssText='padding:5px 8px;border:1px solid var(--line);border-radius:8px;font-size:12px;';chip.textContent=k+': '+counts[k];totals.appendChild(chip);});box.appendChild(totals);
    const table=document.createElement('div');
    data.slice(0,60).forEach(x=>{const row=document.createElement('div');row.style.cssText='padding:7px 0;border-top:1px solid var(--line);';const u=document.createElement('div');u.style.cssText='font-size:12px;word-break:break-all;';u.textContent=x.url;const s=document.createElement('b');s.textContent=x.status;const d=document.createElement('div');d.style.cssText='font-size:11.5px;color:var(--muted);';d.textContent=x.reason;row.append(s,u,d);table.appendChild(row);});
    box.appendChild(table);
    if(data.length>60){const more=document.createElement('div');more.style.cssText='color:var(--muted);font-size:12px;margin-top:6px;';more.textContent='প্রথম ৬০টি দেখানো হয়েছে। CSV ডাউনলোডে সব '+data.length+'টি থাকবে।';box.appendChild(more);}
    box.append(button('⬇️ বিশ্লেষিত CSV ডাউনলোড',()=>download('google-indexing-analysis.csv',csv([['URL','Classified Status','Google Reason'],...data.map(x=>[x.url,x.status,x.reason])]),'text/csv')));
    box.append(button('বন্ধ করুন',()=>box.remove()));
    box.scrollIntoView({behavior:'smooth',block:'start'});
  }
  function attach(){
    const bt=$('bulkTools');if(!bt)return;
    if(!$('xtBulkSeoDraft')){const b=button('📝 Bulk SEO Editor',runBulkSeo);b.id='xtBulkSeoDraft';bt.appendChild(b);}
    if(!$('xtGoogleIndexCsv')){
      const b=button('🔎 Google Indexing CSV',()=>{
        const f=document.createElement('input');f.type='file';f.accept='.csv,text/csv';
        f.onchange=()=>{const file=f.files&&f.files[0];if(!file)return;const reader=new FileReader();reader.onload=()=>runIndexingCsv(reader.result,file.name);reader.onerror=()=>toast('CSV পড়া যায়নি','err');reader.readAsText(file);};
        f.click();
      });
      b.id='xtGoogleIndexCsv';bt.appendChild(b);
    }
  }
  const observer=new MutationObserver(attach);
  if(document.documentElement)observer.observe(document.documentElement,{childList:true,subtree:true});
  attach();
})();