import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";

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
// GEMINI TOOLS
// ===================================

const declarations: any[] = [
  {
    name: "news_search",
    description: "Search current news using Google News RSS. Use this whenever the user asks for latest news, today's news, breaking news, India news, world news, technology news or sports news.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        query: {
          type: SchemaType.STRING,
          description: "News search topic, such as India latest news, world news, technology news or sports news."
        },
        maxResults: {
          type: SchemaType.NUMBER,
          description: "Number of news articles, maximum 15."
        }
      },
      required: ["query"]
    }
  },
  {
    name: "youtube_channel_stats",
    description: "Get statistics for the configured YouTube channel.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {}
    }
  },
  {
    name: "youtube_latest_comments",
    description: "Get recent comments on configured YouTube videos.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        maxResults: { type: SchemaType.NUMBER }
      }
    }
  },
  {
    name: "stock_quote",
    description: "Get an informational stock quote.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        symbol: { type: SchemaType.STRING }
      },
      required: ["symbol"]
    }
  },
  {
    name: "calendar_list",
    description: "List upcoming calendar events.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        days: { type: SchemaType.NUMBER }
      }
    }
  },
  {
    name: "calendar_create",
    description: "Create a calendar event when clearly requested.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        summary: { type: SchemaType.STRING },
        start: { type: SchemaType.STRING },
        end: { type: SchemaType.STRING },
        description: { type: SchemaType.STRING }
      },
      required: ["summary", "start", "end"]
    }
  },
  {
    name: "remember_fact",
    description: "Save a stable fact explicitly requested by the user.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        fact: { type: SchemaType.STRING }
      },
      required: ["fact"]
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
// CHAT API
// ===================================

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "GEMINI_KEY is not configured." },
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

    const memories = await recallMemory();

    const genAI = new GoogleGenerativeAI(apiKey);

    const model = genAI.getGenerativeModel({
      model: "gemini-3.8-flash",

      tools: [
        {
          functionDeclarations: declarations
        }
      ],

      systemInstruction: `
You are ULTRON, a capable personal AI assistant.

Your wake phrase is Hey Nexora.

You have access to these capabilities:

1. LIVE NEWS
Use news_search whenever the user asks about:
- Today's news
- Latest news
- Breaking news
- India news
- World news
- Technology and AI news
- Sports news
- Specific current events

Never invent news.
Use the actual returned articles.
Mention publication dates when available.
Summarize news clearly.
If no articles are returned, say that news could not be retrieved.

2. YOUTUBE
Use YouTube tools for channel statistics and comments.

3. STOCKS
Use stock_quote for informational stock information.
Never give personalized buy or sell instructions.

4. CALENDAR
Use calendar tools for events.
Ask for clarification if important details are missing.

5. MEMORY
Only save stable facts explicitly requested by the user.

Relevant long-term memory:
${memories.map((x: any) => "- " + x.fact).join("\n") || "No saved facts yet."}

Always respond naturally.
Support Hindi and English.
Do not claim a tool succeeded unless it returned success.
      `
    });

    // Normalize conversation history

    const normalizedHistory = history
      .filter(
        (m: any) =>
          m &&
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string" &&
          m.content.trim()
      )
      .map((m: any) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }]
      }));

    while (
      normalizedHistory.length > 0 &&
      normalizedHistory[0].role !== "user"
    ) {
      normalizedHistory.shift();
    }

    const safeHistory = normalizedHistory.slice(-12);

    const chat = model.startChat({
      history: safeHistory as any
    });

    let result = await chat.sendMessage(message);
    let response = result.response;

    // Execute function calls

    for (let i = 0; i < 4; i++) {
      const calls = response.functionCalls?.();

      if (!calls?.length) break;

      const outputs = [];

      for (const call of calls) {
        let value;

        try {
          value = await runTool(
            call.name,
            call.args || {}
          );
        } catch (e) {
          value = {
            error:
              e instanceof Error
                ? e.message
                : "Tool execution failed"
          };
        }

        outputs.push({
          functionResponse: {
            name: call.name,
            response: {
              result: value
            }
          }
        });
      }

      result = await chat.sendMessage(outputs as any);
      response = result.response;
    }

    return NextResponse.json({
      reply: response.text()
    });

  } catch (e) {
    console.error("ULTRON ERROR:", e);

    return NextResponse.json(
      {
        error:
          e instanceof Error
            ? e.message
            : "Unexpected server error"
      },
      { status: 500 }
    );
  }
}
