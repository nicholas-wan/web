'use strict';
// A versioned date or a challenge code always produces the same hand, regardless of local play history.
const Deal=(()=>{
 const valid=['both','where','age','first'];
 function seeded(seed){
   let v=179443;
   for(const ch of seed)v=Math.imul(v^ch.charCodeAt(0),16777619);
   return ()=>{v|=0;v=v+0x6D2B79F5|0;let t=Math.imul(v^v>>>15,1|v);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296};
 }
 function shuffle(a,random){
   a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a;
 }
 function eligible(c,kind){
   const mapped=c.mapped??!!c.loc;
   return kind==='where'?mapped:!!c.year&&(kind!=='both'||mapped)
 }
 function yearsFor(pool,kind){
   return [...new Set(pool.filter(c=>eligible(c,kind)&&c.year).map(c=>c.year))].sort((a,b)=>a-b)
 }
 // Seed the alternatives from the shared hand. A given daily or shared
 // game keeps its three years and the same eliminated answer on replay.
 function dateChoices(years,hand){
   const rand=seeded('years-v1:'+hand.map(c=>c.id).join('.'));
   return hand.map(c=>{
     const wrong=shuffle(years.filter(y=>y!==c.year),rand).slice(0,2);
     const choices=[c.year,...wrong].sort((a,b)=>a-b);
     return {choices,crossed:wrong[0]}
   })
 }
 function make(pool,kind,code,recent=[]){
   const rand=seeded('photo-v1:'+kind+':'+code);
   const seen=new Set(recent),d=pool.filter(p=>eligible(p,kind)), people=[],years=new Set(),places=new Set(),trips=new Set();
   function draw(block){
     const available=shuffle(d.filter(x=>!people.includes(x)&&(!block||(block.year!==x.year&&block.place!==x.place))),rand);
     // Balance by year, then by album, then by a location within that album.
     const unused=available.filter(x=>!seen.has(x.id));
     const choose=a=>a[Math.floor(rand()*a.length)];
     let group=unused.length?unused:available;
     const fresh=group.filter(x=>!years.has(x.year)&&!places.has(x.place));
     if(fresh.length)group=fresh;
     else {const v=group.filter(x=>!trips.has(x.trip)&&!places.has(x.place));if(v.length)group=v}
     const y=choose([...new Set(group.map(x=>x.year))]);
     group=group.filter(x=>x.year===y);
     const album=choose([...new Set(group.map(x=>x.trip))]);
     const photo=choose(group.filter(x=>x.trip===album));
     years.add(y);places.add(photo.place);trips.add(album);people.push(photo);return photo;
   }

   return Array.from({length:5},()=>{const a=draw();return kind==='first'?shuffle([a,draw(a)],rand):[a]});
 }
 function grade(kind,items,answer,distance=0,help=false){
   const yr=Math.abs(answer.year-items[0].year);
   const when=yr===0?1000:0;
   const where=distance<=75?1000:Math.round(1000*Math.exp(-(distance-75)/2100));
   const chrono=[...items].sort((a,b)=>a.year-b.year);
   const ok=kind==='first'?Number(chrono[0].id===answer.choice):0;
   const raw={both:Math.round(where/2)+Math.round(when/2),where,age:when,first:ok*1000}[kind];
   return {points:Math.max(0,raw-(help?100:0)),penalty:help?Math.min(100,raw):0,where,when,ok,distance,yr,help};
 }
 function day(t=new Date()){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Singapore',day:'2-digit',month:'2-digit',year:'numeric'}).format(t)}
 // Interpolate the short arc on the globe and break the line at the map seam.
 function route(a,b){
   const r=Math.PI/180;
   const vector=([lat,lon])=>[Math.cos(lat*r)*Math.cos(lon*r),Math.cos(lat*r)*Math.sin(lon*r),Math.sin(lat*r)];
   const A=vector(a),B=vector(b),dot=A.reduce((s,n,i)=>s+n*B[i],0);
   const d=Math.acos(Math.min(1,Math.max(-1,dot))),den=Math.sin(d);
   if(d<1e-8)return [[a,b]];
   let axis=B.map((v,i)=>(v-A[i]*dot)/den);
   if(Math.abs(den)<1e-9)axis=[-Math.sin(a[1]*r),Math.cos(a[1]*r),0];
   const out=[[a]],steps=96;
   let prev=a;
   for(let t=1;t<=steps;t++){
     const angle=d*t/steps,[x,y,z]=A.map((u,i)=>u*Math.cos(angle)+axis[i]*Math.sin(angle));
     const point=t===steps?b:[Math.atan2(z,Math.hypot(x,y))/r,Math.atan2(y,x)/r];
     let jump=point[1]-prev[1];
     if(Math.abs(jump)>180){
       const edge=jump>0?-180:180,delta=jump+2*edge;
       const lat=prev[0]+(point[0]-prev[0])*(delta?(edge-prev[1])/delta:0);
       out.at(-1).push([lat,edge]);out.push([[lat,-edge]]);
     }
     out.at(-1).push(point);prev=point;
   }
   return out;
 }
 return {eligible,make,grade,valid,day,route,yearsFor,dateChoices}
})();
if(typeof module!=='undefined')module.exports=Deal;
