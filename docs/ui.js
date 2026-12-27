
"use strict";
const $=id=>document.getElementById(id);
const state={kind:null,name:"",ext:"",items:[],candidates:[],geoCandidates:[],view:"done",maskMode:false,corpus:"",
  files:null,order:null,paras:[],sheets:[],pages:[],colorIdx:0,idIdx:0,pendingRect:null,currentPage:1,
  origBytes:null,docxPageCount:0,renderToken:0,pvZoom:1,leftZoom:1,uiManual:1,uiFactor:1,
  ocrMode:(()=>{try{return localStorage.getItem("deidOcrMode")==="hires"?"hires":"smooth";}catch(e){return "smooth";}})()};
const MIME={docx:"application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",pdf:"application/pdf",
  png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp",bmp:"image/bmp",gif:"image/gif",tif:"image/tiff",tiff:"image/tiff"};

function toast(msg,ms=4200){const t=$("toast");t.textContent=msg;t.classList.add("show");clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove("show"),ms);}
function progress(title,text,pct){$("progressTitle").textContent=title;$("progressText").textContent=text;
  $("progressFill").style.width=(pct==null?35:pct)+"%";$("progressModal").classList.add("show");
  const cb=$("progressCancel");if(cb)cb.style.display=state._progressCancelable?"":"none";}
function hideProgress(){$("progressModal").classList.remove("show");}
/* 匯入/OCR 進度：目前第 X 頁／共 Y 頁＋尚需時間（依已完成頁平均耗時估計） */
function makeEta(total){
  const pageMs=[];let pageStart=performance.now();
  return {
    beginPage(){pageStart=performance.now();},
    endPage(){pageMs.push(performance.now()-pageStart);},
    text(donePages,frac){
      if(!pageMs.length)return "尚需時間估計中…";
      const avg=pageMs.reduce((a,b)=>a+b,0)/pageMs.length;
      const remainPages=Math.max(0,total-donePages-(frac||0));
      const sec=remainPages*avg/1000;
      if(sec<55)return "尚需約 "+Math.max(1,Math.round(sec))+" 秒";
      const min=Math.max(1,Math.ceil(sec/60));
      if(min>=60)return "尚需約 "+Math.floor(min/60)+" 小時 "+(min%60)+" 分鐘";
      return "尚需約 "+min+" 分鐘";
    }
  };
}
async function assetBytes(name,gz){
  const bin=atob(OFFLINE_ASSETS[name]);const bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++)bytes[i]=bin.charCodeAt(i);
  if(!gz)return bytes;
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function assetText(name){return new TextDecoder().decode(await assetBytes(name,true));}

function nextCode(cat,exclude,original){
  const used=new Set(state.items.filter(i=>i!==exclude).map(i=>i.code));
  return uniqueDefaultCode(cat,original!==undefined?original:(exclude?exclude.original:""),used);
}
function codeProblem(){
  const seen=new Map();
  for(const it of state.items){
    if(!it.checked)continue;
    const code=(it.code||"").trim();
    if(!code)return "有一列的代號是空的，請先填好代號";
    if(seen.has(code))return "代號「"+code+"」重複了，請改成不一樣的代號";
    seen.set(code,it);
  }
  return null;
}
function addItem(cat,original,kind="text",rects=[]){
  if(kind==="text"){
    const exist=state.items.find(i=>i.kind==="text"&&i.original===original);
    if(exist)return exist;
  }
  const item={id:++state.idIdx,cat,original,code:nextCode(cat,null,original),codeEdited:false,count:0,checked:true,
    color:PALETTE[state.colorIdx++%PALETTE.length],kind,rects,except:[],aliases:[]};
  state.items.push(item);return item;
}
function recount(){
  for(const it of state.items){
    if(it.kind==="rect")it.count=it.rects.length;
    else it.count=countOccurrences(state.corpus,it.original,it.aliases);
  }
}
function autoSort(){
  state.items.sort((a,b)=>CAT_ORDER[a.cat]-CAT_ORDER[b.cat]||a.id-b.id);
}

/* ---------- 左邊清單 ---------- */
function renderList(){
  recount();
  const list=$("list");list.innerHTML="";
  if(!state.kind){
    const dz=document.createElement("div");dz.className="dropzone";dz.id="dropzone";
    dz.innerHTML='<div class="big">把檔案拖到這裡<br>或按上面選檔案</div>'+
      '<div class="sub">支援 Word、Excel、PDF、圖片<br>檔案只在你的電腦裡處理，不會上傳</div>';
    list.appendChild(dz);
    ["dragenter","dragover"].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.add("over");}));
    ["dragleave","drop"].forEach(ev=>dz.addEventListener(ev,e=>{e.preventDefault();dz.classList.remove("over");}));
    dz.addEventListener("drop",e=>{const f=e.dataTransfer.files[0];if(f)handleFile(f);});
  }else if(!state.items.length){
    list.innerHTML='<div class="empty-note">沒有自動找到要遮的資料。<br>如果文件裡有，請按下面「有漏掉的？加入」，或在預覽上框選。</div>';
  }
  const dupCodes=new Set();
  {const seen=new Set();for(const it of state.items){if(seen.has(it.code))dupCodes.add(it.code);seen.add(it.code);}}
  state.items.forEach((it,idx)=>{
    const row=document.createElement("div");
    row.className="row"+(it.checked?"":" unchecked")+((state.selectedMask&&state.selectedMask.itemId===it.id)?" row-selected":"");row.draggable=false;row.dataset.id=it.id;
    const catOpts=CATEGORIES.map(c=>'<option value="'+c+'"'+(c===it.cat?" selected":"")+">"+c+"</option>").join("");
    row.innerHTML=
      '<span class="drag" draggable="true" title="按住拖曳調整順序">≡</span>'+
      '<input type="checkbox" '+(it.checked?"checked":"")+' aria-label="遮起來">'+
      '<select class="cat-select" aria-label="類別" title="點這裡改類別">'+catOpts+"</select>"+
      '<span class="orig"><input type="text" class="orig-input'+(it.kind==="text"&&it.count===0?" not-found":"")+
        '" value="'+escHtml(it.original)+'" aria-label="資料" title="點這裡改要遮的文字" spellcheck="false"></span>'+
      '<span class="arrow">→</span>'+
      '<input type="text" class="code-input'+(dupCodes.has(it.code)||!it.code.trim()?" invalid":"")+
        '" value="'+escHtml(it.code)+'" style="background:'+it.color+'" aria-label="換成代號" title="點這裡改代號" spellcheck="false">'+
      '<span class="count'+(it.count===0?" zero":"")+'"'+((it.except&&it.except.length)?' title="共 '+it.count+' 次，其中 '+it.except.length+' 個地方不遮"':"")+'>'+
        Math.max(0,it.count-((it.except||[]).length))+' 次'+((it.except&&it.except.length)?'（例外'+it.except.length+'）':"")+'</span>'+
      '<span class="arrows"><button data-dir="-1" title="上一個" aria-label="上一個">▲</button><button data-dir="1" title="下一個" aria-label="下一個">▼</button></span>'+
      '<button class="del-btn" title="刪除這一列（不再遮這一項）" aria-label="刪除這一列">🗑</button>';
    row.querySelector("input[type=checkbox]").addEventListener("change",e=>{it.checked=e.target.checked;renderList();renderPreview(true);});

    const origInp=row.querySelector(".orig-input");
    origInp.addEventListener("pointerdown",e=>e.stopPropagation());
    origInp.addEventListener("keydown",e=>{if(e.key==="Enter")origInp.blur();});
    origInp.addEventListener("change",()=>{
      const v=origInp.value.trim();
      if(!v){toast("資料不能是空的，已改回「"+it.original+"」");origInp.value=it.original;return;}
      if(v===it.original){origInp.value=v;return;}
      const dup=state.items.find(i=>i!==it&&i.kind==="text"&&i.original===v);
      if(it.kind==="text"&&dup){
        toast("「"+v+"」已經在清單裡了（代號 "+dup.code+"），不會重複加入；這一列已改回「"+it.original+"」",6000);
        origInp.value=it.original;return;
      }
      it.original=v;it.except=[];it.aliases=[];
      if(!it.codeEdited)it.code=nextCode(it.cat,it,v);
      if(it.kind==="text"&&(state.kind==="pdf"||state.kind==="image"))
        it.rects=locateAll(it);
      recount();
      renderList();renderPreview(true);
      if(it.kind==="text"&&it.count===0)
        toast("注意：文件裡找不到「"+v+"」（0 次），這一列不會遮到任何地方，請確認寫法",6500);
      else if(it.kind==="text")
        toast("資料改成「"+v+"」，文件裡共 "+it.count+" 次，預覽和輸出會遮這一項");
    });
    const sel=row.querySelector(".cat-select");
    sel.addEventListener("change",()=>{
      it.cat=sel.value;
      if(!it.codeEdited)it.code=nextCode(it.cat,it);
      renderList();renderPreview(true);
      toast("類別改成「"+it.cat+"」，代號是 "+it.code);
    });
    sel.addEventListener("pointerdown",e=>e.stopPropagation());
    const codeInp=row.querySelector(".code-input");
    codeInp.addEventListener("pointerdown",e=>e.stopPropagation());
    codeInp.addEventListener("keydown",e=>{if(e.key==="Enter")codeInp.blur();});
    codeInp.addEventListener("change",()=>{
      const v=codeInp.value.trim();
      if(!v){toast("代號不能是空的，已改回 "+it.code);codeInp.value=it.code;codeInp.classList.add("invalid");return;}
      const dup=state.items.find(i=>i!==it&&i.code===v);
      if(dup){toast("代號「"+v+"」已經用在「"+dup.original+"」了，請換一個不一樣的");codeInp.value=it.code;return;}
      it.code=v;it.codeEdited=true;
      renderList();renderPreview(true);
    });

    row.querySelector(".del-btn").addEventListener("click",()=>{
      const label=it.original;
      state.items=state.items.filter(i=>i!==it);
      renderList();renderPreview(true);
      toast("已刪除「"+label+"」，預覽和輸出都不會遮這一項；要加回來請按「有漏掉的？加入」",5500);
    });
    row.querySelectorAll(".arrows button").forEach(b=>b.addEventListener("click",()=>{
      jumpOccurrence(it,+b.dataset.dir);
    }));
    const handle=row.querySelector(".drag");
    handle.addEventListener("dragstart",e=>{
      row.classList.add("dragging");e.dataTransfer.effectAllowed="move";
      e.dataTransfer.setData("text/plain",String(it.id));
      if(e.dataTransfer.setDragImage)e.dataTransfer.setDragImage(row,20,20);
    });
    handle.addEventListener("dragend",()=>row.classList.remove("dragging"));
    row.addEventListener("dragover",e=>e.preventDefault());
    row.addEventListener("drop",e=>{
      e.preventDefault();
      const dragId=+e.dataTransfer.getData("text/plain");
      const from=state.items.findIndex(i=>i.id===dragId);
      if(from<0||from===idx)return;
      const [moved]=state.items.splice(from,1);state.items.splice(idx,0,moved);renderList();
    });
    list.appendChild(row);
  });
  // 疑似人名候選：不確定，勾了才遮、取消勾選就不遮（決定權在使用者）
  if(state.kind&&state.candidates&&state.candidates.length){
    const head=document.createElement("div");head.className="cand-head";
    head.textContent="疑似人名（不確定，請勾選要遮的）";
    list.appendChild(head);
    for(const cand of state.candidates){
      const crow=document.createElement("label");crow.className="cand-row";
      crow.innerHTML='<input type="checkbox" '+(cand.checked?"checked":"")+' aria-label="遮起來">'+
        '<span class="cand-name">'+escHtml(cand.value)+'</span>'+
        '<span class="cand-count">出現 '+cand.count+' 次</span>'+
        '<span class="cand-note">'+(cand.checked?"已加入清單遮起來":"勾選才會遮")+'</span>';
      crow.querySelector("input[type=checkbox]").addEventListener("change",e=>{
        cand.checked=e.target.checked;
        if(cand.checked){
          const it=addItem("人名",cand.value);
          it.aliases=fuzzyNameVariants(state.corpus,cand.value)
            .filter(v=>!state.items.some(i=>i!==it&&i.original===v));
          if(state.kind==="pdf"||state.kind==="image")it.rects=locateAll(it);
          cand.itemId=it.id;
          toast("「"+cand.value+"」已加入清單，預覽和輸出會遮這一項");
        }else{
          if(cand.itemId!=null)state.items=state.items.filter(i=>i.id!==cand.itemId);
          cand.itemId=null;
          toast("「"+cand.value+"」取消勾選，不會遮這一項");
        }
        renderList();renderPreview(true);
      });
      list.appendChild(crow);
    }
  }
  $("completeBtn").disabled=!state.kind;
}


