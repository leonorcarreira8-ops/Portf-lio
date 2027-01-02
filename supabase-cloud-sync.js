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
    const projectEditButton=document.getElementById("editProject");
    if(projectEditButton) projectEditButton.hidden=true;
    if(edit) edit.addEventListener("click",async e=>{
      if(!isOwner){
        e.stopImmediatePropagation();
        showLogin();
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
    function showLogin(){
      if(document.getElementById("cloudLogin"))return;
      const panel=document.createElement("form"); panel.id="cloudLogin";
      panel.style.cssText="position:fixed;inset:0;z-index:200;background:#282923aa;display:grid;place-items:center;padding:20px";
      panel.innerHTML='<div style="width:min(380px,100%);background:#fff9f6;color:#765957;padding:26px;border:1px solid #d6aab5"><h2 style="font:24px Georgia;margin:0 0 16px">Administrator login</h2><label style="display:block;font:12px Arial;margin:10px 0">Email<input name="email" type="email" required autocomplete="username" style="display:block;width:100%;padding:11px;margin-top:5px;border:1px solid #d6aab5"></label><label style="display:block;font:12px Arial;margin:10px 0">Password<input name="password" type="password" required autocomplete="current-password" style="display:block;width:100%;padding:11px;margin-top:5px;border:1px solid #d6aab5"></label><p class="login-error" style="color:#a34e5e;font:12px Arial"></p><div style="display:flex;gap:10px;justify-content:flex-end;margin-top:18px"><button type="button" class="cancel" style="padding:10px 14px">Cancel</button><button type="submit" style="padding:10px 14px;background:#765957;color:white;border:0">Sign in</button></div></div>';
      document.body.appendChild(panel);
      panel.querySelector(".cancel").onclick=()=>panel.remove();
      panel.onsubmit=async ev=>{
        ev.preventDefault(); const email=panel.elements.email.value.trim(),password=panel.elements.password.value;
        setStatus("Signing in…");
        const {data,error}=await client.auth.signInWithPassword({email,password});
        if(error||data.user?.email?.toLowerCase()!==OWNER_EMAIL){
          await client.auth.signOut();panel.querySelector(".login-error").textContent=error?.message||"This account is not the portfolio administrator.";setStatus("Sign-in failed");return;
        }
        isOwner=true;document.body.classList.add("admin-authenticated");if(projectEditButton)projectEditButton.hidden=false;panel.remove();edit.click();setStatus("Editing · cloud save enabled");await saveSnapshot();
      };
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
        const marker="lc-cloud-rendered-"+(data.updated_at||"initial");
        if(!sessionStorage.getItem(marker)){sessionStorage.setItem(marker,"1");location.reload();}
      }finally{applyingRemote=false;}
    }
    client.auth.getSession().then(async ({data})=>{
      const user=data.session?.user;isOwner=!!user&&user.email?.toLowerCase()===OWNER_EMAIL;
      document.body.classList.toggle("admin-authenticated",isOwner);
      if(user&&!isOwner)await client.auth.signOut();
      await loadSnapshot();if(isOwner)setStatus("Administrator connected");
    });
    client.auth.onAuthStateChange((_event,session)=>{isOwner=!!session?.user&&session.user.email?.toLowerCase()===OWNER_EMAIL;document.body.classList.toggle("admin-authenticated",isOwner);if(projectEditButton)projectEditButton.hidden=!isOwner;});
    setInterval(saveSnapshot,3000);
    window.addEventListener("beforeunload",()=>{if(isOwner)saveSnapshot();});
  }
})();