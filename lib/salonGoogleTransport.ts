import "next/dist/compiled/server-only";
import { createHash } from "node:crypto";
import { google } from "googleapis";
import { loadServiceAccountKey } from "./googleAuth";
import { SalonCalendarStore } from "./salonCalendarStore.mjs";
import { emptyRoster, SALON } from "./salonRules.mjs";

// No credential values or personal data are returned to public callers.
// This factory is never called unless both launch gates are explicitly enabled.
export function getSalonStore() {
 if(process.env.GOCHIRO_SALON_ENABLED!=="true" || process.env.GOCHIRO_SALON_PRIVACY_REVIEWED!=="true")
  throw new Error("Salon registration is not enabled.");
 const calendarId=process.env.GOCHIRO_SALON_CALENDAR_ID;
 if(!calendarId)throw new Error("Private salon calendar is not configured.");
 const key=loadServiceAccountKey();
 const auth=new google.auth.JWT({email:key.client_email,key:key.private_key,subject:process.env.GOCHIRO_CALENDAR_OWNER||"contact@mybackcracker.com",scopes:["https://www.googleapis.com/auth/calendar"]});
 const calendar=google.calendar({version:"v3",auth});
 const id=createHash("sha256").update("gochiro-salon:"+SALON.id).digest("hex");
 function normalize(error:unknown):never {
  const e=error as {response?:{status?:number};code?:number};
  const result=new Error("Calendar operation failed.") as Error & {status?:number};
  result.status=e.response?.status??e.code;throw result;
 }
 const transport={
  async read(eventId:string){
   try {const response=await calendar.events.get({calendarId,eventId});
    if(response.data.visibility!=="private" || response.data.attendees?.length)throw new Error("Roster privacy settings invalid.");
    return {etag:response.data.etag,description:response.data.description};
   }catch(e){return normalize(e);}
  },
  async createPrivate(eventId:string,description:string){
   try {await calendar.events.insert({calendarId,sendUpdates:"none",requestBody:{
    id:eventId,summary:"Lux and Roses Group Visit",description,visibility:"private",transparency:"opaque",
    start:{dateTime:SALON.start,timeZone:"America/New_York"},
    end:{dateTime:SALON.end,timeZone:"America/New_York"},
    attendees:[],guestsCanInviteOthers:false,guestsCanModify:false,guestsCanSeeOtherGuests:false
   }});}catch(e){normalize(e);}
  },
  async compareAndSwap(eventId:string,etag:string,description:string){
   try {await calendar.events.patch({calendarId,eventId,sendUpdates:"none",requestBody:{description}},
    {headers:{"If-Match":etag}});
   }catch(e){normalize(e);}
  }
 };
 return new SalonCalendarStore(transport,id,emptyRoster);
}
