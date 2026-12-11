import {NextResponse} from "next/server";import {getAuthUrl} from "@/lib/calendar";
export async function GET(){try{return NextResponse.redirect(getAuthUrl())}catch(e){return NextResponse.json({error:e instanceof Error?e.message:"OAuth error"},{status:500})}}
