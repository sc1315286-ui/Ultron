          "use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Mic, MicOff, Send, Volume2, VolumeX, Brain, Youtube,
  TrendingUp, ShieldCheck, Radio
} from "lucide-react";

type Msg = {
  role: "user" | "assistant";
  content: string;
};

type RecognitionEvent = any;

declare global {
  interface Window {
    SpeechRecognition?: any;
    webkitSpeechRecognition?: any;
  }
}

// =====================================
// ULTRON CONFIGURATION
// =====================================

const AI_NAME = "ULTRON";

const WAKE_RE =
  /\b(?:hey|hello|hi|wake up|ok|okay)\s+(?:ultron|ultra|nexora|next ora|next ra|nixora)\b|\b(?:ultron|ultra|nexora|next ora|next ra)\b/i;

const WAKE_LINES = [
  "Haan ji jaan, main sun rahi hoon. Boliye, kya help chahiye?",
  "Ji, main ready hoon jaan. Aap bataiye, kya karna hai?",
  "Arey haan, boliye. Main sun rahi hoon jaan.",
  "Achha ji, bataiye. Kya baat hai?",
  "Main yahin hoon jaan. Aap apni baat kahiye."
];

// =====================================
// COMMAND DETECTION
// =====================================

function isYouTubeRequest(text: string) {
  return (
    /(?:open|launch|start|play)\s+(?:the\s+)?youtube/i.test(text) ||
    /youtube\s+(?:open|kholo|khol\s+do|chalao|start|launch)/i.test(text) ||
    /(?:youtube|you tube)\s+(?:app\s+)?(?:open|kholo|chalao)/i.test(text) ||
    /(?:open|kholo|chalao)\s+(?:youtube|you tube)/i.test(text)
  );
}

function isSearchRequest(text: string) {
  return (
    /\b(search|find|latest|news|weather|price|stock|who is|what happened|check|google)\b/i.test(text) ||
    /search karo|search kar|dhundo|dhundho|khojo|pata karo|maloom karo|latest batao|news batao|check karo/i.test(text)
  );
}

function getSearchAnnouncement(text: string) {
  if (/weather|mausam/i.test(text)) {
    return "Ek minute jaan, main abhi weather ki information check kar rahi hoon.";
  }

  if (/news|khabar/i.test(text)) {
    return "Achha, main abhi latest news search kar rahi hoon jaan.";
  }

  if (/stock|share|price|market/i.test(text)) {
    return "Rukiye jaan, main iska latest market data check kar rahi hoon.";
  }

  if (/youtube/i.test(text)) {
    return "Ek minute jaan, main YouTube se related information check kar rahi hoon.";
  }

  return "Ek minute jaan, main aapke liye information search kar rahi hoon.";
}

// =====================================
// MAIN COMPONENT
// =====================================

