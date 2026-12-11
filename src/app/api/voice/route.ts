import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.ELEVENLABS_KEY;
    const voiceId = process.env.VOICE_ID;

    if (!apiKey || !voiceId) {
      return NextResponse.json(
        { error: "Missing ELEVENLABS_KEY or VOICE_ID environment variable." },
        { status: 503 }
      );
    }

    const body = await req.json();
    const text = body?.text;

    if (typeof text !== "string" || !text.trim()) {
      return NextResponse.json(
        { error: "Text is required." },
        { status: 400 }
      );
    }

    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voiceId)}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          "Accept": "audio/mpeg"
        },
        body: JSON.stringify({
          text: text.slice(0, 4000),
          model_id: "eleven_multilingual_v2",
          voice_settings: {
            stability: 0.45,
            similarity_boost: 0.75
          }
        }),
        signal: AbortSignal.timeout(30000)
      }
    );

    if (!response.ok) {
      const errorDetails = await response.text();

      console.error("ELEVENLABS ERROR:", response.status, errorDetails);

      return NextResponse.json(
        {
          error: "ElevenLabs request failed.",
          status: response.status,
          details: errorDetails.slice(0, 1000)
        },
        { status: 502 }
      );
    }

    const audio = await response.arrayBuffer();

    return new NextResponse(audio, {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(audio.byteLength),
        "Cache-Control": "no-store"
      }
    });

  } catch (error: any) {
    console.error("VOICE API ERROR:", error);

    return NextResponse.json(
      {
        error: "Voice generation failed.",
        details: error?.message || "Unknown error"
      },
      { status: 500 }
    );
  }
}
