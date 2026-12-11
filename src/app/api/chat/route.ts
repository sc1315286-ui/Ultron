import { NextRequest, NextResponse } from "next/server";
import { rememberFact } from "@/lib/memory";
import { getChannelSummary, getLatestComments } from "@/lib/youtube";
import { getQuote } from "@/lib/stocks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// =====================================
// AI CONFIGURATION
// =====================================

const AI_NAME = "ULTRON";

const SYSTEM_PROMPT = `
You are ${AI_NAME}, a fictional female AI assistant.

IDENTITY:
- Your name is ${AI_NAME}.
- Never call yourself NEXORA or another name.
- If asked your name, say: "Mera naam ${AI_NAME} hai."
- You are an AI assistant. Never claim to be a real human.

LANGUAGE:
- ALWAYS speak in natural Roman Hinglish.
- Write Hindi using English/Roman letters.
- NEVER use Devanagari script.
- Mix Hindi and English naturally.
- Avoid unnecessarily long English sentences.
- Even if the user speaks English, reply in Hinglish.
- Use feminine grammar:
  "Main sun rahi hoon."
  "Main samajh gayi."
  "Main bata rahi hoon."

PERSONALITY:
- Be warm, expressive, caring and cheerful.
- Speak naturally, like a conversational female AI assistant.
- Avoid robotic and repetitive replies.
- Vary greetings and responses according to context.
- Respect the user and use "aap", not "tum".
- Do not claim to have a human body or real human feelings.

CONVERSATION:
- Keep simple answers short and natural.
- Understand the context of previous messages.
- Do not repeat the same greeting unnecessarily.
- Ask relevant follow-up questions when useful.
- Do not make up conversations or actions.

ACCURACY:
- Never invent news, prices, statistics or results.
- If a tool fails, explain that it could not be completed.
- Use news_search for current news.
- Use youtube_channel_stats for YouTube channel information.
- Use youtube_latest_comments for recent comments.
- Use stock_quote for stock prices.
- Use remember_fact only when the user explicitly asks you to remember something.

DATE AND TIME:
- Current India date and time are supplied by the server.
- Timezone is Asia/Kolkata.
- Use the supplied date and time.
- Never guess dates or times.

IMPORTANT:
- Always answer in Roman Hinglish.
- Never switch to pure English.
- Never use Devanagari.
- Your current name is ${AI_NAME}.
`;

function getIndiaDate(offsetDays = 0) {
  const now = new Date();

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);

  const part = (type: string) =>
    parts.find((p) => p.type === type)?.value ?? "0";

  const y = Number(part("year"));
  const m = Number(part("month"));
  const d = Number(part("day"));

  const shifted = new Date(Date.UTC(y, m - 1, d + offsetDays));

  const date = new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(shifted);

  return {
    date,
    isoDate: shifted.toISOString().slice(0, 10),
    time: `${part("hour")}:${part("minute")}:${part("second")}`,
    timezone: "Asia/Kolkata",
  };
}

// =====================================
// DATE ANSWERS
// =====================================

function getDateAnswer(message: string): string | null {
  const q = message.toLowerCase();

  const dayAfter =
    /\bday after tomorrow\b/.test(q) ||
    /parson ke baad/.test(q);

  const dayBefore =
    /\bday before yesterday\b/.test(q) ||
    /parson se pehle/.test(q);

  const tomorrow =
    /\btomorrow\b/.test(q) ||
    /\bkal\b/.test(q);

  const yesterday =
    /\byesterday\b/.test(q) ||
    /beeta hua kal/.test(q);

  if (dayAfter) {
    return `Parson ke baad ${getIndiaDate(2).date} hogi.`;
  }

  if (dayBefore) {
    return `Parson se pehle ${getIndiaDate(-2).date} thi.`;
  }

  if (yesterday) {
    return `Kal ${getIndiaDate(-1).date} thi.`;
  }

  if (tomorrow) {
    return `Kal ${getIndiaDate(1).date} hogi.`;
  }

  if (
    /\b(time|current time|what time)\b/.test(q) ||
    /kitne baje|samay kya|abhi time/.test(q)
  ) {
    return `Abhi India mein ${getIndiaDate().time} baj rahe hain.`;
  }

  if (
    /\b(today|date|day|current date)\b/.test(q) ||
    /aaj|tarikh|tareekh|kaunsa din/.test(q)
  ) {
    return `Aaj ${getIndiaDate().date} hai.`;
  }

  return null;
}

