 "use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Send, Volume2, VolumeX, Brain, Youtube, CalendarDays, TrendingUp, ShieldCheck, Radio } from "lucide-react";

type Msg={role:"user"|"assistant";content:string};
declare global { interface Window { SpeechRecognition?: any; webkitSpeechRecognition?: any } }

export default function Home(){
 const [messages,setMessages]=useState<Msg[]>([{role:"assistant",content:"ULTRON online. Say “Hey Nexora” or press the microphone and tell me what you need."}]);
 const [input,setInput]=useState(""); const [listening,setListening]=useState(false);
 const [speaking,setSpeaking]=useState(false); const [wake,setWake]=useState(true);
 const [busy,setBusy]=useState(false); const [voice,setVoice]=useState(true);
 const recognition=useRef<any>(null); const wakeRecognition=useRef<any>(null);
 const endRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{endRef.current?.scrollIntoView({behavior:"smooth"});},[messages]);
 const speak=useCallback(async(text:string)=>{
   if(!voice) return; setSpeaking(true);
   try { const r=await fetch("/api/voice",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text})});
     if(!r.ok) throw new Error("TTS unavailable"); const blob=await r.blob(); const url=URL.createObjectURL(blob);
     const audio=new Audio(url); audio.onended=()=>{setSpeaking(false);URL.revokeObjectURL(url)}; audio.onerror=()=>setSpeaking(false); await audio.play();
   } catch { setSpeaking(false); }
 },[voice]);
 const send=useCallback(async(text:string)=>{
   const clean=text.trim(); if(!clean||busy)return;
   setInput(""); setMessages(m=>[...m,{role:"user",content:clean}]);setBusy(true);
   try{
     const r=await fetch("/api/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:clean,history:messages.slice(-12)})});
     const data=await r.json(); if(!r.ok) throw new Error(data.error||"Request failed");
     const answer=data.reply||"I couldn't form a response.";
     setMessages(m=>[...m,{role:"assistant",content:answer}]); speak(answer);
   }catch(e){setMessages(m=>[...m,{role:"assistant",content:e instanceof Error?e.message:"Something went wrong."}]);}
   finally{setBusy(false);}
 },[busy,messages,speak]);
 const startPush=()=>{
   const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
   if(!SR){setMessages(m=>[...m,{role:"assistant",content:"Speech recognition is not supported in this browser. Try Chrome on HTTPS."}]);return;}
   const rec=new SR();rec.lang="en-IN";rec.interimResults=false;rec.continuous=false;
   rec.onresult=(e:any)=>{const t=e.results[0][0].transcript;setListening(false);send(t)};
   rec.onerror=()=>setListening(false);rec.onend=()=>setListening(false);
   recognition.current=rec;setListening(true);rec.start();
 };
 const stopPush=()=>{recognition.current?.stop();setListening(false)};
 useEffect(()=>{
   if(!wake)return;
   const SR=window.SpeechRecognition||window.webkitSpeechRecognition;if(!SR)return;
   const rec=new SR();rec.lang="en-IN";rec.continuous=true;rec.interimResults=true;
   rec.onresult=(e:any)=>{let transcript="";for(let i=e.resultIndex;i<e.results.length;i++)transcript+=e.results[i][0].transcript;
     if(/hey\s+nexora/i.test(transcript)){setWake(false);rec.stop();const cleaned=transcript.replace(/hey\s+nexora/i,"").trim();if(cleaned)send(cleaned);else startPush();}
   };
   rec.onend=()=>{if(wake){try{rec.start()}catch{}}};wakeRecognition.current=rec;
   try{rec.start()}catch{} return()=>{rec.onend=null;rec.stop()};
 },[wake,send]);
 return <main className="shell">
  <header><div className="brand"><div className="brandmark">U</div><div><b>ULTRON</b><small>PERSONAL INTELLIGENCE SYSTEM</small></div></div><div className="status"><i/> SYSTEM ONLINE <span>•</span> ENCRYPTED SESSION</div></header>
  <section className="hero">
   <div className={`core-wrap ${speaking?"speaking":listening?"listening":""}`}><div className="orbit o1"/><div className="orbit o2"/><div className="core"><div className="core-inner">U</div></div></div>
   <div className="eyebrow">{speaking?"ULTRON IS SPEAKING":listening?"LISTENING FOR YOUR COMMAND":busy?"PROCESSING REQUEST":"AWAITING INPUT"}</div>
   <h1>Your intelligence.<br/><em>Amplified.</em></h1>
   <p className="sub">Voice-first personal AI · Memory enabled · Tool-connected</p>
   <div className="controls">
    <button className={`mic ${listening?"active":""}`} onClick={listening?stopPush:startPush}>{listening?<MicOff/>:<Mic/>}<span>{listening?"STOP LISTENING":"PUSH TO TALK"}</span></button>
    <button className={`wake ${wake?"on":""}`} onClick={()=>setWake(v=>!v)}><Radio size={16}/>{wake?"WAKE PHRASE ON":"WAKE PHRASE OFF"}</button>
    <button className="iconbtn" title="Toggle voice" onClick={()=>setVoice(v=>!v)}>{voice?<Volume2/>:<VolumeX/>}</button>
   </div>
  </section>
  <section className="workspace">
   <div className="chat panel"><div className="panelhead"><span>CONVERSATION</span><span className="live">● LIVE</span></div>
    <div className="messages">{messages.map((m,i)=><div className={`message ${m.role}`} key={i}><label>{m.role==="assistant"?"ULTRON":"YOU"}</label><p>{m.content}</p></div>)}{busy&&<div className="typing">ULTRON IS THINKING<span>···</span></div>}<div ref={endRef}/></div>
    <form className="composer" onSubmit={e=>{e.preventDefault();send(input)}}><input value={input} onChange={e=>setInput(e.target.value)} placeholder="Ask Ultron anything..." /><button disabled={!input.trim()||busy}><Send size={18}/></button></form>
   </div>
   <aside className="side">
    <div className="panel"><div className="panelhead">CONNECTED CAPABILITIES</div><div className="cap"><Youtube/><div><b>YouTube Intelligence</b><small>Channel stats · comments · ideas</small></div><i/></div><div className="cap"><CalendarDays/><div><b>Google Calendar</b><small>Meetings · scheduling</small></div><i/></div><div className="cap"><TrendingUp/><div><b>Market Snapshot</b><small>Quotes · informational analysis</small></div><i/></div><div className="cap"><Brain/><div><b>Long-term Memory</b><small>Personal facts · recall</small></div><i/></div></div>
    <div className="panel privacy"><ShieldCheck/><div><b>Private by design</b><small>API keys stay server-side. Memory is stored for this app account only when configured.</small></div></div>
   </aside>
  </section>
  <footer>ULTRON CORE v1.0 <span>BUILT FOR PERSONAL USE</span></footer>
 </main>;
}
