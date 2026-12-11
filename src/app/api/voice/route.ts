import {NextRequest,NextResponse} from "next/server";
export async function POST(req:NextRequest){
 try{
  if(!process.env.ELEVENLABS_KEY||!process.env.VOICE_ID)return NextResponse.json({error:"ElevenLabs is not configured."},{status:503});
  const {text}=await req.json();if(typeof text!=="string"||!text.trim())return NextResponse.json({error:"Text is required."},{status:400});
  const r=await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(process.env.VOICE_ID)}`,{method:"POST",headers:{"xi-api-key":process.env.ELEVENLABS_KEY,"Content-Type":"application/json","Accept":"audio/mpeg"},body:JSON.stringify({text:text.slice(0,4000),model_id:"eleven_multilingual_v2",voice_settings:{stability:.45,similarity_boost:.75}})});
  if(!r.ok)return NextResponse.json({error:"ElevenLabs request failed."},{status:502});
  return new NextResponse(await r.arrayBuffer(),{headers:{"Content-Type":"audio/mpeg","Cache-Control":"no-store"}});
 }catch{return NextResponse.json({error:"Voice generation failed."},{status:500})}
}
