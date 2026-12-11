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
  Radio,
  Search,
  Sparkles,
  MessageCircle,
  Activity,
  Globe,
  Zap,
} from "lucide-react";

type Msg = {
  role: "user" | "assistant";
  content: string;
};

type AIResponse = {
  text?: string;
  spokenText?: string;
  error?: string;
};

declare global {
  interface Window {
    SpeechRecognition?: any;
    webkitSpeechRecognition?: any;
  }
}

const AI_NAME = "ULTRON";

const WAKE_RE =
  /(?:hey|hello|hi|wake up|ok|okay|hey there)\s*(?:ultron|nexora|nixora)|(?:ultron|nexora|nixora)\s*(?:wake up|are you there)/i;

const WAKE_LINES = [
  {
    text: "Haan ji, main sun rahi hoon. Aap boliye.",
    spokenText: "हाँ जी, मैं सुन रही हूँ। आप बोलिए।",
  },
  {
    text: "Ji, main ready hoon. Bataiye kya karna hai?",
    spokenText: "जी, मैं तैयार हूँ। बताइए, क्या करना है?",
  },
  {
    text: "Haan, boliye. Main aapki baat sun rahi hoon.",
    spokenText: "हाँ, बोलिए। मैं आपकी बात सुन रही हूँ।",
  },
  {
    text: "Main yahin hoon. Aap bataiye.",
    spokenText: "मैं यहीं हूँ। आप बताइए।",
  },
];

function isYouTubeRequest(text: string) {
  return (
    /\b(open|launch|start|kholo|chalao)\b.*\byoutube\b/i.test(text) ||
    /\byoutube\b.*\b(open|kholo|launch|start)\b/i.test(text)
  );
}

function isSearchRequest(text: string) {
  return /\b(search|google|find|look up|dhundo|search karo|khojo)\b/i.test(
    text
  );
}

function getSearchAnnouncement(text: string) {
  if (text.toLowerCase().includes("youtube")) {
    return {
      text: "Theek hai, main YouTube par search kar rahi hoon.",
      spokenText: "ठीक है, मैं यूट्यूब पर खोज रही हूँ।",
    };
  }

  return {
    text: "Ek second, main aapke liye search kar rahi hoon.",
    spokenText: "एक सेकंड, मैं आपके लिए खोज रही हूँ।",
  };
}

function getRandomWakeLine() {
  return WAKE_LINES[Math.floor(Math.random() * WAKE_LINES.length)];
}

/* FEMALE AI AVATAR */