/* ---------- ▲▼：跳到上一個／下一個出現的地方 ---------- */
function jumpOccurrence(it,dir){
  if(!it.checked){toast("這一列沒有打勾，先打勾才會在預覽裡標出來");return;}
  const pv=$("preview");
  const marks=[...pv.querySelectorAll('mark.hl[data-item="'+it.id+'"]')];
  if(marks.length){
    state.occ=state.occ||{};
    const cur=state.occ[it.id];
    const next=cur===undefined?(dir>0?0:marks.length-1):((cur+dir)%marks.length+marks.length)%marks.length;
    state.occ[it.id]=next;
    const el=marks[next];
    el.scrollIntoView({block:"center",behavior:"smooth"});
    marks.forEach(x=>x.classList.remove("occ-flash"));
    void el.offsetWidth;el.classList.add("occ-flash");
    setTimeout(()=>el.classList.remove("occ-flash"),1600);
    const unit=el.closest("[data-unit]");
    if(unit){state.currentPage=+unit.dataset.unit+1;syncGoTo();}
    toast("「"+it.original+"」第 "+(next+1)+" 個／共 "+marks.length+" 個");
    return;
  }
  if(it.rects&&it.rects.length){
    state.occ=state.occ||{};
    const cur=state.occ[it.id];
    const next=cur===undefined?(dir>0?0:it.rects.length-1):((cur+dir)%it.rects.length+it.rects.length)%it.rects.length;
    state.occ[it.id]=next;
    const r=it.rects[next];
    const wrap=pv.querySelector('.page-wrap[data-page="'+r.page+'"]');
    if(wrap){
      pv.scrollTop=Math.max(0,wrap.offsetTop+r.y*wrap.offsetHeight-pv.clientHeight/2);
      const flash=document.createElement("div");flash.className="occ-flash-box";
      flash.style.left=r.x*100+"%";flash.style.top=r.y*100+"%";
      flash.style.width=r.w*100+"%";flash.style.height=r.h*100+"%";
      wrap.appendChild(flash);setTimeout(()=>flash.remove(),1600);
      state.currentPage=r.page+1;syncGoTo();
    }
    toast("「"+it.original+"」第 "+(next+1)+" 個／共 "+it.rects.length+" 個");
    return;
  }
  toast("預覽裡找不到「"+it.original+"」（共 "+it.count+" 次），請確認資料寫法");
}

/* ---------- 文字預覽高亮 ---------- */
function origOccOf(it,codeOcc){
  // 換好後的第 codeOcc 個代號，對應原來第幾個出現（跳過例外）
  let n=-1;
  for(let o=0;;o++){if(!(it.except||[]).includes(o)){n++;if(n===codeOcc)return o;}}
}
function highlightHtml(text,mode,occState){
  const targets=state.items.filter(i=>i.checked&&i.kind==="text")
    .flatMap(i=>(mode==="orig"?[i.original,...(i.aliases||[])]:[i.code])
      .map(find=>({id:i.id,it:i,find,color:i.color})))
    .filter(t=>t.find).sort((a,b)=>b.find.length-a.find.length);
  if(!targets.length)return escHtml(text).replace(/\n/g,"<br>");
  let out="",i=0;
  while(i<text.length){
    let hit=null;
    for(const t of targets)if(text.startsWith(t.find,i)){hit=t;break;}
    if(hit){
      let occ=null,excepted=false;
      if(occState){
        const c=occState[hit.id]||0;occState[hit.id]=c+1;
        occ=mode==="orig"?c:origOccOf(hit.it,c);
        excepted=(hit.it.except||[]).includes(occ);
      }
      out+='<mark class="hl'+(excepted?" excepted":"")+'" data-item="'+hit.id+'"'+
        (occ!==null?' data-occ="'+occ+'"':"")+
        ' title="點一下選取，按 Delete 可刪除這個遮罩" style="background:'+(excepted?"transparent":hit.color)+'">'+
        escHtml(hit.find)+"</mark>";
      i+=hit.find.length;
    }
    else{out+=escHtml(text[i]);i++;}
  }
  return out.replace(/\n/g,"<br>");
}
function viewText(text,occState){return state.view==="orig"?text:replaceText(text,state.items,occState);}

