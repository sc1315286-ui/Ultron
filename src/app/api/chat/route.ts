import { NextRequest, NextResponse } from "next/server";

import { recallMemory, rememberFact } from "@/lib/memory";
import { getChannelSummary, getLatestComments } from "@/lib/youtube";
import { getQuote } from "@/lib/stocks";
import { listEvents, createEvent } from "@/lib/calendar";

export const runtime = "nodejs";

// ===================================
// LIVE NEWS ENGINE
// ===================================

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

async function getLiveNews(query: string, maxResults = 8) {
  const search = String(query || "India latest news").trim();

  const limit = Math.min(15, Math.max(1, maxResults));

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
    throw new Error("News service is temporarily unavailable.");
  }

  const xml = await response.text();

  const items = xml.match(/<item>([\s\S]*?)<\/item>/gi) || [];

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

// ===================================
// GROQ TOOL DECLARATIONS
// ===================================

const tools = [
  {
    type: "function",
    function: {
      name: "news_search",
      description:
        "Search current news using Google News RSS. Use for latest, today's, breaking, India, world, technology and sports news.",
      parameters: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description: "News search topic."
          },
          maxResults: {
            type: "number",
            description: "Number of articles, maximum 15."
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
      description: "Get statistics for the configured YouTube channel.",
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
      description: "Get recent comments on configured YouTube videos.",
      parameters: {
        type: "object",
        properties: {
          maxResults: { type: "number" }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "stock_quote",
      description: "Get an informational stock quote.",
      parameters: {
        type: "object",
        properties: {
          symbol: { type: "string" }
        },
        required: ["symbol"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "calendar_list",
      description: "List upcoming calendar events.",
      parameters: {
        type: "object",
        properties: {
          days: { type: "number" }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "calendar_create",
      description: "Create a calendar event when clearly requested.",
      parameters: {
        type: "object",
        properties: {
          summary: { type: "string" },
          start: { type: "string" },
          end: { type: "string" },
          description: { type: "string" }
        },
        required: ["summary", "start", "end"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "remember_fact",
      description: "Save a stable fact explicitly requested by the user.",
      parameters: {
        type: "object",
        properties: {
          fact: { type: "string" }
        },
        required: ["fact"]
      }
    }
  }
];

// ===================================
// TOOL EXECUTION
// ===================================

async function runTool(name: string, args: any) {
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
        Math.min(20, Math.max(1, args.maxResults || 10))
      );

    case "stock_quote":
      return getQuote(
        String(args.symbol || "").toUpperCase()
      );

    case "calendar_list":
      return listEvents(
        Math.min(30, Math.max(1, args.days || 7))
      );

    case "calendar_create":
      return createEvent(args);

    case "remember_fact":
      await rememberFact(args.fact);
      return { saved: true };

    default:
      return { error: "Unknown tool" };
  }
}

// ===================================
// GROQ API REQUEST
// ===================================

async function groqRequest(messages: any[], apiKey: string) {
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
    console.error("GROQ API ERROR:", data);

    const error = data?.error?.message || "Groq API request failed.";

    throw new Error(error);
  }

  return data;
}

// ===================================
// CHAT API
// ===================================

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        {
          error: "GROQ_API_KEY is not configured in Vercel."
        },
        { status: 503 }
      );
    }

    const body = await req.json();

    const message = body.message;

    const history = Array.isArray(body.history)
      ? body.history
      : [];

    if (typeof message !== "string" || !message.trim()) {
      return NextResponse.json(
        { error: "Message is required." },
        { status: 400 }
      );
    }

    // ===================================
    // MEMORY
    // ===================================

    const memories = await recallMemory();

    const memoryText =
      memories
        .map((x: any) => "- " + x.fact)
        .join("\n") || "No saved facts yet.";

    // ===================================
    // SYSTEM INSTRUCTIONS
    // ===================================

    const systemPrompt = `
You are ULTRON, a capable personal AI assistant.

Your wake phrase is Hey Nexora.

You support Hindi, Hinglish and English.

Always reply naturally and clearly.

CAPABILITIES:

1. LIVE NEWS

Use news_search for:
- Today's news
- Latest news
- Breaking news
- India news
- World news
- Technology news
- AI news
- Sports news
- Current events

Never invent news.
Use actual returned articles.
Mention publication dates when available.
Summarize news clearly.

2. YOUTUBE

Use YouTube tools for channel statistics and comments.

3. STOCKS

Use stock_quote for informational stock information.
Never give personalized buy or sell instructions.

4. CALENDAR

Use calendar tools for events.
Ask for missing important details.
Only create events when clearly requested.

5. MEMORY

Only save stable facts when the user explicitly asks you to remember them.

LONG-TERM MEMORY:

${memoryText}

IMPORTANT:
- Never claim an action succeeded unless the tool confirms it.
- Do not invent information.
- Answer in the user's language.
- Keep ordinary answers concise.
- Be helpful and respectful.
`;

    // ===================================
    // CONVERSATION HISTORY
    // ===================================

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
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" &&
          m.content.trim()
      )
      .slice(-12);

    for (const item of safeHistory) {
      messages.push({
        role: item.role === "assistant" ? "assistant" : "user",
        content: item.content.slice(0, 6000)
      });
    }

    messages.push({
      role: "user",
      content: message.trim()
    });

    // ===================================
    // AI + TOOL EXECUTION LOOP
    // ===================================

    let finalReply = "";

    for (let i = 0; i < 5; i++) {
      const result = await groqRequest(messages, apiKey);

      const assistantMessage =
        result.choices?.[0]?.message;

      if (!assistantMessage) {
        throw new Error("Groq returned an empty response.");
      }

      messages.push(assistantMessage);

      const calls = assistantMessage.tool_calls || [];

      // No more tools: final answer
      if (calls.length === 0) {
        finalReply = assistantMessage.content || "";
        break;
      }

      // Execute requested tools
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
        "I completed the available tool steps, but could not generate a final response. Please try again.";
    }

    return NextResponse.json({
      reply: finalReply
    });

  } catch (error) {
    console.error("ULTRON GROQ ERROR:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Unexpected server error.";

    const isQuota =
      message.includes("rate_limit") ||
      message.includes("429") ||
      message.toLowerCase().includes("quota");

    return NextResponse.json(
      {
        error: isQuota
          ? "Groq usage limit reached. Please try again later."
          : message
      },
      {
        status: isQuota ? 429 : 500
      }
    );
  }
}
