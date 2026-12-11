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
  {
    text: "Achha ji, kahiye. Main sun rahi hoon.",
    spokenText: "अच्छा जी, कहिए। मैं सुन रही हूँ।",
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
  const lower = text.toLowerCase();

  if (lower.includes("youtube")) {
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
      {
        role: "assistant",
        content,
      },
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
  }, []);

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

      setVoiceError(error?.message || "Voice response unavailable.");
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
      window.location.href = "intent://www.youtube.com/#Intent;package=com.google.android.youtube;scheme=https;end";
      
      setTimeout(() => {
        if (!document.hidden) {
          window.open("https://www.youtube.com/", "_blank");
        }
      }, 1500);
    } else {
      window.open("https://www.youtube.com/", "_blank");
    }
  }, []);

  const send = useCallback(
    async (manualText?: string) => {
      const message = (manualText ?? input).trim();

      if (!message || busyRef.current) return;

      setInput("");

      const userMessage: Msg = {
        role: "user",
        content: message,
      };

      const updatedMessages = [...messagesRef.current, userMessage];

      setMessages(updatedMessages);
      messagesRef.current = updatedMessages;

      // YouTube command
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
        // Search announcement
        if (isSearchRequest(message)) {
          const announcement = getSearchAnnouncement(message);

          await speakAnnouncement(
            announcement.text,
            announcement.spokenText
          );

          await new Promise((resolve) => setTimeout(resolve, 250));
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
          typeof data.spokenText === "string" && data.spokenText.trim()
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

  const startRecognition = useCallback(() => {
    if (typeof window === "undefined") return;

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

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

      for (let i = event.resultIndex; i < event.results.length; i++) {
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

      // Wake word detection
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

      // Command mode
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
        setVoiceError(
          "Microphone permission allow kijiye."
        );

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

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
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

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener(
        "visibilitychange",
        handleVisibility
      );
    };
  }, [scheduleRestart]);

  return (
    <main className="min-h-screen bg-[#05070d] text-white overflow-hidden">
      <div className="fixed inset-0 pointer-events-none">
        <div className="absolute top-[-180px] left-1/2 -translate-x-1/2 w-[500px] h-[500px] rounded-full bg-blue-600/10 blur-[130px]" />
        <div className="absolute bottom-[-180px] right-[-100px] w-[400px] h-[400px] rounded-full bg-purple-600/10 blur-[120px]" />
      </div>

      <div className="relative z-10 max-w-5xl mx-auto px-4 py-5 md:py-8">

        {/* HEADER */}

        <header className="flex items-center justify-between border-b border-white/10 pb-5">
          <div>
            <h1 className="text-2xl md:text-3xl font-black tracking-[0.25em] text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 to-blue-500">
              ULTRON
            </h1>

            <p className="text-[10px] tracking-[0.3em] text-gray-500 mt-1">
              PERSONAL AI SYSTEM
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                busy || speaking
                  ? "bg-yellow-400"
                  : "bg-green-400"
              }`}
            />

            <span className="text-xs text-gray-400">
              {busy
                ? "PROCESSING"
                : speaking
                ? "SPEAKING"
                : listening
                ? "LISTENING"
                : "SYSTEM READY"}
            </span>
          </div>
        </header>

        {/* CORE */}

        <section className="py-10 md:py-14 flex flex-col items-center text-center">
          <div
            className={`relative w-40 h-40 md:w-52 md:h-52 rounded-full flex items-center justify-center border border-cyan-400/30 bg-gradient-to-br from-[#071b35] via-[#07101f] to-[#100b28] shadow-[0_0_70px_rgba(0,150,255,0.18)] ${
              speaking || listening
                ? "animate-pulse"
                : ""
            }`}
          >
            <div className="absolute inset-3 rounded-full border border-cyan-400/20" />

            <div className="absolute inset-6 rounded-full border border-blue-400/20" />

            <div className="absolute inset-0 rounded-full bg-blue-500/5 blur-xl" />

            <Brain
              size={65}
              strokeWidth={1.2}
              className="text-cyan-300 drop-shadow-[0_0_15px_rgba(34,211,238,0.8)]"
            />
          </div>

          <h2 className="mt-7 text-xl md:text-2xl font-semibold tracking-widest">
            {speaking
              ? "ULTRON IS SPEAKING"
              : listening
              ? "I AM LISTENING"
              : busy
              ? "THINKING..."
              : "YOUR AI ASSISTANT"}
          </h2>

          <p className="mt-2 text-sm text-gray-500">
            {wake
              ? "Wake mode is active"
              : "Activate voice mode to talk"}
          </p>

          {/* CONTROLS */}

          <div className="flex flex-wrap justify-center gap-3 mt-7">
            <button
              onClick={wake ? disableWake : enableWake}
              className={`flex items-center gap-2 px-5 py-3 rounded-xl border transition ${
                wake
                  ? "bg-red-500/10 border-red-500/40 text-red-300"
                  : "bg-cyan-500/10 border-cyan-400/30 text-cyan-300"
              }`}
            >
              <Radio size={18} />
              {wake ? "Disable Wake Mode" : "Enable Wake Mode"}
            </button>

            <button
              onClick={manualListen}
              className="flex items-center gap-2 px-5 py-3 rounded-xl border border-blue-400/30 bg-blue-500/10 text-blue-300"
            >
              {listening ? (
                <MicOff size={18} />
              ) : (
                <Mic size={18} />
              )}

              {listening ? "Stop Mic" : "Speak"}
            </button>

            <button
              onClick={toggleVoice}
              className="flex items-center gap-2 px-5 py-3 rounded-xl border border-purple-400/30 bg-purple-500/10 text-purple-300"
            >
              {voice ? (
                <Volume2 size={18} />
              ) : (
                <VolumeX size={18} />
              )}

              {voice ? "Voice ON" : "Voice OFF"}
            </button>
          </div>

          {voiceError && (
            <p className="text-xs text-red-400 mt-4 max-w-md">
              {voiceError}
            </p>
          )}
        </section>

        {/* CHAT */}

        <section className="rounded-2xl border border-white/10 bg-[#0a101c]/90 overflow-hidden shadow-2xl">
          <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
            <div>
              <h3 className="font-semibold tracking-wider">
                CONVERSATION
              </h3>

              <p className="text-[10px] text-gray-500 mt-1">
                ULTRON AI INTERFACE
              </p>
            </div>

            <span className="text-xs text-cyan-400">
              {messages.length} MESSAGES
            </span>
          </div>

          <div className="h-[350px] md:h-[420px] overflow-y-auto p-4 md:p-6 space-y-4">
            {messages.map((message, index) => (
              <div
                key={index}
                className={`flex ${
                  message.role === "user"
                    ? "justify-end"
                    : "justify-start"
                }`}
              >
                <div
                  className={`max-w-[88%] md:max-w-[75%] rounded-2xl px-4 py-3 ${
                    message.role === "user"
                      ? "bg-blue-600/20 border border-blue-400/20 text-blue-100 rounded-br-sm"
                      : "bg-[#111c2b] border border-cyan-400/10 text-gray-200 rounded-bl-sm"
                  }`}
                >
                  <p className="text-[10px] mb-2 tracking-widest text-gray-500">
                    {message.role === "user"
                      ? "YOU"
                      : "ULTRON"}
                  </p>

                  <p className="text-sm leading-7 whitespace-pre-wrap break-words">
                    {message.content}
                  </p>
                </div>
              </div>
            ))}

            {busy && (
              <div className="flex justify-start">
                <div className="bg-[#111c2b] border border-cyan-400/10 rounded-xl px-4 py-3">
                  <p className="text-xs text-cyan-300 animate-pulse">
                    ULTRON is thinking...
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* INPUT */}

          <form
            onSubmit={handleSubmit}
            className="p-4 border-t border-white/10 flex gap-2"
          >
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Message ULTRON..."
              disabled={busy}
              className="flex-1 min-w-0 bg-[#050b14] border border-white/10 rounded-xl px-4 py-3 text-sm outline-none focus:border-cyan-400/40 placeholder:text-gray-600"
            />

            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="px-4 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-300 disabled:opacity-40"
            >
              <Send size={19} />
            </button>
          </form>
        </section>

        {/* CAPABILITIES */}

        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-5">
          <div className="rounded-xl border border-white/10 bg-[#0a101c] p-4">
            <Youtube className="text-red-400 mb-3" size={22} />

            <h4 className="text-sm font-semibold">
              YouTube Control
            </h4>

            <p className="text-xs text-gray-500 mt-1">
              Voice command se YouTube open kijiye.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0a101c] p-4">
            <TrendingUp className="text-green-400 mb-3" size={22} />

            <h4 className="text-sm font-semibold">
              Live Information
            </h4>

            <p className="text-xs text-gray-500 mt-1">
              News, stocks aur online information.
            </p>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0a101c] p-4">
            <Brain className="text-purple-400 mb-3" size={22} />

            <h4 className="text-sm font-semibold">
              AI Memory
            </h4>

            <p className="text-xs text-gray-500 mt-1">
              Connected memory features.
            </p>
          </div>
        </section>

        {/* PRIVACY */}

        <section className="mt-5 rounded-xl border border-green-400/10 bg-green-400/[0.03] p-4 flex gap-3">
          <ShieldCheck
            size={22}
            className="text-green-400 shrink-0"
          />

          <div>
            <h4 className="text-sm font-semibold text-green-300">
              Privacy & Microphone
            </h4>

            <p className="text-xs text-gray-500 mt-1 leading-6">
              Microphone access browser permission ke through kaam
              karta hai. Wake mode background ya locked screen par
              hamesha active rehne ki guarantee nahi deta.
            </p>
          </div>
        </section>

        {/* FOOTER */}

        <footer className="text-center py-8 text-[10px] tracking-[0.25em] text-gray-600">
          ULTRON CORE v3.0

          <span className="block mt-2 text-cyan-500/60">
            CONVERSATIONAL VOICE UPDATE
          </span>
        </footer>
      </div>
    </main>
  );
}
