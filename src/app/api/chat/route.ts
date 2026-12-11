import { NextRequest, NextResponse } from "next/server";

import { recallMemory, rememberFact } from "@/lib/memory";
import { getChannelSummary, getLatestComments } from "@/lib/youtube";
import { getQuote } from "@/lib/stocks";
import { listEvents, createEvent } from "@/lib/calendar";

export const runtime = "nodejs";

// =====================================
// INDIA DATE AND TIME ENGINE
// =====================================

function getIndiaDate() {
  const now = new Date();

  const date = new Intl.DateTimeFormat("hi-IN", {
    dateStyle: "full",
    timeZone: "Asia/Kolkata"
  }).format(now);

  const day = new Intl.DateTimeFormat("hi-IN", {
    weekday: "long",
    timeZone: "Asia/Kolkata"
  }).format(now);

  const isoDate = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Kolkata"
  }).format(now);

  const time = new Intl.DateTimeFormat("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
    timeZone: "Asia/Kolkata"
  }).format(now);

  return {
    date,
    day,
    isoDate,
    time,
    timezone: "Asia/Kolkata"
  };
}

// =====================================
// DATE QUESTION DETECTOR
// =====================================

function getDateAnswer(message: string) {
  const q = message.toLowerCase().trim();

  const dayQuestions = [
    "aaj kon sa din",
    "aaj ka din",
    "aaj kya din",
    "aaj kaun sa din",
    "today is which day",
    "what day is today",
    "which day is today",
    "what day is it",
    "day today",
    "आज कौन सा दिन",
    "आज कौन सा वार",
    "आज क्या दिन",
    "आज कौन सा दिन है"
  ];

  const dateQuestions = [
    "aaj ki date",
    "aaj kya date",
    "aaj ki tarikh",
    "aaj tarikh",
    "today date",
    "today's date",
    "what is the date",
    "what is today's date",
    "current date",
    "आज की तारीख",
    "आज क्या तारीख",
    "आज तारीख क्या है",
    "आज की डेट"
  ];

  const timeQuestions = [
    "abhi kitna time",
    "abhi time kya hai",
    "current time",
    "what time is it",
    "what is the time",
    "time now",
    "अभी कितना समय",
    "अभी कितने बजे हैं",
    "अभी टाइम क्या है"
  ];

  const current = getIndiaDate();

  const matches = (patterns: string[]) =>
    patterns.some(pattern => q.includes(pattern));

  if (matches(dayQuestions)) {
    return `आज ${current.day} है।`;
  }

  if (matches(dateQuestions)) {
    return `आज की तारीख ${current.date} है।`;
  }

  if (matches(timeQuestions)) {
    return `अभी भारत में ${current.time} बज रहे हैं।`;
  }

  if (
    q.includes("aaj") &&
    (q.includes("din") || q.includes("day"))
  ) {
    return `आज ${current.day} है।`;
  }

  if (
    q.includes("aaj") &&
    (q.includes("date") || q.includes("tarikh"))
  ) {
    return `आज की तारीख ${current.date} है।`;
  }

  return null;
}

// =====================================
// LIVE NEWS ENGINE
// =====================================

function decodeXml(text: string) {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ");
}

function getTag(item: string, tag: string) {
  const match = item.match(
    new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, "i")
  );

  return match ? decodeXml(match[1].trim()) : "";
}

async function getLiveNews(
  query: string,
  maxResults = 8
) {
  const search = String(
    query || "India latest news"
  ).trim();

  const limit = Math.min(
    15,
    Math.max(1, maxResults)
  );

  const url =
    "https://news.google.com/rss/search?q=" +
    encodeURIComponent(search) +
    "&hl=en-IN&gl=IN&ceid=IN:en";

  const response = await fetch(url, {
    cache: "no-store",
    headers: {
      "User-Agent": "ULTRON-News-Assistant/1.0"
    },
    signal: AbortSignal.timeout(12000)
  });

  if (!response.ok) {
    throw new Error(
      "News service is temporarily unavailable."
    );
  }

  const xml = await response.text();

  const items =
    xml.match(/<item>([\s\S]*?)<\/item>/gi) || [];

  return {
    query: search,
    total: Math.min(items.length, limit),

    news: items.slice(0, limit).map(item => ({
      title: getTag(item, "title"),
      link: getTag(item, "link"),
      published: getTag(item, "pubDate"),
      source: getTag(item, "source")
    }))
  };
}