/* ---------- 預覽 ---------- */
function highlightRendered(root,mode){
  const targets=state.items.filter(i=>i.checked&&i.kind==="text")
    .flatMap(i=>(mode==="orig"?[i.original,...(i.aliases||[])]:[i.code])
      .map(find=>({id:i.id,it:i,find,color:i.color})))
    .filter(t=>t.find).sort((a,b)=>b.find.length-a.find.length);
  if(!targets.length)return;
  const occState={};
  let blocks=[...root.querySelectorAll("p,li,h1,h2,h3,h4,h5,h6,td,th")];
  blocks=blocks.filter(b=>!(/^(TD|TH)$/.test(b.tagName)&&b.querySelector("p")));
  if(!blocks.length)blocks=[root];
  for(const block of blocks){
    const walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT);
    const nodes=[];let node;
    while((node=walker.nextNode()))if(node.nodeValue)nodes.push(node);
    if(!nodes.length)continue;
    let concat="";const spans=nodes.map(n=>{const s=concat.length;concat+=n.nodeValue;return {n,s,e:concat.length};});
    const matches=[];let i=0;
    while(i<concat.length){
      let hit=null;
      for(const t of targets)if(concat.startsWith(t.find,i)){hit=t;break;}
      if(hit){
        const c=occState[hit.id]||0;occState[hit.id]=c+1;
        const occ=mode==="orig"?c:origOccOf(hit.it,c);
        matches.push({s:i,e:i+hit.find.length,color:hit.color,id:hit.id,occ,
          excepted:(hit.it.except||[]).includes(occ)});
        i+=hit.find.length;
      }
      else i++;
    }
    // apply from last to first so offsets stay valid
    for(let mi=matches.length-1;mi>=0;mi--){
      const mt=matches[mi];
      for(let si=spans.length-1;si>=0;si--){
        const sp=spans[si];
        const a=Math.max(mt.s,sp.s),b=Math.min(mt.e,sp.e);
        if(a>=b)continue;
        let target=sp.n;
        const localA=a-sp.s,localB=b-sp.s;
        if(localB<target.nodeValue.length)target.splitText(localB);
        if(localA>0)target=target.splitText(localA);
        const mark=document.createElement("mark");
        mark.className="hl"+(mt.excepted?" excepted":"");mark.dataset.item=mt.id;
        mark.dataset.occ=mt.occ;mark.title="點一下選取，按 Delete 可刪除這個遮罩";
        mark.style.background=mt.excepted?"transparent":mt.color;
        target.parentNode.insertBefore(mark,target);
        mark.appendChild(target);
      }
    }
  }
}
function buildDocxBytes(){
  const enc=new TextEncoder(),dec=new TextDecoder("utf-8");
  const occState={};
  const noExcept=state.items.map(i=>({...i,except:[]}));
  const entries=state.order.map(name=>{
    let data=state.files.get(name);
    if(/^word\/(document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/.test(name))
      data=enc.encode(replaceInDocxXml(dec.decode(data),state.items,occState));
    else if(/^docProps\/(core|app)\.xml$/.test(name))
      data=enc.encode(dec.decode(data).replace(/>([^<]+)</g,(m,t)=>">"+escXml(replaceText(unescXml(t),noExcept))+"<"));
    return {name,data};
  });
  return zipStore(entries);
}
function buildXlsxBytes(){
  const enc=new TextEncoder(),dec=new TextDecoder("utf-8");
  const hasExcept=state.items.some(i=>(i.except||[]).length);
  const noExcept=state.items.map(i=>({...i,except:[]}));
  // 有「只刪除這個地方」例外時改儲存格層級處理：
  // 例外儲存格改寫成 inlineStr 原值，其他儲存格照常遮（sharedStrings 全域取代）。
  let sheetXmlByPath=null;
  if(hasExcept){
    const shared=state.files.has("xl/sharedStrings.xml")
      ?xlsxSharedStrings(dec.decode(state.files.get("xl/sharedStrings.xml"))):[];
    const occState={};
    sheetXmlByPath=new Map();
    for(const sh of state.sheets){
      if(!sh.path||!state.files.has(sh.path))continue;
      const xml=dec.decode(state.files.get(sh.path));
      const out=xml.replace(/<c\s([^>]*?)>([\s\S]*?)<\/c>/g,(whole,attrs,inner)=>{
        const type=(attrs.match(/\bt="([^"]+)"/)||[])[1]||"n";
        let val=null;
        if(type==="s"){const v=(inner.match(/<v>([\s\S]*?)<\/v>/)||[])[1];val=shared[+v]??"";}
        else if(type==="inlineStr"||type==="str")val=xmlTextOf(inner,"t");
        if(val===null||val==="")return whole;
        const flat=String(val).replace(/\s+/g,"");
        const contains=state.items.some(i=>i.checked&&i.original&&
          flat.includes(String(i.original).replace(/\s+/g,"")));
        if(!contains)return whole;
        const newVal=replaceText(String(val),state.items,occState);
        const keepAttrs=attrs.replace(/\s*t="[^"]*"/,"");
        return '<c '+keepAttrs+' t="inlineStr"><is><t xml:space="preserve">'+
          escXml(newVal)+"</t></is></c>";
      });
      sheetXmlByPath.set(sh.path,out);
    }
  }
  const entries=state.order.map(name=>{
    let data=state.files.get(name);
    if(sheetXmlByPath&&sheetXmlByPath.has(name))data=enc.encode(sheetXmlByPath.get(name));
    else if(name==="xl/sharedStrings.xml")data=enc.encode(replaceInSharedStrings(dec.decode(data),noExcept));
    else if(/^xl\/worksheets\/sheet\d+\.xml$/.test(name)&&!hasExcept)
      data=enc.encode(replaceInSheetInline(dec.decode(data),state.items));
    else if(/^docProps\/(core|app)\.xml$/.test(name))
      data=enc.encode(dec.decode(data).replace(/>([^<]+)</g,(m,t)=>">"+escXml(replaceText(unescXml(t),noExcept))+"<"));
    return {name,data};
  });
  return zipStore(entries);
}

function fixDocxLayout(host){
  // Keep Word page/table layout, but never clip or overlap text on gridlines:
  // - page section grows (min-height = original page height) instead of
  //   overflow:hidden clipping when browser font metrics differ slightly
  // - tables with a grid use fixed layout so column widths match tblGrid
  // - exact/atLeast line spacing gets a floor relative to font size
  host.querySelectorAll("section.docx").forEach(sec=>{
    const h=sec.style.height;
    if(h){sec.style.minHeight=h;sec.style.height="auto";}
    sec.style.overflow="visible";
  });
  host.querySelectorAll("table").forEach(t=>{
    if(t.querySelector(":scope > colgroup"))t.style.tableLayout="fixed";
  });
  host.querySelectorAll("p").forEach(p=>{
    const cs=getComputedStyle(p);
    const fs=parseFloat(cs.fontSize)||0;
    const lh=parseFloat(cs.lineHeight);
    if(fs&&Number.isFinite(lh)&&lh<fs*1.08)p.style.lineHeight=(fs*1.08)+"px";
  });
}
async function renderDocxPreview(pv,token){
  const host=document.createElement("div");host.className="docx-host";
  const styleHost=document.createElement("div");styleHost.style.display="none";
  pv.appendChild(styleHost);pv.appendChild(host);
  const bytes=state.view==="orig"?state.origBytes:buildDocxBytes();
  await docx.renderAsync(new Blob([bytes]),host,styleHost,{
    className:"docx",inWrapper:true,ignoreWidth:false,ignoreHeight:false,
    breakPages:true,renderHeaders:true,renderFooters:true,renderFootnotes:true,
    ignoreLastRenderedPageBreak:false,useBase64URL:true,experimental:true});
  if(token!==state.renderToken)return false;
  const sections=[...host.querySelectorAll("section.docx")];
  sections.forEach((s,i)=>{s.dataset.unit=i;});
  state.docxPageCount=Math.max(1,sections.length);
  fixDocxLayout(host);
  highlightRendered(host,state.view);
  const w=sections.length?sections[0].offsetWidth:0;
  state.docxNatW=w||794;
  let fit=1;
  if(w>0){
    const avail=($("preview").clientWidth||pv.clientWidth)-28;
    if(avail>200&&w>avail)fit=Math.max(0.35,avail/w);
  }
  host.dataset.fitZoom=String(fit);
  host.style.zoom=String(fit*state.pvZoom);
  return true;
}
function renderXlsxPreview(pv){
  const occReplace={},occHighlight={};
  state.sheets.forEach((sh,si)=>{
    const wrap=document.createElement("div");wrap.className="sheet-wrap";wrap.dataset.unit=si;
    const g=sh.grid;
    let html='<div class="sheet-title">工作表：'+escHtml(sh.name)+"</div>";
    html+='<table class="xl"><colgroup><col style="width:38px">';
    for(const w of g.cols)html+='<col style="width:'+w+'px">';
    html+="</colgroup><thead><tr><th></th>";
    for(let c=0;c<=g.maxCol;c++)html+="<th>"+xlColName(c)+"</th>";
    html+="</tr></thead><tbody>";
    for(let r=0;r<=g.maxRow;r++){
      const row=g.rows.get(r);
      const h=row?row.heightPx:Math.round(g.defRowH*1.333);
      html+='<tr style="height:'+h+'px"><th>'+(r+1)+"</th>";
      for(let c=0;c<=g.maxCol;c++){
        if(g.covered.has(r+","+c))continue;
        const cell=row?row.cells.get(c):null;
        const merge=g.merges[r+","+c];
        const span=merge?' colspan="'+merge.colspan+'" rowspan="'+merge.rowspan+'"':"";
        const css=cell&&cell.css?' style="'+escHtml(cell.css)+'"':"";
        const val=cell?highlightHtml(viewText(cell.value,occReplace),state.view,occHighlight):"";
        html+="<td"+span+css+">"+val+"</td>";
      }
      html+="</tr>";
    }
    wrap.innerHTML=html+"</tbody></table>";
    pv.appendChild(wrap);
  });
}
async function renderPreview(keepScroll){
  const token=++state.renderToken;
  const pv=$("preview");const st=keepScroll?pv.scrollTop:0,sl=keepScroll?pv.scrollLeft:0;
  pv.innerHTML="";
  const inner=document.createElement("div");inner.className="pv-inner";inner.id="pvInner";
  inner.style.setProperty("--pvz",String(state.pvZoom));
  pv.appendChild(inner);
  if(!state.kind){
    inner.classList.add("pv-empty");
    const empty=document.createElement("div");empty.className="preview-empty";empty.id="previewEmpty";
    empty.textContent="選檔案後，文件會顯示在這裡";
    inner.appendChild(empty);
    state.currentPage=1;syncGoTo();
    return;
  }
  if(state.kind==="docx"){
    try{
      const ok=await renderDocxPreview(inner,token);
      if(!ok||token!==state.renderToken)return;
    }catch(err){
      console.error(err);
      if(token!==state.renderToken)return;
      inner.innerHTML="";
      const doc=document.createElement("div");doc.className="doc";doc.dataset.unit=0;
      const occR={},occH={};
      doc.innerHTML=state.paras.map(p=>{
        const t=viewText(p.text,occR);
        return t.trim()?"<p>"+highlightHtml(t,state.view,occH)+"</p>":"";
      }).join("")||"<p>（文件裡沒有文字）</p>";
      inner.appendChild(doc);state.docxPageCount=1;
      toast("Word 預覽排版失敗，已改用文字預覽；輸出檔案仍是 Word 格式",6000);
    }
  }else if(state.kind==="xlsx"){
    renderXlsxPreview(inner);
  }else{ // pdf / image
    state.pages.forEach((page,pi)=>{
      const wrap=document.createElement("div");wrap.className="page-wrap"+(state.maskMode?" masking":"");
      wrap.dataset.page=pi;wrap.dataset.unit=pi;
      const canvas=state.view==="orig"?page.canvas:maskedCanvas(page,pi,true);
      wrap.appendChild(canvas);
      const overlay=document.createElement("div");overlay.className="overlay";wrap.appendChild(overlay);
      for(const it of state.items){
        if(!it.checked)continue;
        it.rects.forEach((r,ri)=>{
          if(r.page!==pi)return;
          const occ=r.occ!==undefined?r.occ:ri;
          const box=document.createElement("div");
          box.className="mask-box"+((it.except||[]).includes(occ)?" excepted":"");
          box.dataset.item=it.id;box.dataset.occ=occ;
          box.title="點一下選取，按 Delete 可刪除這個遮罩";
          box.style.left=r.x*100+"%";box.style.top=r.y*100+"%";
          box.style.width=r.w*100+"%";box.style.height=r.h*100+"%";
          overlay.appendChild(box);
        });
      }
      attachRectDrag(wrap,overlay,pi);
      inner.appendChild(wrap);
    });
  }
  pv.scrollTop=st;pv.scrollLeft=sl;
  pv.classList.toggle("can-pan",state.pvZoom>1.02&&!state.maskMode);
  updatePvZoomLabel();
  if(!keepScroll){state.currentPage=1;syncGoTo();}
  else updatePageInfo();
}
/* ---------- 跳頁（左邊清單＋右邊預覽同步） ---------- */
function unitLabel(){
  if(state.kind==="xlsx")return "張工作表";
  return "頁";
}
function unitShort(){return state.kind==="xlsx"?"工作表":unitLabel();}
function totalUnits(){
  if(!state.kind)return 0;
  if(state.kind==="xlsx")return Math.max(1,state.sheets.length);
  if(state.kind==="docx")return Math.max(1,state.docxPageCount||1);
  return Math.max(1,state.pages.length);
}
function unitEls(){return [...$("preview").querySelectorAll("[data-unit]")];}
function syncGoTo(){
  const total=totalUnits(),unit=unitShort();
  state.currentPage=Math.min(Math.max(1,state.currentPage||1),Math.max(1,total));
  document.querySelectorAll(".goto-unit").forEach(el=>el.textContent=unit);
  $("gotoTotal").textContent=total||1;
  const dis=!state.kind||total<=1;
  for(const id of ["leftPageInput","rightPageInput"]){
    const inp=$(id);
    if(document.activeElement!==inp)inp.value=state.currentPage;
    inp.disabled=dis;
  }
  for(const id of ["leftGoBtn","rightGoBtn"])$(id).disabled=dis;
  $("prevPageBtn").disabled=dis||state.currentPage<=1;
  $("nextPageBtn").disabled=dis||state.currentPage>=total;
}
function itemsOnUnit(n){
  const idx=n-1;
  return state.items.filter(it=>{
    if(it.rects&&it.rects.some(r=>r.page===idx))return true;
    if(!it.original)return false;
    if(state.kind==="docx"){
      const el=unitEls()[idx];
      return !!(el&&(el.textContent.includes(it.original)||el.textContent.includes(it.code)));
    }
    if(state.kind==="xlsx"){
      const sh=state.sheets[idx];
      return !!(sh&&sh.rows.some(row=>row.some(c=>String(c).includes(it.original))));
    }
    return false;
  });
}
function highlightLeftForUnit(n){
  const ids=new Set(itemsOnUnit(n).map(i=>i.id));
  let first=null;
  document.querySelectorAll("#list .row").forEach(row=>{
    const on=ids.has(+row.dataset.id);
    row.classList.toggle("on-page",on);
    if(on&&!first)first=row;
  });
  if(first){
    const list=$("list");
    list.scrollTop=Math.max(0,first.offsetTop-list.clientHeight/3);
  }
}
function goToPage(raw){
  const total=totalUnits();
  if(!state.kind||!total)return;
  const unit=unitShort();
  const n=parseInt(String(raw).trim(),10);
  if(!Number.isFinite(n)||String(raw).trim()===""){
    toast("請輸入 1 到 "+total+" 之間的"+unit+"數喔");
    syncGoTo();return;
  }
  const target=Math.min(Math.max(1,n),total);
  if(target!==n)toast("只有共 "+total+" "+unit+"，已跳到第 "+target+" "+unit);
  state.currentPage=target;
  const el=unitEls()[target-1];
  if(el)$("preview").scrollTop=Math.max(0,el.offsetTop-14);
  syncGoTo();
  highlightLeftForUnit(target);
}
function updatePageInfo(){
  if(!state.kind){syncGoTo();return;}
  const pv=$("preview"),els=unitEls();
  if(els.length&&pv.clientHeight>0){
    let cur=1;const mid=pv.scrollTop+pv.clientHeight/3;
    els.forEach((el,i)=>{if(el.offsetTop<=mid)cur=i+1;});
    state.currentPage=cur;
  }
  syncGoTo();
}
$("preview").addEventListener("scroll",()=>requestAnimationFrame(updatePageInfo));
function bindGoTo(inputId,btnId){
  const inp=$(inputId);
  $(btnId).onclick=()=>goToPage(inp.value);
  inp.addEventListener("keydown",e=>{
    if(e.key==="Enter"){e.preventDefault();goToPage(inp.value);inp.blur();}
  });
  inp.addEventListener("blur",()=>syncGoTo());
}
bindGoTo("leftPageInput","leftGoBtn");
bindGoTo("rightPageInput","rightGoBtn");
$("prevPageBtn").onclick=()=>goToPage(state.currentPage-1);
$("nextPageBtn").onclick=()=>goToPage(state.currentPage+1);

/* ---------- 遮蔽畫布 ---------- */
function maskedCanvas(page,pi,forPreview){
  const src=page.canvas;
  const c=document.createElement("canvas");c.width=src.width;c.height=src.height;
  const ctx=c.getContext("2d");ctx.drawImage(src,0,0);
  for(const it of state.items){
    if(!it.checked)continue;
    it.rects.forEach((r,ri)=>{
      if(r.page!==pi)return;
      const occ=r.occ!==undefined?r.occ:ri;
      if((it.except||[]).includes(occ))return;
      const padX=Math.min(6,Math.max(2,r.w*src.width*0.04)),padY=Math.min(6,Math.max(2,r.h*src.height*0.04));
      const x=Math.max(0,r.x*src.width-padX),y=Math.max(0,r.y*src.height-padY);
      const w=Math.min(src.width-x,r.w*src.width+padX*2),h=Math.min(src.height-y,r.h*src.height+padY*2);
      ctx.fillStyle=forPreview?it.color:"#ffffff";
      ctx.fillRect(x,y,w,h);
      if(forPreview){ctx.strokeStyle="#17365d";ctx.setLineDash([8,6]);ctx.lineWidth=Math.max(2,src.width/500);ctx.strokeRect(x,y,w,h);ctx.setLineDash([]);}
      ctx.fillStyle="#17365d";ctx.textAlign="center";ctx.textBaseline="middle";
      let fs=Math.min(h*0.72,w/Math.max(4,it.code.length*0.62),48);
      fs=Math.max(9,Math.min(fs,Math.max(10,h*0.8)));
      ctx.font="900 "+fs+'px "Microsoft JhengHei","PingFang TC",sans-serif';
      ctx.fillText(it.code,x+w/2,y+h/2,w*0.96);
    });
  }
  return c;
}

/* ---------- 手動框選 ---------- */
function attachRectDrag(wrap,overlay,pi){
  let start=null,rectEl=null;
  overlay.addEventListener("pointerdown",e=>{
    if(!state.maskMode)return;
    const box=wrap.getBoundingClientRect();
    start={x:(e.clientX-box.left)/box.width,y:(e.clientY-box.top)/box.height};
    rectEl=document.createElement("div");rectEl.className="drag-rect";overlay.appendChild(rectEl);
    overlay.setPointerCapture(e.pointerId);
  });
  overlay.addEventListener("pointermove",e=>{
    if(!start||!rectEl)return;
    const box=wrap.getBoundingClientRect();
    const cx=(e.clientX-box.left)/box.width,cy=(e.clientY-box.top)/box.height;
    const x=Math.min(start.x,cx),y=Math.min(start.y,cy);
    rectEl.style.left=x*100+"%";rectEl.style.top=y*100+"%";
    rectEl.style.width=Math.abs(cx-start.x)*100+"%";rectEl.style.height=Math.abs(cy-start.y)*100+"%";
  });
  overlay.addEventListener("pointerup",e=>{
    if(!start)return;
    const box=wrap.getBoundingClientRect();
    const cx=(e.clientX-box.left)/box.width,cy=(e.clientY-box.top)/box.height;
    const r={page:pi,x:Math.min(start.x,cx),y:Math.min(start.y,cy),
      w:Math.abs(cx-start.x),h:Math.abs(cy-start.y)};
    start=null;if(rectEl)rectEl.remove();rectEl=null;
    if(r.w<0.008||r.h<0.008)return;
    state.pendingRect=r;
    $("rectCat").value="簽名";
    $("rectModal").classList.add("show");
  });
}

/* ---------- 在文字位置中找矩形（PDF 文字層 / OCR） ---------- */
function locateAll(it){
  const rects=[];
  for(const v of [it.original,...(it.aliases||[])])rects.push(...locateRects(v));
  rects.sort((a,b)=>a.page-b.page||a.y-b.y||a.x-b.x);
  rects.forEach((r,i)=>r.occ=i);
  return rects;
}
function locateRects(value){
  const rects=[];const needle=String(value||"").replace(/\s+/g,"");
  if(!needle)return rects;
  state.pages.forEach((page,pi)=>{
    const words=(page.words||[]).filter(w=>w&&w.text&&w.text.replace(/\s+/g,""));
    let concat="";const map=[]; // char -> {wi,off}
    words.forEach((w,wi)=>{
      const t=w.text.replace(/\s+/g,"");
      for(let i=0;i<t.length;i++){concat+=t[i];map.push({wi,off:i,len:t.length});}
    });
    let idx=0;
    while((idx=concat.indexOf(needle,idx))!==-1){
      // group matched chars by word -> one segment rect per word/line piece.
      // Never one bounding box across lines (that made the giant full-width mask).
      const segs=[];
      for(let k=0;k<needle.length;k++){
        const cell=map[idx+k];if(!cell)continue;
        const last=segs[segs.length-1];
        if(last&&last.wi===cell.wi&&cell.off===last.off+last.len)last.len++;
        else segs.push({wi:cell.wi,off:cell.off,len:1,wordLen:cell.len});
      }
      // adjacency sanity: consecutive pieces must be neighbours (same line
      // left-to-right with a small gap, or wrapped to the next line).
      let ok=segs.length>0;
      const segRects=segs.map(sg=>{
        const w=words[sg.wi];
        const h=Math.min(Math.max(w.h||0.02,0.008),0.06);
        const charW=Math.min((w.w||0)/Math.max(1,sg.wordLen),h*1.8);
        return {page:pi,
          x:w.x+charW*sg.off,
          y:w.y,
          w:Math.max(charW*sg.len,0.004),
          h};
      });
      for(let k=1;k<segRects.length&&ok;k++){
        const a=segRects[k-1],b=segRects[k];
        const sameLine=Math.abs(a.y-b.y)<Math.max(a.h,b.h)*0.7;
        if(sameLine){
          const gap=b.x-(a.x+a.w);
          if(gap<-0.08||gap>0.2)ok=false;
        }else if(b.y>a.y&&b.y-a.y<0.09){
          if(b.x>0.55&&a.x+a.w<0.45)ok=false; // wrapped line should start left-ish
        }else ok=false;
      }
      if(ok){
        const occ=rects._occ||0;rects._occ=occ+1;
        // merge only same-line neighbours with tiny gaps
        const merged=[];
        for(const r of segRects){
          const last=merged[merged.length-1];
          if(last&&Math.abs(last.y-r.y)<Math.max(last.h,r.h)*0.7&&r.x-(last.x+last.w)<0.03&&r.x>=last.x){
            last.w=Math.max(last.x+last.w,r.x+r.w)-last.x;
            last.h=Math.max(last.h,r.h);
          }else merged.push({...r});
        }
        for(const r of merged){r.occ=occ;rects.push(r);}
      }
      idx+=needle.length;
    }
  });
  const seen=new Set(),out=[];
  for(const r of rects){
    const e={page:r.page,occ:r.occ,
      x:Math.max(0,r.x-0.003),y:Math.max(0,r.y-0.002),
      w:Math.min(0.95,r.w+0.006),h:Math.min(0.065,r.h+0.004)};
    const key=[e.page,e.x.toFixed(4),e.y.toFixed(4),e.w.toFixed(4),e.h.toFixed(4)].join("|");
    if(!seen.has(key)){seen.add(key);out.push(e);}
  }
  return out;
}

/* ---------- 印章 / 簽名自動偵測（候選，需人工確認） ----------
   不再把 OCR 文字區挖掉（簽名常被 OCR 誤認成文字而被挖掉），
   改以「元件內 OCR 文字覆蓋率」排除印刷段落；先移除表格長直線、
   膨脹一格把印章碎片連起來、合併鄰近元件，標籤擴充
   簽名式/存會印鑑/理事長/核對人，頁底被切掉的大印章也抓。 */
function detectStamps(page,pi){
  const src=page.canvas;
  const scale=Math.min(1,1000/src.width);
  const w=Math.max(50,Math.round(src.width*scale)),h=Math.max(50,Math.round(src.height*scale));
  const c=document.createElement("canvas");c.width=w;c.height=h;
  const ctx=c.getContext("2d");ctx.drawImage(src,0,0,w,h);
  let data;try{data=ctx.getImageData(0,0,w,h).data;}catch(e){return [];}
  const cell=3,gw=Math.ceil(w/cell),gh=Math.ceil(h/cell);
  const red=new Uint8Array(gw*gh),dark=new Uint8Array(gw*gh);
  for(let gy=0;gy<gh;gy++)for(let gx=0;gx<gw;gx++){
    let rC=0,dC=0,n=0;
    for(let y=gy*cell;y<Math.min(h,(gy+1)*cell);y++)for(let x=gx*cell;x<Math.min(w,(gx+1)*cell);x++){
      const i=(y*w+x)*4,R=data[i],G=data[i+1],B=data[i+2];n++;
      if(R>100&&R-G>45&&R-B>32)rC++;
      const lum=0.299*R+0.587*G+0.114*B;
      if(lum<130)dC++;
    }
    if(rC/n>0.3)red[gy*gw+gx]=1;
    if(dC/n>0.35)dark[gy*gw+gx]=1;
  }
  // 移除表格長直線（橫線/直線連續超過頁寬/頁高 22% 的格子）
  const noLines=mask=>{
    const out=Uint8Array.from(mask);
    for(let gy=0;gy<gh;gy++){let run=0;
      for(let gx=0;gx<=gw;gx++){
        if(gx<gw&&mask[gy*gw+gx])run++;
        else{if(run>gw*0.12)for(let k=gx-run;k<gx;k++)out[gy*gw+k]=0;run=0;}
      }}
    for(let gx=0;gx<gw;gx++){let run=0;
      for(let gy=0;gy<=gh;gy++){
        if(gy<gh&&mask[gy*gw+gx])run++;
        else{if(run>gh*0.12)for(let k=gy-run;k<gy;k++)out[k*gw+gx]=0;run=0;}
      }}
    return out;
  };
  const dilate=mask=>{
    const out=Uint8Array.from(mask);
    for(let gy=0;gy<gh;gy++)for(let gx=0;gx<gw;gx++)if(mask[gy*gw+gx])
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const nx=gx+dx,ny=gy+dy;
        if(nx>=0&&ny>=0&&nx<gw&&ny<gh)out[ny*gw+nx]=1;
      }
    return out;
  };
  function components(mask,origMask){
    const seen=new Uint8Array(gw*gh),comps=[];
    for(let s0=0;s0<gw*gh;s0++){
      if(!mask[s0]||seen[s0])continue;
      const stack=[s0];seen[s0]=1;let minx=gw,miny=gh,maxx=0,maxy=0,cells=0,orig=0;
      while(stack.length){
        const cur=stack.pop(),cx=cur%gw,cy=(cur/gw)|0;cells++;
        if(origMask[cur])orig++;
        minx=Math.min(minx,cx);maxx=Math.max(maxx,cx);miny=Math.min(miny,cy);maxy=Math.max(maxy,cy);
        for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){
          const nx=cx+dx,ny=cy+dy;
          if(nx<0||ny<0||nx>=gw||ny>=gh)continue;
          const ni=ny*gw+nx;
          if(mask[ni]&&!seen[ni]){seen[ni]=1;stack.push(ni);}
        }
      }
      comps.push({x:minx/gw,y:miny/gh,w:(maxx-minx+1)/gw,h:(maxy-miny+1)/gh,cells,orig,
        density:orig/((maxx-minx+1)*(maxy-miny+1))});
    }
    return comps;
  }
  const words=(page.words||[]).filter(wd=>wd&&wd.text);
  const labels=words.filter(wd=>/簽名式|簽名|簽章|蓋章|印章|印鑑|存會印鑑|理事長|核對人|負責人|甲方|乙方/.test(wd.text.replace(/\s+/g,"")));
  const ocrCoverage=comp=>{
    let cov=0,count=0;
    for(const wd of words){
      const cx=wd.x+wd.w/2,cy=wd.y+wd.h/2;
      if(cx>=comp.x&&cx<=comp.x+comp.w&&cy>=comp.y&&cy<=comp.y+comp.h){
        cov+=wd.w*wd.h;count++;
      }
    }
    return {cov:cov/Math.max(1e-9,comp.w*comp.h),count};
  };
  // 合併鄰近元件（印章碎片/簽名筆畫）
  const mergeNear=comps=>{
    let changed=true;
    while(changed){
      changed=false;
      outer:
      for(let i=0;i<comps.length;i++)for(let j=i+1;j<comps.length;j++){
        const a=comps[i],b=comps[j];
        const gapX=Math.max(0,Math.max(a.x,b.x)-Math.min(a.x+a.w,b.x+b.w));
        const gapY=Math.max(0,Math.max(a.y,b.y)-Math.min(a.y+a.h,b.y+b.h));
        if((gapX<0.012&&gapY<0.01)||(gapX<0.04&&gapY<0.014&&a.h>0.05&&b.h>0.05)){
          const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);
          const w2=Math.max(a.x+a.w,b.x+b.w)-x,h2=Math.max(a.y+a.h,b.y+b.h)-y;
          comps[i]={x,y,w:w2,h:h2,cells:a.cells+b.cells,orig:a.orig+b.orig,
            density:(a.orig+b.orig)/((w2*gw)*(h2*gh))};
          comps.splice(j,1);changed=true;break outer;
        }
      }
    }
    return comps;
  };
  const out=[];
  // transcript boilerplate / section headings are printed text, never a stamp.
  // A component covering many OCR words or a whole text line is over-masking.
  const boilerWords=comp=>words.filter(wd=>{
    const cx=wd.x+wd.w/2,cy=wd.y+wd.h/2;
    return cx>=comp.x&&cx<=comp.x+comp.w&&cy>=comp.y&&cy<=comp.y+comp.h&&
      /注意|電子簽章|電子謄本|謄本|土地標示部|僅供閱覽|解密|地政事務所|列印完畢/.test(wd.text.replace(/\s+/g,""));
  }).length;
  const redClean=noLines(red);
  for(const comp of mergeNear(components(dilate(redClean),redClean))){
    const {count}=ocrCoverage(comp);
    if(comp.w>0.028&&comp.h>0.02&&comp.w<0.35&&comp.h<0.35&&comp.orig>20&&
       comp.w*comp.h<0.07&&count<5&&boilerWords(comp)===0)
      out.push({cat:"印章",rect:{page:pi,x:comp.x,y:comp.y,w:comp.w,h:comp.h}});
  }
  const darkClean=noLines(dark);
  for(const comp of mergeNear(components(dilate(darkClean),darkClean))){
    if(comp.w<0.032||comp.h<0.016||comp.w>0.45||comp.h>0.28||comp.orig<24)continue;
    if(comp.w*comp.h>0.055)continue; // 整段/整欄大小 = 誤遮，不是印章簽名
    if(comp.w>0.3&&comp.h<0.08)continue; // 整行文字寬度
    if(comp.density>0.82)continue; // 實心色塊/照片
    const {cov,count}=ocrCoverage(comp);
    if(count>=4)continue; // 蓋住多個印刷詞 = 文字區
    if(cov>0.3&&count>=2)continue; // 印刷段落（OCR 文字覆蓋高）
    if(boilerWords(comp)>0)continue; // 謄本注意事項/標示部等制式文字
    const aspect=comp.w/comp.h;
    let cat=null;
    const bottomCut=comp.y+comp.h>0.965&&comp.w>0.1&&comp.h>0.028&&comp.density>0.1;
    if(bottomCut)cat="印章";
    if(!cat&&aspect>1.8&&comp.density<0.35&&comp.h>=0.028)cat="簽名";
    if(!cat&&comp.h>0.032&&aspect>0.55&&aspect<1.9&&comp.density>0.09&&comp.density<0.75)cat="印章";
    if(!cat)for(const lb of labels){
      const lt=lb.text.replace(/\s+/g,"");
      const right=comp.x>=lb.x-0.03&&comp.x<lb.x+lb.w+0.48;
      const below=comp.y>=lb.y-0.02&&comp.y<lb.y+0.2;
      const sameBand=Math.abs((comp.y+comp.h/2)-(lb.y+lb.h/2))<0.09;
      if(right&&(below||sameBand)&&comp.h>=0.025){
        cat=/印章|印鑑|蓋章/.test(lt)?"印章":"簽名";break;
      }
    }
    if(!cat&&comp.y>0.5&&comp.h>0.024&&comp.h<0.16&&aspect>1.25&&comp.density>0.04&&comp.density<0.5&&cov<0.3)cat="簽名";
    if(!cat&&comp.w>0.055&&comp.h>0.035&&Math.abs(comp.w-comp.h)<0.06&&comp.density>0.2)cat="印章";
    if(cat)out.push({cat,rect:{page:pi,x:comp.x,y:comp.y,w:comp.w,h:comp.h}});
  }
  const kept=[];
  for(const o of out){
    const dup=kept.some(k=>{
      const ix=Math.max(0,Math.min(k.rect.x+k.rect.w,o.rect.x+o.rect.w)-Math.max(k.rect.x,o.rect.x));
      const iy=Math.max(0,Math.min(k.rect.y+k.rect.h,o.rect.y+o.rect.h)-Math.max(k.rect.y,o.rect.y));
      return ix*iy>0.45*Math.min(k.rect.w*k.rect.h,o.rect.w*o.rect.h);
    });
    if(!dup)kept.push(o);
    if(kept.length>=12)break;
  }
  return kept;
}

