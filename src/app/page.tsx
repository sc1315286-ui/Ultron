"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import {
  Mic,
  MicOff,
  Send,
  Volume2,
  VolumeX,
  Brain,
  Youtube,
  TrendingUp,
  ShieldCheck,
  Radio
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

// NEXORA WAKE-UP REPLIES
const wakeReplies = [
  "अरे वाह! NEXORA को याद किया आपने? बताइए, क्या करना है?",
  "जी, मैं सुन रही हूँ। बोलिए, आपका क्या command है?",
  "ओहो! Wake word मिल गया। बताइए, क्या मदद चाहिए?",
  "हाँ जी, NEXORA तैयार है। बोलिए!",
  "अरे, बुलाया आपने? बताइए ना, क्या करना है?",
  "जी हुज़ूर! आपकी NEXORA online है।"
];

export default function Home() {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      content: "NEXORA online. Say Wake up Nexora or Hey Nexora."
    }
  ]);

  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [wake, setWake] = useState(false);
  const [commandMode, setCommandMode] = useState(false);
  const [busy, setBusy] = useState(false);

  const [voice, setVoice] = useState(true);
  const [language, setLanguage] = useState("en-IN");
  const [voiceError, setVoiceError] = useState("");

  const recognition = useRef<any>(null);
  const wakeRecognition = useRef<any>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const busyRef = useRef(false);
  const wakeRef = useRef(false);
  const commandRef = useRef(false);
  const voiceRef = useRef(true);
  const messagesRef = useRef(messages);

  const retryCount = useRef(0);
  const restartTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const manualMode = useRef(false);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    wakeRef.current = wake;
  }, [wake]);

  useEffect(() => {
    voiceRef.current = voice;
  }, [voice]);

  useEffect(() => {
    endRef.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [messages]);

  // YOUTUBE
  const openYouTube = () => {
    const intent =
      "intent://www.youtube.com/#Intent;scheme=https;package=com.google.android.youtube;S.browser_fallback_url=https%3A%2F%2Fwww.youtube.com%2F;end";

    window.location.href = intent;
  };

  // ELEVENLABS VOICE
  const speak = useCallback(async (text: string) => {
    if (!voiceRef.current) return;

    setSpeaking(true);
    setVoiceError("");

    let audioUrl = "";

    try {
      const r = await fetch("/api/voice", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ text })
      });

      if (!r.ok) {
        let details = "";

        try {
          const data = await r.json();
          details = data.details || data.error || "Unknown API error";
        } catch {
          details = await r.text();
        }

        throw new Error(
          `ElevenLabs Error (${r.status}): ${details}`
        );
      }

      const blob = await r.blob();

      if (!blob.size) {
        throw new Error("Empty audio received.");
      }

      audioUrl = URL.createObjectURL(blob);

      const audio = new Audio(audioUrl);

      await new Promise<void>((resolve, reject) => {
        audio.onended = () => resolve();

        audio.onerror = () => {
          reject(new Error("Audio playback failed."));
        };

        audio.play().catch(reject);
      });

    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unknown voice error";

      console.error("NEXORA TTS ERROR:", message);
      setVoiceError(message);

    } finally {
      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }

      setSpeaking(false);
    }
  }, []);

  // RANDOM WAKE-UP REPLY
  const speakWakeReply = useCallback(() => {
    const reply =
      wakeReplies[
        Math.floor(Math.random() * wakeReplies.length)
      ];

    setMessages(m => [
      ...m,
      {
        role: "assistant",
        content: reply
      }
    ]);

    void speak(reply);
  }, [speak]);

  // SEND MESSAGE
  const send = useCallback(async (text: string) => {
    const clean = text.trim();

    if (!clean || busyRef.current) return;

    const youtubeCommand =
      /(?:open|launch|start|play)\s+youtube|youtube\s+(?:open|chalo|kholo|khol do)|youtube\s+(?:app|application)\s+(?:open|chalao)|(?:youtube|यूट्यूब)\s+(?:खोलो|खोल दो|चलाओ)/i;

    if (youtubeCommand.test(clean)) {
      setInput("");

      setMessages(m => [
        ...m,
        { role: "user", content: clean },
        {
          role: "assistant",
          content: "YouTube खोल रही हूँ। Please wait..."
        }
      ]);

      setCommandMode(false);
      commandRef.current = false;

      openYouTube();

      return;
    }

    setInput("");

    setMessages(m => [
      ...m,
      { role: "user", content: clean }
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
        throw new Error(data.error || "Chat API failed");
      }

      const answer =
        data.reply || "मैं इसका जवाब अभी नहीं दे पा रही हूँ।";

      setMessages(m => [
        ...m,
        {
          role: "assistant",
          content: answer
        }
      ]);

      await speak(answer);

    } catch (error) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Something went wrong.";

      setMessages(m => [
        ...m,
        {
          role: "assistant",
          content: errorMessage
        }
      ]);

    } finally {
      busyRef.current = false;
      setBusy(false);
      setCommandMode(false);
      commandRef.current = false;
    }
  }, [speak]);

  // MANUAL MICROPHONE
  const startPush = () => {
    if (busyRef.current) return;

    const SR =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SR) {
      setVoiceError(
        "Speech recognition is not supported. Open Chrome."
      );
      return;
    }

    try {
      manualMode.current = true;
      setVoiceError("");

      try {
        wakeRecognition.current?.stop();
      } catch {}

      const rec = new SR();

      rec.lang = language;
      rec.continuous = false;
      rec.interimResults = true;

      recognition.current = rec;

      rec.onstart = () => setListening(true);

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

        const last = e.results[e.results.length - 1];

        if (last.isFinal && transcript.trim()) {
          rec.stop();
          setInput("");
          manualMode.current = false;
          send(transcript);
        }
      };

      rec.onerror = (e: any) => {
        setListening(false);

        if (
          e.error === "aborted" ||
          e.error === "no-speech"
        ) {
          return;
        }

        setVoiceError(`Microphone error: ${e.error}`);
      };

      rec.onend = () => {
        setListening(false);
        manualMode.current = false;
      };

      rec.start();

    } catch {
      manualMode.current = false;
      setListening(false);
      setVoiceError("Could not start microphone.");
    }
  };

  const stopPush = () => {
    manualMode.current = false;

    try {
      recognition.current?.stop();
    } catch {}

    setListening(false);
  };

  // AUTOMATIC WAKE LISTENER
  useEffect(() => {
    if (!wake || busy || speaking) return;

    const SR =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SR) {
      setVoiceError(
        "Speech Recognition is not supported in this browser."
      );

      setWake(false);
      return;
    }

    let active = true;
    let rec: any = null;

    const clearRestart = () => {
      if (restartTimer.current) {
        clearTimeout(restartTimer.current);
        restartTimer.current = null;
      }
    };

    const startListener = () => {
      if (
        !active ||
        !wakeRef.current ||
        busyRef.current ||
        document.visibilityState !== "visible"
      ) {
        return;
      }

      try {
        rec = new SR();

        rec.lang = language;
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;

        wakeRecognition.current = rec;

        rec.onstart = () => {
          retryCount.current = 0;
          setListening(true);
          setVoiceError("");
        };

        rec.onresult = (e: any) => {
          for (
            let i = e.resultIndex;
            i < e.results.length;
            i++
          ) {
            if (!e.results[i].isFinal) continue;

            const transcript =
              e.results[i][0].transcript.trim();

            if (!transcript) continue;

            if (!commandRef.current) {
              const match = transcript.match(
                /(?:wake\s+up\s+nexora|hey\s+nexora)/i
              );

              if (match) {
                const remaining = transcript
                  .slice(match.index! + match[0].length)
                  .trim();

                commandRef.current = true;
                setCommandMode(true);

                if (remaining) {
                  rec.stop();
                  send(remaining);
                } else {
                  speakWakeReply();
                }
              }
            } else {
              rec.stop();
              send(transcript);
            }
          }
        };

        rec.onerror = (e: any) => {
          if (!active) return;

          setListening(false);

          if (e.error === "not-allowed") {
            setVoiceError(
              "Microphone permission denied. Allow microphone in Chrome."
            );

            setWake(false);
            return;
          }

          if (e.error === "network") {
            setVoiceError(
              "Speech service network error. Retrying..."
            );

            retryCount.current++;
          }
        };

        rec.onend = () => {
          setListening(false);

          if (
            !active ||
            !wakeRef.current ||
            busyRef.current
          ) {
            return;
          }

          clearRestart();

          const delay = Math.min(
            1000 * Math.pow(2, retryCount.current),
            10000
          );

          restartTimer.current = setTimeout(() => {
            startListener();
          }, delay);
        };

        rec.start();

      } catch {
        setListening(false);

        if (active && wakeRef.current) {
          retryCount.current++;

          restartTimer.current = setTimeout(
            startListener,
            Math.min(1000 * retryCount.current, 10000)
          );
        }
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        clearRestart();
        startListener();
      } else {
        try {
          rec?.stop();
        } catch {}
      }
    };

    document.addEventListener(
      "visibilitychange",
      onVisibilityChange
    );

    startListener();

    return () => {
      active = false;
      clearRestart();

      document.removeEventListener(
        "visibilitychange",
        onVisibilityChange
      );

      if (rec) {
        rec.onend = null;

        try {
          rec.stop();
        } catch {}
      }

      if (wakeRecognition.current === rec) {
        wakeRecognition.current = null;
      }

      setListening(false);
    };
  }, [
    wake,
    busy,
    speaking,
    language,
    send,
    speakWakeReply
  ]);

  // UI
  return (
    <main className="shell">

      <header>
        <div className="brand">
          <div className="brandmark">N</div>

          <div>
            <b>NEXORA</b>
            <small>PERSONAL AI ASSISTANT</small>
          </div>
        </div>

        <div className="status">
          <i /> SYSTEM ONLINE
          <span>•</span> ENCRYPTED SESSION
        </div>
      </header>

      <section className="hero">

        <div className={`core-wrap ${
          speaking ? "speaking" : listening ? "listening" : ""
        }`}>
          <div className="orbit o1" />
          <div className="orbit o2" />

          <div className="core">
            <div className="core-inner">N</div>
          </div>
        </div>

        <div className="eyebrow">
          {speaking
            ? "NEXORA IS SPEAKING"
            : listening
            ? commandMode
              ? "LISTENING FOR COMMAND"
              : "LISTENING FOR WAKE WORD"
            : busy
            ? "PROCESSING REQUEST"
            : wake
            ? "RECONNECTING..."
            : "AWAITING INPUT"}
        </div>

        <h1>
          Your intelligence.
          <br />
          <em>Amplified.</em>
        </h1>

        <p className="sub">
          Female AI Voice · Memory enabled · Tool-connected
        </p>

        <div className="controls">

          <button
            className={`mic ${listening ? "active" : ""}`}
            onClick={() => {
              if (wake) {
                setWake(false);
                setTimeout(startPush, 500);
              } else if (listening) {
                stopPush();
              } else {
                startPush();
              }
            }}
          >
            {listening ? <MicOff /> : <Mic />}

            <span>
              {listening
                ? "STOP LISTENING"
                : "PUSH TO TALK"}
            </span>
          </button>

          <button
            className={`wake ${wake ? "on" : ""}`}
            onClick={() => {
              setVoiceError("");
              retryCount.current = 0;
              commandRef.current = false;
              setCommandMode(false);
              setWake(v => !v);
            }}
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
            onChange={e => setLanguage(e.target.value)}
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
          <p style={{
            color: "#ff7777",
            marginTop: 12,
            maxWidth: 600,
            overflowWrap: "anywhere"
          }}>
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
                    ? "NEXORA"
                    : "YOU"}
                </label>

                <p>{m.content}</p>
              </div>
            ))}

            {busy && (
              <div className="typing">
                NEXORA IS THINKING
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
              onChange={e => setInput(e.target.value)}
              placeholder="Ask Nexora anything..."
            />

            <button disabled={!input.trim() || busy}>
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
                API keys stay server-side. Memory is stored
                for this app account only when configured.
              </small>
            </div>
          </div>

        </aside>
      </section>

      <footer>
        NEXORA CORE v1.0
        <span>BUILT FOR PERSONAL USE</span>
      </footer>

    </main>
  );
}
