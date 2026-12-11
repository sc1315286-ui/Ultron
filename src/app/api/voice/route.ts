import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    // API CONFIG
    const apiKey = process.env.ELEVENLABS_KEY;
    const voiceId = process.env.VOICE_ID;

    if (!apiKey || !voiceId) {
      return NextResponse.json(
        {
          success: false,
          error: "ElevenLabs configuration missing.",
          details: !apiKey
            ? "ELEVENLABS_KEY is missing in Vercel Environment Variables."
            : "VOICE_ID is missing in Vercel Environment Variables."
        },
        { status: 503 }
      );
    }

    // REQUEST BODY
    let body;

    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: "Invalid JSON request."
        },
        { status: 400 }
      );
    }

    const text = body?.text;

    if (
      typeof text !== "string" ||
      !text.trim()
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "Text is required."
        },
        { status: 400 }
      );
    }

    // ELEVENLABS REQUEST
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(
        voiceId
      )}?output_format=mp3_44100_128`,
      {
        method: "POST",

        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          "Accept": "audio/mpeg"
        },

        body: JSON.stringify({
          text: text.trim().slice(0, 4000),

          model_id: "eleven_multilingual_v2",

          voice_settings: {
            stability: 0.40,
            similarity_boost: 0.80,
            style: 0.35,
            use_speaker_boost: true
          }
        }),

        signal: AbortSignal.timeout(45000),

        cache: "no-store"
      }
    );

    // ERROR HANDLING
    if (!response.ok) {
      const errorDetails = await response.text();

      console.error(
        "ELEVENLABS ERROR:",
        response.status,
        errorDetails
      );

      return NextResponse.json(
        {
          success: false,
          error: "ElevenLabs request failed.",
          status: response.status,
          details: errorDetails.slice(0, 1500)
        },
        { status: 502 }
      );
    }

    // AUDIO RESPONSE
    const audio = await response.arrayBuffer();

    if (!audio.byteLength) {
      return NextResponse.json(
        {
          success: false,
          error: "ElevenLabs returned empty audio."
        },
        { status: 502 }
      );
    }

    return new NextResponse(audio, {
      status: 200,

      headers: {
        "Content-Type": "audio/mpeg",
        "Content-Length": String(audio.byteLength),
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "X-Content-Type-Options": "nosniff"
      }
    });

  } catch (error: unknown) {
    console.error("ULTRON VOICE ERROR:", error);

    const message =
      error instanceof Error
        ? error.message
        : "Unknown server error.";

    return NextResponse.json(
      {
        success: false,
        error: "Voice generation failed.",
        details: message
      },
      { status: 500 }
    );
  }
}