/* ---------- OCR / PDF 元件（完全離線：程式庫與語言資料都內嵌在本檔案） ---------- */
let tessWorkerPromise=null;let tessLogger=null;
function simdSupported(){
  try{return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]));}
  catch(e){return false;}
}
async function getTessWorker(){
  if(!tessWorkerPromise){
    tessWorkerPromise=(async()=>{
      const coreCode=await assetText(simdSupported()?"coreSimd":"corePlain");
      const workerCode=await assetText("tessWorker");
      const workerPath=URL.createObjectURL(new Blob([coreCode,"\n;\n",workerCode],{type:"application/javascript"}));
      const chiData=await assetBytes("chiTra",false);
      const engData=await assetBytes("eng",false);
      return Tesseract.createWorker(
        [{code:"chi_tra",data:chiData},{code:"eng",data:engData}],1,
        {workerPath,workerBlobURL:false,cacheMethod:"none",gzip:true,
         logger:m=>{if(tessLogger)tessLogger(m);}});
    })();
  }
  return tessWorkerPromise;
}
/* OCR 模式：平滑模式（快，約 300dpi 單次加強）／高解析度模式
   （約 400dpi、更強對比+銳化，慢一點、辨識更完整）。設定會記住。 */
const OCR_MODES={
  smooth:{label:"平滑模式",targetW:2400,maxScale:2,contrastLo:0.01,contrastHi:0.01,sharpen:0,
    pdfRenderW:1750,pdfMaxScale:2.2,imageCap:2400},
  hires:{label:"高解析模式",targetW:3300,maxScale:2.5,contrastLo:0.004,contrastHi:0.004,sharpen:0.65,
    pdfRenderW:3300,pdfMaxScale:400/72,imageCap:3300}
};
function ocrModeParams(mode){return OCR_MODES[mode||state.ocrMode]||OCR_MODES.smooth;}
function setOcrMode(mode,quiet){
  state.ocrMode=mode==="hires"?"hires":"smooth";
  try{localStorage.setItem("deidOcrMode",state.ocrMode);}catch(e){}
  const a=$("ocrModeSmooth"),b=$("ocrModeHires");
  if(a)a.classList.toggle("on",state.ocrMode==="smooth");
  if(b)b.classList.toggle("on",state.ocrMode==="hires");
  if(!quiet)toast(state.ocrMode==="hires"
    ?"OCR 已切換成高解析模式：辨識更完整，但會慢一點（下次選 PDF／圖片時生效）"
    :"OCR 已切換成平滑模式：速度較快（下次選 PDF／圖片時生效）",5000);
}
function preprocessForOcr(src,mode){
  const mp=ocrModeParams(mode);
  const targetW=mp.targetW;
  let scale=src.width<targetW?Math.min(mp.maxScale,targetW/src.width):1;
  // 超大圖先縮到安全範圍，避免記憶體爆掉
  const maxPixels=mode==="hires"||state.ocrMode==="hires"?30000000:20000000;
  if(src.width*scale*src.height*scale>maxPixels)
    scale=Math.sqrt(maxPixels/(src.width*src.height));
  const c=document.createElement("canvas");
  c.width=Math.round(src.width*scale);c.height=Math.round(src.height*scale);
  const ctx=c.getContext("2d");
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
  ctx.drawImage(src,0,0,c.width,c.height);
  try{
    const img=ctx.getImageData(0,0,c.width,c.height),d=img.data;
    const hist=new Uint32Array(256);
    for(let i=0;i<d.length;i+=4){
      const lum=(0.299*d[i]+0.587*d[i+1]+0.114*d[i+2])|0;
      d[i]=d[i+1]=d[i+2]=lum;hist[lum]++;
    }
    const total=c.width*c.height;
    let lo=0,hi=255,acc=0;
    for(let v=0;v<256;v++){acc+=hist[v];if(acc>total*mp.contrastLo){lo=v;break;}}
    acc=0;
    for(let v=255;v>=0;v--){acc+=hist[v];if(acc>total*mp.contrastHi){hi=v;break;}}
    if(hi-lo>40&&hi-lo<245){
      const f=255/(hi-lo);
      for(let i=0;i<d.length;i+=4){
        const v=Math.max(0,Math.min(255,(d[i]-lo)*f));
        d[i]=d[i+1]=d[i+2]=v;
      }
    }
    // 移除表格格線：長橫線/直線會讓 OCR 整欄丟掉（出生年次欄、戶名欄）。
    // 暗像素連續 run 超過頁寬 8%（橫）或頁高 5%（直）才漂白，
    // 一般字筆畫遠短於此，不受影響。
    {
      const W=c.width,H=c.height;
      const dark=(x,y)=>d[(y*W+x)*4]<160;
      const whiten=(x,y)=>{const i=(y*W+x)*4;d[i]=d[i+1]=d[i+2]=255;};
      const minH=Math.max(80,W*0.08),minV=Math.max(80,H*0.05);
      for(let y=0;y<H;y++){
        let run=0;
        for(let x=0;x<=W;x++){
          if(x<W&&dark(x,y))run++;
          else{if(run>=minH)for(let k=x-run;k<x;k++)whiten(k,y);run=0;}
        }
      }
      for(let x=0;x<W;x++){
        let run=0;
        for(let y=0;y<=H;y++){
          if(y<H&&dark(x,y))run++;
          else{if(run>=minV)for(let k=y-run;k<y;k++)whiten(x,k);run=0;}
        }
      }
    }
    if(mp.sharpen>0){
      // 高解析度模式：unsharp 銳化，讓模糊筆畫邊緣更清楚
      const srcD=new Uint8ClampedArray(d),W=c.width,H=c.height,k=mp.sharpen;
      for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
        const i=(y*W+x)*4;
        const blur=(srcD[i-4]+srcD[i+4]+srcD[i-W*4]+srcD[i+W*4])/4;
        const v=Math.max(0,Math.min(255,srcD[i]+k*(srcD[i]-blur)));
        d[i]=d[i+1]=d[i+2]=v;
      }
    }
    ctx.putImageData(img,0,0);
  }catch(e){/* 前處理失敗就用原圖辨識 */}
  return c;
}
async function ocrCanvas(canvas,label,opts){
  opts=opts||{};
  const base=opts.base!=null?opts.base:15,span=opts.span!=null?opts.span:70;
  if(!opts.quietStart)progress("準備文字辨識","正在啟動離線辨識（不需要網路）…",10);
  const worker=await getTessWorker();
  if(opts.cancelFlag&&opts.cancelFlag.canceled)throw new Error("__canceled__");
  const ocrImg=preprocessForOcr(canvas,opts.mode);
  tessLogger=m=>{if(m.status==="recognizing text")progress(opts.title||"辨識文字中",
    (typeof label==="function"?label(m.progress):label+" "+Math.round(m.progress*100)+"%"),
    base+m.progress*span);};
  try{
    // PSM 6（整頁均勻區塊）：預設自動分欄會把表格右欄（出生年次/戶名欄）
    // 整欄丟掉或讀亂；表格/表單文件用 6 較完整
    try{await worker.setParameters({preserve_interword_spaces:"1",
      tessedit_pageseg_mode:String(opts.psm||"6")});}catch(e){}
    let data;
    if(opts.cancelFlag){
      data=await Promise.race([worker.recognize(ocrImg).then(r=>r.data),
        new Promise((_res,rej)=>{opts.cancelFlag._reject=()=>rej(new Error("__canceled__"));})]);
    }else{
      data=(await worker.recognize(ocrImg)).data;
    }
    let rawWords=data.words||[];
    if(!rawWords.length&&data.blocks){
      for(const b of data.blocks)for(const p of (b.paragraphs||[]))
        for(const l of (p.lines||[]))rawWords.push(...(l.words||[]));
    }
    const words=rawWords.filter(w=>w.text&&w.bbox).map(w=>({text:w.text,
      x:w.bbox.x0/ocrImg.width,y:w.bbox.y0/ocrImg.height,
      w:(w.bbox.x1-w.bbox.x0)/ocrImg.width,h:(w.bbox.y1-w.bbox.y0)/ocrImg.height}));
    return {text:data.text||"",words};
  }finally{tessLogger=null;}
}
let pdfReady=null;
async function loadPdfJs(){
  if(pdfReady)return;
  progress("準備 PDF","正在啟動離線 PDF 程式（不需要網路）…",10);
  const workerCode=await assetText("pdfWorker");
  pdfjsLib.GlobalWorkerOptions.workerSrc=
    URL.createObjectURL(new Blob([workerCode],{type:"application/javascript"}));
  pdfReady=true;
}

