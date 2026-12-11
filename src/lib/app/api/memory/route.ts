import {NextRequest,NextResponse} from "next/server";import {recallMemory,rememberFact} from "@/lib/memory";
export async function GET(){return NextResponse.json({facts:await recallMemory()})}
export async function POST(req:NextRequest){const {fact}=await req.json();if(typeof fact!=="string"||!fact.trim())return NextResponse.json({error:"Fact is required."},{status:400});await rememberFact(fact);return NextResponse.json({saved:true})}
