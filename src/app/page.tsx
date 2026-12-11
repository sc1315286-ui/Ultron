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

// =====================================
// NEXORA WAKE-UP REPLIES
// =====================================

const wakeReplies = [
  "हाँ जी! ❤️ NEXORA सुन रही है। बताइए!",
  "जी, बोलिए! क्या मदद करूँ?",
  "अरे वाह! आप आ गए। बताइए क्या करना है?",
  "हेलो जी! आपकी NEXORA ऑनलाइन है!",
  "जी, मैं तैयार हूँ। अपना कमांड बताइए!",
  "अच्छा जी! बताइए, आज क्या नया करना है?",
  "ओहो! बुलाया आपने? बताइए, क्या काम है?",
  "जी हाँ, मैं सुन रही हूँ।"
];

// =====================================
// WAKE PHRASE ALIASES
// =====================================

const wakePattern =
  /(?:wake\s*up\s*nexora|wake\s*up\s*next\s*ora|hey\s*nexora|hey\s*next\s*ora|hello\s*nexora|hello\s*next\s*ra|hey\s*next\s*ra)/i;

// =====================================
// MAIN COMPONENT
// =====================================

export default function Home() {

  const [messages, setMessages] = useState<Msg[]>([
    {
      role: "assistant",
      content:
        "हेलो जी! ❤️ NEXORA तैयार है। बोलिए, क्या करना है?"
    }
  ]);

  const [input, setInput] = useState("");
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [wake, setWake] = useState(false);
  const [commandMode, setCommandMode] = useState(false);
  const [busy, setBusy] = useState(false);

  const [voice, setVoice] = useState(true);
  const [language, setLanguage] = useState("hi-IN");
  const [voiceError, setVoiceError] = useState("");

  const recognition = useRef<any>(null);
  const wakeRecognition = useRef<any>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const busyRef = useRef(false);
  const wakeRef = useRef(false);
  const commandRef = useRef(false);
  const voiceRef = useRef(true);

  const messagesRef = useRef<Msg[]>(messages);

  const retryCount = useRef(0);

  const restartTimer =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const manualMode = useRef(false);

  // =====================================
  // SYNC REFS
  // =====================================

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

  // =====================================
  // AUTO SCROLL
  // =====================================

  useEffect(() => {
    endRef.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [messages]);

  // =====================================
  // OPEN YOUTUBE
  // =====================================

  const openYouTube = () => {

    const intent =
      "intent://www.youtube.com/#Intent;scheme=https;package=com.google.android.youtube;S.browser_fallback_url=https%3A%2F%2Fwww.youtube.com%2F;end";

    window.location.href = intent;
  };

  // =====================================
  // ELEVENLABS VOICE
  // =====================================

  const speak = useCallback(async (text: string) => {

    if (!voiceRef.current) return;

    setSpeaking(true);
    setVoiceError("");

    let audioUrl = "";

    try {

      const response = await fetch("/api/voice", {
        method: "POST",

        headers: {
          "Content-Type": "application/json"
        },

        body: JSON.stringify({
          text
        })
      });

      if (!response.ok) {

        let details = "";

        try {
          const data = await response.json();

          details =
            data.details ||
            data.error ||
            "Unknown API error";

        } catch {
          details = await response.text();
        }

        throw new Error(
          `Voice Error (${response.status}): ${details}`
        );
      }

      const blob = await response.blob();

      if (!blob.size) {
        throw new Error("Empty audio received.");
      }

      audioUrl = URL.createObjectURL(blob);

      const audio = new Audio(audioUrl);

      await new Promise<void>((resolve, reject) => {

        audio.onended = () => resolve();

        audio.onerror = () => {
          reject(
            new Error("Audio playback failed.")
          );
        };

        audio.play().catch(reject);

      });

    } catch (error) {

      const message =
        error instanceof Error
          ? error.message
          : "Unknown voice error";

      console.error("NEXORA VOICE ERROR:", message);

      setVoiceError(message);

    } finally {

      if (audioUrl) {
        URL.revokeObjectURL(audioUrl);
      }

      setSpeaking(false);
    }

  }, []);

  // =====================================
  // RANDOM WAKE REPLY
  // =====================================

  const speakWakeReply = useCallback(() => {

    const reply =
      wakeReplies[
        Math.floor(Math.random() * wakeReplies.length)
      ];

    setMessages(previous => [
      ...previous,
      {
        role: "assistant",
        content: reply
      }
    ]);

    void speak(reply);

  }, [speak]);

  // =====================================
  // SEND MESSAGE
  // =====================================

  const send = useCallback(async (text: string) => {

    const clean = text.trim();

    if (!clean || busyRef.current) return;

    // YOUTUBE COMMANDS

    const youtubeCommand =
      /(?:open|launch|start|play)\s+youtube|youtube\s+(?:open|chalo|kholo|khol do)|youtube\s+(?:app|application)\s+(?:open|chalao)|(?:youtube|यूट्यूब)\s+(?:खोलो|खोल दो|चलाओ)/i;

    if (youtubeCommand.test(clean)) {

      setInput("");

      setMessages(previous => [
        ...previous,

        {
          role: "user",
          content: clean
        },

        {
          role: "assistant",
          content: "जी, YouTube खोल रही हूँ।"
        }
      ]);

      setCommandMode(false);
      commandRef.current = false;

      openYouTube();

      return;
    }

    setInput("");

    const history = [
      ...messagesRef.current,
      {
        role: "user" as const,
        content: clean
      }
    ].slice(-12);

    setMessages(previous => [
      ...previous,
      {
        role: "user",
        content: clean
      }
    ]);

    busyRef.current = true;
    setBusy(true);

    try {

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
          data.error || "Chat API failed"
        );
      }

      const answer =
        data.reply ||
        "माफ कीजिए, मैं अभी इसका जवाब नहीं दे पा रही हूँ।";

      setMessages(previous => [
        ...previous,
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

      setMessages(previous => [
        ...previous,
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

  // =====================================
  // MANUAL MICROPHONE
  // =====================================

  const startPush = () => {

    if (busyRef.current) return;

    const SR =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SR) {

      setVoiceError(
        "Speech Recognition supported नहीं है। Chrome इस्तेमाल करें।"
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

      rec.onstart = () => {
        setListening(true);
      };

      rec.onresult = (event: any) => {

        let transcript = "";

        for (
          let i = event.resultIndex;
          i < event.results.length;
          i++
        ) {

          transcript +=
            event.results[i][0].transcript;
        }

        setInput(transcript);

        const last =
          event.results[event.results.length - 1];

        if (last.isFinal && transcript.trim()) {

          rec.stop();

          setInput("");

          manualMode.current = false;

          send(transcript);
        }
      };

      rec.onerror = (event: any) => {

        setListening(false);

        if (
          event.error === "aborted" ||
          event.error === "no-speech"
        ) {
          return;
        }

        setVoiceError(
          `Microphone error: ${event.error}`
        );
      };

      rec.onend = () => {

        setListening(false);

        manualMode.current = false;
      };

      rec.start();

    } catch {

      manualMode.current = false;

      setListening(false);

      setVoiceError(
        "Could not start microphone."
      );
    }
  };

  // =====================================
  // STOP MICROPHONE
  // =====================================

  const stopPush = () => {

    manualMode.current = false;

    try {
      recognition.current?.stop();
    } catch {}

    setListening(false);
  };

  // =====================================
  // AUTOMATIC WAKE LISTENER
  // =====================================

  useEffect(() => {

    if (!wake || busy || speaking) return;

    const SR =
      window.SpeechRecognition ||
      window.webkitSpeechRecognition;

    if (!SR) {

      setVoiceError(
        "Speech Recognition इस browser में supported नहीं है।"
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
        rec.maxAlternatives = 3;

        wakeRecognition.current = rec;

        rec.onstart = () => {

          retryCount.current = 0;

          setListening(true);

          setVoiceError("");
        };

        rec.onresult = (event: any) => {

          for (
            let i = event.resultIndex;
            i < event.results.length;
            i++
          ) {

            if (!event.results[i].isFinal) {
              continue;
            }

            const alternatives =
              event.results[i];

            let transcript = "";

            for (
              let j = 0;
              j < alternatives.length;
              j++
            ) {

              const candidate =
                alternatives[j].transcript.trim();

              if (candidate) {
                transcript = candidate;
                break;
              }
            }

            if (!transcript) continue;

            // WAITING FOR WAKE WORD

            if (!commandRef.current) {

              const match =
                transcript.match(wakePattern);

              if (match) {

                const remaining = transcript
                  .slice(
                    match.index! + match[0].length
                  )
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

              // WAITING FOR COMMAND

              rec.stop();

              send(transcript);
            }
          }
        };

        rec.onerror = (event: any) => {

          if (!active) return;

          setListening(false);

          if (event.error === "not-allowed") {

            setVoiceError(
              "Microphone permission denied. Chrome में permission allow करें।"
            );

            setWake(false);

            return;
          }

          if (event.error === "network") {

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
            1000 * Math.pow(
              2,
              retryCount.current
            ),
            10000
          );

          restartTimer.current =
            setTimeout(() => {
              startListener();
            }, delay);
        };

        rec.start();

      } catch {

        setListening(false);

        if (active && wakeRef.current) {

          retryCount.current++;

          restartTimer.current =
            setTimeout(
              startListener,
              Math.min(
                1000 * retryCount.current,
                10000
              )
            );
        }
      }
    };

    const onVisibilityChange = () => {

      if (
        document.visibilityState === "visible"
      ) {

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

  // =====================================
  // UI
  // =====================================

  return (

    <main className="shell">

      {/* HEADER */}

      <header>

        <div className="brand">

          <div className="brandmark">
            N
          </div>

          <div>
            <b>NEXORA</b>

            <small>
              PERSONAL AI ASSISTANT
            </small>
          </div>

        </div>

        <div className="status">

          <i />

          SYSTEM ONLINE

          <span>•</span>

          ENCRYPTED SESSION

        </div>

      </header>

      {/* HERO */}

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

            <div className="core-inner">
              N
            </div>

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

        {/* CONTROLS */}

        <div className="controls">

          <button
            className={`mic ${
              listening ? "active" : ""
            }`}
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

            {listening
              ? <MicOff />
              : <Mic />}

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
            onClick={() => {

              setVoiceError("");

              retryCount.current = 0;

              commandRef.current = false;

              setCommandMode(false);

              setWake(value => !value);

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
            onClick={() => {
              setVoice(value => !value);
            }}
          >

            {voice
              ? <Volume2 />
              : <VolumeX />}

          </button>

        </div>

        {/* LANGUAGE */}

        <div style={{ marginTop: 15 }}>

          <select
            value={language}
            onChange={event => {
              setLanguage(event.target.value);
            }}
            disabled={listening || wake}
            style={{
              padding: 10,
              borderRadius: 8,
              background: "#171717",
              color: "white"
            }}
          >

            <option value="hi-IN">
              Hindi (India)
            </option>

            <option value="en-IN">
              English (India)
            </option>

          </select>

        </div>

        {/* ERROR */}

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

      {/* WORKSPACE */}

      <section className="workspace">

        {/* CHAT */}

        <div className="chat panel">

          <div className="panelhead">

            <span>
              CONVERSATION
            </span>

            <span className="live">
              ● LIVE
            </span>

          </div>

          <div className="messages">

            {messages.map((message, index) => (

              <div
                className={`message ${message.role}`}
                key={index}
              >

                <label>
                  {message.role === "assistant"
                    ? "NEXORA"
                    : "YOU"}
                </label>

                <p>
                  {message.content}
                </p>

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

          {/* MESSAGE INPUT */}

 