/* ---------- 圖片解碼（含 TIFF：未壓縮/PackBits/LZW） ---------- */
async function decodeImageFile(file){
  const ext=(file.name.split(".").pop()||"").toLowerCase();
  if(ext==="tif"||ext==="tiff"){
    const buf=new Uint8Array(await file.arrayBuffer());
    return decodeTiff(buf);
  }
  return createImageBitmap(file);
}
function decodeTiff(buf){
  const dv=new DataView(buf.buffer,buf.byteOffset,buf.byteLength);
  const le=buf[0]===0x49&&buf[1]===0x49;
  if(!le&&!(buf[0]===0x4d&&buf[1]===0x4d))throw new Error("這不是正確的 TIFF 圖片");
  const u16=o=>dv.getUint16(o,le),u32=o=>dv.getUint32(o,le);
  if(u16(2)!==42)throw new Error("這不是正確的 TIFF 圖片");
  const ifd=u32(4),count=u16(ifd),tags={};
  const typeSize={1:1,2:1,3:2,4:4,5:8,6:1,7:1,8:2,9:4,10:8,11:4,12:8};
  for(let i=0;i<count;i++){
    const e=ifd+2+i*12,tag=u16(e),type=u16(e+2),n=u32(e+4);
    const size=(typeSize[type]||1)*n;
    const off=size<=4?e+8:u32(e+8);
    const vals=[];
    for(let j=0;j<n;j++){
      if(type===3)vals.push(u16(off+j*2));
      else if(type===4)vals.push(u32(off+j*4));
      else vals.push(buf[off+j]);
    }
    tags[tag]=vals;
  }
  const get=(t,d)=>tags[t]&&tags[t].length?tags[t][0]:d;
  const W=get(256,0),H=get(257,0);
  if(!W||!H)throw new Error("TIFF 圖片讀不到尺寸");
  const bits=tags[258]||[8];
  const compression=get(259,1);
  const photo=get(262,1);
  const spp=get(277,1);
  const rowsPerStrip=get(278,H);
  const predictor=get(317,1);
  const palette=tags[320]||null;
  let strips=tags[273]||[],stripBytes=tags[279]||[];
  let tileW=0,tileH=0;
  if(!strips.length&&tags[324]){ // tiled TIFF
    strips=tags[324];stripBytes=tags[325]||[];tileW=get(322,0);tileH=get(323,0);
  }
  if(!strips.length)throw new Error("TIFF 圖片讀不到影像資料");
  const unpackBits=(data)=>{
    const out=[];let i=0;
    while(i<data.length){
      const n=data[i]>127?data[i]-256:data[i];i++;
      if(n>=0){for(let j=0;j<=n&&i<data.length;j++)out.push(data[i++]);}
      else if(n>=-127){const v=data[i++];for(let j=0;j<1-n;j++)out.push(v);}
    }
    return new Uint8Array(out);
  };
  const unpackLzw=(data)=>{
    // TIFF LZW：MSB first，clear=256，EOI=257，early change
    let bitPos=0;
    const readCode=(width)=>{
      let code=0;
      for(let i=0;i<width;i++){
        const byte=data[bitPos>>3];
        if(byte===undefined)return -1;
        code=(code<<1)|((byte>>(7-(bitPos&7)))&1);bitPos++;
      }
      return code;
    };
    let table,width,next,prev;
    const reset=()=>{table=[];for(let i=0;i<256;i++)table.push([i]);
      table.push(null,null);width=9;next=258;prev=null;};
    reset();
    const out=[];
    for(;;){
      const code=readCode(width);
      if(code<0||code===257)break;
      if(code===256){reset();continue;}
      let entry;
      if(table[code])entry=table[code];
      else if(prev)entry=prev.concat(prev[0]);
      else break;
      for(const b of entry)out.push(b);
      if(prev){table[next++]=prev.concat(entry[0]);
        if(next+1>=(1<<width)&&width<12)width++;}
      prev=entry;
    }
    return new Uint8Array(out);
  };
  const decodeStrip=(data)=>{
    if(compression===1)return data;
    if(compression===32773)return unpackBits(data);
    if(compression===5)return unpackLzw(data);
    throw new Error("這種 TIFF 壓縮方式（代碼 "+compression+"）不支援，請先用其他程式轉成 PNG 或未壓縮 TIFF");
  };
  const canvas=document.createElement("canvas");canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext("2d");
  const img=ctx.createImageData(W,H),px=img.data;
  for(let i=3;i<px.length;i+=4)px[i]=255;
  const bitDepth=bits[0]||8;
  const putRow=(raw,rowY,x0,rowW)=>{
    // raw：一列的取樣資料（可能 1/8/16 bit）
    const samples=[];
    if(bitDepth===1){
      for(let i=0;i<rowW*spp;i++)samples.push((raw[i>>3]>>(7-(i&7)))&1);
    }else if(bitDepth===16){
      for(let i=0;i<rowW*spp;i++){
        const o=i*2;samples.push(le?raw[o+1]:raw[o]);
      }
    }else{
      for(let i=0;i<rowW*spp;i++)samples.push(raw[i]||0);
    }
    if(predictor===2&&bitDepth>=8){
      for(let i=spp;i<samples.length;i++)samples[i]=(samples[i]+samples[i-spp])&255;
    }
    for(let x=0;x<rowW;x++){
      const gx=x0+x;if(gx>=W||rowY>=H)continue;
      const o=(rowY*W+gx)*4,s=x*spp;
      if(photo===3&&palette){ // 調色盤
        const idx=samples[s]||0,n=palette.length/3;
        px[o]=(palette[idx]||0)>>8;px[o+1]=(palette[n+idx]||0)>>8;px[o+2]=(palette[2*n+idx]||0)>>8;
      }else if(spp>=3){
        px[o]=samples[s];px[o+1]=samples[s+1];px[o+2]=samples[s+2];
        if(spp>=4)px[o+3]=samples[s+3];
      }else{
        let v=samples[s]||0;
        if(bitDepth===1)v=v?255:0;
        if(photo===0)v=255-v; // WhiteIsZero
        px[o]=px[o+1]=px[o+2]=v;
      }
    }
  };
  const rowBytes=(rowW)=>Math.ceil(rowW*spp*bitDepth/8);
  if(tileW&&tileH){
    const across=Math.ceil(W/tileW);
    strips.forEach((off,ti)=>{
      const raw=decodeStrip(buf.subarray(off,off+(stripBytes[ti]||buf.length-off)));
      const tx=(ti%across)*tileW,ty=Math.floor(ti/across)*tileH,rb=rowBytes(tileW);
      for(let r=0;r<tileH;r++)putRow(raw.subarray(r*rb,(r+1)*rb),ty+r,tx,tileW);
    });
  }else{
    let y=0;
    strips.forEach((off,si)=>{
      const raw=decodeStrip(buf.subarray(off,off+(stripBytes[si]||buf.length-off)));
      const rows=Math.min(rowsPerStrip,H-y),rb=rowBytes(W);
      for(let r=0;r<rows;r++)putRow(raw.subarray(r*rb,(r+1)*rb),y+r,0,W);
      y+=rows;
    });
  }
  ctx.putImageData(img,0,0);
  return canvas;
}

