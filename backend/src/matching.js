// Score = 0.35 D + 0.30 Q + 0.20 T + 0.15 C   (each 0-100). Hard constraints exclude a candidate outright.
const W={D:.35,Q:.30,T:.20,C:.15},SPEED_KMH=20;
const rad=x=>x*Math.PI/180;
function km([lng1,lat1],[lng2,lat2]){const a=Math.sin(rad(lat2-lat1)/2)**2+Math.cos(rad(lat1))*Math.cos(rad(lat2))*Math.sin(rad(lng2-lng1)/2)**2;return 12742*Math.asin(Math.sqrt(a))}
function score(donation,ngo,now=new Date()){
 const d=km(donation.location.coordinates,ngo.location.coordinates),max=ngo.needs?.maxDistanceKm||10,need=ngo.needs?.servings||donation.remainingQuantity;
 const hours=(donation.pickupDeadline-now)/36e5,travel=d/SPEED_KMH,cats=ngo.needs?.categories||[];
 let excluded=null;
 if(donation.remainingQuantity<=0)excluded='No quantity left';else if(d>max)excluded='Outside NGO distance limit';
 else if(cats.length&&!cats.includes(donation.category))excluded='Category not accepted';else if(hours<=0||travel>=hours)excluded='Cannot arrive before deadline';
 const D=Math.max(0,100*(1-d/max)),Q=Math.max(0,100-Math.abs(need-donation.remainingQuantity)/donation.remainingQuantity*100),
  T=Math.max(0,Math.min(100,100*(1-travel/Math.max(hours,.01)))),C=!cats.length||cats.includes(donation.category)?100:0;
 return{ngoId:ngo._id,name:ngo.orgName||ngo.name,distanceKm:+d.toFixed(1),excluded,parts:{D,Q,T,C},score:excluded?null:+(W.D*D+W.Q*Q+W.T*T+W.C*C).toFixed(1)};
}
const rank=(donation,ngos)=>ngos.map(n=>score(donation,n)).sort((a,b)=>(a.excluded?1:0)-(b.excluded?1:0)||b.score-a.score);
module.exports={score,rank,km};