export default function Home() {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      content: "Hey! Main ULTRON hoon. Boliye jaan, aaj main aapki kya help kar sakti hoon?"
    }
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

  const restartTimerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const messagesRef = useRef<Msg[]>(messages);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    voiceRef.current = voice;
  }, [voice]);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, busy]);

  // =====================================
  // MESSAGE HELPERS
  // =====================================

  const addAssistant = useCallback((content: string) => {
    setMessages(prev => [
      ...prev,
      { role: "assistant", content }
    ]);
  }, []);

  // =====================================
  // FUNCTION REFERENCES
  // =====================================

  const scheduleRestartRef = useRef<(delay?: number) => void>(() => {});
  const speakRef = useRef<(text: string) => Promise<void>>(async () => {});
  const sendMessageRef = useRef<(text: string) => Promise<void>>(async () => {});

  // =====================================
  // STOP RECOGNITION
  // =====================================

  const stopRecognition = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
    }

    restartTimerRef.current = null;
    shouldListenRef.current = false;

    try {
      recognitionRef.current?.stop();
    } catch {}

    setListening(false);
  }, []);

  // =====================================
  // SPEAK ENGINE
  // =====================================

  const speak = useCallback(async (text: string) => {
    if (!voiceRef.current || !text.trim()) return;

    speakingRef.current = true;
    setSpeaking(true);

    try {
      try {
        recognitionRef.current?.stop();
      } catch {}

      recognitionRef.current = null;

      const response = await fetch("/api/voice", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ text })
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));

        throw new Error(
          data.error ||
          data.details ||
          `Voice API error ${response.status}`
        );
      }

      const blob = await response.blob();

      if (!blob.size) {
        throw new Error("Voice audio empty mila.");
      }

      const url = URL.createObjectURL(blob);

      const audio = new Audio(url);
      audioRef.current = audio;

      await new Promise<void>((resolve, reject) => {
        audio.onended = () => resolve();

        audio.onerror = () => {
          reject(new Error("Audio playback fail ho gaya."));
        };

        audio.play().catch(reject);
      });

      URL.revokeObjectURL(url);

    } catch (error: any) {
      setVoiceError(
        error?.message || "Voice response unavailable."
      );
    } finally {
      speakingRef.current = false;
      setSpeaking(false);

      if (
        wakeEnabledRef.current &&
        shouldListenRef.current &&
        !busyRef.current
      ) {
        scheduleRestartRef.current(650);
      }
    }
  }, []);

  speakRef.current = speak;

  // =====================================
  // RECOGNITION ENGINE
  // =====================================

  const startRecognition = useCallback(() => {
    if (
      !wakeEnabledRef.current ||
      !shouldListenRef.current ||
      busyRef.current ||
      speakingRef.current
    ) {
      return;
    }

    if (
      document.visibilityState !== "visible" ||
      restartingRef.current
    ) {
      return;
    }

    const SR =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SR) {
      setVoiceError(
        "Is browser mein voice recognition support nahi hai. Android Chrome use kijiye."
      );
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}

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

        for (
          let i = event.resultIndex;
          i < event.results.length;
          i++
        ) {
          if (event.results[i].isFinal) {
            finalText += ` ${event.results[i][0].transcript}`;
          }
        }

        const transcript = finalText.trim();

        if (!transcript) return;

        // Wake phrase mode
        if (!commandModeRef.current) {
          const match = transcript.match(WAKE_RE);

          if (!match) return;

          const remainder = transcript
            .slice((match.index || 0) + match[0].length)
            .trim();

          commandModeRef.current = true;
          setCommandMode(true);

          try {
            rec.stop();
          } catch {}

          recognitionRef.current = null;

          if (remainder) {
            void sendMessageRef.current(remainder);
          } else {
            const line =
              WAKE_LINES[
                Math.floor(Math.random() * WAKE_LINES.length)
              ];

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

          try {
            rec.stop();
          } catch {}

          recognitionRef.current = null;

          void sendMessageRef.current(transcript);
        }
      };

      rec.onerror = (event: any) => {
        restartingRef.current = false;
        setListening(false);

        if (
          event.error === "not-allowed" ||
          event.error === "service-not-allowed"
        ) {
          setVoiceError(
            "Microphone permission allow kijiye. Browser site settings mein Microphone ON karein."
          );

          wakeEnabledRef.current = false;
          shouldListenRef.current = false;

          setWake(false);

        } else if (
          event.error !== "aborted" &&
          event.error !== "no-speech"
        ) {
          setVoiceError(
            `Voice recognition issue: ${event.error}. Dobara try kar rahi hoon.`
          );
        }
      };

      rec.onend = () => {
        restartingRef.current = false;
        setListening(false);

        if (
          wakeEnabledRef.current &&
          shouldListenRef.current &&
          !busyRef.current &&
          !speakingRef.current
        ) {
          scheduleRestartRef.current(700);
        }
      };

      rec.start();

    } catch {
      restartingRef.current = false;
      setListening(false);

      setVoiceError(
        "Microphone start nahi hua. Page reload karke permission check kijiye."
      );

      if (
        wakeEnabledRef.current &&
        shouldListenRef.current
      ) {
        scheduleRestartRef.current(1800);
      }
    }
  }, [language, addAssistant]);

  // =====================================
  // RESTART TIMER
  // =====================================

  scheduleRestartRef.current = (delay = 600) => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
    }

    restartTimerRef.current = setTimeout(() => {
      if (
        wakeEnabledRef.current &&
        shouldListenRef.current &&
        !busyRef.current &&
        !speakingRef.current
      ) {
        startRecognition();
      }
    }, delay);
  };

  // =====================================
  // YOUTUBE ACTION
  // =====================================

  const openYouTube = useCallback(() => {
    const intent =
      "intent://www.youtube.com/#Intent;scheme=https;package=com.google.android.youtube;S.browser_fallback_url=https%3A%2F%2Fwww.youtube.com%2F;end";

    window.location.href = intent;
  }, []);

  // =====================================
  // MAIN MESSAGE HANDLER
  // =====================================

  const send = useCallback(async (rawText: string) => {
    const clean = rawText.trim();

    if (!clean || busyRef.current) return;

    setInput("");

    // Save user message
    setMessages(prev => [
      ...prev,
      {
        role: "user",
        content: clean
      }
    ]);

    // =================================
    // YOUTUBE COMMAND
    // =================================

    if (isYouTubeRequest(clean)) {
      const announcement =
        "Achha ji, main abhi YouTube open kar rahi hoon.";

      addAssistant(announcement);

      if (wakeEnabledRef.current) {
        commandModeRef.current = false;
        setCommandMode(false);
        shouldListenRef.current = false;
      }

      // First speak, then execute action
      await speak(announcement);

      // Small pause after announcement
      await new Promise(resolve => setTimeout(resolve, 350));

      openYouTube();

      return;
    }

    // =================================
    // NORMAL CHAT / SEARCH
    // =================================

    const history = [
      ...messagesRef.current,
      {
        role: "user" as const,
        content: clean
      }
    ].slice(-10);

    busyRef.current = true;
    setBusy(true);

    commandModeRef.current = false;
    setCommandMode(false);

    try {
      // Search announcement before search
      if (isSearchRequest(clean)) {
        const preface = getSearchAnnouncement(clean);

        addAssistant(preface);

        // Wait until voice announcement finishes
        await speak(preface);

        await new Promise(resolve => setTimeout(resolve, 250));
      }

      // Call AI API
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          message: clean,
          history
        })
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error || "Chat API request fail ho gayi."
        );
      }

      const answer = String(
        data.reply ||
        "Main abhi iska jawab nahi de pa rahi hoon."
      );

      addAssistant(answer);

      // Speak final response
      await speak(answer);

    } catch (error: any) {
      const message =
        error?.message || "Kuch technical problem aa gayi.";

      addAssistant(message);

      await speak(message);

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

  // =====================================
  // ENABLE WAKE MODE
  // =====================================

  const enableWake = useCallback(async () => {
    const SR =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SR) {
      setVoiceError(
        "Android Chrome mein is feature ko try kijiye; is browser mein Speech Recognition available nahi hai."
      );
      return;
    }

    try {
      const stream =
        await navigator.mediaDevices.getUserMedia({
          audio: true
        });

      stream.getTracks().forEach(track => track.stop());

      wakeEnabledRef.current = true;
      shouldListenRef.current = true;

      commandModeRef.current = false;

      setCommandMode(false);
      setVoiceError("");
      setWake(true);

      scheduleRestartRef.current(250);

    } catch {
      setVoiceError(
        "Microphone permission nahi mili. Site settings mein microphone allow kijiye."
      );
    }
  }, []);

  // =====================================
  // DISABLE WAKE MODE
  // =====================================

  const disableWake = useCallback(() => {
    wakeEnabledRef.current = false;
    shouldListenRef.current = false;
    commandModeRef.current = false;

    setWake(false);
    setCommandMode(false);

    stopRecognition();
  }, [stopRecognition]);

  // =====================================
  // VISIBILITY HANDLING
  // =====================================

  useEffect(() => {
    const onVisibility = () => {
      if (
        document.visibilityState === "visible" &&
        wakeEnabledRef.current &&
        shouldListenRef.current
      ) {
        scheduleRestartRef.current(500);

      } else if (
        document.visibilityState !== "visible"
      ) {
        try {
          recognitionRef.current?.stop();
        } catch {}
      }
    };

    document.addEventListener(
      "visibilitychange",
      onVisibility
    );

    return () => {
      document.removeEventListener(
        "visibilitychange",
        onVisibility
      );

      if (restartTimerRef.current) {
        clearTimeout(restartTimerRef.current);
      }

      try {
        recognitionRef.current?.stop();
      } catch {}

      try {
        audioRef.current?.pause();
      } catch {}
    };
  }, []);

  // =====================================
  // MANUAL MICROPHONE
  // =====================================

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

    commandModeRef.current = true;
    setCommandMode(true);

  }, [
    wake,
    listening,
    disableWake,
    stopRecognition,
    enableWake
  ]);

  // =====================================
  // UI
  // =====================================

  return (
    <main className="shell">

      <header>
        <div className="brand">
          <div className="brandmark">U</div>

          <div>
            <b>{AI_NAME}</b>
            <small>PERSONAL AI ASSISTANT</small>
          </div>
        </div>

        <div className="status">
          <i />
          SYSTEM ONLINE
          <span>•</span>
          VOICE READY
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
            ? commandMode
              ? "LISTENING FOR COMMAND"
              : "LISTENING FOR WAKE WORD"
            : busy
            ? "PROCESSING REQUEST"
            : wake
            ? "WAKE MODE ENABLED"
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
            onClick={() => void manualListen()}
          >
            {listening ? <MicOff /> : <Mic />}

            <span>
              {wake
                ? "TURN OFF LISTENING"
                : "START LISTENING"}
            </span>
          </button>

          <button
            className={`wake ${wake ? "on" : ""}`}
            onClick={() =>
              wake
                ? disableWake()
                : void enableWake()
            }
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

        <p
          style={{
            marginTop: 12,
            color: "#aaa",
            fontSize: 12
          }}
        >
          Wake phrase: "Hey ULTRON" · "Wake up ULTRON"
        </p>

        {voiceError && (
          <p
            style={{
              color: "#ff7777",
              marginTop: 12,
              maxWidth: 600,
              overflowWrap: "anywhere"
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

            {messages.map((message, index) => (
              <div
                className={`message ${message.role}`}
                key={index}
              >
                <label>
                  {message.role === "assistant"
                    ? AI_NAME
                    : "YOU"}
                </label>

                <p>{message.content}</p>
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
            onSubmit={event => {
              event.preventDefault();
              void send(input);
            }}
          >
            <input
              value={input}
              onChange={event =>
                setInput(event.target.value)
              }
              placeholder="ULTRON se kuch bhi poochhiye..."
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
                API keys stay server-side.
                Memory is stored only when configured.
              </small>
            </div>
          </div>

        </aside>

      </section>

      <footer>
        ULTRON CORE v3.0
        <span>CONVERSATIONAL VOICE UPDATE</span>
      </footer>

    </main>
  );
}
