import { NextRequest, NextResponse } from "next/server";

import {
  recallMemory,
  rememberFact
} from "@/lib/memory";

import {
  getChannelSummary,
  getLatestComments
} from "@/lib/youtube";

import { getQuote } from "@/lib/stocks";

import {
  listEvents,
  createEvent
} from "@/lib/calendar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// ==========================================
// INDIA DATE AND TIME
// ==========================================

function getIndiaDate() {
  const now = new Date();

  const parts = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(now);

  const getPart = (type: string) =>
    parts.find((p) => p.type === type)?.value || "";

  const year = getPart("year");
  const month = getPart("month");
  const dayNumber = getPart("day");

  const date = new Intl.DateTimeFormat("hi-IN", {
    dateStyle: "full",
    timeZone: "Asia/Kolkata"
  }).format(now);

  const day = new Intl.DateTimeFormat("hi-IN", {
    weekday: "long",
    timeZone: "Asia/Kolkata"
  }).format(now);

  const time = new Intl.DateTimeFormat("hi-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata"
  }).format(now);

  return {
    date,
    day,
    isoDate: `${year}-${month}-${dayNumber}`,
    time,
    timezone: "Asia/Kolkata"
  };
}

// ==========================================
// DATE QUESTION DETECTION
// ==========================================

function getDateAnswer(message: string) {
  const q = message
    .toLowerCase()
    .trim()
    .replace(/[?!.,।]/g, "")
    .replace(/\s+/g, " ");

  const current = getIndiaDate();

  const dayQuestion =
    /(what day|which day|day is it|day today|today.*day|aaj.*(din|day|vaar)|din.*kya hai|kaun sa din|kon sa din|aaj kya vaar|आज.*(दिन|वार)|कौन सा दिन|कौन सा वार|आज क्या दिन)/i;

  const dateQuestion =
    /(what.*date|today.*date|current date|date today|aaj.*(date|tarikh|tareekh)|tarikh.*kya|tareekh.*kya|date batao|आज.*(तारीख|तारीख़|डेट)|तारीख.*क्या)/i;

  const timeQuestion =
    /(what time|current time|time now|time is it|abhi.*(time|samay|baje)|kitne baje|समय क्या|कितने बजे|अभी.*(समय|टाइम|बजे))/i;

  if (dayQuestion.test(q)) {
    return `आज ${current.day} है।`;
  }

  if (dateQuestion.test(q)) {
    return `आज की तारीख ${current.date} है।`;
  }

  if (timeQuestion.test(q)) {
    return `अभी भारत में ${current.time} बज रहे हैं।`;
  }

  return null;
}

// ==========================================
// LIVE NEWS SEARCH
// ==========================================