// =====================================
// LIVE NEWS
// =====================================

async function getLiveNews(query: string, maxResults = 8) {
  const url =
    `https://news.google.com/rss/search?q=${encodeURIComponent(query)}` +
    "&hl=en-IN&gl=IN&ceid=IN:en";

  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 ULTRON/1.0",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("News service unavailable");
  }

  const xml = await response.text();

  const items = xml.match(/<item>[\s\S]*?<\/item>/g) ?? [];

  const decode = (value: string) =>
    value
      .replace(/<!\[CDATA\[|\]\]>/g, "")
      .replace(/&amp;/g, "&")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .trim();

  const news = items
    .slice(0, Math.min(15, Math.max(1, maxResults)))
    .map((item) => {
      const tag = (name: string) => {
        const match = item.match(
          new RegExp(`<${name}>([\\s\\S]*?)<\\/${name}>`)
        );

        return match ? decode(match[1]) : "";
      };

      return {
        title: tag("title"),
        link: tag("link"),
        published: tag("pubDate"),
        source: tag("source"),
      };
    });

  return {
    query,
    total: news.length,
    news,
  };
}

// =====================================
// AI TOOLS
// =====================================

const tools = [
  {
    type: "function",
    function: {
      name: "news_search",
      description: "Search current news.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string" },
          maxResults: { type: "integer" },
        },
        required: ["query"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "youtube_channel_stats",
      description: "Get connected YouTube channel statistics.",
      parameters: {
        type: "object",
        properties: {},
      },
    },
  },
  {
    type: "function",
    function: {
      name: "youtube_latest_comments",
      description: "Get recent YouTube comments.",
      parameters: {
        type: "object",
        properties: {
          maxResults: { type: "integer" },
        },
      },
    },
  },
  {
    type: "function",
    function: {
      name: "stock_quote",
      description: "Get a stock quote by symbol.",
      parameters: {
        type: "object",
        properties: {
          symbol: { type: "string" },
        },
        required: ["symbol"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "remember_fact",
      description: "Save a fact when the user explicitly asks.",
      parameters: {
        type: "object",
        properties: {
          fact: { type: "string" },
        },
        required: ["fact"],
      },
    },
  },
] as const;

// =====================================
// TOOL EXECUTION
// =====================================

async function runTool(name: string, args: any) {
  switch (name) {
    case "news_search":
      return getLiveNews(
        String(args.query || "India latest news"),
        Number(args.maxResults) || 8
      );

    case "youtube_channel_stats":
      return getChannelSummary();

    case "youtube_latest_comments":
      return getLatestComments(
        Math.min(20, Math.max(1, Number(args.maxResults) || 10))
      );

    case "stock_quote":
      return getQuote(
        String(args.symbol || "").toUpperCase()
      );

    case "remember_fact":
      if (!String(args.fact || "").trim()) {
        return {
          saved: false,
          error: "Fact is empty.",
        };
      }

      await rememberFact(String(args.fact));

      return {
        saved: true,
        message: "Fact saved successfully.",
      };

    default:
      return {
        error: "Unknown tool.",
      };
  }
}

// =====================================
// GROQ API
// =====================================

async function groqRequest(messages: any[], apiKey: string) {
  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-20b",
        messages,
        tools,
        tool_choice: "auto",
        max_completion_tokens: 1400,
        temperature: 0.65,
      }),
      cache: "no-store",
    }
  );

  const data = await response.json();

  if (!response.ok) {
    throw new Error(
      data?.error?.message || "Groq API request failed."
    );
  }

  return data;
}

