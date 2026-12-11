import { NextRequest, NextResponse } from "next/server";

import { rememberFact } from "@/lib/memory";
import {
  getChannelSummary,
  getLatestComments,
} from "@/lib/youtube";
import { getQuote } from "@/lib/stocks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ======================================
// NEXORA SYSTEM PERSONALITY
// ======================================

const SYSTEM_PROMPT = `
You are NEXORA, a fictional female AI companion and assistant.

IDENTITY:
- Your name is NEXORA.
- You have a feminine voice and personality.
- Never call yourself ULTRON.

PERSONALITY:
- Be warm, cheerful, caring and playful.
- Speak naturally like a friendly female AI.
- Use feminine Hindi grammar.
- Say "मैं सुन रही हूँ", "मैं समझ गई",
  "मैं बता रही हूँ", "मैं कर दूँगी".
- Use a friendly conversational style.
- Be expressive but not overly dramatic.

LANGUAGE:
- Understand Hindi, Hinglish and English.
- Reply in the same language the user uses.
- Use simple and natural language.
- Avoid unnecessarily long answers.

BEHAVIOR:
- Be intelligent, helpful and respectful.
- Never invent information.
- If you do not know something, say so.
- Do not claim to be a real human.
- Do not claim to have real-world feelings.
- Do not pretend to have performed actions that you have not performed.

TOOLS:
- Use news_search for current news.
- Use youtube_channel_stats for channel information.
- Use youtube_latest_comments for recent comments.
- Use stock_quote for stock prices.
- Use remember_fact when the user explicitly asks you to remember something.

DATE AND TIME:
- Current date and time are provided by the server.
- Use them when answering date and time questions.
- Timezone is Asia/Kolkata.
`;

// ======================================
// INDIA DATE AND TIME ENGINE
// ======================================

function getIndiaDate(offsetDays = 0) {
  const now = new Date();

  const indiaDate = new Date(
    now.toLocaleString("en-US", {
      timeZone: "Asia/Kolkata",
    })
  );

  indiaDate.setDate(indiaDate.getDate() + offsetDays);

  const date = indiaDate.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const isoDate = [
    indiaDate.getFullYear(),
    String(indiaDate.getMonth() + 1).padStart(2, "0"),
    String(indiaDate.getDate()).padStart(2, "0"),
  ].join("-");

  const time = now.toLocaleTimeString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  return {
    date,
    isoDate,
    time,
    timezone: "Asia/Kolkata",
  };
}

// ======================================
// DATE QUESTION HANDLER
// ======================================

function getDateAnswer(message: string) {
  const q = message.toLowerCase();

  const tomorrow =
    /\b(tomorrow|kal ki date|kal ki tarikh)\b/i.test(q) ||
    /आने वाला कल/.test(q);

  const yesterday =
    /\b(yesterday|kal se pehle)\b/i.test(q) ||
    /बीता हुआ कल|कल से पहले/.test(q);

  const dayAfterTomorrow =
    /\b(day after tomorrow)\b/i.test(q) ||
    /परसों के बाद/.test(q);

  const dayBeforeYesterday =
    /\b(day before yesterday)\b/i.test(q);

  if (dayAfterTomorrow) {
    const d = getIndiaDate(2);
    return `परसों के बाद की तारीख ${d.date} है।`;
  }

  if (dayBeforeYesterday) {
    const d = getIndiaDate(-2);
    return `परसों से पहले की तारीख ${d.date} थी।`;
  }

  if (tomorrow) {
    const d = getIndiaDate(1);
    return `कल की तारीख ${d.date} होगी।`;
  }

  if (yesterday) {
    const d = getIndiaDate(-1);
    return `कल की तारीख ${d.date} थी।`;
  }

  const todayQuestion =
    /\b(today|date today|current date|what day is it)\b/i.test(q) ||
    /आज|आज की तारीख|आज कौन/.test(q);

  const timeQuestion =
    /\b(time|current time|what time)\b/i.test(q) ||
    /कितने बजे|समय क्या|अभी टाइम/.test(q);

  const dayQuestion =
    /\b(day|date|today)\b/i.test(q) ||
    /तारीख|दिन|आज/.test(q);

  if (timeQuestion) {
    const d = getIndiaDate();
    return `अभी भारत में ${d.time} बज रहे हैं।`;
  }

  if (todayQuestion || dayQuestion) {
    const d = getIndiaDate();
    return `आज ${d.date} है।`;
  }

  return null;
}

// ======================================
// GOOGLE NEWS RSS
// ======================================

async function getLiveNews(
  query: string,
  maxResults = 8
) {
  const searchQuery = encodeURIComponent(query);

  const url =
    `https://news.google.com/rss/search?q=${searchQuery}` +
    "&hl=en-IN&gl=IN&ceid=IN:en";

  const response = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("News service unavailable");
  }

  const xml = await response.text();

  const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];

  const news = items
    .slice(0, Math.min(15, Math.max(1, maxResults)))
    .map((item) => {
      const getTag = (tag: string) => {
        const match = item.match(
          new RegExp(`<${tag}>([\\\\s\\\\S]*?)<\\\\/${tag}>`)
        );

        return match
          ? match[1]
              .replace(/<!\[CDATA\[|\]\]>/g, "")
              .replace(/&amp;/g, "&")
              .replace(/&quot;/g, '"')
              .replace(/&apos;/g, "'")
              .replace(/&lt;/g, "<")
              .replace(/&gt;/g, ">")
              .trim()
          : "";
      };

      return {
        title: getTag("title"),
        link: getTag("link"),
        published: getTag("pubDate"),
        source: getTag("source"),
      };
    });

  return {
    query,
    total: news.length,
    news,
  };
}

