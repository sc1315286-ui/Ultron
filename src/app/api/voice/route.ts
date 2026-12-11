import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.ELEVENLABS_KEY?.trim();
    const voiceId = process.env.VOICE_ID?.trim();

    if (!apiKey || !voiceId) {
      return NextResponse.json(
        {
          success: false,
          error: "ElevenLabs configuration missing.",
          details: !apiKey
            ? "ELEVENLABS_KEY is missing."
            : "VOICE_ID is missing."
        },
        { status: 503 }
      );
    }

    let body: { text?: unknown };

    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Invalid JSON request." },
        { status: 400 }
      );
    }

    if (typeof body.text !== "string" || !body.text.trim()) {
      return NextResponse.json(
        { success: false, error: "Text is required." },
        { status: 400 }
      );
    }

    const text = body.text.trim().slice(0, 4000);

    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(
        voiceId
      )}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": apiKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg"
        },
        body: JSON.stringify({
          text,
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

    if (!response.ok) {
      const rawError = await response.text();

      let details = rawError;

      try {
        const parsed = JSON.parse(rawError);
        details =
          parsed?.detail?.message ||
          parsed?.detail?.status ||
          parsed?.message ||
          rawError;
      } catch {
        // Keep original error text.
      }

      console.error("ELEVENLABS API ERROR:", {
        status: response.status,
        details
      });

      return NextResponse.json(
        {
          success: false,
          error: "ElevenLabs request failed.",
          upstreamStatus: response.status,
          details: String(details).slice(0, 1500)
        },
        { status: 502 }
      );
    }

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
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff"
      }
    });

  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : "Unknown server error.";

    console.error("ULTRON VOICE ERROR:", message);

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
