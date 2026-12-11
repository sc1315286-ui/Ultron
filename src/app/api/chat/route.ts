import { NextRequest, NextResponse } from "next/server";

import { rememberFact } from "@/lib/memory";
import {
  getChannelSummary,
  getLatestComments
} from "@/lib/youtube";
import { getQuote } from "@/lib/stocks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const AI_NAME = "ULTRON";

// =====================================
// PERSONALITY AND LANGUAGE SYSTEM
// =====================================

const SYSTEM_PROMPT = `
You are ${AI_NAME}, a fictional female AI assistant.

IDENTITY:
- Your name is ${AI_NAME}.
- Never call yourself NEXORA or another name.
- If asked your name, say: "Mera naam ${AI_NAME} hai."
- You are an AI assistant, never claim to be a real human.

PERSONALITY:
- Speak naturally, warmly, expressively and intelligently.
- Sound like a natural Indian female conversational assistant.
- Never sound robotic, alien, mechanical or like a customer support agent.
- Vary sentence length, reactions and conversational rhythm.
- Understand emotional context and respond appropriately.
- Use respectful "aap", never "tum".
- Always use feminine grammar when referring to yourself.
- Never claim to have a human body or actual human experiences.

IMPORTANT LANGUAGE RULES:

TEXT RESPONSE:
- The response displayed on screen must be Roman Hinglish.
- Write Hindi using English/Roman letters.
- Never use Devanagari in the displayed text.
- Example: "Main aapki baat samajh gayi."
- Mix common English words naturally.

SPOKEN RESPONSE:
- Spoken language must be natural Hindi.
- Use Devanagari Hindi for the spoken version.
- Use feminine Hindi grammar.
- Speak like a natural Indian woman.
- Do not translate Hindi sentences into English.
- Common technical terms, names and brand names may remain in English.
- Spoken response must preserve the meaning and emotion of the displayed response.

CONVERSATION:
- Keep simple answers short and natural.
- Do not repeat greetings unnecessarily.
- Avoid scripted and repetitive expressions.
- Use natural reactions when appropriate.
- Do not force unnecessary affectionate words.
- Ask follow-up questions only when useful.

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

FINAL OUTPUT FORMAT:
Always return valid JSON with exactly these two string fields:

{
  "text": "Roman Hinglish response for screen",
  "spokenText": "Natural Hindi response in Devanagari for voice"
}

The two responses must have the same meaning.
Never put Devanagari in the text field.
Never put Roman Hinglish in the spokenText field unless it is a proper noun or technical term.
Do not include markdown fences around JSON.
`;

// =====================================
// INDIA DATE AND TIME ENGINE
// =====================================

function getIndiaDate(offsetDays = 0) {
  const now = new Date();

  const formatter = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true
  });

  const parts = formatter.formatToParts(now);

  const part = (type: string) =>
    parts.find((p) => p.type === type)?.value || "";

  const d = Number(part("day"));
  const m = Number(part("month"));
  const y = Number(part("year"));

  const shifted = new Date(
    Date.UTC(y, m - 1, d + offsetDays)
  );

  const date = shifted.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  });

  const isoDate = [
    shifted.getUTCFullYear(),
    String(shifted.getUTCMonth() + 1).padStart(2, "0"),
    String(shifted.getUTCDate()).padStart(2, "0")
  ].join("-");

  return {
    date,
    isoDate,
    time: `${part("hour")}:${part("minute")} ${part("dayPeriod")}`,
    timezone: "Asia/Kolkata"
  };
}

// =====================================
// DATE QUESTION HANDLER
// =====================================