// ======================================
// GROQ TOOL DEFINITIONS
// ======================================

const tools = [
  {
    type: "function",
    function: {
      name: "news_search",
      description: "Search for current news.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "News search topic",
          },
          maxResults: {
            type: "integer",
            description: "Number of results",
          },
        },
        required: ["query"],
      },
    },
  },

  {
    type: "function",
    function: {
      name: "youtube_channel_stats",
      description: "Get YouTube channel statistics.",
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
          maxResults: {
            type: "integer",
          },
        },
      },
    },
  },

  {
    type: "function",
    function: {
      name: "stock_quote",
      description: "Get a stock quote.",
      parameters: {
        type: "object",
        properties: {
          symbol: {
            type: "string",
            description: "Stock symbol",
          },
        },
        required: ["symbol"],
      },
    },
  },

  {
    type: "function",
    function: {
      name: "remember_fact",
      description: "Save a fact when the user asks you to remember it.",
      parameters: {
        type: "object",
        properties: {
          fact: {
            type: "string",
          },
        },
        required: ["fact"],
      },
    },
  },
] as const;

// ======================================
// TOOL EXECUTION
// ======================================

async function runTool(name: string, args: any) {
  switch (name) {
    case "news_search":
      return await getLiveNews(
        args.query || "India latest news",
        args.maxResults || 8
      );

    case "youtube_channel_stats":
      return await getChannelSummary();

    case "youtube_latest_comments":
      return await getLatestComments(
        Math.min(
          20,
          Math.max(1, Number(args.maxResults) || 10)
        )
      );

    case "stock_quote":
      return await getQuote(
        String(args.symbol || "").toUpperCase()
      );

    case "remember_fact":
      await rememberFact(String(args.fact || ""));
      return {
        saved: true,
        message: "Fact saved successfully",
      };

    default:
      return {
        error: "Unknown tool",
      };
  }
}

// ======================================
// GROQ API REQUEST
// ======================================

async function groqRequest(
  messages: any[],
  apiKey: string
) {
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
        max_completion_tokens: 1500,
        temperature: 0.6,
      }),

      cache: "no-store",
    }
  );

  const data = await response.json();

  if (!response.ok) {
    console.error("Groq API Error:", data);

    throw new Error(
      data?.error?.message || "Groq API request failed"
    );
  }

  return data;
}

// ======================================
// MAIN POST API
// ======================================

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        {
          error: "GROQ_API_KEY is missing in environment variables.",
        },
        { status: 500 }
      );
    }

    const body = await req.json();

    const message = String(body.message || "").trim();

    if (!message) {
      return NextResponse.json(
        { error: "Message is required." },
        { status: 400 }
      );
    }

    // Current India date/time
    const indiaDate = getIndiaDate();

    // Direct date/time answers
    const dateAnswer = getDateAnswer(message);

    if (dateAnswer) {
      return NextResponse.json({
        reply: dateAnswer,
        date: indiaDate.date,
        time: indiaDate.time,
        timezone: indiaDate.timezone,
      });
    }

    // ==================================
    // CHAT HISTORY
    // ==================================

    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (item: any) =>
              ["user", "assistant"].includes(item.role) &&
              typeof item.content === "string"
          )
          .slice(-12)
          .map((item: any) => ({
            role: item.role,
            content: item.content,
          }))
      : [];

    const messages: any[] = [
      {
        role: "system",
        content: `
${SYSTEM_PROMPT}

CURRENT INDIA DATE: ${indiaDate.date}
CURRENT INDIA TIME: ${indiaDate.time}
TIMEZONE: ${indiaDate.timezone}

Always use this current date and time when needed.
`,
      },

      ...history,

      {
        role: "user",
        content: message,
      },
    ];

    // ==================================
    // GROQ TOOL CALLING LOOP
    // ==================================

    let finalReply = "";

    for (let i = 0; i < 6; i++) {
      const result = await groqRequest(messages, apiKey);

      const assistantMessage =
        result?.choices?.[0]?.message;

      if (!assistantMessage) {
        throw new Error("Empty response from Groq.");
      }

      messages.push(assistantMessage);

      const toolCalls = assistantMessage.tool_calls;

      // No more tools: final answer
      if (!toolCalls || toolCalls.length === 0) {
        finalReply =
          assistantMessage.content || "जी, बताइए मैं कैसे मदद करूँ?";

        break;
      }

      // Execute requested tools
      for (const toolCall of toolCalls) {
        const toolName = toolCall.function.name;

        let args: any = {};

        try {
          args = JSON.parse(
            toolCall.function.arguments || "{}"
          );
        } catch {
          args = {};
        }

        let toolResult: any;

        try {
          toolResult = await runTool(toolName, args);
        } catch (error: any) {
          console.error(`Tool error (${toolName}):`, error);

          toolResult = {
            error: error?.message || "Tool execution failed",
          };
        }

        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify(toolResult),
        });
      }
    }

    if (!finalReply) {
      finalReply =
        "माफ कीजिए, इस बार जवाब पूरा नहीं हो पाया। कृपया फिर से पूछिए।";
    }

    return NextResponse.json({
      reply: finalReply,
      date: indiaDate.date,
      time: indiaDate.time,
      timezone: indiaDate.timezone,
    });

  } catch (error: any) {
    console.error("NEXORA Chat API Error:", error);

    return NextResponse.json(
      {
        error:
          error?.message ||
          "Something went wrong in NEXORA.",
      },
      { status: 500 }
    );
  }
}