async function getLiveNews(query: string) {
  try {
    const url =
      "https://news.google.com/rss/search?q=" +
      encodeURIComponent(query) +
      "&hl=en-IN&gl=IN&ceid=IN:en";

    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
      throw new Error("News service unavailable");
    }

    const xml = await response.text();

    const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];

    return items.slice(0, 7).map((item) => {
      const getTag = (tag: string) => {
        const match = item.match(
          new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`)
        );

        return match
          ? match[1]
              .replace(/<!\[CDATA\[|\]\]>/g, "")
              .replace(/&amp;/g, "&")
              .replace(/&quot;/g, '"')
              .replace(/&#39;/g, "'")
              .replace(/&lt;/g, "<")
              .replace(/&gt;/g, ">")
          : "";
      };

      return {
        title: getTag("title"),
        link: getTag("link"),
        date: getTag("pubDate"),
        source: getTag("source")
      };
    });
  } catch (error: any) {
    console.error("NEWS ERROR:", error);

    return {
      error: "Live news is temporarily unavailable."
    };
  }
}

// ==========================================
// GROQ TOOL DEFINITIONS
// ==========================================

const tools = [
  {
    type: "function",
    function: {
      name: "news_search",
      description: "Search for current live news.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "News topic or search query"
          }
        },
        required: ["query"]
      }
    }
  },

  {
    type: "function",
    function: {
      name: "youtube_channel_stats",
      description: "Get YouTube channel statistics.",
      parameters: {
        type: "object",
        properties: {
          channelId: {
            type: "string",
            description: "YouTube channel ID"
          }
        },
        required: ["channelId"]
      }
    }
  },

  {
    type: "function",
    function: {
      name: "youtube_latest_comments",
      description: "Get latest comments from a YouTube video.",
      parameters: {
        type: "object",
        properties: {
          videoId: {
            type: "string",
            description: "YouTube video ID"
          }
        },
        required: ["videoId"]
      }
    }
  },

  {
    type: "function",
    function: {
      name: "stock_quote",
      description: "Get a stock market quote.",
      parameters: {
        type: "object",
        properties: {
          symbol: {
            type: "string",
            description: "Stock ticker symbol"
          }
        },
        required: ["symbol"]
      }
    }
  },

  {
    type: "function",
    function: {
      name: "calendar_list",
      description: "List upcoming Google Calendar events.",
      parameters: {
        type: "object",
        properties: {}
      }
    }
  },

  {
    type: "function",
    function: {
      name: "calendar_create",
      description: "Create a Google Calendar event.",
      parameters: {
        type: "object",
        properties: {
          summary: {
            type: "string",
            description: "Event title"
          },
          description: {
            type: "string",
            description: "Event description"
          },
          start: {
            type: "string",
            description: "Event start date and time"
          },
          end: {
            type: "string",
            description: "Event end date and time"
          }
        },
        required: ["summary", "start", "end"]
      }
    }
  },

  {
    type: "function",
    function: {
      name: "remember_fact",
      description: "Save an important fact in long-term memory.",
      parameters: {
        type: "object",
        properties: {
          fact: {
            type: "string",
            description: "Information to remember"
          }
        },
        required: ["fact"]
      }
    }
  }
];

// ==========================================
// TOOL EXECUTION
// ==========================================

async function runTool(name: string, args: any) {
  try {
    switch (name) {
      case "news_search":
        return await getLiveNews(args.query);

      case "youtube_channel_stats":
        return await getChannelSummary(args.channelId);

      case "youtube_latest_comments":
        return await getLatestComments(args.videoId);

      case "stock_quote":
        return await getQuote(args.symbol);

      case "calendar_list":
        return await listEvents();

      case "calendar_create":
        return await createEvent(
          args.summary,
          args.description || "",
          args.start,
          args.end
        );

      case "remember_fact":
        await rememberFact(args.fact);
        return {
          success: true,
          message: "Information saved to memory."
        };

      default:
        return {
          error: "Unknown tool: " + name
        };
    }
  } catch (error: any) {
    console.error("TOOL ERROR:", name, error);

    return {
      error: error?.message || "Tool execution failed."
    };
  }
}

// ==========================================
// GROQ API REQUEST
// ==========================================

async function groqRequest(
  apiKey: string,
  messages: any[]
) {
  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",

      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        model: "openai/gpt-oss-20b",

        messages,

        tools,

        tool_choice: "auto",

        parallel_tool_calls: false,

        temperature: 0.6,

        max_completion_tokens: 1500
      }),

      signal: AbortSignal.timeout(60000)
    }
  );

  if (!response.ok) {
    const errorText = await response.text();

    console.error(
      "GROQ API ERROR:",
      response.status,
      errorText
    );

    throw new Error(
      `Groq API error (${response.status}): ${errorText.slice(0, 500)}`
    );
  }

  return await response.json();
}

// ==========================================
// MAIN POST HANDLER
// ==========================================

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        {
          error: "GROQ_API_KEY is missing in Vercel Environment Variables."
        },
        { status: 503 }
      );
    }

    const body = await req.json();

    const message = body?.message;

    if (
      typeof message !== "string" ||
      !message.trim()
    ) {
      return NextResponse.json(
        {
          error: "Message is required."
        },
        { status: 400 }
      );
    }

    // --------------------------------------
    // CURRENT INDIA DATE
    // --------------------------------------

    const current = getIndiaDate();

    // Direct date/time answers avoid AI guessing.
    const dateAnswer = getDateAnswer(message);

    if (dateAnswer) {
      return NextResponse.json({
        reply: dateAnswer,
        date: current.date,
        day: current.day,
        time: current.time,
        timezone: current.timezone
      });
    }

    // --------------------------------------
    // LONG TERM MEMORY
    // --------------------------------------

    let memories: any = [];

    try {
      memories = await recallMemory();
    } catch (error) {
      console.error("MEMORY RECALL ERROR:", error);
    }

    // --------------------------------------
    // SYSTEM PROMPT
    // --------------------------------------

    const systemPrompt = `
You are ULTRON, a helpful personal AI assistant.

PERSONALITY:
- Intelligent, clear, friendly and professional.
- Speak naturally like a real AI assistant.
- Understand English, Hindi and Hinglish.
- Reply in the same language the user uses.
- Keep simple answers short.
- Explain technical topics step by step.

CURRENT DATE AND TIME:
- Current India date: ${current.date}
- Current weekday: ${current.day}
- Current ISO date: ${current.isoDate}
- Current India time: ${current.time}
- Timezone: Asia/Kolkata

IMPORTANT DATE RULES:
- Always use the date and time provided above.
- Never guess the current date.
- Never use an outdated date from your training data.
- If asked today's date, day or time, answer using the provided values.
- Interpret relative dates using the current India date.

TOOLS:
You can use the available tools for:
- Live news searches.
- YouTube channel statistics.
- YouTube video comments.
- Stock quotes.
- Google Calendar events.
- Saving important information to memory.

TOOL RULES:
- Use tools when the user asks for information that requires them.
- Do not invent tool results.
- If a tool fails, explain that it is temporarily unavailable.
- Only say something was saved when the memory tool confirms success.
- Only say a calendar event was created when the calendar tool confirms success.

MEMORY:
${JSON.stringify(memories)}

Remember:
You are ULTRON. Help the user accurately and honestly.
`;

    // --------------------------------------
    // CONVERSATION HISTORY
    // --------------------------------------

    const history = Array.isArray(body?.history)
      ? body.history
      : [];

    const safeHistory = history
      .filter(
        (item: any) =>
          item &&
          (item.role === "user" ||
            item.role === "assistant") &&
          typeof item.content === "string"
      )
      .slice(-12)
      .map((item: any) => ({
        role: item.role,
        content: item.content.slice(0, 4000)
      }));

    const messages: any[] = [
      {
        role: "system",
        content: systemPrompt
      },
      ...safeHistory,
      {
        role: "user",
        content: message
      }
    ];

    // --------------------------------------
    // GROQ TOOL CALLING LOOP
    // --------------------------------------

    let finalReply = "";

    for (let i = 0; i < 6; i++) {
      const result = await groqRequest(
        apiKey,
        messages
      );

      const assistantMessage =
        result?.choices?.[0]?.message;

      if (!assistantMessage) {
        throw new Error("Groq returned an empty response.");
      }

      messages.push(assistantMessage);

      const toolCalls =
        assistantMessage.tool_calls || [];

      // No more tools: final response.
      if (toolCalls.length === 0) {
        finalReply =
          assistantMessage.content || "";

        break;
      }

      // Execute requested tools.
      for (const toolCall of toolCalls) {
        const toolName =
          toolCall.function?.name;

        let args: any = {};

        try {
          args = JSON.parse(
            toolCall.function?.arguments || "{}"
          );
        } catch {
          args = {};
        }

        const toolResult = await runTool(
          toolName,
          args
        );

        messages.push({
          role: "tool",
          tool_call_id: toolCall.id,
          content: JSON.stringify(toolResult)
        });
      }
    }

    // --------------------------------------
    // RESPONSE
    // --------------------------------------

    if (!finalReply) {
      finalReply =
        "I processed your request, but could not generate a final response. Please try again.";
    }

    return NextResponse.json({
      reply: finalReply,
      date: current.date,
      day: current.day,
      time: current.time,
      timezone: current.timezone
    });

  } catch (error: any) {
    console.error("ULTRON CHAT ERROR:", error);

    return NextResponse.json(
      {
        error:
          error?.message ||
          "Something went wrong with ULTRON."
      },
      { status: 500 }
    );
  }
}
