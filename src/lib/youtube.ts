export async function getChannelSummary(){
 const key=process.env.YOUTUBE_API_KEY,id=process.env.YOUTUBE_CHANNEL_ID;if(!key||!id)throw new Error("Set YOUTUBE_API_KEY and YOUTUBE_CHANNEL_ID.");
 const u=new URL("https://www.googleapis.com/youtube/v3/channels");u.search=new URLSearchParams({part:"snippet,statistics",id,key}).toString();
 const r=await fetch(u);const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"YouTube API error");
 const c=d.items?.[0];if(!c)throw new Error("Channel not found.");
 return {title:c.snippet.title,description:c.snippet.description,subscribers:c.statistics.subscriberCount,views:c.statistics.viewCount,videos:c.statistics.videoCount};
}
export async function getLatestComments(maxResults=10){
 const key=process.env.YOUTUBE_API_KEY,id=process.env.YOUTUBE_CHANNEL_ID;if(!key||!id)throw new Error("Set YouTube API credentials.");
 const u=new URL("https://www.googleapis.com/youtube/v3/commentThreads");u.search=new URLSearchParams({part:"snippet",allThreadsRelatedToChannelId:id,maxResults:String(maxResults),order:"time",key}).toString();
 const r=await fetch(u);const d=await r.json();if(!r.ok)throw new Error(d.error?.message||"YouTube comments API error");
 return (d.items||[]).map((x:any)=>({author:x.snippet.topLevelComment.snippet.authorDisplayName,text:x.snippet.topLevelComment.snippet.textDisplay,videoId:x.snippet.videoId,publishedAt:x.snippet.topLevelComment.snippet.publishedAt}));
}