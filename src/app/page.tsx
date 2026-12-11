"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Mic, MicOff, Send, Volume2, VolumeX, Brain,
  Youtube, CalendarDays, TrendingUp, ShieldCheck, Radio
} from "lucide-react";

type Msg = {
  role: "user" | "assistant";
  content: string;
};

declare global {
  interface Window {
    SpeechRecognition?: any;
    webkitSpeechRecognition?: any;
  }
}

export default function Home() {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      content: "ULTRON online. Say Hey Nexora or press the microphone."
    }
  ]);

  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [wake, setWake] = useState(false);
  const [busy, setBusy] = useState(false);
  const [voice, setVoice] = useState(true);
  const [language, setLanguage] = useState("en-IN");
  const [voiceError, setVoiceError] = useState("");

  const recognition = useRef<any>(null);
  const wakeRecognition = useRef<any>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  const messagesRef = useRef(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // ==================================
  // ANDROID APP LAUNCHER
  // ==================================

  const openYouTube = () => {
    const intent =
      "intent://www.youtube.com/#Intent;scheme=https;package=com.google.android.youtube;S.browser_fallback_url=https%3A%2F%2Fwww.youtube.com%2F;end";

    window.location.href = intent;
  };

  // ==================================
  // VOICE RESPONSE
  // ==================================

  const speak = useCallback(async (text: string) => {
    if (!voice) return;

    setSpeaking(true);

    try {
      const r = await fetch("/api/voice", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ text })
      });

      if (!r.ok) {
        throw new Error("Voice service unavailable");
      }

      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);

      audio.onended = () => {
        setSpeaking(false);
        URL.revokeObjectURL(url);
      };

      audio.onerror = () => {
        setSpeaking(false);
        URL.revokeObjectURL(url);
      };

      await audio.play();

    } catch {
      setSpeaking(false);
      setVoiceError("Voice response unavailable. Check your TTS API.");
    }
  }, [voice]);

  // ==================================
  // CHAT + COMMAND SYSTEM
  // ==================================

  const send = useCallback(async (text: string) => {
    const clean = text.trim();

    if (!clean || busyRef.current) return;

    // YouTube voice commands
    const youtubeCommand =
      /(?:open|launch|start|play)\s+youtube|youtube\s+(?:open|chalo|kholo|khol do)|youtube\s+(?:app|application)\s+(?:open|chalao)|(?:youtube|यूट्यूब)\s+(?:खोलो|खोल दो|चलाओ)/i;

    if (youtubeCommand.test(clean)) {
      setInput("");

      setMessages(m => [
        ...m,
        {
          role: "user",
          content: clean
        },
        {
          role: "assistant",
          content: "Opening YouTube. Please wait..."
        }
      ]);

      openYouTube();
      return;
    }

    setInput("");

    setMessages(m => [
      ...m,
      {
        role: "user",
        content: clean
      }
    ]);

    busyRef.current = true;
    setBusy(true);

    try {
      const r = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: clean,
          history: messagesRef.current.slice(-12)
        })
      });

      const data = await r.json();

      if (!r.ok) {
        throw new Error(data.error || "Request failed");
      }

      const answer =
        data.reply || "I couldn't form a response.";

      setMessages(m => [
        ...m,
        {
          role: "assistant",
          content: answer
        }
      ]);

      await speak(answer);

    } catch (e) {
      setMessages(m => [
        ...m,
        {
          role: "assistant",
          content: e instanceof Error
            ? e.message
            : "Something went wrong."
        }
      ]);

    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [speak]);

  // ==================================
  // PUSH TO TALK
  // ==================================

  const startPush = () => {
    if (busyRef.current) return;

    const SR =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SR) {
      setVoiceError(
        "Speech Recognition is not supported. Open ULTRON in Chrome."
      );
      return;
    }

    try {
      setVoiceError("");

      wakeRecognition.current?.stop();
      wakeRecognition.current = null;

      const rec = new SR();

      rec.lang = language;
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;

      recognition.current = rec;

      rec.onstart = () => {
        setListening(true);
        setVoiceError("");
      };

      rec.onresult = (e: any) => {
        let transcript = "";

        for (
          let i = e.resultIndex;
          i < e.results.length;
          i++
        ) {
          transcript += e.results[i][0].transcript;
        }

        setInput(transcript);

        const last =
          e.results[e.results.length - 1];

        if (last.isFinal && transcript.trim()) {
          setInput("");
          rec.stop();
          send(transcript);
        }
      };

      rec.onerror = (e: any) => {
        setListening(false);

        const errors: Record<string, string> = {
          "not-allowed":
            "Microphone permission denied by browser.",
          "no-speech":
            "No voice detected. Please try again.",
          "audio-capture":
            "Microphone not detected.",
          network:
            "Speech recognition network error.",
          aborted:
            "Voice recognition stopped."
        };

        setVoiceError(
          errors[e.error] || `Voice error: ${e.error}`
        );
      };

      rec.onend = () => {
        setListening(false);
      };

      rec.start();

    } catch (e) {
      setListening(false);

      setVoiceError(
        e instanceof Error
          ? e.message
          : "Could not start microphone."
      );
    }
  };

  const stopPush = () => {
    recognition.current?.stop();
    setListening(false);
  };

  // ==================================
  // WAKE PHRASE
  // ==================================

  useEffect(() => {
    if (!wake) return;

    const SR =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SR) {
      setWake(false);
      setVoiceError(
        "Wake phrase is not supported in this browser."
      );
      return;
    }

    const rec = new SR();

    rec.lang = language;
    rec.continuous = true;
    rec.interimResults = true;

    let active = true;

    rec.onresult = (e: any) => {
      let transcript = "";

      for (
        let i = e.resultIndex;
        i < e.results.length;
        i++
      ) {
        transcript += e.results[i][0].transcript;
      }

      const match =
        transcript.match(/hey\s+nexora/i);

      if (match && active) {
        active = false;
        setWake(false);
        rec.stop();

        const cleaned = transcript
          .replace(/hey\s+nexora/i, "")
          .trim();

        if (cleaned) {
          send(cleaned);
        } else {
          startPush();
        }
      }
    };

    rec.onerror = (e: any) => {
      if (e.error !== "aborted") {
        setVoiceError(
          `Wake phrase error: ${e.error}`
        );
      }
    };

    rec.onend = () => {
      if (active && wake) {
        try {
          rec.start();
        } catch {}
      }
    };

    wakeRecognition.current = rec;

    try {
      rec.start();
    } catch {}

    return () => {
      active = false;
      rec.onend = null;
      rec.stop();
      wakeRecognition.current = null;
    };
  }, [wake, language, send]);

  // ==================================
  // UI
  // ==================================

  return (
    <main className="shell">

      <header>
        <div className="brand">
          <div className="brandmark">U</div>

          <div>
            <b>ULTRON</b>
            <small>
              PERSONAL INTELLIGENCE SYSTEM
            </small>
          </div>
        </div>

        <div className="status">
          <i /> SYSTEM ONLINE
          <span>•</span> ENCRYPTED SESSION
        </div>
      </header>

      <section className="hero">

        <div
          className={`core-wrap ${
            speaking
              ? "speaking"
              : listening
              ? "listening"
              : ""
          }`}
        >
          <div className="orbit o1" />
          <div className="orbit o2" />

          <div className="core">
            <div className="core-inner">U</div>
          </div>
        </div>

        <div className="eyebrow">
          {speaking
            ? "ULTRON IS SPEAKING"
            : listening
            ? "LISTENING FOR YOUR COMMAND"
            : busy
            ? "PROCESSING REQUEST"
            : "AWAITING INPUT"}
        </div>

        <h1>
          Your intelligence.
          <br />
          <em>Amplified.</em>
        </h1>

        <p className="sub">
          Voice-first personal AI · Memory enabled · Tool-connected
        </p>

        <div className="controls">

          <button
            className={`mic ${
              listening ? "active" : ""
            }`}
            onClick={
              listening
                ? stopPush
                : startPush
            }
          >
            {listening ? <MicOff /> : <Mic />}

            <span>
              {listening
                ? "STOP LISTENING"
                : "PUSH TO TALK"}
            </span>
          </button>

          <button
            className={`wake ${
              wake ? "on" : ""
            }`}
            onClick={() => setWake(v => !v)}
          >
            <Radio size={16} />

            {wake
              ? "WAKE PHRASE ON"
              : "WAKE PHRASE OFF"}
          </button>

          <button
            className="iconbtn"
            title="Toggle voice"
            onClick={() => setVoice(v => !v)}
          >
            {voice ? <Volume2 /> : <VolumeX />}
          </button>

        </div>

        <div style={{ marginTop: 15 }}>
          <select
            value={language}
            onChange={e =>
              setLanguage(e.target.value)
            }
            disabled={listening || wake}
            style={{
              padding: 10,
              borderRadius: 8,
              background: "#171717",
              color: "white"
            }}
          >
            <option value="en-IN">
              English (India)
            </option>

            <option value="hi-IN">
              Hindi (India)
            </option>
          </select>
        </div>

        {voiceError && (
          <p
            style={{
              color: "#ff7777",
              marginTop: 12
            }}
          >
            {voiceError}
          </p>
        )}

      </section>

      <section className="workspace">

        <div className="chat panel">

          <div className="panelhead">
            <span>CONVERSATION</span>
            <span className="live">● LIVE</span>
          </div>

          <div className="messages">

            {messages.map((m, i) => (
              <div
                className={`message ${m.role}`}
                key={i}
              >
                <label>
                  {m.role === "assistant"
                    ? "ULTRON"
                    : "YOU"}
                </label>

                <p>{m.content}</p>
              </div>
            ))}

            {busy && (
              <div className="typing">
                ULTRON IS THINKING
                <span>···</span>
              </div>
            )}

            <div ref={endRef} />

          </div>

          <form
            className="composer"
            onSubmit={e => {
              e.preventDefault();
              send(input);
            }}
          >
            <input
              value={input}
              onChange={e =>
                setInput(e.target.value)
              }
              placeholder="Ask Ultron anything..."
            />

            <button
              disabled={!input.trim() || busy}
            >
              <Send size={18} />
            </button>
          </form>

        </div>

        <aside className="side">

          <div className="panel">

            <div className="panelhead">
              CONNECTED CAPABILITIES
            </div>

            <div className="cap">
              <Youtube />

              <div>
                <b>YouTube Intelligence</b>
                <small>
                  Channel stats · comments · ideas
                </small>
              </div>

              <i />
            </div>

            <div className="cap">
              <CalendarDays />

              <div>
                <b>Google Calendar</b>
                <small>
                  Meetings · scheduling
                </small>
              </div>

              <i />
            </div>

            <div className="cap">
              <TrendingUp />

              <div>
                <b>Market Snapshot</b>
                <small>
                  Quotes · informational analysis
                </small>
              </div>

              <i />
            </div>

            <div className="cap">
              <Brain />

              <div>
                <b>Long-term Memory</b>
                <small>
                  Personal facts · recall
                </small>
              </div>

              <i />
            </div>

          </div>

          <div className="panel privacy">
            <ShieldCheck />

            <div>
              <b>Private by design</b>

              <small>
                API keys stay server-side. Memory is stored for this app account only when configured.
              </small>
            </div>
          </div>

        </aside>

      </section>

      <footer>
        ULTRON CORE v1.0
        <span>BUILT FOR PERSONAL USE</span>
      </footer>

    </main>
  );
}