function Avatar({
  speaking,
  listening,
}: {
  speaking: boolean;
  listening: boolean;
}) {
  return (
    <div
      className={`avatar-stage ${
        speaking ? "avatar-speaking" : ""
      } ${listening ? "avatar-listening" : ""}`}
    >
      <div className="avatar-aura" />
      <div className="avatar-ring avatar-ring-one" />
      <div className="avatar-ring avatar-ring-two" />

      <svg
        className="avatar-art"
        viewBox="0 0 320 390"
        role="img"
        aria-label="ULTRON female AI avatar"
      >
        <defs>
          <linearGradient id="hair" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ff9ba8" />
            <stop offset="45%" stopColor="#8e1734" />
            <stop offset="100%" stopColor="#210814" />
          </linearGradient>

          <linearGradient id="skin" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#ffe0d8" />
            <stop offset="100%" stopColor="#c98283" />
          </linearGradient>

          <linearGradient id="clothes" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#35101e" />
            <stop offset="100%" stopColor="#09090e" />
          </linearGradient>
        </defs>

        {/* Hair behind face */}
        <path
          d="M56 178 C35 66 94 18 164 23 C250 20 290 92 270 210 L286 345 L36 345 Z"
          fill="url(#hair)"
          stroke="#ff536c"
          strokeWidth="2"
        />

        {/* Neck */}
        <path
          d="M127 260 L125 315 L196 315 L190 257"
          fill="url(#skin)"
        />

        {/* Body */}
        <path
          d="M47 390 C51 318 91 293 129 290 L190 290 C235 300 272 330 280 390 Z"
          fill="url(#clothes)"
          stroke="#ff405d"
          strokeWidth="2"
        />

        {/* Face */}
        <path
          d="M83 133 C83 76 112 54 163 54 C216 54 239 91 236 153 L225 225 C216 271 191 290 160 290 C127 290 101 268 91 225 Z"
          fill="url(#skin)"
        />

        {/* Hair sides */}
        <path
          d="M82 163 C60 91 96 29 161 25 C218 23 265 68 251 150 C231 115 222 91 221 69 C185 91 130 94 95 85 C97 119 92 143 82 163 Z"
          fill="url(#hair)"
        />

        <path
          d="M84 150 C58 193 68 267 98 305 L108 262 L99 189 Z"
          fill="#64152b"
        />

        <path
          d="M236 148 C266 191 251 270 225 310 L213 263 L226 186 Z"
          fill="#64152b"
        />

        {/* Eyebrows */}
        <path
          d="M106 151 Q129 137 145 151"
          fill="none"
          stroke="#5b2530"
          strokeWidth="5"
          strokeLinecap="round"
        />

        <path
          d="M176 151 Q198 137 216 151"
          fill="none"
          stroke="#5b2530"
          strokeWidth="5"
          strokeLinecap="round"
        />

        {/* Eyes */}
        <g className="avatar-eyes">
          <ellipse cx="126" cy="174" rx="17" ry="10" fill="#fff" />
          <ellipse cx="194" cy="174" rx="17" ry="10" fill="#fff" />

          <ellipse cx="127" cy="174" rx="7" ry="9" fill="#54202e" />
          <ellipse cx="194" cy="174" rx="7" ry="9" fill="#54202e" />

          <circle cx="129" cy="171" r="2.5" fill="#fff" />
          <circle cx="196" cy="171" r="2.5" fill="#fff" />
        </g>

        {/* Nose */}
        <path
          d="M159 181 L153 209 Q160 216 168 209"
          fill="none"
          stroke="#b36b70"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Idle lips */}
        <path
          className="avatar-mouth-idle"
          d="M142 237 Q160 247 178 237"
          fill="none"
          stroke="#8d3049"
          strokeWidth="4"
          strokeLinecap="round"
        />

        {/* Animated mouth */}
        <ellipse
          className="avatar-mouth-open"
          cx="160"
          cy="239"
          rx="12"
          ry="3"
          fill="#541021"
        />

        {/* Hair front */}
        <path
          d="M82 124 C87 50 128 24 174 29 C140 55 122 88 121 126 C107 111 94 109 82 124 Z"
          fill="#35101f"
        />

        <path
          d="M177 32 C225 39 250 77 239 133 C225 104 207 84 185 74 Z"
          fill="#4e1025"
        />

        {/* Glowing collar */}
        <path
          d="M107 305 L160 333 L213 305"
          fill="none"
          stroke="#ff405d"
          strokeWidth="3"
        />
      </svg>

      <div className="avatar-name">
        <span className="avatar-dot" />
        ULTRON AVATAR
      </div>
    </div>
  );
}