/* ---------- OCR 轉可選取文字 PDF（高解析度） ---------- */
async function ocrToPdfFile(file,cancelFlag){
  const t0=performance.now();
  const ext=(file.name.split(".").pop()||"").toLowerCase();
  const pages=[];let wordCount=0;
  const toJpeg=async(canvas)=>{
    const blob=await new Promise(r=>canvas.toBlob(r,"image/jpeg",0.92));
    if(!blob)throw new Error("頁面圖片產生失敗");
    return new Uint8Array(await blob.arrayBuffer());
  };
  if(ext==="pdf"){
    await loadPdfJs();
    const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;
    const eta=makeEta(pdf.numPages);
    for(let p=1;p<=pdf.numPages;p++){
      eta.beginPage();
      if(cancelFlag&&cancelFlag.canceled)throw new Error("__canceled__");
      const page=await pdf.getPage(p);
      const vp1=page.getViewport({scale:1});
      // 高解析度：約 400dpi 渲染（寬度上限 3300px）
      const scale=Math.min(400/72,3300/vp1.width);
      const vp=page.getViewport({scale});
      const canvas=document.createElement("canvas");
      canvas.width=Math.round(vp.width);canvas.height=Math.round(vp.height);
      await page.render({canvasContext:canvas.getContext("2d"),viewport:vp}).promise;
      progress("OCR識別文字","第 "+p+" 頁／共 "+pdf.numPages+" 頁：高解析度辨識文字中…（"+eta.text(p-1,0)+"）",
        5+90*(p-1)/pdf.numPages);
      const ocr=await ocrCanvas(canvas,frac=>"第 "+p+" 頁／共 "+pdf.numPages+" 頁：辨識文字中 "+
        Math.round(frac*100)+"%（"+eta.text(p-1,frac)+"）",
        {mode:"hires",title:"OCR識別文字",quietStart:true,
         base:5+90*(p-1)/pdf.numPages,span:90/pdf.numPages,cancelFlag});
      wordCount+=ocr.words.length;
      eta.endPage();
      pages.push({jpeg:await toJpeg(canvas),width:canvas.width,height:canvas.height,
        pageW:vp1.width,pageH:vp1.height,words:ocr.words});
    }
  }else if(["png","jpg","jpeg","webp","bmp","gif","tif","tiff"].includes(ext)){
    progress("OCR識別文字","正在打開圖片…",8);
    const bmp=await decodeImageFile(file);
    const cap=3300;
    const scale=Math.min(1,cap/Math.max(bmp.width,bmp.height));
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(bmp.width*scale));
    canvas.height=Math.max(1,Math.round(bmp.height*scale));
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.drawImage(bmp,0,0,canvas.width,canvas.height);
    progress("OCR識別文字","第 1 頁／共 1 頁：高解析度辨識文字中…（尚需時間估計中…）",15);
    const ocr=await ocrCanvas(canvas,frac=>"第 1 頁／共 1 頁：辨識文字中 "+
      Math.round(frac*100)+"%（尚需時間估計中…）",
      {mode:"hires",title:"OCR識別文字",quietStart:true,base:15,span:75,cancelFlag});
    wordCount+=ocr.words.length;
    // 頁面大小：以 300dpi 換算，太小就放大到至少 A5 寬
    let pageW=canvas.width*72/300,pageH=canvas.height*72/300;
    if(pageW<420){const f=420/pageW;pageW*=f;pageH*=f;}
    if(pageW>1190){const f=1190/pageW;pageW*=f;pageH*=f;}
    pages.push({jpeg:await toJpeg(canvas),width:canvas.width,height:canvas.height,
      pageW,pageH,words:ocr.words});
  }else{
    throw new Error("這個功能只支援 PDF 和圖片（PNG/JPG/WebP/BMP/GIF/TIFF）");
  }
  if(cancelFlag&&cancelFlag.canceled)throw new Error("__canceled__");
  progress("OCR識別文字","正在產生可以選取文字的 PDF…",97);
  const bytes=buildOcrPdf(pages);
  const base=file.name.replace(/\.[^.]+$/,"");
  return {bytes,filename:base+"_OCR可選取文字.pdf",pages:pages.length,
    words:wordCount,ms:Math.round(performance.now()-t0)};
}
async function chooseOcrFile(){
  let file=null;
  if(window.desktopAPI&&window.desktopAPI.openOcrFile){
    try{
      const res=await window.desktopAPI.openOcrFile();
      if(!res||res.canceled)return;
      file=new File([res.data],res.name);
    }catch(err){toast("選檔案失敗："+(err.message||err),6000);return;}
  }else{
    file=await new Promise(resolve=>{
      const inp=$("ocrFileInput");
      inp.onchange=()=>{resolve(inp.files[0]||null);inp.value="";};
      inp.click();
    });
    if(!file)return;
  }
  const cancelFlag={canceled:false,_reject:null};
  state._progressCancelable=true;
  state._ocrCancelFlag=cancelFlag;
  try{
    progress("OCR識別文字","準備中…",5);
    const out=await ocrToPdfFile(file,cancelFlag);
    state._progressCancelable=false;
    hideProgress();
    const result=await saveBytes(out.bytes,out.filename,MIME.pdf);
    if(result==="canceled")toast("已取消存檔，沒有產生檔案");
    else toast("完成！已存成「"+out.filename+"」（"+out.pages+" 頁、辨識到 "+out.words+
      " 個詞，文字可以選取複製）",6500);
  }catch(err){
    state._progressCancelable=false;
    hideProgress();
    if(err&&err.message==="__canceled__")toast("已取消 OCR，沒有產生檔案");
    else{console.error(err);toast("OCR 轉 PDF 失敗："+(err.message||err),6500);}
  }finally{
    state._ocrCancelFlag=null;
  }
}

/* ---------- 讀檔 ---------- */
function resetState(){
  Object.assign(state,{kind:null,name:"",ext:"",items:[],candidates:[],geoCandidates:[],selectedMask:null,corpus:"",files:null,order:null,
    paras:[],sheets:[],pages:[],colorIdx:0,idIdx:0,pendingRect:null,origBytes:null,docxPageCount:0});
}
async function finishLoad(){
  // 同名傳播＋OCR 形近字變體：已偵測人名在全文件每一處（含形近誤讀）都遮
  for(const it of state.items){
    if(it.kind!=="text"||it.cat!=="人名")continue;
    it.aliases=fuzzyNameVariants(state.corpus,it.original)
      .filter(v=>!state.items.some(i=>i!==it&&i.original===v));
    if((state.kind==="pdf"||state.kind==="image")&&it.aliases.length)it.rects=locateAll(it);
  }
  // 疑似人名候選（未勾不遮）
  const exclude=[];
  for(const it of state.items){exclude.push(it.original,...(it.aliases||[]));}
  // 幾何配對的值位候選排前面（整欄/整列人名不可無聲消失）
  const geoC=(state.geoCandidates||[]).filter(c=>!exclude.includes(c.value));
  const geoVals=new Set(geoC.map(c=>c.value));
  state.candidates=[...geoC,
    ...nameCandidates(state.corpus,exclude).filter(c=>!geoVals.has(c.value))]
    .map(c=>({...c,checked:false,itemId:null}));
  autoSort();renderList();await renderPreview(false);
  if(state.candidates.length)setTimeout(()=>toast("另外有 "+state.candidates.length+
    " 個疑似人名在清單最下面，不確定要不要遮，請勾選要遮的",6500),400);
  $("fileName").textContent=state.name;$("fileName").title=state.name;
  hideProgress();
}
async function handleFile(file){
  const ext=(file.name.split(".").pop()||"").toLowerCase();
  resetState();state.name=file.name;state.ext=ext;
  try{
    if(ext==="docx")await loadDocx(file);
    else if(ext==="xlsx")await loadXlsx(file);
    else if(ext==="pdf")await loadPdf(file);
    else if(["png","jpg","jpeg","webp","bmp","gif","tif","tiff"].includes(ext))await loadImage(file);
    else{hideProgress();toast("這個檔案格式不支援，請選 Word、Excel、PDF 或圖片");return;}
    await finishLoad();
  }catch(err){
    hideProgress();console.error(err);
    toast("讀取失敗："+(err.message||err)+"（請確認檔案沒有損壞）",6000);
    resetState();renderList();renderPreview(false);
  }
}
async function loadDocx(file){
  progress("讀取 Word","正在打開文件…",30);
  const buf=await file.arrayBuffer();
  state.origBytes=new Uint8Array(buf);
  const {files,order}=await unzip(buf);
  if(!files.has("word/document.xml"))throw new Error("這不是正確的 Word 檔案");
  state.kind="docx";state.files=files;state.order=order;
  const dec=new TextDecoder("utf-8");
  state.paras=docxParagraphs(dec.decode(files.get("word/document.xml")));
  state.corpus=docxAllText(files);
  for(const d of detect(state.corpus))addItem(d.cat,d.value);
  for(const d of detectTablesDocx(files))addItem(d.cat,d.value);
}
async function loadXlsx(file){
  progress("讀取 Excel","正在打開試算表…",30);
  const {files,order}=await unzip(await file.arrayBuffer());
  if(!files.has("xl/workbook.xml"))throw new Error("這不是正確的 Excel 檔案");
  state.kind="xlsx";state.files=files;state.order=order;
  const dec=new TextDecoder("utf-8");
  const shared=files.has("xl/sharedStrings.xml")?xlsxSharedStrings(dec.decode(files.get("xl/sharedStrings.xml"))):[];
  const styles=xlsxStyles(files);
  state.sheets=xlsxSheets(files).map(sh=>({name:sh.name,path:sh.path,
    rows:files.has(sh.path)?xlsxSheetRows(dec.decode(files.get(sh.path)),shared):[],
    grid:xlsxSheetGrid(files,sh.path,shared,styles)}));
  state.corpus=xlsxAllText(files);
  for(const d of detect(state.corpus))addItem(d.cat,d.value);
  for(const d of detectTablesXlsx(files))addItem(d.cat,d.value);
}
async function loadPdf(file){
  await loadPdfJs();
  progress("讀取 PDF","正在打開文件…",20);
  const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;
  state.kind="pdf";state.pages=[];
  let corpusParts=[];
  const eta=makeEta(pdf.numPages);
  for(let p=1;p<=pdf.numPages;p++){
    eta.beginPage();
    progress("讀取 PDF","第 "+p+" 頁／共 "+pdf.numPages+" 頁（"+eta.text(p-1,0)+"）",
      20+60*(p-1)/pdf.numPages);
    const page=await pdf.getPage(p);
    const vp1=page.getViewport({scale:1});
    const mp=ocrModeParams();
    const scale=Math.min(mp.pdfMaxScale,mp.pdfRenderW/vp1.width);
    const vp=page.getViewport({scale});
    const canvas=document.createElement("canvas");canvas.width=vp.width;canvas.height=vp.height;
    await page.render({canvasContext:canvas.getContext("2d"),viewport:vp}).promise;
    const tc=await page.getTextContent();
    const words=tc.items.filter(it=>it.str&&it.str.trim()).map(it=>{
      const tx=it.transform[4],ty=it.transform[5];
      const fh=Math.hypot(it.transform[2],it.transform[3])||it.height||10;
      return {text:it.str,x:tx/vp1.width,y:(vp1.height-ty-fh)/vp1.height,
        w:(it.width||0)/vp1.width,h:fh*1.25/vp1.height};
    });
    let text=words.map(w=>w.text).join("\n");
    let pageWords=words;
    if(text.replace(/\s/g,"").length<20){
      const ocr=await ocrCanvas(canvas,frac=>"第 "+p+" 頁／共 "+pdf.numPages+
        " 頁：辨識文字中 "+Math.round(frac*100)+"%（"+eta.text(p-1,frac)+"）",
        {quietStart:true,base:20+60*(p-1)/pdf.numPages,span:60/pdf.numPages});
      text=ocr.text;pageWords=ocr.words;
    }
    eta.endPage();
    corpusParts.push(text);
    state.pages.push({canvas,words:pageWords,pageW:vp1.width,pageH:vp1.height});
  }
  state.corpus=corpusParts.join("\n");
  addDetectedWithRects();
}
async function loadImage(file){
  progress("讀取圖片","正在打開圖片…",20);
  const bmp=await decodeImageFile(file);
  const cap=ocrModeParams().imageCap;
  const scale=Math.min(1,cap/Math.max(bmp.width,bmp.height));
  const canvas=document.createElement("canvas");
  canvas.width=Math.round(bmp.width*scale);canvas.height=Math.round(bmp.height*scale);
  canvas.getContext("2d").drawImage(bmp,0,0,canvas.width,canvas.height);
  state.kind="image";
  const ocr=await ocrCanvas(canvas,frac=>"第 1 頁／共 1 頁：辨識文字中 "+
    Math.round(frac*100)+"%（尚需時間估計中…）",{quietStart:true});
  state.pages=[{canvas,words:ocr.words,pageW:canvas.width,pageH:canvas.height}];
  state.corpus=ocr.text;
  addDetectedWithRects();
}
function addDetectedWithRects(){
  for(const d of detect(state.corpus)){
    const it=addItem(d.cat,d.value);
    it.rects=locateRects(d.value);
  }
  // 幾何配對：掃描表格標籤/值被 OCR 拆到不同區塊時，靠座標配對
  const geo=detectGeometry(state.pages);
  for(const d of geo.items){
    if(state.items.some(i=>i.kind==="text"&&i.cat===d.cat&&i.original===d.value))continue;
    const it=addItem(d.cat,d.value);
    it.rects=locateRects(d.value);
  }
  state.geoCandidates=geo.candidates;
  let stampCount=0;
  state.pages.forEach((page,pi)=>{
    for(const cand of detectStamps(page,pi)){
      addItem(cand.cat,cand.cat==="印章"?"印章（自動找到）":"簽名（自動找到）","rect",[cand.rect]);
      stampCount++;
    }
  });
  if(stampCount)setTimeout(()=>toast("自動找到 "+stampCount+" 個印章／簽名候選，請檢查預覽，不對的請取消勾選",6000),300);
}

