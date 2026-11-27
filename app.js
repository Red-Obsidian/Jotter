(function(){
var $=function(s){return document.querySelector(s)};
var KEY="jotter-v1",notes=[],prefs={theme:"modern",group:"none",custom:{bg:"#f0f4ff",acc:"#0f766e",ink:"#111111",font:"system-ui,sans-serif"}};
try{var s=JSON.parse(localStorage.getItem(KEY)||"null");if(s){notes=s.notes||[];prefs=Object.assign(prefs,s.prefs||{})}}catch(e){}
function persist(){try{localStorage.setItem(KEY,JSON.stringify({notes:notes,prefs:prefs}))}catch(e){$("#msg").textContent="Could not save to this device. Storage may be blocked."}}
function el(t,c,x){var e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e}

/* ---------- scanning ---------- */
var TOPICS={Work:"meeting project client boss email report deadline office presentation invoice team",School:"homework exam test class study essay teacher assignment quiz lecture",Shopping:"buy grocery groceries milk eggs store order pick up shopping list",Health:"doctor dentist gym workout medicine appointment sleep diet pain",Money:"pay bill rent budget bank save price cost tax loan",Ideas:"idea maybe what if concept plan brainstorm app build design",Travel:"flight trip hotel pack passport travel vacation ticket drive",Personal:"mom dad friend birthday family dinner party call love"};
var DAYS=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
function fmt(d){return d.toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"})}
function analyze(text){
  var t=text.toLowerCase(),clean=text.trim().split(/\n/)[0].replace(/\s+/g," ");
  var words=clean.split(" ").slice(0,6).join(" ").replace(/[.,;:!?-]+$/,"");
  var title=words?words.charAt(0).toUpperCase()+words.slice(1)+(clean.split(" ").length>6?"…":""):"Untitled note";
  var best="General",bs=0;
  Object.keys(TOPICS).forEach(function(k){var sc=0;TOPICS[k].split(" ").forEach(function(w){if(w&&t.indexOf(w)>-1)sc++});if(sc>bs){bs=sc;best=k}});
  var imp="Low";
  if(/urgent|asap|important|deadline|due |immediately|!!|don't forget|dont forget|must/.test(t))imp="High";
  else if(/today|tomorrow|tonight|soon|remember|need to|this week/.test(t))imp="Medium";
  var now=new Date(),when=fmt(now),m;
  if(/tomorrow/.test(t)){var d=new Date(now);d.setDate(d.getDate()+1);when=fmt(d)}
  else if((m=t.match(/\b(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/))){var d2=new Date(now);var diff=(DAYS.indexOf(m[1])-now.getDay()+7)%7||7;d2.setDate(d2.getDate()+diff);when=fmt(d2)}
  else if((m=t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/))){var y=m[3]?(+m[3]<100?2000+ +m[3]:+m[3]):now.getFullYear();var d3=new Date(y,m[1]-1,m[2]);if(!isNaN(d3))when=fmt(d3)}
  return{title:title,topic:best,importance:imp,date:when};
}

/* ---------- compose ---------- */
var pending=null;
function chips(box,l,by){box.textContent="";
  [["date",l.date,""],["importance",l.importance+" importance",l.importance==="High"?"high":l.importance==="Medium"?"med":"low"],["topic",l.topic,""]].forEach(function(c){
    if(!by||by.indexOf(c[0])>-1)box.appendChild(el("span","chip "+c[2],c[1]))})}
$("#scan").onclick=function(){
  var text=$("#text").value;
  if(!text.trim()){$("#msg").textContent="Write something first.";return}
  $("#msg").textContent="";
  var a=analyze(text);pending={text:text,a:a};
  $("#rTitle").value=$("#title").value.trim()||a.title;
  chips($("#rChips"),a);
  $("#review").classList.remove("hide");$("#composer").classList.add("hide");
};
$("#cancel").onclick=function(){$("#review").classList.add("hide");$("#composer").classList.remove("hide")};
document.querySelectorAll("input[name=mode]").forEach(function(r){r.onchange=function(){$("#orgOpts").classList.toggle("hide",this.value!=="org"||!this.checked)}});
var ABBR={tmrw:"tomorrow",tmr:"tomorrow",u:"you",ur:"your",r:"are",pls:"please",plz:"please",bc:"because",cuz:"because",b4:"before",gonna:"going to",wanna:"want to",gotta:"have to",idk:"I do not know",bday:"birthday",appt:"appointment",msg:"message",thx:"thanks",dont:"don't",cant:"can't",wont:"won't",im:"I'm",ive:"I've",didnt:"didn't",doesnt:"doesn't",isnt:"isn't"};
function localReword(t,style){
  var parts=[],seen={};
  (t.match(/[^.!?;\n]+[.!?]*/g)||[]).forEach(function(raw){
    var term=/\?/.test(raw)?"?":/!/.test(raw)?"!":".";
    var body=raw.replace(/[.!?]+$/,"").trim();
    body.split(/,?\s+(?:and also|also|oh and|btw)\s+/i).forEach(function(b,i,arr){
      b=b.replace(/\b(?:um+|uh+|you know|basically|literally)\b,?\s*/gi,"").replace(/^\s*(?:so|and|oh|well)\s+/i,"").replace(/\b(\w+)(\s+\1\b)+/gi,"$1").replace(/[\w']+/g,function(w){var k=w.toLowerCase();return ABBR.hasOwnProperty(k)?ABBR[k]:w}).replace(/\bi\b/g,"I").replace(/\s+,/g,",").trim();
      if(!b)return;
      b=b.charAt(0).toUpperCase()+b.slice(1);
      var key=b.toLowerCase();if(seen[key])return;seen[key]=1;
      parts.push({t:b,term:i===arr.length-1?term:"."});
    });
  });
  if(!parts.length)return t;
  if(style==="bullets")return parts.map(function(p){return "- "+p.t+(p.term==="?"?"?":"")}).join("\n");
  if(style==="short")parts=parts.slice(0,2);
  return parts.map(function(p){return p.t+p.term}).join(" ");
}
var STYLES={clean:"Fix grammar, spelling and run-on sentences, put ideas in a sensible order, and keep it about the same length.",bullets:"Turn it into a short, tidy bullet list, one idea per bullet.",short:"Condense it into one or two clear sentences."};
var gen=null;
async function aiReword(t,style){
  var rm=$("#rMsg");
  if(!gen){
    rm.textContent="Loading the AI (first time only)\u2026";
    var mod=await import("https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.0.0");
    gen=await mod.pipeline("text-generation","onnx-community/Qwen2.5-0.5B-Instruct",{dtype:"q4",progress_callback:function(p){if(p.status==="progress")rm.textContent="Downloading AI\u2026 "+Math.round(p.progress)+"%"}});
  }
  rm.textContent="Rewording\u2026";
  var res=await gen([{role:"system",content:"You rewrite messy notes so they are clear and make sense. Keep every fact, name, date and number. Add nothing new. "+STYLES[style]+" Reply with only the rewritten note."},{role:"user",content:t}],{max_new_tokens:256,do_sample:false});
  return (res[0].generated_text.at(-1).content||"").trim();
}
function finish(text,org,by,orig,note){
  notes.unshift({id:Date.now(),title:$("#rTitle").value.trim()||pending.a.title,text:text,original:orig,labels:pending.a,org:org,by:by,created:Date.now(),stage:0});
  persist();$("#title").value="";$("#text").value="";
  $("#review").classList.add("hide");$("#composer").classList.remove("hide");
  $("#save").disabled=false;$("#rMsg").textContent="";$("#msg").textContent=note||"Saved on this device.";render();
}
$("#save").onclick=async function(){
  var org=document.querySelector("input[name=mode]:checked").value==="org",by=[];
  if(org)document.querySelectorAll("#orgOpts input[type=checkbox]:checked").forEach(function(c){by.push(c.value)});
  var text=pending.text,orig=null,note="";
  if(org){
    this.disabled=true;$("#rMsg").textContent="Rewording…";
    try{
      var st=document.querySelector("input[name=style]:checked").value;
      if(document.querySelector("input[name=engine]:checked").value==="local"){finish(localReword(pending.text,st),org,by,pending.text,"");return}
      var out=await aiReword(pending.text,st);
      if(!out)throw new Error("empty");
      orig=pending.text;text=out;
    }catch(e){orig=pending.text;text=localReword(pending.text,document.querySelector("input[name=style]:checked").value);note="The AI could not load, so I used the basic rewriter."}
  }
  finish(text,org,by,orig,note);
};

/* ---------- lists ---------- */
function noteCard(n,disc){
  var c=el("article","card note");c.appendChild(el("h3",null,n.title));
  if(n.by&&n.by.length&&!disc){var b=el("div");chips(b,n.labels,n.by);c.appendChild(b)}
  c.appendChild(el("p",null,n.text));
  if(n.original){var dt=document.createElement("details");dt.appendChild(el("summary","mute","Show what I wrote"));dt.appendChild(el("p","mute",n.original));c.appendChild(dt)}
  c.appendChild(el("div","mute",new Date(n.created).toLocaleString()));
  var r=el("div","row");r.style.marginTop="8px";c.appendChild(r);return{card:c,row:r}}
function render(){
  var act=notes.filter(function(n){return n.stage===0}),dis=notes.filter(function(n){return n.stage>0});
  $("#dCount").textContent=dis.length?"("+dis.length+")":"";
  var L=$("#list");L.textContent="";
  if(!act.length)L.appendChild(el("p","mute","No notes yet. Write one above and tap Scan note."));
  var g=prefs.group;$("#group").value=g;
  var groups={},order=[];
  act.forEach(function(n){var k=(g==="none"||!(n.by&&n.by.length))?(g==="none"?"":"No labels"):(g==="importance"?n.labels.importance:g==="topic"?n.labels.topic:n.labels.date);
    if(!groups[k]){groups[k]=[];order.push(k)}groups[k].push(n)});
  if(g==="importance")order.sort(function(a,b){var o={High:0,Medium:1,Low:2,"No labels":3};return o[a]-o[b]});
  if(g==="topic")order.sort(function(a,b){return a==="No labels"?1:b==="No labels"?-1:a.localeCompare(b)});
  order.forEach(function(k){
    if(k)L.appendChild(el("h2","group",k==="High"||k==="Medium"||k==="Low"?k+" importance":k));
    groups[k].forEach(function(n){var o=noteCard(n,false),b=el("button","danger","Discard");
      b.onclick=function(){n.stage=1;persist();render()};o.row.appendChild(b);L.appendChild(o.card)})});
  var D=$("#dlist");D.textContent="";
  if(!dis.length)D.appendChild(el("p","mute","Nothing here. Discarded notes wait here until you finish deleting them."));
  dis.forEach(function(n){var o=noteCard(n,true);
    o.row.appendChild(el("span","chip",n.stage===1?"Step 1 of 3 done: discarded":"Step 2 of 3 done: confirmed"));
    var rest=el("button",null,"Restore");rest.onclick=function(){n.stage=0;persist();render()};
    var nx=el("button","danger",n.stage===1?"Confirm":"Delete permanently");
    nx.onclick=function(){n.stage===1?confirmStep(n):finalStep(n)};
    o.row.appendChild(nx);o.row.appendChild(rest);D.appendChild(o.card)});
}
function modal(build){var m=$("#mbox");m.textContent="";build(m);$("#modal").classList.remove("hide")}
function close(){$("#modal").classList.add("hide")}
function confirmStep(n){modal(function(m){
  m.appendChild(el("h2",null,"Step 2 of 3: confirm"));
  var p=el("p",null,"You are about to remove: ");p.appendChild(el("strong",null,n.title));m.appendChild(p);
  m.appendChild(el("p","mute","It will stay in Discarded notes until the last step."));
  var r=el("div","row"),y=el("button","pri","Yes, continue"),x=el("button",null,"Keep it");
  y.onclick=function(){n.stage=2;persist();close();render()};x.onclick=close;r.appendChild(y);r.appendChild(x);m.appendChild(r)})}
function finalStep(n){modal(function(m){
  m.appendChild(el("h2",null,"Step 3 of 3: delete permanently"));
  var p=el("p",null,"This erases ");p.appendChild(el("strong",null,n.title));p.appendChild(document.createTextNode(" from this device. It cannot be undone."));m.appendChild(p);
  m.appendChild(el("p","mute","Type delete to continue."));
  var i=document.createElement("input");i.type="text";i.setAttribute("aria-label","Type delete");m.appendChild(i);
  var r=el("div","row"),y=el("button","danger","Delete forever"),x=el("button",null,"Cancel");y.disabled=true;
  i.oninput=function(){y.disabled=i.value.trim().toLowerCase()!=="delete"};
  y.onclick=function(){notes=notes.filter(function(q){return q!==n});persist();close();render()};x.onclick=close;
  r.appendChild(y);r.appendChild(x);m.appendChild(r);setTimeout(function(){i.focus()},50)})}
$("#modal").onclick=function(e){if(e.target===this)close()};

/* ---------- tabs ---------- */
function tab(d){$("#vNotes").classList.toggle("hide",d);$("#vDisc").classList.toggle("hide",!d);$("#tNotes").classList.toggle("on",!d);$("#tDisc").classList.toggle("on",d)}
$("#tNotes").onclick=function(){tab(false)};$("#tDisc").onclick=function(){tab(true)};
$("#group").onchange=function(){prefs.group=this.value;persist();render()};

/* ---------- themes ---------- */
var THEMES=[["modern","Modern"],["skater","Skater"],["classic","Classic"],["comic","Comic"],["custom","Custom"]];
function applyTheme(){
  var r=document.documentElement,t=prefs.theme;
  ["--bg","--card","--ink","--accent","--on","--accent2","--line","--font","--head"].forEach(function(v){r.style.removeProperty(v)});
  r.setAttribute("data-theme",t);
  if(t==="custom"){var c=prefs.custom;r.setAttribute("data-theme","custom");
    r.style.setProperty("--bg",c.bg);r.style.setProperty("--card",c.bg);r.style.setProperty("--ink",c.ink);r.style.setProperty("--accent",c.acc);
    r.style.setProperty("--on","#fff");r.style.setProperty("--accent2",c.acc+"33");r.style.setProperty("--line",c.acc+"88");
    r.style.setProperty("--font",c.font);r.style.setProperty("--head",c.font);r.style.setProperty("--mute",c.ink+"99")}
  $("#customBox").classList.toggle("hide",t!=="custom");
  document.querySelectorAll("#themeRow button").forEach(function(b){b.classList.toggle("on",b.dataset.t===t)});
}
THEMES.forEach(function(t){var b=el("button",null,t[1]);b.dataset.t=t[0];b.onclick=function(){prefs.theme=t[0];persist();applyTheme()};$("#themeRow").appendChild(b)});
$("#themeBtn").onclick=function(){var p=$("#themePanel");p.classList.toggle("hide");this.setAttribute("aria-expanded",!p.classList.contains("hide"))};
[["#cBg","bg"],["#cAcc","acc"],["#cInk","ink"],["#cFont","font"]].forEach(function(p){var i=$(p[0]);i.value=prefs.custom[p[1]];i.oninput=function(){prefs.custom[p[1]]=this.value;persist();applyTheme()}});
applyTheme();render();
})();