// =====================================
// GROQ TOOLS
// =====================================

const tools: any[] = [
  {
    type: "function",
    function: {
      name: "news_search",
      description:
        "Search current news including India, world, AI, technology and sports news.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string"
          },
          maxResults: {
            type: "number"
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
      description:
        "Get statistics for the configured YouTube channel.",
      parameters: {
        type: "object",
        properties: {}
      }
    }
  },

  {
    type: "function",
    function: {
      name: "youtube_latest_comments",
      description:
        "Get recent comments on configured YouTube videos.",
      parameters: {
        type: "object",
        properties: {
          maxResults: {
            type: "number"
          }
        }
      }
    }
  },

  {
    type: "function",
    function: {
      name: "stock_quote",
      description:
        "Get an informational stock quote.",
      parameters: {
        type: "object",
        properties: {
          symbol: {
            type: "string"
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
      description:
        "List upcoming calendar events.",
      parameters: {
        type: "object",
        properties: {
          days: {
            type: "number"
          }
        }
      }
    }
  },

  {
    type: "function",
    function: {
      name: "calendar_create",
      description:
        "Create a calendar event when clearly requested.",
      parameters: {
        type: "object",
        properties: {
          summary: {
            type: "string"
          },
          start: {
            type: "string"
          },
          end: {
            type: "string"
          },
          description: {
            type: "string"
          }
        },
        required: [
          "summary",
          "start",
          "end"
        ]
      }
    }
  },

  {
    type: "function",
    function: {
      name: "remember_fact",
      description:
        "Save a stable fact explicitly requested by the user.",
      parameters: {
        type: "object",
        properties: {
          fact: {
            type: "string"
          }
        },
        required: ["fact"]
      }
    }
  }
];

// =====================================
// TOOL EXECUTION
// =====================================

async function runTool(
  name: string,
  args: any
) {
  switch (name) {

    case "news_search":
      return getLiveNews(
        args.query || "India latest news",
        args.maxResults || 8
      );

    case "youtube_channel_stats":
      return getChannelSummary();

    case "youtube_latest_comments":
      return getLatestComments(
        Math.min(
          20,
          Math.max(1, args.maxResults || 10)
        )
      );

    case "stock_quote":
      return getQuote(
        String(args.symbol || "").toUpperCase()
      );

    case "calendar_list":
      return listEvents(
        Math.min(
          30,
          Math.max(1, args.days || 7)
        )
      );

    case "calendar_create":
      return createEvent(args);

    case "remember_fact":
      await rememberFact(args.fact);

      return {
        saved: true
      };

    default:
      return {
        error: "Unknown tool"
      };
  }
}

// =====================================
// GROQ API
// =====================================

async function groqRequest(
  messages: any[],
  apiKey: string
) {
  const response = await fetch(
    "https://api.groq.com/openai/v1/chat/completions",
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`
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

  const data = await response.json();

  if (!response.ok) {
    console.error("GROQ ERROR:", data);

    throw new Error(
      data?.error?.message ||
      "Groq API request failed."
    );
  }

  return data;
}

// =====================================
// MAIN CHAT API
// =====================================

export async function POST(
  req: NextRequest
) {
  try {

    // API KEY

    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "GROQ_API_KEY is not configured in Vercel."
        },
        {
          status: 503
        }
      );
    }

    // REQUEST BODY

    const body = await req.json();

    const message = body.message;

    const history = Array.isArray(body.history)
      ? body.history
      : [];

    if (
      typeof message !== "string" ||
      !message.trim()
    ) {
      return NextResponse.json(
        {
          error: "Message is required."
        },
        {
          status: 400
        }
      );
    }

    // =================================
    // CURRENT DATE DIRECT ANSWERS
    // =================================

    const current = getIndiaDate();

    const directAnswer = getDateAnswer(message);

    if (directAnswer) {
      return NextResponse.json({
        reply: directAnswer,
        date: current.date,
        day: current.day,
        time: current.time,
        timezone: current.timezone
      });
    }

    // =================================
    // MEMORY
    // =================================

    const memories = await recallMemory();

    const memoryText =
      memories
        .map((x: any) => "- " + x.fact)
        .join("\n") || "No saved facts yet.";

    // =================================
    // SYSTEM PROMPT
    // =================================

    const systemPrompt = `
You are ULTRON, a capable personal AI assistant.

Your wake phrase is Hey Nexora.

You support Hindi, Hinglish and English.

==================================
CURRENT DATE AND TIME
==================================

Date: ${current.date}

Day: ${current.day}

ISO Date: ${current.isoDate}

Time: ${current.time}

Timezone: Asia/Kolkata (India).

Use this information for date and time questions.

Never guess the current date or day.

==================================
LIVE NEWS
==================================

Use news_search for latest, today's, breaking, India,
world, technology, AI and sports news.

Never invent news.

Use actual returned articles.

==================================
YOUTUBE
==================================

Use YouTube tools for channel statistics and comments.

==================================
STOCKS
==================================

Use stock_quote for informational stock information.

Never give personalized buy or sell instructions.

==================================
CALENDAR
==================================

Use calendar tools for events.

Ask for missing important details.

Only create events when clearly requested.

==================================
MEMORY
==================================

Only save stable facts when explicitly requested.

Saved facts:

${memoryText}

==================================
RESPONSE RULES
==================================

Always respond naturally.

Support Hindi and English.

Never invent information.

Never claim a tool succeeded unless it returned success.

Be helpful and respectful.
`;

    // =================================
    // CHAT HISTORY
    // =================================

    const messages: any[] = [
      {
        role: "system",
        content: systemPrompt
      }
    ];

    const safeHistory = history
      .filter(
        (m: any) =>
          m &&
          (
            m.role === "user" ||
            m.role === "assistant"
          ) &&
          typeof m.content === "string" &&
          m.content.trim()
      )
      .slice(-12);

    for (const item of safeHistory) {
      messages.push({
        role:
          item.role === "assistant"
            ? "assistant"
            : "user",

        content: item.content.slice(0, 6000)
      });
    }

    messages.push({
      role: "user",
      content: message.trim()
    });

    // =================================
    // GROQ AI TOOL LOOP
    // =================================

    let finalReply = "";

    for (let i = 0; i < 5; i++) {

      const result = await groqRequest(
        messages,
        apiKey
      );

      const assistantMessage =
        result.choices?.[0]?.message;

      if (!assistantMessage) {
        throw new Error(
          "Groq returned an empty response."
        );
      }

      messages.push(assistantMessage);

      const calls =
        assistantMessage.tool_calls || [];

      // FINAL ANSWER

      if (calls.length === 0) {
        finalReply =
          assistantMessage.content || "";

        break;
      }

      // EXECUTE TOOLS

      for (const call of calls) {

        const name = call.function?.name;

        let args: any = {};

        try {
          args = JSON.parse(
            call.function?.arguments || "{}"
          );
        } catch {
          args = {};
        }

        let value: any;

        try {
          value = await runTool(name, args);
        } catch (error) {
          value = {
            error:
              error instanceof Error
                ? error.message
                : "Tool execution failed."
          };
        }

        messages.push({
          role: "tool",

          tool_call_id: call.id,

          content: JSON.stringify(value)
        });
      }
    }

    if (!finalReply) {
      finalReply =
        "I could not generate a final response. Please try again.";
    }

    // =================================
    // RESPONSE
    // =================================

    return NextResponse.json({
      reply: finalReply,
      date: current.date,
      day: current.day,
      time: current.time,
      timezone: current.timezone
    });

  } catch (error) {

    console.error(
      "ULTRON ERROR:",
      error
    );

    const errorMessage =
      error instanceof Error
        ? error.message
        : "Unexpected server error.";

    const isQuota =
      errorMessage.includes("429") ||
      errorMessage.toLowerCase().includes("quota") ||
      errorMessage.toLowerCase().includes("rate limit");

    return NextResponse.json(
      {
        error: isQuota
          ? "Groq usage limit reached. Please try again later."
          : errorMessage
      },
      {
        status: isQuota ? 429 : 500
      }
    );
  }
}
