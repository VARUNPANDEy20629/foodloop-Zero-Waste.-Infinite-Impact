const r=require('express').Router(),bcrypt=require('bcryptjs'),jwt=require('jsonwebtoken'),crypto=require('crypto'),QR=require('qrcode'),mongoose=require('mongoose');
const {User,Donation,Req,Pickup,Report}=require('./models'),{rank}=require('./matching');
const w=f=>(q,s,n)=>f(q,s,n).catch(n),bad=(c,m)=>Object.assign(new Error(m),{status:c}),sha=s=>crypto.createHash('sha256').update(s).digest('hex');
const auth=(...roles)=>(req,res,next)=>{try{req.user=jwt.verify((req.headers.authorization||'').replace('Bearer ',''),process.env.JWT_SECRET)}catch{return res.status(401).json({error:'Sign in required'})}
 if(roles.length&&!roles.includes(req.user.role))return res.status(403).json({error:'Not allowed for your role'});next()};
const sign=u=>jwt.sign({id:u.id,role:u.role},process.env.JWT_SECRET,{expiresIn:'7d'});
const ml=async(path,opt={})=>{const x=await fetch(process.env.ML_URL+path,{...opt,headers:{'x-api-key':process.env.ML_API_KEY,'content-type':'application/json'}});if(!x.ok)throw bad(502,'ML service unavailable');return x.json()};

/* ---- auth ---- */
r.post('/auth/register',w(async(q,s)=>{const b=q.body;
 if(!['RESTAURANT','NGO','VOLUNTEER'].includes(b.role))throw bad(400,'Choose a valid role');
 if(!/^\S+@\S+\.\S+$/.test(b.email||''))throw bad(400,'Enter a valid email');if((b.password||'').length<8)throw bad(400,'Password needs 8+ characters');
 if(b.role!=='VOLUNTEER'&&!(b.location?.coordinates?.length===2))throw bad(400,'Location [longitude, latitude] required');
 if(await User.exists({email:b.email.toLowerCase()}))throw bad(409,'Email already registered');
 const u=await User.create({name:b.name,email:b.email,passwordHash:await bcrypt.hash(b.password,12),role:b.role,phone:b.phone,orgName:b.orgName,registrationNumber:b.registrationNumber,address:b.address,location:b.location,needs:b.needs,isVerified:b.role==='VOLUNTEER'});
 s.status(201).json({token:sign(u),user:{id:u.id,name:u.name,role:u.role,isVerified:u.isVerified}})}));
r.post('/auth/login',w(async(q,s)=>{const u=await User.findOne({email:(q.body.email||'').toLowerCase()});
 if(!u||!u.isActive||!(await bcrypt.compare(q.body.password||'',u.passwordHash)))throw bad(401,'Email or password is incorrect');
 s.json({token:sign(u),user:{id:u.id,name:u.name,role:u.role,isVerified:u.isVerified}})}));
r.get('/auth/me',auth(),w(async(q,s)=>s.json(await User.findById(q.user.id).select('-passwordHash'))));

/* ---- donations ---- */
r.post('/donations',auth('RESTAURANT'),w(async(q,s)=>{const me=await User.findById(q.user.id),b=q.body;
 if(!me.isVerified)throw bad(403,'Your organization is awaiting verification');
 if(new Date(b.pickupDeadline)<=new Date())throw bad(400,'Pickup deadline must be in the future');if(b.safetyConfirmed!==true)throw bad(400,'Confirm the food is safe and properly stored');
 s.status(201).json(await Donation.create({...b,providerId:me.id,remainingQuantity:b.quantity,location:me.location,status:'Available'}))}));
r.get('/donations/nearby',auth(),w(async(q,s)=>{const {lng,lat,km=5,category}=q.query;if(!lng||!lat)throw bad(400,'lng and lat required');
 s.json(await Donation.find({status:'Available',remainingQuantity:{$gt:0},pickupDeadline:{$gt:new Date()},...(category&&{category}),
  location:{$near:{$geometry:{type:'Point',coordinates:[+lng,+lat]},$maxDistance:Math.min(+km,50)*1000}}}).limit(50))}));