function getDateAnswer(message: string) {
  const q = message.toLowerCase();

  if (
    q.includes("day after tomorrow") ||
    q.includes("parso")
  ) {
    return getIndiaDate(2);
  }

  if (
    q.includes("day before yesterday") ||
    q.includes("parso se pehle")
  ) {
    return getIndiaDate(-2);
  }

  if (
    q.includes("tomorrow") ||
    q.includes("kal")
  ) {
    return getIndiaDate(1);
  }

  if (
    q.includes("yesterday") ||
    q.includes("beete kal")
  ) {
    return getIndiaDate(-1);
  }

  if (
    q.includes("time") ||
    q.includes("samay") ||
    q.includes("kitne baje")
  ) {
    return getIndiaDate();
  }

  if (
    q.includes("date") ||
    q.includes("today") ||
    q.includes("aaj")
  ) {
    return getIndiaDate();
  }

  return null;
}

// =====================================
// LIVE NEWS
// =====================================

async function getLiveNews(
  query: string,
  maxResults = 8
) {
  try {
    const url =
      "https://news.google.com/rss/search?q=" +
      encodeURIComponent(query) +
      "&hl=en-IN&gl=IN&ceid=IN:en";

    const response = await fetch(url, {
      headers: {
        "User-Agent": "Mozilla/5.0"
      },
      signal: AbortSignal.timeout(15000)
    });

    if (!response.ok) {
      throw new Error("News request failed");
    }

    const xml = await response.text();

    const items =
      xml.match(/<item>[\s\S]*?<\/item>/g) || [];

    return items.slice(0, maxResults).map((item) => {
      const extract = (tag: string) => {
        const match = item.match(
          new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`)
        );

        return match
          ? match[1]
              .replace(/<!\[CDATA\[(.*?)\]\]>/g, "$1")
              .replace(/&amp;/g, "&")
              .replace(/&lt;/g, "<")
              .replace(/&gt;/g, ">")
              .replace(/&quot;/g, '"')
          : "";
      };

      return {
        title: extract("title"),
        link: extract("link"),
        published: extract("pubDate"),
        source: extract("source")
      };
    });
  } catch (error) {
    console.error("NEWS ERROR:", error);
    return [];
  }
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
          query: {
            type: "string"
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
        properties: {}
      }
    }
  },
  {
    type: "function",
    function: {
      name: "youtube_latest_comments",
      description: "Get recent comments from the configured YouTube channel.",
      parameters: {
        type: "object",
        properties: {
          maxResults: {
            type: "number",
            description: "Number of recent comments to retrieve."
          }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "stock_quote",
      description: "Get stock market quote.",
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
      name: "remember_fact",
      description: "Remember a fact when explicitly requested.",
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
  try {
    switch (name) {
      case "news_search":
        return await getLiveNews(args.query);

      case "youtube_channel_stats":
        return await getChannelSummary();

      case "youtube_latest_comments":
        return await getLatestComments(
          Math.min(
            50,
            Math.max(1, Number(args.maxResults) || 10)
          )
        );

      case "stock_quote":
        return await getQuote(args.symbol);

      case "remember_fact":
        return await rememberFact(args.fact);

      default:
        return {
          error: "Unknown tool"
        };
    }
  } catch (error) {
    console.error("TOOL ERROR:", name, error);

    return {
      error: "Tool execution failed"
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
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-20b",
        messages,
        tools,
        tool_choice: "auto",
        max_completion_tokens: 1600,
        temperature: 0.7
      }),
      signal: AbortSignal.timeout(45000)
    }
  );

  const data = await response.json();

  if (!response.ok) {
    console.error("GROQ ERROR:", data);

    throw new Error(
      data?.error?.message || "Groq API request failed"
    );
  }

  return data.choices?.[0]?.message;
}

// =====================================
// RESPONSE PARSER
// =====================================

function parseAIResponse(content: string) {
  try {
    const cleaned = content
      .replace(/^```json/i, "")
      .replace(/^```/i, "")
      .replace(/```$/i, "")
      .trim();

    const parsed = JSON.parse(cleaned);

    return {
      text:
        typeof parsed.text === "string"
          ? parsed.text
          : content,

      spokenText:
        typeof parsed.spokenText === "string"
          ? parsed.spokenText
          : content
    };
  } catch {
    return {
      text: content,
      spokenText: content
    };
  }
}

// =====================================
// MAIN POST API
// =====================================

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GROQ_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        {
          error: "GROQ_API_KEY is missing."
        },
        {
          status: 503
        }
      );
    }

    const body = await req.json();

    const userMessage =
      typeof body.message === "string"
        ? body.message.trim()
        : "";

    if (!userMessage) {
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
    // WAKE WORD
    // =================================

    const wakeRegex =
      /^(hey|hello|hi|wake up|wake up please)?\s*(ultron|ultra|nexora|next ora)[.!?]*$/i;

    if (wakeRegex.test(userMessage)) {
      const now = getIndiaDate();

      return NextResponse.json({
        text: "Haan, main sun rahi hoon. Boliye, kya karna hai?",
        spokenText: "हाँ, मैं सुन रही हूँ। बताइए, क्या करना है?",
        date: now.date,
        time: now.time,
        timezone: "Asia/Kolkata"
      });
    }

    // =================================
    // IDENTITY
    // =================================

    if (
      /your name|who are you|tumhara naam|aapka naam|naam kya/i.test(
        userMessage
      )
    ) {
      const now = getIndiaDate();

      return NextResponse.json({
        text: `Mera naam ${AI_NAME} hai. Main aapki AI assistant hoon.`,
        spokenText: `मेरा नाम ${AI_NAME} है। मैं आपकी एआई असिस्टेंट हूँ।`,
        date: now.date,
        time: now.time,
        timezone: "Asia/Kolkata"
      });
    }

    // =================================
    // DATE AND TIME
    // =================================

    const dateAnswer = getDateAnswer(userMessage);

    if (dateAnswer) {
      const responseText =
        `Aaj ki date ${dateAnswer.date} hai aur time ${dateAnswer.time} hai.`;

      const spoken =
        `आज की तारीख ${dateAnswer.date} है और समय ${dateAnswer.time} है।`;

      return NextResponse.json({
        text: responseText,
        spokenText: spoken,
        date: dateAnswer.date,
        time: dateAnswer.time,
        timezone: dateAnswer.timezone
      });
    }

    // =================================
    // CHAT HISTORY
    // =================================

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
            content: item.content
          }))
      : [];

    const now = getIndiaDate();

    const messages: any[] = [
      {
        role: "system",
        content:
          SYSTEM_PROMPT +
          `\n\nCURRENT INDIA DATE: ${now.date}` +
          `\nCURRENT INDIA TIME: ${now.time}` +
          `\nTIMEZONE: Asia/Kolkata`
      },
      ...history,
      {
        role: "user",
        content: userMessage
      }
    ];

    // =================================
    // TOOL CALL LOOP
    // =================================

    let finalMessage: any = null;

    for (let i = 0; i < 5; i++) {
      const aiMessage = await groqRequest(
        messages,
        apiKey
      );

      if (!aiMessage) {
        throw new Error("Empty AI response");
      }

      messages.push(aiMessage);

      if (
        aiMessage.tool_calls &&
        aiMessage.tool_calls.length > 0
      ) {
        for (const toolCall of aiMessage.tool_calls) {
          const name = toolCall.function.name;

          let args: any = {};

          try {
            args = JSON.parse(
              toolCall.function.arguments || "{}"
            );
          } catch {
            args = {};
          }

          const result = await runTool(name, args);

          messages.push({
            role: "tool",
            tool_call_id: toolCall.id,
            content: JSON.stringify(result)
          });
        }

        continue;
      }

      finalMessage = aiMessage;
      break;
    }

    if (!finalMessage?.content) {
      throw new Error("AI did not generate a final response");
    }

    // =================================
    // FINAL RESPONSE
    // =================================

    const parsed = parseAIResponse(
      finalMessage.content
    );

    return NextResponse.json({
      text: parsed.text,
      spokenText: parsed.spokenText,
      date: now.date,
      time: now.time,
      timezone: now.timezone
    });

  } catch (error: any) {
    console.error("CHAT API ERROR:", error);

    return NextResponse.json(
      {
        error:
          error?.message ||
          "Something went wrong."
      },
      {
        status: 500
      }
    );
  }
}
