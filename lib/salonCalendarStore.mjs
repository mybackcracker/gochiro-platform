// Injected Calendar transport; no live API calls or credentials here.
// read -> {etag,description}; createPrivate; compareAndSwap MUST use If-Match.
// Transaction callbacks can be retried: NEVER send email inside a callback.
export class SalonCalendarStore{
 constructor(transport,eventId,initialState){this.transport=transport;this.eventId=eventId;this.initialState=initialState;}
 async transaction(fn){
  for(let attempt=0;attempt<5;attempt++){
   let current;
   try{current=await this.transport.read(this.eventId);}catch(error){
    if(error.status!==404)throw error;
    try{await this.transport.createPrivate(this.eventId,JSON.stringify(this.initialState()));}
    catch(e){if(e.status!==409)throw e;}
    continue;
   }
   if(!current.etag)throw Error("Calendar concurrency control unavailable.");
   let state;try{state=JSON.parse(current.description);}catch{throw Error("Invalid salon roster.");}
   const result=await fn(state);const description=JSON.stringify(state);
   if(Buffer.byteLength(description,"utf8")>7000)throw Error("Roster storage limit reached.");
   try{await this.transport.compareAndSwap(this.eventId,current.etag,description);return result;}
   catch(e){if(e.status!==412)throw e;}
  }
  throw Error("Session busy. Please try again.");
 }
}