r.get('/donations/my-listings',auth('RESTAURANT'),w(async(q,s)=>s.json(await Donation.find({providerId:q.user.id}).sort('-createdAt'))));
r.get('/donations/:id',auth(),w(async(q,s)=>{const d=await Donation.findById(q.params.id);if(!d)throw bad(404,'Donation not found');s.json(d)}));
r.delete('/donations/:id',auth('RESTAURANT'),w(async(q,s)=>{const d=await Donation.findOneAndUpdate({_id:q.params.id,providerId:q.user.id,status:{$in:['Available','Requested']}},{status:'Cancelled'},{new:true});
 if(!d)throw bad(409,'Listing cannot be cancelled');s.json(d)}));

/* ---- requests ---- */
r.post('/requests',auth('NGO'),w(async(q,s)=>{const me=await User.findById(q.user.id);if(!me.isVerified)throw bad(403,'Your organization is awaiting verification');
 const d=await Donation.findById(q.body.donationId),n=+q.body.requestedQuantity;
 if(!d||!['Available','Requested'].includes(d.status)||d.pickupDeadline<=new Date())throw bad(409,'This donation is no longer available');
 if(!(n>0)||n>d.remainingQuantity)throw bad(400,'Requested quantity exceeds what is left');
 await Donation.updateOne({_id:d._id,status:'Available'},{status:'Requested'});
 s.status(201).json(await Req.create({donationId:d._id,ngoId:me.id,requestedQuantity:n}))}));
r.get('/requests/my-requests',auth('NGO','RESTAURANT'),w(async(q,s)=>{
 if(q.user.role==='NGO')return s.json(await Req.find({ngoId:q.user.id}).populate('donationId').sort('-createdAt'));
 const ids=await Donation.find({providerId:q.user.id}).distinct('_id');s.json(await Req.find({donationId:{$in:ids}}).populate('donationId ngoId','foodName pickupDeadline orgName').sort('-createdAt'))}));
r.patch('/requests/:id/approve',auth('RESTAURANT'),w(async(q,s)=>{const sess=await mongoose.startSession();let pickup;
 try{await sess.withTransaction(async()=>{ // atomic: two NGOs can never reserve the same servings
  const rq=await Req.findOne({_id:q.params.id,status:'Pending'}).session(sess);if(!rq)throw bad(404,'Pending request not found');
  const d=await Donation.findOneAndUpdate({_id:rq.donationId,providerId:q.user.id,remainingQuantity:{$gte:rq.requestedQuantity},pickupDeadline:{$gt:new Date()},status:{$in:['Available','Requested']}},
   {$inc:{remainingQuantity:-rq.requestedQuantity}},{new:true,session:sess});
  if(!d)throw bad(409,'Not enough food left, or the listing expired');
  if(d.remainingQuantity===0){d.status='Approved';await d.save({session:sess})}
  rq.status='Approved';rq.approvedAt=new Date();await rq.save({session:sess});
  [pickup]=await Pickup.create([{donationId:d._id,requestId:rq._id}],{session:sess})})}finally{sess.endSession()}
 s.json(pickup)}));
r.patch('/requests/:id/reject',auth('RESTAURANT'),w(async(q,s)=>{const x=await Req.findOneAndUpdate({_id:q.params.id,status:'Pending'},{status:'Rejected'},{new:true});if(!x)throw bad(404,'Pending request not found');s.json(x)}));
r.patch('/requests/:id/cancel',auth('NGO'),w(async(q,s)=>{const x=await Req.findOneAndUpdate({_id:q.params.id,ngoId:q.user.id,status:'Pending'},{status:'Cancelled'},{new:true});if(!x)throw bad(404,'Pending request not found');s.json(x)}));

/* ---- pickups ---- */
r.get('/volunteers/tasks',auth('VOLUNTEER'),w(async(q,s)=>s.json(await Pickup.find({status:'PENDING'}).populate('donationId'))));
r.get('/volunteers/my-pickups',auth('VOLUNTEER'),w(async(q,s)=>s.json(await Pickup.find({volunteerId:q.user.id}).populate('donationId').sort('-createdAt'))));
r.post('/pickups/:id/accept',auth('VOLUNTEER'),w(async(q,s)=>{const p=await Pickup.findOneAndUpdate({_id:q.params.id,status:'PENDING'},{status:'ASSIGNED',volunteerId:q.user.id},{new:true});
 if(!p)throw bad(409,'Assignment already taken');s.json(p)}));
