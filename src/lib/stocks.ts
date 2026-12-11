export async function getQuote(symbol:string){
 const key=process.env.FINNHUB_API_KEY;if(!key)throw new Error("Set FINNHUB_API_KEY to enable stock quotes.");
 if(!/^[A-Z0-9.^-]{1,15}$/.test(symbol))throw new Error("Invalid ticker symbol.");
 const [q,c]=await Promise.all([fetch(`https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${key}`),fetch(`https://finnhub.io/api/v1/stock/profile2?symbol=${encodeURIComponent(symbol)}&token=${key}`)]);
 const quote=await q.json(),company=await c.json();if(!q.ok||!quote||quote.c===0)throw new Error("Quote unavailable for this symbol.");
 return {symbol,name:company.name||symbol,current:quote.c,change:quote.d,changePercent:quote.dp,high:quote.h,low:quote.l,asOf:"Latest provider quote"};
}