/* ---------- 產生檔案 ---------- */
function download(bytesOrBlob,filename,mime){
  const blob=bytesOrBlob instanceof Blob?bytesOrBlob:new Blob([bytesOrBlob],{type:mime});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=filename;
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),4000);
}
function outName(ext){
  const base=state.name.replace(/\.[^.]+$/,"").replace(/_去識別化$/,"");
  return base+"_去識別化."+ext;
}
async function saveBytes(bytes,filename,mime){
  const data=bytes instanceof Uint8Array?bytes:new Uint8Array(await bytes.arrayBuffer());
  if(window.desktopAPI&&window.desktopAPI.saveFile){
    const res=await window.desktopAPI.saveFile(filename,data);
    if(res&&res.canceled)return "canceled";
    return "saved";
  }
  download(new Blob([data],{type:mime}),filename,mime);
  return "saved";
}
async function complete(){
  if(!state.kind)return;
  const problem=codeProblem();
  if(problem){toast(problem,6000);renderList();return;}
  try{
    progress("產生檔案","正在產生去識別化檔案…",40);
    let result="saved";
    if(state.kind==="docx"){
      result=await saveBytes(buildDocxBytes(),outName("docx"),MIME.docx);
    }else if(state.kind==="xlsx"){
      result=await saveBytes(buildXlsxBytes(),outName("xlsx"),MIME.xlsx);
    }else if(state.kind==="pdf"){
      const pages=[];
      for(let pi=0;pi<state.pages.length;pi++){
        progress("產生檔案","處理第 "+(pi+1)+" 頁／共 "+state.pages.length+" 頁",40+50*(pi+1)/state.pages.length);
        const page=state.pages[pi];
        const masked=maskedCanvas(page,pi,false);
        const blob=await new Promise(r=>masked.toBlob(r,"image/jpeg",0.92));
        pages.push({jpeg:new Uint8Array(await blob.arrayBuffer()),
          width:masked.width,height:masked.height,pageW:page.pageW,pageH:page.pageH});
      }
      result=await saveBytes(buildPdf(pages),outName("pdf"),MIME.pdf);
    }else if(state.kind==="image"){
      const masked=maskedCanvas(state.pages[0],0,false);
      let ext=state.ext,type=MIME[ext]||"image/png";
      if(ext==="bmp"||ext==="gif"||ext==="tif"||ext==="tiff"){ext="png";type="image/png";toast("這種圖片格式會改存成 PNG 圖片");}
      const blob=await new Promise(r=>masked.toBlob(r,type,0.95));
      if(!blob)throw new Error("圖片產生失敗");
      result=await saveBytes(blob,outName(ext),type);
    }
    hideProgress();
    if(result==="canceled")toast("已取消存檔，沒有產生檔案");
    else toast("完成！檔案已存好，原始檔案沒有被覆蓋");
  }catch(err){
    hideProgress();console.error(err);
    toast("產生失敗："+(err.message||err),6000);
  }
}

/* ---------- 事件 ---------- */
async function chooseFile(){
  if(window.desktopAPI&&window.desktopAPI.openFile){
    try{
      const res=await window.desktopAPI.openFile();
      if(!res||res.canceled)return;
      handleFile(new File([res.data],res.name));
    }catch(err){toast("選檔案失敗："+(err.message||err),6000);}
    return;
  }
  $("fileInput").click();
}
$("chooseBtn").onclick=chooseFile;
$("ocrPdfBtn").onclick=chooseOcrFile;
$("ocrModeSmooth").onclick=()=>setOcrMode("smooth");
$("ocrModeHires").onclick=()=>setOcrMode("hires");
setOcrMode(state.ocrMode,true);
$("progressCancel").onclick=()=>{
  const f=state._ocrCancelFlag;
  if(f){f.canceled=true;if(f._reject)f._reject();
    // 中斷正在辨識的 worker，下次用時重新啟動
    if(tessWorkerPromise){const p=tessWorkerPromise;tessWorkerPromise=null;
      p.then(w=>w.terminate()).catch(()=>{});}
    progress("OCR識別文字","正在取消…",0);}
};
$("fileInput").addEventListener("change",e=>{if(e.target.files[0])handleFile(e.target.files[0]);e.target.value="";});
$("completeBtn").onclick=complete;
$("autoSortBtn").onclick=()=>{autoSort();renderList();toast("已依類別排好");};
$("dragModeBtn").onclick=()=>toast("按住每列左邊的 ≡ 上下拖曳換順序；▲▼ 是跳到上一個／下一個出現的地方");
function setView(v){
  state.view=v;
  $("origBtn").classList.toggle("on",v==="orig");
  $("doneBtn").classList.toggle("on",v==="done");
  renderPreview(true);
}
$("origBtn").onclick=()=>setView("orig");
$("doneBtn").onclick=()=>setView("done");
$("maskBtn").onclick=()=>{
  if(state.kind!=="pdf"&&state.kind!=="image"){
    toast(state.kind?"Word／Excel 請用「有漏掉的？加入」輸入文字":"先選 PDF 或圖片，才能框選遮蔽");
    return;
  }
  state.maskMode=!state.maskMode;
  $("maskBtn").classList.toggle("on",state.maskMode);
  $("maskBtn").textContent=state.maskMode?"框選中…按此結束":"手動框選遮蔽";
  renderPreview(true);
  if(state.maskMode)toast("在右邊預覽上，按住滑鼠拖出一個框");
};
const catOptions=CATEGORIES.map(c=>'<option value="'+c+'">'+c+"</option>").join("");
$("addCat").innerHTML=catOptions;$("rectCat").innerHTML=catOptions;
$("addBtn").onclick=()=>{
  if(!state.kind){toast("請先選檔案，再加入資料");return;}
  $("addText").value="";$("addModal").classList.add("show");$("addText").focus();
};
$("addCancel").onclick=()=>$("addModal").classList.remove("show");
$("addOk").onclick=()=>{
  const text=$("addText").value.trim(),cat=$("addCat").value;
  if(!text){toast("請輸入要遮起來的文字");return;}
  const it=addItem(cat,text);
  if(state.kind==="pdf"||state.kind==="image"){
    it.rects=locateRects(text);
    if(!it.rects.length)toast("清單已加入，但預覽上找不到這段文字的位置；如果是印章或簽名，請用手動框選",6500);
  }
  $("addModal").classList.remove("show");
  autoSort();renderList();renderPreview(true);
};
$("rectCancel").onclick=()=>{$("rectModal").classList.remove("show");state.pendingRect=null;};
$("rectOk").onclick=()=>{
  const cat=$("rectCat").value;
  if(state.pendingRect)addItem(cat,cat+"（手動框選）","rect",[state.pendingRect]);
  state.pendingRect=null;$("rectModal").classList.remove("show");
  autoSort();renderList();renderPreview(true);
};
window.addEventListener("dragover",e=>e.preventDefault());
window.addEventListener("drop",e=>{e.preventDefault();const f=e.dataTransfer.files&&e.dataTransfer.files[0];if(f)handleFile(f);});


/* ---------- 可拖曳小視窗（加入漏掉的資料／框選類別／進度） ---------- */
function makeModalsDraggable(){
  document.querySelectorAll(".modal-bg").forEach(bg=>{
    const modal=bg.querySelector(".modal");if(!modal)return;
    const head=modal.querySelector("h2");if(!head)return;
    head.classList.add("modal-drag");
    head.title="按住標題拖曳移動視窗";
    const hint=document.createElement("span");
    hint.className="drag-hint";hint.textContent="⠿ 可拖曳移動";
    head.appendChild(hint);
    let dx=0,dy=0; // remembered for the session via transform
    head.addEventListener("pointerdown",e=>{
      if(e.button!==0&&e.pointerType==="mouse")return;
      e.preventDefault();
      const startX=e.clientX,startY=e.clientY,baseX=dx,baseY=dy;
      head.setPointerCapture(e.pointerId);
      const move=ev=>{
        // clamp so the whole window stays inside the app window
        const r=modal.getBoundingClientRect();
        const curX=baseX+(ev.clientX-startX),curY=baseY+(ev.clientY-startY);
        const shiftX=curX-dx,shiftY=curY-dy;
        let nx=curX,ny=curY;
        if(r.left+shiftX<4)nx=dx+(4-r.left);
        if(r.right+shiftX>innerWidth-4)nx=dx+(innerWidth-4-r.right);
        if(r.top+shiftY<4)ny=dy+(4-r.top);
        if(r.bottom+shiftY>innerHeight-4)ny=dy+(innerHeight-4-r.bottom);
        dx=nx;dy=ny;
        modal.style.transform="translate("+dx+"px,"+dy+"px)";
      };
      const up=()=>{
        head.removeEventListener("pointermove",move);
        head.removeEventListener("pointerup",up);
        head.removeEventListener("pointercancel",up);
      };
      head.addEventListener("pointermove",move);
      head.addEventListener("pointerup",up);
      head.addEventListener("pointercancel",up);
    });
  });
}
makeModalsDraggable();
/* ---------- 點選遮罩 + Delete：只刪除這個地方 / 刪除整個遮罩 ---------- */
function clearMaskSelection(){
  state.selectedMask=null;
  document.querySelectorAll("#preview .sel").forEach(el=>el.classList.remove("sel"));
  document.querySelectorAll("#list .row.row-selected").forEach(el=>el.classList.remove("row-selected"));
  const b=$("maskDelBtn");if(b)b.style.display="none";
}
function selectMask(el){
  clearMaskSelection();
  const itemId=+el.dataset.item,occ=+el.dataset.occ||0;
  const it=state.items.find(i=>i.id===itemId);
  if(!it)return;
  state.selectedMask={itemId,occ};
  document.querySelectorAll('#preview [data-item="'+itemId+'"][data-occ="'+occ+'"]')
    .forEach(x=>x.classList.add("sel"));
  // 左邊清單捲到對應那一列並標示
  const row=document.querySelector('#list .row[data-id="'+itemId+'"]');
  if(row){
    row.classList.add("row-selected");
    const list=$("list"),lr=list.getBoundingClientRect(),rr=row.getBoundingClientRect();
    list.scrollTop=Math.max(0,list.scrollTop+(rr.top-lr.top)-list.clientHeight/2+rr.height/2);
  }
  const r=el.getBoundingClientRect(),b=$("maskDelBtn");
  b.style.display="block";
  b.style.left=Math.min(innerWidth-36,r.right-8)+"px";
  b.style.top=Math.max(4,r.top-14)+"px";
  toast("已選取「"+it.original+"」的遮罩，按 Delete 或右上角 × 可刪除",3500);
}
function openDelDialog(){
  const sel=state.selectedMask;if(!sel)return;
  const it=state.items.find(i=>i.id===sel.itemId);if(!it)return;
  $("delText").innerHTML="「"+escHtml(it.original)+"」→ "+escHtml(it.code)+
    "<br>只刪除這個地方：只有這一處不遮，其他地方照常遮，左邊這一列保留。"+
    "<br>刪除整個遮罩：全部都不遮，左邊這一列也一起刪除。";
  $("delModal").classList.add("show");
}
$("maskDelBtn").onclick=()=>openDelDialog();
$("delCancel").onclick=()=>$("delModal").classList.remove("show");
$("delOne").onclick=()=>{
  const sel=state.selectedMask;$("delModal").classList.remove("show");
  if(!sel)return;
  const it=state.items.find(i=>i.id===sel.itemId);if(!it)return;
  it.except=it.except||[];
  if(!it.except.includes(sel.occ))it.except.push(sel.occ);
  clearMaskSelection();renderList();renderPreview(true);
  toast("已刪除這一處的遮罩：「"+it.original+"」其他地方照常遮，左邊次數已更新",5000);
};
$("delAll").onclick=()=>{
  const sel=state.selectedMask;$("delModal").classList.remove("show");
  if(!sel)return;
  const it=state.items.find(i=>i.id===sel.itemId);if(!it)return;
  state.items=state.items.filter(i=>i!==it);
  clearMaskSelection();renderList();renderPreview(true);
  toast("已刪除整個遮罩：「"+it.original+"」全部不遮，左邊這一列也刪除了",5000);
};
(function(){
  const pv=$("preview");
  pv.addEventListener("click",e=>{
    if(state.maskMode)return;
    if(state._panMoved>6){state._panMoved=0;return;}
    const el=e.target.closest("mark.hl,.mask-box");
    if(el)selectMask(el);else clearMaskSelection();
  });
  pv.addEventListener("contextmenu",e=>{
    const el=e.target.closest("mark.hl,.mask-box");
    if(!el||state.maskMode)return;
    e.preventDefault();selectMask(el);openDelDialog();
  });
  pv.addEventListener("scroll",()=>{const b=$("maskDelBtn");if(b)b.style.display="none";});
  document.addEventListener("keydown",e=>{
    if(e.key!=="Delete"&&e.key!=="Backspace")return;
    if(!state.selectedMask)return;
    const t=e.target;
    if(t&&(t.tagName==="INPUT"||t.tagName==="TEXTAREA"||t.tagName==="SELECT"||t.isContentEditable))return;
    e.preventDefault();openDelDialog();
  });
})();



