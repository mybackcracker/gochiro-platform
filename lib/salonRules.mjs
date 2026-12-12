// Pure salon rules. No credentials, external calls, or patient records.
export const SALON = Object.freeze({
 id: "lux-roses-2026-12-23", start: "2026-12-23T18:30:00-05:00",
 end: "2026-12-23T19:30:00-05:00", cutoff: "2026-12-21T18:30:00-05:00",
 capacity: 6, minutes: 60
});
export function emptyRoster(){return {version:1,event:SALON.id,rows:[],lockedRate:null};}
export function validateInput(input){
 if(!input || !["first","returning"].includes(input.kind)) throw Error("Choose a visit type.");
 for(const field of ["name","email","phone","requestId"]) {
  if(typeof input[field]!=="string" || /[\r\n<>]/.test(input[field]) || !input[field].trim())throw Error("Check your contact details.");
 }
 if(input.name.length>100 || input.phone.length>30 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email) || input.email.length>254 || !/^[a-zA-Z0-9_-]{16,100}$/.test(input.requestId))throw Error("Check your contact details.");
 return {name:input.name.trim(),email:input.email.trim().toLowerCase(),phone:input.phone.trim(),requestId:input.requestId,kind:input.kind};
}
export function freezeRate(state,now){
 if(now>Date.parse(SALON.cutoff) && state.lockedRate===null){
  const count=state.rows.filter(r=>r.status==="confirmed" && Date.parse(r.createdAt)<=Date.parse(SALON.cutoff)).length;
  state.lockedRate=count>=5?40:50;
 }
}
export function addRegistration(state,raw,now){
 const input=validateInput(raw);
 if(!Number.isFinite(now)||now>=Date.parse(SALON.start))throw Error("Registration is closed.");
 if(state.version!==1||state.event!==SALON.id||!Array.isArray(state.rows))throw Error("Session unavailable.");
 const prior=state.rows.find(r=>r.requestId===input.requestId);
 if(prior){if(prior.email!==input.email||prior.kind!==input.kind)throw Error("Registration reference conflict.");return prior;}
 if(state.rows.some(r=>r.email===input.email&&r.status!=="cancelled"))throw Error("Already registered. Contact us for changes.");
 freezeRate(state,now);
 const confirmed=state.rows.filter(r=>r.status==="confirmed");
 const used=confirmed.reduce((n,r)=>n+(r.kind==="first"?20:10),0);
 const late=now>Date.parse(SALON.cutoff);
 if(confirmed.length>=SALON.capacity)throw Error("Session is full.");
 if(state.rows.filter(r=>r.status==="pending").length>=12)throw Error("Please contact us to join.");
 const status=late||input.kind==="first"||used+10>SALON.minutes?"pending":"confirmed";
 const row={...input,status,createdAt:new Date(now).toISOString(),fee:input.kind==="first"?(late?70:60):(late?state.lockedRate+10:50),late,emailStatus:"not-sent"};
 state.rows.push(row);return row;
}
export function approveRegistration(state,requestId,now){
 if(now>=Date.parse(SALON.start))throw Error("Session has started.");
 freezeRate(state,now);
 const row=state.rows.find(r=>r.requestId===requestId);
 if(!row)throw Error("Request not found.");
 if(row.status!=="pending")return row;
 const confirmed=state.rows.filter(r=>r.status==="confirmed");
 if(confirmed.length>=SALON.capacity||confirmed.reduce((n,r)=>n+(r.kind==="first"?20:10),0)+(row.kind==="first"?20:10)>SALON.minutes)throw Error("Insufficient session capacity.");
 row.status="confirmed";row.emailStatus="not-sent";return row;
}
export function confirmation(row,intakeUrl){
 if(row.kind==="first"&&!intakeUrl)throw Error("Secure intake link required.");
 const pending=row.status==="pending";
 const text=["Hello "+row.name+",","",pending?"Your Lux and Roses Group Visit request is awaiting approval. Your place is not yet confirmed.":"You are registered for the Lux and Roses Group Visit.","Wednesday, December 23, 2026, starting at 6:30 p.m. Eastern.",
 "Fee"+(pending?" if approved":"")+": $"+row.fee+".",
 ...(!row.late&&row.kind==="returning"?["Receive $10 off if five or more participants register by December 21 at 6:30 p.m."]:[]),
 "Payment at time of service: cash or Venmo.",
 ...(row.kind==="first"?["Complete your intake before the visit: "+intakeUrl]:[]),
 "Please let us know promptly if you cannot attend.","","Go Chiro Mobile","",
 "Interested in hosting your own group visit for friends or coworkers?",
 "Learn more and arrange a group visit: https://www.gochiromobile.com/group-visits"].join("\n");
 return {subject:"Lux and Roses Group Visit - "+(pending?"request received":"registration received"),text};
}