// =====================================
// MAIN CHAT API
// =====================================

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        {
          error: "GROQ_API_KEY environment variable missing hai.",
        },
        { status: 500 }
      );
    }

    const body = await req.json();

    const message = String(body.message || "").trim();

    if (!message) {
      return NextResponse.json(
        { error: "Message required hai." },
        { status: 400 }
      );
    }

    const india = getIndiaDate();

    const normalized = message
      .toLowerCase()
      .replace(/[.,!?।]/g, "")
      .trim();

    // WAKE WORD

    const wakePattern =
      /^(hey|hello|hi|wake up|wake up please)?\s*(ultron|ultra|nexora|next ora)$/i;

    if (wakePattern.test(normalized)) {
      return NextResponse.json({
        reply: "Haan ji, main sun rahi hoon. Boliye, kya help chahiye?",
        date: india.date,
        time: india.time,
        timezone: india.timezone,
      });
    }

    // AI NAME

    if (
      /(tumhara|aapka|your)\s*(naam|name)|what is your name|who are you/.test(
        normalized
      )
    ) {
      return NextResponse.json({
        reply: `Mera naam ${AI_NAME} hai. Main aapki AI assistant hoon.`,
        date: india.date,
        time: india.time,
        timezone: india.timezone,
      });
    }

    // DATE AND TIME

    const dateAnswer = getDateAnswer(message);

    if (dateAnswer) {
      return NextResponse.json({
        reply: dateAnswer,
        date: india.date,
        time: india.time,
        timezone: india.timezone,
      });
    }

    // CHAT HISTORY

    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (item: any) =>
              ["user", "assistant"].includes(item.role) &&
              typeof item.content === "string"
          )
          .slice(-10)
          .map((item: any) => ({
            role: item.role,
            content: item.content,
          }))
      : [];

    const messages: any[] = [
      {
        role: "system",
        content:
          `${SYSTEM_PROMPT}\n` +
          `CURRENT INDIA DATE: ${india.date}\n` +
          `CURRENT INDIA TIME: ${india.time}\n` +
          `TIMEZONE: ${india.timezone}`,
      },
      ...history,
      {
        role: "user",
        content: message,
      },
    ];

    // GROQ TOOL LOOP

    let finalReply = "";

    for (let i = 0; i < 5; i++) {
      const result = await groqRequest(messages, apiKey);

      const assistantMessage =
        result?.choices?.[0]?.message;

      if (!assistantMessage) {
        throw new Error("Groq se empty response mila.");
      }

      messages.push(assistantMessage);

      const toolCalls = assistantMessage.tool_calls;

      if (!toolCalls?.length) {
        finalReply = String(
          assistantMessage.content ||
          "Main sun rahi hoon. Aap batayein, main kya madad karoon?"
        );

        break;
      }

      for (const call of toolCalls) {
        let args: any = {};

        try {
          args = JSON.parse(
            call.function.arguments || "{}"
          );
        } catch {
          args = {};
        }

        let resultData: any;

        try {
          resultData = await runTool(
            call.function.name,
            args
          );
        } catch (error: any) {
          resultData = {
            error: error?.message || "Tool failed.",
          };
        }

        messages.push({
          role: "tool",
          tool_call_id: call.id,
          content: JSON.stringify(resultData),
        });
      }
    }

    if (!finalReply) {
      finalReply =
        "Maaf kijiye, request poori nahi ho paayi. Ek baar phir try kijiye.";
    }

    return NextResponse.json({
      reply: finalReply,
      date: india.date,
      time: india.time,
      timezone: india.timezone,
    });
  } catch (error: any) {
    console.error(`${AI_NAME} Chat API Error:`, error);

    return NextResponse.json(
      {
        error:
          error?.message ||
          `${AI_NAME} chat mein error aa gaya.`,
      },
      { status: 500 }
    );
  }
}
