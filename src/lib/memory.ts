import { sql } from "@vercel/postgres";
import fs from "node:fs/promises";
import path from "node:path";

export type MemoryFact={id:string;fact:string;createdAt:string};
const localFile=path.join(process.cwd(),"data","memory.json");
export async function recallMemory():Promise<MemoryFact[]>{
 if(process.env.POSTGRES_URL){
  try{const r=await sql`SELECT id, fact, created_at FROM memory_facts ORDER BY created_at DESC LIMIT 80`;
   return r.rows.map(x=>({id:String(x.id),fact:String(x.fact),createdAt:new Date(x.created_at).toISOString()}));}catch{return []}
 }
 try{return JSON.parse(await fs.readFile(localFile,"utf8")) as MemoryFact[]}catch{return []}
}
export async function rememberFact(fact:string){
 const clean=fact.trim().slice(0,500);if(!clean)return;
 if(process.env.POSTGRES_URL){await sql`INSERT INTO memory_facts (fact) VALUES (${clean})`;return}
 await fs.mkdir(path.dirname(localFile),{recursive:true});
 const old=await recallMemory();old.unshift({id:crypto.randomUUID(),fact:clean,createdAt:new Date().toISOString()});
 await fs.writeFile(localFile,JSON.stringify(old.slice(0,300),null,2),"utf8");
}