// The restaurant generates a short-lived one-time code; only its hash is stored. Volunteer submits it at collection.
r.post('/pickups/:id/code',auth('RESTAURANT'),w(async(q,s)=>{const p=await Pickup.findById(q.params.id),d=p&&await Donation.findOne({_id:p.donationId,providerId:q.user.id});
 if(!d||p.status!=='ASSIGNED')throw bad(409,'No assigned pickup to verify');const code=String(crypto.randomInt(100000,1000000));
 await Pickup.updateOne({_id:p._id},{tokenHash:sha(p.id+code),tokenExpiresAt:new Date(Date.now()+10*60*1000),attempts:0});
 s.json({code,expiresInMinutes:10,qr:await QR.toDataURL(`${p.id}:${code}`)})}));
r.post('/pickups/:id/verify-pickup',auth('VOLUNTEER'),w(async(q,s)=>{const code=String(q.body.code||'');
 const p=await Pickup.findOneAndUpdate({_id:q.params.id,volunteerId:q.user.id,status:'ASSIGNED',attempts:{$lt:5},tokenExpiresAt:{$gt:new Date()},tokenHash:sha(q.params.id+code)},
  {status:'PICKUP_CONFIRMED',tokenHash:null,pickedUpAt:new Date()},{new:true}); // consumed atomically, so no replay
 if(!p){await Pickup.updateOne({_id:q.params.id,status:'ASSIGNED'},{$inc:{attempts:1}});throw bad(400,'Code is invalid or expired')}
 await Donation.updateOne({_id:p.donationId},{status:'Collected'});s.json(p)}));
r.post('/pickups/:id/verify-delivery',auth('VOLUNTEER'),w(async(q,s)=>{
 const p=await Pickup.findOneAndUpdate({_id:q.params.id,volunteerId:q.user.id,status:{$in:['PICKUP_CONFIRMED','IN_TRANSIT']}},{status:'COMPLETED',deliveredAt:new Date()},{new:true});
 if(!p)throw bad(409,'Pickup has not been collected yet');
 await Donation.updateOne({_id:p.donationId,remainingQuantity:0},{status:'Completed'});s.json(p)}));

/* ---- AI ---- */
r.post('/ai/classify-food',auth('RESTAURANT'),w(async(q,s)=>s.json(await ml('/ml/classify-food',{method:'POST',body:JSON.stringify({imageUrl:q.body.imageUrl})}))));
r.get('/ai/predictions/demand',auth(),w(async(q,s)=>s.json(await ml(`/ml/predict-demand?area=${encodeURIComponent(q.query.area||'Whitefield')}&days=7`))));
r.get('/ai/matches/:donationId',auth('RESTAURANT','ADMIN'),w(async(q,s)=>{const d=await Donation.findById(q.params.donationId);if(!d)throw bad(404,'Donation not found');
 s.json(rank(d,await User.find({role:'NGO',isVerified:true,isActive:true})))}));

/* ---- config ---- */
r.get('/config/maps',(q,s)=>s.json({apiKey:process.env.GOOGLE_MAPS_API_KEY||''}));

/* ---- admin / reports ---- */
r.get('/admin/users',auth('ADMIN'),w(async(q,s)=>s.json(await User.find().select('-passwordHash').sort('-createdAt').limit(200))));
r.patch('/admin/organizations/:id/verify',auth('ADMIN'),w(async(q,s)=>{const u=await User.findByIdAndUpdate(q.params.id,{isVerified:true},{new:true}).select('-passwordHash');if(!u)throw bad(404,'Not found');s.json(u)}));
r.get('/analytics/admin',auth('ADMIN'),w(async(q,s)=>s.json({
 byStatus:await Donation.aggregate([{$group:{_id:'$status',count:{$sum:1},servings:{$sum:'$quantity'}}}]),
 monthly:await Donation.aggregate([{$group:{_id:{$dateToString:{format:'%Y-%m',date:'$createdAt'}},count:{$sum:1}}},{$sort:{_id:1}}]),
 users:await User.aggregate([{$group:{_id:'$role',count:{$sum:1}}}])})));
r.post('/reports',auth(),w(async(q,s)=>s.status(201).json(await Report.create({reporterId:q.user.id,targetId:q.body.targetId,reason:q.body.reason}))));
module.exports=r;