export default function Home() {
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      content:
        "Hey! Main ULTRON hoon. Boliye, main aapki kya help kar sakti hoon?",
    },
  ]);

  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [wake, setWake] = useState(false);
  const [commandMode, setCommandMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [voice, setVoice] = useState(true);
  const [voiceError, setVoiceError] = useState("");

  const recognitionRef = useRef<any>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const wakeRef = useRef(false);
  const commandModeRef = useRef(false);
  const busyRef = useRef(false);
  const speakingRef = useRef(false);
  const voiceRef = useRef(true);
  const listeningRef = useRef(false);

  const restartTimerRef = useRef<any>(null);
  const messagesRef = useRef<Msg[]>(messages);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    wakeRef.current = wake;
  }, [wake]);

  useEffect(() => {
    commandModeRef.current = commandMode;
  }, [commandMode]);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    speakingRef.current = speaking;
  }, [speaking]);

  useEffect(() => {
    voiceRef.current = voice;
  }, [voice]);

  useEffect(() => {
    listeningRef.current = listening;
  }, [listening]);

  const addAssistant = useCallback((content: string) => {
    setMessages((previous) => [
      ...previous,
      { role: "assistant", content },
    ]);
  }, []);

  const stopRecognition = useCallback(() => {
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }

    try {
      recognitionRef.current?.stop();
    } catch {}

    setListening(false);
    listeningRef.current = false;
  }, []);

  /* ELEVENLABS VOICE */

  const speak = useCallback(async (spokenText: string) => {
    if (!spokenText || !voiceRef.current) return;

    try {
      setVoiceError("");

      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.src = "";
        audioRef.current = null;
      }

      const response = await fetch("/api/voice", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text: spokenText,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(
          errorData?.error || "Voice response unavailable."
        );
      }

      const audioBlob = await response.blob();
      const audioUrl = URL.createObjectURL(audioBlob);

      const audio = new Audio(audioUrl);
      audioRef.current = audio;

      setSpeaking(true);
      speakingRef.current = true;

      audio.onended = () => {
        setSpeaking(false);
        speakingRef.current = false;
        URL.revokeObjectURL(audioUrl);
        audioRef.current = null;
      };

      audio.onerror = () => {
        setSpeaking(false);
        speakingRef.current = false;
        URL.revokeObjectURL(audioUrl);
        audioRef.current = null;
        setVoiceError("Audio play nahi ho pa raha hai.");
      };

      await audio.play();
    } catch (error: any) {
      console.error("Voice error:", error);

      setSpeaking(false);
      speakingRef.current = false;

      setVoiceError(
        error?.message || "Voice response unavailable."
      );
    }
  }, []);

  const speakAnnouncement = useCallback(
    async (text: string, spokenText: string) => {
      addAssistant(text);
      await speak(spokenText);
    },
    [addAssistant, speak]
  );

  const openYouTube = useCallback(() => {
    const userAgent = navigator.userAgent || "";

    if (/android/i.test(userAgent)) {
      window.location.href =
        "intent://www.youtube.com/#Intent;package=com.google.android.youtube;scheme=https;end";

      setTimeout(() => {
        if (!document.hidden) {
          window.open("https://www.youtube.com/", "_blank");
        }
      }, 1500);
    } else {
      window.open("https://www.youtube.com/", "_blank");
    }
  }, []);

  /* CHAT ENGINE */

  const send = useCallback(
    async (manualText?: string) => {
      const message = (manualText ?? input).trim();

      if (!message || busyRef.current) return;

      setInput("");

      const userMessage: Msg = {
        role: "user",
        content: message,
      };

      const updatedMessages = [
        ...messagesRef.current,
        userMessage,
      ];

      setMessages(updatedMessages);
      messagesRef.current = updatedMessages;

      if (isYouTubeRequest(message)) {
        setBusy(true);
        busyRef.current = true;

        await speakAnnouncement(
          "Theek hai, main YouTube open kar rahi hoon.",
          "ठीक है, मैं यूट्यूब खोल रही हूँ।"
        );

        openYouTube();

        setBusy(false);
        busyRef.current = false;
        return;
      }

      setBusy(true);
      busyRef.current = true;

      setCommandMode(false);
      commandModeRef.current = false;

      try {
        if (isSearchRequest(message)) {
          const announcement = getSearchAnnouncement(message);

          await speakAnnouncement(
            announcement.text,
            announcement.spokenText
          );

          await new Promise((resolve) =>
            setTimeout(resolve, 250)
          );
        }

        const history = updatedMessages
          .slice(-12)
          .map((item) => ({
            role: item.role,
            content: item.content,
          }));

        const response = await fetch("/api/chat", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            message,
            history,
          }),
        });

        const data: AIResponse = await response.json();

        if (!response.ok) {
          throw new Error(
            data?.error || "AI response unavailable."
          );
        }

        const screenText =
          typeof data.text === "string" && data.text.trim()
            ? data.text.trim()
            : "Mujhe response nahi mila. Ek baar phir try kijiye.";

        const spokenText =
          typeof data.spokenText === "string" &&
          data.spokenText.trim()
            ? data.spokenText.trim()
            : "मुझे जवाब नहीं मिल पाया। कृपया एक बार फिर कोशिश कीजिए।";

        addAssistant(screenText);

        if (voiceRef.current) {
          await speak(spokenText);
        }
      } catch (error: any) {
        console.error("Chat error:", error);

        const errorMessage =
          "Abhi response nahi mil pa raha hai. Thodi der baad try kijiye.";

        addAssistant(errorMessage);

        if (voiceRef.current) {
          await speak(
            "अभी जवाब नहीं मिल पा रहा है। थोड़ी देर बाद कोशिश कीजिए।"
          );
        }
      } finally {
        setBusy(false);
        busyRef.current = false;

        if (wakeRef.current) {
          scheduleRestart();
        }
      }
    },
    [input, addAssistant, speak, speakAnnouncement, openYouTube]
  );

  const scheduleRestart = useCallback(() => {
    if (!wakeRef.current) return;
    if (busyRef.current || speakingRef.current) return;

    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
    }

    restartTimerRef.current = setTimeout(() => {
      if (
        wakeRef.current &&
        !busyRef.current &&
        !speakingRef.current
      ) {
        startRecognition();
      }
    }, 900);
  }, []);

  /* MICROPHONE */

  const startRecognition = useCallback(() => {
    if (typeof window === "undefined") return;

    const SpeechRecognition =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceError(
        "Is browser mein voice recognition support nahi hai. Chrome use kijiye."
      );
      return;
    }

    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {}
    }

    const recognition = new SpeechRecognition();

    recognition.lang = "hi-IN";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListening(true);
      listeningRef.current = true;
      setVoiceError("");
    };

    recognition.onresult = (event: any) => {
      let finalTranscript = "";
      let interimTranscript = "";

      for (
        let i = event.resultIndex;
        i < event.results.length;
        i++
      ) {
        const transcript = event.results[i][0].transcript;

        if (event.results[i].isFinal) {
          finalTranscript += transcript;
        } else {
          interimTranscript += transcript;
        }
      }

      const spokenInput = (
        finalTranscript || interimTranscript
      ).trim();

      if (!spokenInput) return;

      if (wakeRef.current && !commandModeRef.current) {
        const wakeMatch = spokenInput.match(WAKE_RE);

        if (wakeMatch) {
          const remainingText = spokenInput
            .replace(WAKE_RE, "")
            .trim()
            .replace(/^[,.\s]+/, "");

          setCommandMode(true);
          commandModeRef.current = true;

          if (remainingText.length > 1) {
            send(remainingText);
          } else {
            const line = getRandomWakeLine();

            addAssistant(line.text);
            speak(line.spokenText);
          }

          return;
        }
      }

      if (commandModeRef.current && finalTranscript.trim()) {
        const command = finalTranscript.trim();

        setCommandMode(false);
        commandModeRef.current = false;

        send(command);
      }
    };

    recognition.onerror = (event: any) => {
      console.warn("Speech recognition error:", event.error);

      if (event.error === "not-allowed") {
        setVoiceError("Microphone permission allow kijiye.");
        setListening(false);
        listeningRef.current = false;
      }
    };

    recognition.onend = () => {
      setListening(false);
      listeningRef.current = false;

      if (
        wakeRef.current &&
        !busyRef.current &&
        !speakingRef.current
      ) {
        scheduleRestart();
      }
    };

    recognitionRef.current = recognition;

    try {
      recognition.start();
    } catch (error) {
      console.warn("Recognition start error:", error);
    }
  }, [addAssistant, scheduleRestart, send, speak]);

  const enableWake = useCallback(() => {
    setWake(true);
    wakeRef.current = true;

    setCommandMode(false);
    commandModeRef.current = false;

    startRecognition();
  }, [startRecognition]);

  const disableWake = useCallback(() => {
    setWake(false);
    wakeRef.current = false;

    setCommandMode(false);
    commandModeRef.current = false;

    stopRecognition();
  }, [stopRecognition]);

  const manualListen = useCallback(() => {
    if (listeningRef.current) {
      stopRecognition();
      return;
    }

    setCommandMode(true);
    commandModeRef.current = true;

    startRecognition();
  }, [startRecognition, stopRecognition]);

  const handleSubmit = (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    send();
  };

  const toggleVoice = () => {
    const next = !voice;

    setVoice(next);
    voiceRef.current = next;

    if (!next && audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;

      setSpeaking(false);
      speakingRef.current = false;
    }
  };

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {}

      if (restartTimerRef.current) {
        clearTimeout(restartTimerRef.current);
      }

      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const handleVisibility = () => {
      if (
        document.visibilityState === "visible" &&
        wakeRef.current &&
        !busyRef.current &&
        !speakingRef.current
      ) {
        scheduleRestart();
      }
    };

    document.addEventListener(
      "visibilitychange",
      handleVisibility
    );

    return () => {
      document.removeEventListener(
        "visibilitychange",
        handleVisibility
      );
    };
  }, [scheduleRestart]);

  const status = busy
    ? "PROCESSING"
    : speaking
    ? "SPEAKING"
    : listening
    ? "LISTENING"
    : "SYSTEM READY";

  return (
    <main
      className={`shell ${
        speaking ? "speaking" : ""
      } ${listening ? "listening" : ""}`}
    >
      {/* BACKGROUND */}
      <div className="background-glow" />

      {/* HEADER */}
      <header className="topbar">
        <div className="brand">
          <div className="brandmark">U</div>

          <div>
            <b>ULTRON</b>
            <small>PERSONAL AI SYSTEM</small>
          </div>
        </div>

        <div className="status">
          <i />
          <span>{status}</span>
        </div>
      </header>

      {/* HERO */}
      <section className="hero-layout">
        <div className="avatar-column">
          <Avatar
            speaking={speaking}
            listening={listening}
          />
        </div>

        <div className="hero-content">
          <div className="eyebrow">
            <Sparkles size={13} />
            NEXT GENERATION AI
          </div>

          <h1>
            Your Personal
            <br />
            <em>AI Assistant.</em>
          </h1>

          <p className="sub">
            {speaking
              ? "ULTRON is speaking..."
              : listening
              ? "I'm listening. Speak now..."
              : busy
              ? "Processing your request..."
              : "Intelligence. Voice. Connection."}
          </p>

          <div className="voice-wave">
            {Array.from({ length: 25 }).map((_, index) => (
              <span
                key={index}
                style={{
                  animationDelay: `${index * 0.045}s`,
                }}
              />
            ))}
          </div>

          <div className="controls">
            <button
              className={`mic ${listening ? "active" : ""}`}
              onClick={manualListen}
            >
              {listening ? (
                <MicOff size={18} />
              ) : (
                <Mic size={18} />
              )}

              {listening ? "STOP LISTENING" : "TAP TO TALK"}
            </button>

            <button
              className={`wake ${wake ? "on" : ""}`}
              onClick={wake ? disableWake : enableWake}
            >
              <Radio size={17} />
              {wake ? "WAKE ON" : "WAKE MODE"}
            </button>

            <button
              className="iconbtn"
              onClick={toggleVoice}
              aria-label="Toggle voice"
            >
              {voice ? (
                <Volume2 size={19} />
              ) : (
                <VolumeX size={19} />
              )}
            </button>
          </div>

          <div className="mini-status">
            <span>
              <i className={speaking ? "active-dot" : ""} />
              VOICE {voice ? "ENABLED" : "DISABLED"}
            </span>

            <span>
              <i className={listening ? "active-dot" : ""} />
              MICROPHONE {listening ? "ACTIVE" : "IDLE"}
            </span>
          </div>

          {voiceError && (
            <p className="error-message">{voiceError}</p>
          )}
        </div>
      </section>

      {/* MAIN WORKSPACE */}
      <section className="workspace">
        <div className="panel chat-panel">
          <div className="panelhead">
            <div>
              <MessageCircle size={15} />
              CONVERSATION
            </div>

            <span className="live">
              <i />
              LIVE SESSION
            </span>
          </div>

          <div className="messages">
            {messages.map((message, index) => (
              <div
                key={index}
                className={`message ${
                  message.role === "user" ? "user" : ""
                }`}
              >
                <label>
                  {message.role === "user"
                    ? "YOU"
                    : "ULTRON"}
                </label>

                <p>{message.content}</p>
              </div>
            ))}

            {busy && (
              <div className="typing">
                ULTRON IS THINKING
                <span>...</span>
              </div>
            )}
          </div>

          <form
            onSubmit={handleSubmit}
            className="composer"
          >
            <input
              value={input}
              onChange={(event) =>
                setInput(event.target.value)
              }
              placeholder="Message ULTRON..."
              disabled={busy}
            />

            <button
              type="submit"
              disabled={busy || !input.trim()}
              aria-label="Send message"
            >
              <Send size={18} />
            </button>
          </form>
        </div>

        {/* RIGHT SIDEBAR */}
        <aside className="side">
          <div className="panel core-panel">
            <div className="panelhead">
              <div>
                <Activity size={15} />
                ULTRON CORE
              </div>

              <span className="live">V3.0</span>
            </div>

            <div className="core-visual">
              <div className="core-orbit orbit-one" />
              <div className="core-orbit orbit-two" />

              <div className="core">
                <div className="core-inner">U</div>
              </div>
            </div>

            <div className="core-info">
              <b>{status}</b>
              <small>AI SYSTEM OPERATIONAL</small>
            </div>
          </div>

          <div className="panel capability-panel">
            <div className="panelhead">
              <div>
                <Zap size={15} />
                CAPABILITIES
              </div>
            </div>

            <div className="cap">
              <Youtube />

              <div>
                <b>YouTube Control</b>
                <small>Voice command integration</small>
              </div>

              <i />
            </div>

            <div className="cap">
              <TrendingUp />

              <div>
                <b>Live Information</b>
                <small>News and market information</small>
              </div>

              <i />
            </div>

            <div className="cap">
              <Brain />

              <div>
                <b>Long-Term Memory</b>
                <small>Connected memory features</small>
              </div>

              <i />
            </div>

            <div className="cap">
              <Search />

              <div>
                <b>Smart Search</b>
                <small>Online information search</small>
              </div>

              <i />
            </div>

            <div className="cap">
              <Globe />

              <div>
                <b>Online Assistant</b>
                <small>AI-powered responses</small>
              </div>

              <i />
            </div>
          </div>

          <div className="panel privacy">
            <ShieldCheck size={22} />

            <div>
              <b>Privacy & Microphone</b>

              <small>
                Microphone access browser permission ke through
                kaam karta hai. Wake mode background ya locked
                screen par hamesha active rehne ki guarantee
                nahi deta.
              </small>
            </div>
          </div>
        </aside>
      </section>

      <footer>
        <span>ULTRON CORE V3.0</span>
        <span>PERSONAL AI INTERFACE</span>
      </footer>
    </main>
  );
}
