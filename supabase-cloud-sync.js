/* Supabase cloud sync for Leonor's portfolio. */
(() => {
  const SUPABASE_URL = "https://gtewdvmlzvudaqalbdbf.supabase.co";
  const SUPABASE_KEY = "sb_publishable_AfW95iGdnujAt4sM7-Ht9w_it205tE-";
  const OWNER_EMAIL = "leonorcarreira8@gmail.com";
  const BUCKET = "portfolio-media", TABLE = "portfolio_content";
  const script=document.createElement("script");
  script.src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
  script.onload=start; script.onerror=()=>console.error("Could not load Supabase client.");
  document.head.appendChild(script);
  function start(){
    const client=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY);
    let isOwner=false, applyingRemote=false, lastSnapshot="";
    const status=document.createElement("div");
    status.style.cssText="position:fixed;left:16px;bottom:16px;z-index:90;background:#fff9f6;color:#765957;border:1px solid #d6aab5;padding:8px 12px;font:11px Arial;box-shadow:0 3px 14px #68434a22";
    status.textContent="Online portfolio"; document.body.appendChild(status);
    const setStatus=s=>status.textContent=s;
    const edit=document.getElementById("editToggle");
    if(edit) edit.addEventListener("click",async e=>{
      if(!isOwner){
        e.stopImmediatePropagation();
        const email=prompt("Administrator email:"); if(!email)return;
        const password=prompt("Supabase password:"); if(!password)return;
        setStatus("Signing in…");
        const {data,error}=await client.auth.signInWithPassword({email,password});
        if(error||data.user?.email?.toLowerCase()!==OWNER_EMAIL){
          await client.auth.signOut(); setStatus("Sign-in failed");
          alert(error?.message||"This account is not the portfolio administrator."); return;
        }
        isOwner=true; edit.click(); setStatus("Editing · cloud save enabled"); await saveSnapshot();
      } else setStatus(document.body.classList.contains("edit-mode")?"Editing · cloud save enabled":"Online portfolio");
    },true);
    function localContent(){
      const out={};
      for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k!=="lc-edit-mode")out[k]=localStorage.getItem(k);}
      return out;
    }
    function openDb(){return new Promise((resolve,reject)=>{
      const req=indexedDB.open("leonor-portfolio-db",1);
      req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error);
      req.onupgradeneeded=()=>reject(new Error("Portfolio local database is not initialized."));
    });}
    async function readUploads(){try{const db=await openDb();return await new Promise((resolve,reject)=>{
      const tx=db.transaction("uploads","readonly"),req=tx.objectStore("uploads").getAll();
      req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>reject(req.error);
    });}catch{return [];}}
    async function putUploads(items){const db=await openDb();await new Promise((resolve,reject)=>{
      const tx=db.transaction("uploads","readwrite"),store=tx.objectStore("uploads");store.clear();
      items.forEach(item=>store.put(item));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
    });}
    async function makeSnapshot(){
      const media=[];
      for(const item of await readUploads()){
        if(!item.blob)continue;
        const path=String(item.id||crypto.randomUUID())+"-"+String(item.name||"file").replace(/[^a-zA-Z0-9._-]/g,"_");
        const {error}=await client.storage.from(BUCKET).upload(path,item.blob,{upsert:true,contentType:item.blob.type||"application/octet-stream"});
        if(error)throw error;
        const meta={...item};delete meta.blob;
        media.push({...meta,cloudPath:path,blobType:item.blob.type});
      }
      return {local:localContent(),media,savedAt:new Date().toISOString()};
    }
    async function saveSnapshot(){
      if(!isOwner||applyingRemote)return;
      try{
        const content=await makeSnapshot(),serialized=JSON.stringify(content);
        if(serialized===lastSnapshot)return;
        const {error}=await client.from(TABLE).upsert({id:1,content,updated_at:new Date().toISOString()},{onConflict:"id"});
        if(error)throw error;
        lastSnapshot=serialized;setStatus("Saved online ✓");
      }catch(err){setStatus("Cloud save error");console.error("Portfolio cloud save failed:",err);}
    }
    async function loadSnapshot(){
      const {data,error}=await client.from(TABLE).select("content,updated_at").eq("id",1).maybeSingle();
      if(error){setStatus("Could not load online content");console.error(error);return;}
      if(!data?.content||!Object.keys(data.content).length)return;
      applyingRemote=true;
      try{
        const local=data.content.local||{};
        Object.keys(local).forEach(k=>localStorage.setItem(k,local[k]));
        const media=[];
        for(const item of (data.content.media||[])){
          if(!item.cloudPath)continue;
          const {data:blob,error:downloadError}=await client.storage.from(BUCKET).download(item.cloudPath);
          if(downloadError){console.warn("Media download failed",item.name,downloadError);continue;}
          const meta={...item};delete meta.cloudPath;delete meta.blobType;
          media.push({...meta,blob:new Blob([blob],{type:item.blobType||blob.type})});
        }
        try{await putUploads(media);}catch(e){console.warn("Could not restore uploaded files",e);}
        lastSnapshot=JSON.stringify(data.content);setStatus("Online version loaded");
      }finally{applyingRemote=false;}
    }
    client.auth.getSession().then(async ({data})=>{
      const user=data.session?.user;isOwner=!!user&&user.email?.toLowerCase()===OWNER_EMAIL;
      if(user&&!isOwner)await client.auth.signOut();
      await loadSnapshot();if(isOwner)setStatus("Administrator connected");
    });
    client.auth.onAuthStateChange((_event,session)=>{isOwner=!!session?.user&&session.user.email?.toLowerCase()===OWNER_EMAIL;});
    setInterval(saveSnapshot,3000);
    window.addEventListener("beforeunload",()=>{if(isOwner)saveSnapshot();});
  }
})();