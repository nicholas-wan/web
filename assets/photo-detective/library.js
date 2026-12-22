'use strict';
const library=JSON.parse(document.getElementById('photo-deck').textContent);
const deck=[], cardIndex=new Map(), loadedJournals=new Map();
let firstYear=Infinity,lastYear=-Infinity;
for(const [trip,place,year,mapped,scene,ids] of library.sets){
 if(year){firstYear=Math.min(year,firstYear);lastYear=Math.max(lastYear,year)}
 for(const id of ids){
  const c={id,trip,place,year,mapped,scene,...library.featured[id]};
  deck.push(c);cardIndex.set(id,c);
 }
}
function hydrate(cards){
 return Promise.all([...new Set(cards.filter(c=>!c.src).map(c=>c.trip))].map(trip=>{
   if(!loadedJournals.has(trip)){
     loadedJournals.set(trip,fetch(library.files[trip]).then(r=>{
       if(!r.ok)throw Error('Missing journal');return r.json()
     }).then(group=>{
       for(const c of Object.values(group)){
        const stub=cardIndex.get(c.id);
        if(stub?.trip===trip)Object.assign(stub,c)
       }
     }).catch(e=>{loadedJournals.delete(trip);throw e}))
   }
   return loadedJournals.get(trip);
 })).then(()=>{if(cards.some(c=>!c.src))throw Error('Missing photograph')})
}
