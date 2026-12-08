const m=require('mongoose'),{Schema}=m;
const point={type:{type:String,enum:['Point'],default:'Point'},coordinates:{type:[Number],required:true}}; // [longitude, latitude]
const User=m.model('User',new Schema({
 name:{type:String,required:true},email:{type:String,required:true,unique:true,lowercase:true},passwordHash:String,
 role:{type:String,enum:['ADMIN','RESTAURANT','NGO','VOLUNTEER'],required:true},phone:String,
 orgName:String,registrationNumber:String,address:String,location:point,
 isVerified:{type:Boolean,default:false},isActive:{type:Boolean,default:true},
 needs:{servings:Number,categories:[String],maxDistanceKm:{type:Number,default:10}} // NGO requirements
},{timestamps:true}));
const donationSchema=new Schema({
 providerId:{type:Schema.Types.ObjectId,ref:'User',required:true,index:true},foodName:{type:String,required:true},
 category:{type:String,enum:['Cooked','Bakery','Fruits','Vegetables','Packaged'],required:true},description:String,
 quantity:{type:Number,min:1,required:true},remainingQuantity:{type:Number,min:0},unit:{type:String,default:'servings'},imageUrl:String,
 preparedAt:Date,pickupDeadline:{type:Date,required:true},storageCondition:{type:String,required:true},
 safetyConfirmed:{type:Boolean,required:true,validate:v=>v===true},
 location:point,status:{type:String,enum:['Available','Requested','Approved','Collected','Completed','Expired','Cancelled'],default:'Available'}
},{timestamps:true});
donationSchema.index({location:'2dsphere'});donationSchema.index({status:1,pickupDeadline:1});
const Donation=m.model('Donation',donationSchema);
const Req=m.model('DonationRequest',new Schema({donationId:{type:Schema.Types.ObjectId,ref:'Donation',required:true},ngoId:{type:Schema.Types.ObjectId,ref:'User',required:true,index:true},
 requestedQuantity:{type:Number,min:1,required:true},status:{type:String,enum:['Pending','Approved','Rejected','Cancelled'],default:'Pending'},approvedAt:Date},{timestamps:true}));
const Pickup=m.model('Pickup',new Schema({donationId:{type:Schema.Types.ObjectId,ref:'Donation',required:true},requestId:{type:Schema.Types.ObjectId,ref:'DonationRequest',required:true},
 volunteerId:{type:Schema.Types.ObjectId,ref:'User',index:true},
 status:{type:String,enum:['PENDING','ASSIGNED','PICKUP_CONFIRMED','IN_TRANSIT','DELIVERED','COMPLETED'],default:'PENDING'},
 tokenHash:String,tokenExpiresAt:Date,attempts:{type:Number,default:0},pickedUpAt:Date,deliveredAt:Date},{timestamps:true}));
const Report=m.model('Report',new Schema({reporterId:Schema.Types.ObjectId,targetId:Schema.Types.ObjectId,reason:String,status:{type:String,default:'Open'}},{timestamps:true}));
module.exports={User,Donation,Req,Pickup,Report};
