const xy=loc=>{let q=projectCoordinate(...loc);return [12*q.x,6.24*q.y]};
const coord=([x,y])=>'left:'+x/12+'%;top:'+y/6.24+'%';
function geo([x,y]){
 let a=-90,b=90;
 for(let i=0;i<26;i++){let lat=(a+b)/2;if(xy([lat,0])[1]>y)a=lat;else b=lat}
 let lat=(a+b)/2;return [lat,Math.min(180,Math.max(-180,(x-600)/(xy([lat,1])[0]-600)))];
}
function km(a,b){
 const r=Math.PI/180, s=Math.sin;
 return Math.round(12742*Math.asin(Math.min(1,Math.sqrt(s((a[0]-b[0])*r/2)**2+Math.cos(a[0]*r)*Math.cos(b[0]*r)*s((a[1]-b[1])*r/2)**2))));
}
