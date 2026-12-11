import { NextRequest, NextResponse } from "next/server";
import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";

import { recallMemory, rememberFact } from "@/lib/memory";
import { getChannelSummary, getLatestComments } from "@/lib/youtube";
import { getQuote } from "@/lib/stocks";
import { listEvents, createEvent } from "@/lib/calendar";

export const runtime = "nodejs";

const declarations: any[] = [
  {
    name: "youtube_channel_stats",
    description: "Get statistics for the configured YouTube channel.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {},
    },
  },
  {
    name: "youtube_latest_comments",
    description: "Get recent comments on configured YouTube videos.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        maxResults: { type: SchemaType.NUMBER },
      },
    },
  },
  {
    name: "stock_quote",
    description: "Get an informational stock quote.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        symbol: { type: SchemaType.STRING },
      },
      required: ["symbol"],
    },
  },
  {
    name: "calendar_list",
    description: "List upcoming calendar events.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        days: { type: SchemaType.NUMBER },
      },
    },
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
        description: { type: SchemaType.STRING },
      },
      required: ["summary", "start", "end"],
    },
  },
  {
    name: "remember_fact",
    description: "Save a stable fact explicitly requested by the user.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        fact: { type: SchemaType.STRING },
      },
      required: ["fact"],
    },
  },
];

async function runTool(name: string, args: any) {
  switch (name) {
    case "youtube_channel_stats":
      return getChannelSummary();

    case "youtube_latest_comments":
      return getLatestComments(
        Math.min(20, Math.max(1, args.maxResults || 10))
      );

    case "stock_quote":
      return getQuote(String(args.symbol || "").toUpperCase());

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
    const history = Array.isArray(body.history) ? body.history : [];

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
          functionDeclarations: declarations,
        },
      ],
      systemInstruction: `
You are ULTRON, a concise and capable personal voice assistant.
Your wake phrase is Hey Nexora.
Use tools when relevant.
Ask before consequential calendar creation if details are ambiguous.
Never claim a tool succeeded unless it returned success.
For stocks provide information only, not buy/sell advice.
Remember only stable facts explicitly requested by the user.

Relevant long-term memory:
${memories.map((x: any) => "- " + x.fact).join("\n") || "No saved facts yet."}
      `,
    });

    // Normalize history and remove invalid leading model messages.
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
        parts: [{ text: m.content }],
      }));

    // Gemini requires history to begin with a user message.
    while (
      normalizedHistory.length > 0 &&
      normalizedHistory[0].role !== "user"
    ) {
      normalizedHistory.shift();
    }

    // Keep only the latest 12 messages.
    const safeHistory = normalizedHistory.slice(-12);

    const chat = model.startChat({
      history: safeHistory as any,
    });

    let result = await chat.sendMessage(message);
    let response = result.response;

    for (let i = 0; i < 4; i++) {
      const calls = response.functionCalls?.();

      if (!calls?.length) break;

      const outputs = [];

      for (const call of calls) {
        let value;

        try {
          value = await runTool(call.name, call.args || {});
        } catch (e) {
          value = {
            error: e instanceof Error ? e.message : "Tool failed",
          };
        }

        outputs.push({
          functionResponse: {
            name: call.name,
            response: {
              result: value,
            },
          },
        });
      }

      result = await chat.sendMessage(outputs as any);
      response = result.response;
    }

    return NextResponse.json({
      reply: response.text(),
    });

  } catch (e) {
    console.error("ULTRON CHAT ERROR:", e);

    return NextResponse.json(
      {
        error: e instanceof Error ? e.message : "Unexpected server error",
      },
      { status: 500 }
    );
  }
}