/* ---------- 縮放：右邊預覽 / 左邊欄位 / 整體程式 ---------- */
function showZoomHud(text){
  const hud=$("zoomHud");if(!hud)return;
  hud.textContent=text;hud.classList.add("show");
  clearTimeout(hud._h);hud._h=setTimeout(()=>hud.classList.remove("show"),1100);
}
function updatePvZoomLabel(){
  const el=$("pvZoomPct");if(el)el.textContent=Math.round(state.pvZoom*100)+"%";
}
function applyPvZoom(z,anchorX,anchorY,quiet){
  const pv=$("preview"),inner=$("pvInner");
  z=Math.max(0.3,Math.min(4,z));
  const rect=pv.getBoundingClientRect();
  const ox=anchorX!=null?anchorX-rect.left:pv.clientWidth/2;
  const oy=anchorY!=null?anchorY-rect.top:pv.clientHeight/2;
  const ratioX=pv.scrollWidth?(pv.scrollLeft+ox)/pv.scrollWidth:0;
  const ratioY=pv.scrollHeight?(pv.scrollTop+oy)/pv.scrollHeight:0;
  state.pvZoom=z;
  if(inner){
    inner.style.setProperty("--pvz",String(z));
    const host=inner.querySelector(".docx-host");
    if(host)host.style.zoom=String((parseFloat(host.dataset.fitZoom)||1)*z);
  }
  pv.scrollLeft=ratioX*pv.scrollWidth-ox;
  pv.scrollTop=ratioY*pv.scrollHeight-oy;
  pv.classList.toggle("can-pan",state.pvZoom>1.02&&!state.maskMode);
  updatePvZoomLabel();
  if(!quiet)showZoomHud("預覽 "+Math.round(z*100)+"%");
}
function pvFit(mode){
  const pv=$("preview");
  const base=state.kind==="docx"?(state.docxNatW||794)
    :state.kind==="xlsx"?900:920;
  const fitW=(pv.clientWidth-28)/base;
  const z=mode==="page"&&state.kind!=="xlsx"
    ?Math.min(fitW,(pv.clientHeight-28)/(base*1.414)):fitW;
  applyPvZoom(z);
  const el=unitEls()[Math.max(0,state.currentPage-1)];
  if(el)pv.scrollTop=Math.max(0,el.offsetTop-12);
}
$("pvZoomIn").onclick=()=>applyPvZoom(state.pvZoom*1.2);
$("pvZoomOut").onclick=()=>applyPvZoom(state.pvZoom/1.2);
$("pvFitPage").onclick=()=>pvFit("page");
$("pvFitWidth").onclick=()=>pvFit("width");
/* 放大後拖曳平移（框選模式時不啟動，避免衝突） */
(function(){
  const pv=$("preview");let pan=null;
  pv.addEventListener("pointerdown",e=>{
    if(state.maskMode||state.pvZoom<=1.02||e.button!==0)return;
    if(e.target.closest("button,input,select,a"))return;
    pan={x:e.clientX,y:e.clientY,sl:pv.scrollLeft,st:pv.scrollTop};state._panMoved=0;
    pv.classList.add("panning");
    try{pv.setPointerCapture(e.pointerId);}catch(err){}
    e.preventDefault();
  });
  pv.addEventListener("pointermove",e=>{
    if(!pan)return;
    state._panMoved=Math.max(state._panMoved||0,Math.abs(e.clientX-pan.x)+Math.abs(e.clientY-pan.y));
    pv.scrollLeft=pan.sl-(e.clientX-pan.x);
    pv.scrollTop=pan.st-(e.clientY-pan.y);
  });
  const end=()=>{pan=null;pv.classList.remove("panning");};
  pv.addEventListener("pointerup",end);
  pv.addEventListener("pointercancel",end);
})();
/* 左邊欄位獨立縮放（記住設定） */
function applyLeftZoom(z,quiet){
  state.leftZoom=Math.max(0.7,Math.min(1.6,z));
  document.documentElement.style.setProperty("--lz",String(state.leftZoom));
  const el=$("leftZoomPct");if(el)el.textContent=Math.round(state.leftZoom*100)+"%";
  try{localStorage.setItem("deidLeftZoom",String(state.leftZoom));}catch(e){}
  if(!quiet)showZoomHud("左邊欄位 "+Math.round(state.leftZoom*100)+"%");
}
$("leftZoomIn").onclick=()=>applyLeftZoom(state.leftZoom*1.1);
$("leftZoomOut").onclick=()=>applyLeftZoom(state.leftZoom/1.1);
try{
  const saved=parseFloat(localStorage.getItem("deidLeftZoom"));
  applyLeftZoom(Number.isFinite(saved)?saved:1,true);
}catch(e){applyLeftZoom(1,true);}
/* 整體程式縮放（桌面版由主程式 setZoomFactor，含視窗大小等比例縮放） */
async function applyUiZoom(manual,quiet){
  state.uiManual=Math.max(0.5,Math.min(2,manual));
  if(window.desktopAPI&&window.desktopAPI.setManualZoom){
    try{
      const r=await window.desktopAPI.setManualZoom(state.uiManual);
      if(r&&r.factor)state.uiFactor=r.factor;
    }catch(e){}
  }else{
    document.body.style.zoom=String(state.uiManual);
    state.uiFactor=state.uiManual;
  }
  if(!quiet)showZoomHud("整體 "+Math.round(state.uiFactor*100)+"%");
}
if(window.desktopAPI&&window.desktopAPI.getSettings){
  window.desktopAPI.getSettings().then(r=>{
    if(r){state.uiManual=r.manualZoom||1;state.uiFactor=r.factor||1;}
  }).catch(()=>{});
  if(window.desktopAPI.onZoom)window.desktopAPI.onZoom(r=>{
    if(r){state.uiManual=r.manualZoom||state.uiManual;state.uiFactor=r.factor||state.uiFactor;}
  });
}
/* Ctrl+滾輪三區：預覽=預覽縮放、左邊=左欄縮放、其他=整體縮放 */
document.addEventListener("wheel",e=>{
  if(!e.ctrlKey)return;
  e.preventDefault();
  const f=Math.exp(-e.deltaY*0.0012);
  if(e.target.closest("#preview"))applyPvZoom(state.pvZoom*f,e.clientX,e.clientY);
  else if(e.target.closest('section[aria-label="資料清單"]'))applyLeftZoom(state.leftZoom*f);
  else applyUiZoom(state.uiManual*f);
},{passive:false,capture:true});
document.addEventListener("keydown",e=>{
  if(!e.ctrlKey&&!e.metaKey)return;
  if(e.key==="+"||e.key==="="){e.preventDefault();applyUiZoom(state.uiManual*1.1);}
  else if(e.key==="-"||e.key==="_"){e.preventDefault();applyUiZoom(state.uiManual/1.1);}
  else if(e.key==="0"){e.preventDefault();applyUiZoom(1);}
});

/* ---------- 可拖曳分隔線（預設等寬、不記憶） ----------
   左右欄與資料/代號欄寬都不存設定：每次開啟回復等寬，使用者當次自行調整。
   （視窗大小/縮放/OCR 模式等其他設定照舊記住。） */
function makeSplitter(el,onDrag,onReset){
  if(!el)return;
  el.addEventListener("pointerdown",e=>{
    if(e.button!==0&&e.pointerType==="mouse")return;
    e.preventDefault();
    const startX=e.clientX;
    el.classList.add("dragging");document.body.classList.add("col-dragging");
    try{el.setPointerCapture(e.pointerId);}catch(err){}
    const move=ev=>onDrag(ev.clientX-startX,ev.clientX);
    const up=()=>{
      el.removeEventListener("pointermove",move);
      el.removeEventListener("pointerup",up);
      el.removeEventListener("pointercancel",up);
      el.classList.remove("dragging");document.body.classList.remove("col-dragging");
      renderPreview(true); // 預覽依新寬度重新排版（保持捲動位置）
    };
    el.addEventListener("pointermove",move);
    el.addEventListener("pointerup",up);
    el.addEventListener("pointercancel",up);
  });
  el.addEventListener("dblclick",()=>{onReset();renderPreview(true);});
}
(function(){
  const app=document.querySelector(".app");
  const leftPanel=document.querySelector('section[aria-label="資料清單"]');
  let startLeftW=0;
  makeSplitter($("mainSplitter"),(dx)=>{
    if(!startLeftW)startLeftW=leftPanel.getBoundingClientRect().width;
    const total=app.getBoundingClientRect().width;
    const min=420,max=Math.max(min,total-14-420);
    const w=Math.max(min,Math.min(max,startLeftW+dx));
    document.documentElement.style.setProperty("--leftW",w+"px");
  },()=>{
    startLeftW=0;
    document.documentElement.style.removeProperty("--leftW");
    toast("左右欄已回復等寬");
  });
  // 拖曳結束後下次拖曳重新量測
  $("mainSplitter").addEventListener("pointerup",()=>{startLeftW=0;});
  window.addEventListener("resize",()=>{
    // 視窗變小到放不下時，把左欄寬夾回可用範圍
    const cur=document.documentElement.style.getPropertyValue("--leftW");
    if(!cur||!cur.endsWith("px"))return;
    const total=app.getBoundingClientRect().width;
    const max=Math.max(420,total-14-420);
    if(parseFloat(cur)>max)
      document.documentElement.style.setProperty("--leftW",max+"px");
  });

  let startDataW=0,startCodeW=0;
  const measureCols=()=>{
    const head=document.querySelector(".col-head");
    const cells=head.children;
    return {data:cells[3].getBoundingClientRect().width,
            code:cells[5].getBoundingClientRect().width};
  };
  makeSplitter($("colSplitter"),(dx)=>{
    if(!startDataW){const m=measureCols();startDataW=m.data;startCodeW=m.code;}
    const total=startDataW+startCodeW;
    const min=64*(state.leftZoom||1);
    const dataW=Math.max(min,Math.min(total-min,startDataW+dx));
    const codeW=total-dataW;
    document.documentElement.style.setProperty("--dataFr",(2*dataW/total)+"fr");
    document.documentElement.style.setProperty("--codeFr",(2*codeW/total)+"fr");
  },()=>{
    startDataW=startCodeW=0;
    document.documentElement.style.removeProperty("--dataFr");
    document.documentElement.style.removeProperty("--codeFr");
    toast("「資料／換成代號」已回復等寬");
  });
  $("colSplitter").addEventListener("pointerup",()=>{startDataW=startCodeW=0;});
})();

renderList();renderPreview(false);
window.__deid={state,handleFile,detect,nameCandidates,detectGeometry,fuzzyNameVariants,makeEta,progress,complete,renderList,renderPreview,buildDocxBytes,buildXlsxBytes,codeProblem,applyPvZoom,pvFit,applyLeftZoom,applyUiZoom,detectStamps,maskedCanvas,selectMask,openDelDialog,locateRects,ocrToPdfFile,buildOcrPdf,buildPdf,ocrCanvas,preprocessForOcr,OCR_MODES,setOcrMode,decodeTiff,decodeImageFile};

/* 手機版（<=640px）分頁切換 */
(function(){
  const tabs=document.getElementById("mobileTabs"),app=document.querySelector(".app");
  if(!tabs||!app)return;
  tabs.addEventListener("click",e=>{
    const btn=e.target.closest(".mobile-tab-btn");
    if(!btn)return;
    const tab=btn.getAttribute("data-tab");
    app.setAttribute("data-mobile-tab",tab);
    tabs.querySelectorAll(".mobile-tab-btn").forEach(b=>b.classList.toggle("on",b===btn));
  });
})();
