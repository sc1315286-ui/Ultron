"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Mic, MicOff, Send, Volume2, VolumeX, Brain, Youtube,
  TrendingUp, ShieldCheck, Radio
} from "lucide-react";

type Msg = { role: "user" | "assistant"; content: string };
type RecognitionEvent = any;
declare global {
  interface Window {
    SpeechRecognition?: any;
    webkitSpeechRecognition?: any;
  }
}

const WAKE_RE = /\b(?:hey|hello|hi|wake up)\s+(?:nexora|next ora|next ra|nixora)\b|\b(?:nexora|next ora|next ra)\b/i;
const WAKE_LINES = [
  "Haan ji, main sun rahi hoon. Boliye, kya karna hai?",
  "Ji, NEXORA ready hai. Aap batayein, kya help chahiye?",
  "Main yahin hoon aur sun rahi hoon. Boliye.",
];

function isSearchRequest(text: string) {
  return /\b(search|find|latest|news|weather|price|stock|who is|what happened|check)\b|khoj|dhundo|dhundho|pata karo|batao.*news/i.test(text);
}

export default function Home() {
  const [messages, setMessages] = useState<Msg[]>([
    { role: "assistant", content: "Namaste! Main NEXORA hoon. Boliye, main aapki kya madad karoon?" }
  ]);
  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [wake, setWake] = useState(false);
  const [commandMode, setCommandMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [voice, setVoice] = useState(true);
  const [voiceError, setVoiceError] = useState("");
  const [language] = useState("hi-IN");

  const endRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const shouldListenRef = useRef(false);
  const wakeEnabledRef = useRef(false);
  const commandModeRef = useRef(false);
  const busyRef = useRef(false);
  const speakingRef = useRef(false);
  const voiceRef = useRef(true);
  const restartingRef = useRef(false);
  const restartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const messagesRef = useRef<Msg[]>(messages);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => { messagesRef.current = messages; }, [messages]);
  useEffect(() => { voiceRef.current = voice; }, [voice]);
  useEffect(() => { busyRef.current = busy; }, [busy]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, busy]);

  const addAssistant = useCallback((content: string) => {
    setMessages(prev => [...prev, { role: "assistant", content }]);
  }, []);

  const stopRecognition = useCallback(() => {
    if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    restartTimerRef.current = null;
    shouldListenRef.current = false;
    try { recognitionRef.current?.stop(); } catch {}
    setListening(false);
  }, []);

  const startRecognition = useCallback(() => {
    if (!wakeEnabledRef.current || !shouldListenRef.current || busyRef.current || speakingRef.current) return;
    if (document.visibilityState !== "visible" || restartingRef.current) return;
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setVoiceError("Is browser mein voice recognition support nahi hai. Android Chrome use kijiye.");
      return;
    }
    if (recognitionRef.current) {
      try { recognitionRef.current.stop(); } catch {}
      recognitionRef.current = null;
    }
    restartingRef.current = true;
    try {
      const rec = new SR();
      recognitionRef.current = rec;
      rec.lang = language;
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 3;

      rec.onstart = () => {
        restartingRef.current = false;
        setListening(true);
        setVoiceError("");
      };

      rec.onresult = (event: RecognitionEvent) => {
        let finalText = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) finalText += ` ${event.results[i][0].transcript}`;
        }
        const transcript = finalText.trim();
        if (!transcript) return;

        if (!commandModeRef.current) {
          const match = transcript.match(WAKE_RE);
          if (!match) return;
          const remainder = transcript.slice((match.index || 0) + match[0].length).trim();
          commandModeRef.current = true;
          setCommandMode(true);
          try { rec.stop(); } catch {}
          recognitionRef.current = null;
          if (remainder) {
            void sendMessageRef.current(remainder);
          } else {
            const line = WAKE_LINES[Math.floor(Math.random() * WAKE_LINES.length)];
            addAssistant(line);
            void speakRef.current(line).finally(() => {
              commandModeRef.current = true;
              setCommandMode(true);
              shouldListenRef.current = true;
              scheduleRestartRef.current(450);
            });
          }
        } else {
          commandModeRef.current = false;
          setCommandMode(false);
          try { rec.stop(); } catch {}
          recognitionRef.current = null;
          void sendMessageRef.current(transcript);
        }
      };

      rec.onerror = (event: any) => {
        restartingRef.current = false;
        setListening(false);
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setVoiceError("Microphone permission allow kijiye. Browser site settings mein Microphone ON karein.");
          wakeEnabledRef.current = false;
          shouldListenRef.current = false;
          setWake(false);
        } else if (event.error !== "aborted" && event.error !== "no-speech") {
          setVoiceError(`Voice recognition issue: ${event.error}. Dobara try kar rahi hoon.`);
        }
      };

      rec.onend = () => {
        restartingRef.current = false;
        setListening(false);
        if (wakeEnabledRef.current && shouldListenRef.current && !busyRef.current && !speakingRef.current) {
          scheduleRestartRef.current(700);
        }
      };
      rec.start();
    } catch (error) {
      restartingRef.current = false;
      setListening(false);
      setVoiceError("Microphone start nahi hua. Page reload karke permission check kijiye.");
      if (wakeEnabledRef.current && shouldListenRef.current) scheduleRestartRef.current(1800);
    }
  // refs below keep callback identity stable
  }, [language, addAssistant]);

  const scheduleRestartRef = useRef<(delay?: number) => void>(() => {});
  const speakRef = useRef<(text: string) => Promise<void>>(async () => {});
  const sendMessageRef = useRef<(text: string) => Promise<void>>(async () => {});

  scheduleRestartRef.current = (delay = 600) => {
    if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
    restartTimerRef.current = setTimeout(() => {
      if (wakeEnabledRef.current && shouldListenRef.current && !busyRef.current && !speakingRef.current) startRecognition();
    }, delay);
  };

  const speak = useCallback(async (text: string) => {
    if (!voiceRef.current) return;
    speakingRef.current = true;
    setSpeaking(true);
    try {
      try { recognitionRef.current?.stop(); } catch {}
      recognitionRef.current = null;
      const response = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text })
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || data.details || `Voice API error ${response.status}`);
      }
      const blob = await response.blob();
      if (!blob.size) throw new Error("Voice audio empty mila.");
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);
      audioRef.current = audio;
      await new Promise<void>((resolve, reject) => {
        audio.onended = () => resolve();
        audio.onerror = () => reject(new Error("Audio playback fail ho gaya."));
        audio.play().catch(reject);
      });
      URL.revokeObjectURL(url);
    } catch (error: any) {
      setVoiceError(error?.message || "Voice response unavailable.");
    } finally {
      speakingRef.current = false;
      setSpeaking(false);
      if (wakeEnabledRef.current && shouldListenRef.current && !busyRef.current) scheduleRestartRef.current(650);
    }
  }, []);
  speakRef.current = speak;

  const openYouTube = useCallback(() => {
    const intent = "intent://www.youtube.com/#Intent;scheme=https;package=com.google.android.youtube;S.browser_fallback_url=https%3A%2F%2Fwww.youtube.com%2F;end";
    window.location.href = intent;
  }, []);

  const send = useCallback(async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || busyRef.current) return;
    const youtubeCommand = /(?:open|launch|start)\s+(?:the\s+)?youtube|youtube\s+(?:open|kholo|khol do)|(?:youtube|you tube)\s+(?:app\s+)?(?:open|kholo|chalao)|youtube\s+(?:kholna|chala do)/i;
    if (youtubeCommand.test(clean)) {
      setInput("");
      setMessages(prev => [...prev, { role: "user", content: clean }, { role: "assistant", content: "Lijiye, YouTube open kar rahi hoon." }]);
      if (wakeEnabledRef.current) {
        commandModeRef.current = false;
        setCommandMode(false);
        shouldListenRef.current = true;
      }
      openYouTube();
      return;
    }

    setInput("");
    const history = [...messagesRef.current, { role: "user" as const, content: clean }].slice(-10);
    setMessages(prev => [...prev, { role: "user", content: clean }]);
    busyRef.current = true;
    setBusy(true);
    commandModeRef.current = false;
    setCommandMode(false);

    try {
      if (wakeEnabledRef.current && isSearchRequest(clean)) {
        const preface = "Ek minute, main iski jaankari khoj kar batati hoon.";
        addAssistant(preface);
        await speak(preface);
      }
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean, history })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Chat API request fail ho gayi.");
      const answer = String(data.reply || "Main abhi iska jawab nahi de pa rahi hoon.");
      addAssistant(answer);
      await speak(answer);
    } catch (error: any) {
      const message = error?.message || "Kuch technical problem aa gayi.";
      addAssistant(message);
      if (wakeEnabledRef.current) await speak(message);
    } finally {
      busyRef.current = false;
      setBusy(false);
      if (wakeEnabledRef.current) {
        commandModeRef.current = false;
        setCommandMode(false);
        shouldListenRef.current = true;
        scheduleRestartRef.current(850);
      }
    }
  }, [addAssistant, openYouTube, speak]);
  sendMessageRef.current = send;

  const enableWake = useCallback(async () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setVoiceError("Android Chrome mein is feature ko try kijiye; is browser mein Speech Recognition available nahi hai.");
      return;
    }
    try {
      // Ask for mic permission through getUserMedia, then release the stream.
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop());
      wakeEnabledRef.current = true;
      shouldListenRef.current = true;
      commandModeRef.current = false;
      setCommandMode(false);
      setVoiceError("");
      setWake(true);
      scheduleRestartRef.current(250);
    } catch {
      setVoiceError("Microphone permission nahi mili. Site settings mein microphone allow kijiye.");
    }
  }, []);

  const disableWake = useCallback(() => {
    wakeEnabledRef.current = false;
    shouldListenRef.current = false;
    commandModeRef.current = false;
    setWake(false);
    setCommandMode(false);
    stopRecognition();
  }, [stopRecognition]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible" && wakeEnabledRef.current && shouldListenRef.current) {
        scheduleRestartRef.current(500);
      } else if (document.visibilityState !== "visible") {
        try { recognitionRef.current?.stop(); } catch {}
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current);
      try { recognitionRef.current?.stop(); } catch {}
      try { audioRef.current?.pause(); } catch {}
    };
  }, []);

  const manualListen = useCallback(async () => {
    if (wake) {
      disableWake();
      return;
    }
    if (listening) {
      stopRecognition();
      return;
    }
    await enableWake();
    // Manual button also enables continuous listening; it can hear a direct command.
    commandModeRef.current = true;
    setCommandMode(true);
  }, [wake, listening, disableWake, stopRecognition, enableWake]);

  return (
    <main className="shell">
      <header>
        <div className="brand">
          <div className="brandmark">N</div>
          <div><b>NEXORA</b><small>PERSONAL AI ASSISTANT</small></div>
        </div>
        <div className="status"><i /> SYSTEM ONLINE <span>•</span> VOICE READY</div>
      </header>

      <section className="hero">
        <div className={`core-wrap ${speaking ? "speaking" : listening ? "listening" : ""}`}>
          <div className="orbit o1" /><div className="orbit o2" />
          <div className="core"><div className="core-inner">N</div></div>
        </div>
        <div className="eyebrow">
          {speaking ? "NEXORA IS SPEAKING" : listening ? (commandMode ? "LISTENING FOR COMMAND" : "LISTENING FOR WAKE WORD") : busy ? "PROCESSING REQUEST" : wake ? "WAKE MODE ENABLED" : "AWAITING INPUT"}
        </div>
        <h1>Your intelligence.<br /><em>Amplified.</em></h1>
        <p className="sub">Female AI Voice · Memory enabled · Tool-connected</p>

        <div className="controls">
          <button className={`mic ${listening ? "active" : ""}`} onClick={() => void manualListen()}>
            {listening ? <MicOff /> : <Mic />}
            <span>{wake ? "TURN OFF LISTENING" : "START LISTENING"}</span>
          </button>
          <button className={`wake ${wake ? "on" : ""}`} onClick={() => wake ? disableWake() : void enableWake()}>
            <Radio size={16} />{wake ? "WAKE PHRASE ON" : "WAKE PHRASE OFF"}
          </button>
          <button className="iconbtn" title="Toggle voice" onClick={() => setVoice(v => !v)}>
            {voice ? <Volume2 /> : <VolumeX />}
          </button>
        </div>

        <p style={{ marginTop: 12, color: "#aaa", fontSize: 12 }}>
          Wake phrase: "Hey Nexora" · "Wake up Nexora"
        </p>
        {voiceError && <p style={{ color: "#ff7777", marginTop: 12, maxWidth: 600, overflowWrap: "anywhere" }}>{voiceError}</p>}
      </section>

      <section className="workspace">
        <div className="chat panel">
          <div className="panelhead"><span>CONVERSATION</span><span className="live">● LIVE</span></div>
          <div className="messages">
            {messages.map((message, index) => (
              <div className={`message ${message.role}`} key={index}>
                <label>{message.role === "assistant" ? "NEXORA" : "YOU"}</label>
                <p>{message.content}</p>
              </div>
            ))}
            {busy && <div className="typing">NEXORA IS THINKING<span>···</span></div>}
            <div ref={endRef} />
          </div>
          <form className="composer" onSubmit={event => { event.preventDefault(); void send(input); }}>
            <input value={input} onChange={event => setInput(event.target.value)} placeholder="NEXORA se kuch bhi poochhiye..." />
            <button disabled={!input.trim() || busy}><Send size={18} /></button>
          </form>
        </div>

        <aside className="side">
          <div className="panel">
            <div className="panelhead">CONNECTED CAPABILITIES</div>
            <div className="cap"><Youtube /><div><b>YouTube Intelligence</b><small>Channel stats · comments · ideas</small></div><i /></div>
            <div className="cap"><TrendingUp /><div><b>Market Snapshot</b><small>Quotes · informational analysis</small></div><i /></div>
            <div className="cap"><Brain /><div><b>Long-term Memory</b><small>Personal facts · recall</small></div><i /></div>
          </div>
          <div className="panel privacy"><ShieldCheck /><div><b>Private by design</b><small>API keys stay server-side. Memory is stored only when configured.</small></div></div>
        </aside>
      </section>

      <footer>NEXORA CORE v2.0 <span>VOICE ENGINE UPDATE</span></footer>
    </main>
  );
}
