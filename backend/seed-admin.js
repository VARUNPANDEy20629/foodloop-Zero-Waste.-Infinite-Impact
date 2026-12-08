// Run once: node seed-admin.js admin@example.com StrongPass123
require('dotenv').config();const m=require('mongoose'),b=require('bcryptjs'),{User}=require('./src/models');
(async()=>{await m.connect(process.env.MONGO_URI);const [e,p]=process.argv.slice(2);
 await User.create({name:'Admin',email:e,passwordHash:await b.hash(p,12),role:'ADMIN',isVerified:true});console.log('Admin created');process.exit(0)})();
