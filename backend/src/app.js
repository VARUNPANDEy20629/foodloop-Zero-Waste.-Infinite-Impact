require('dotenv').config();
const express=require('express'),cors=require('cors'),helmet=require('helmet'),mongoose=require('mongoose');
const app=express();
const origins=[process.env.CLIENT_URL,'http://localhost:5174','http://127.0.0.1:5174','http://localhost:5173','http://127.0.0.1:5173'].filter(Boolean);
app.use(helmet(),cors({origin:origins}),express.json({limit:'1mb'}));
app.get('/health',(q,s)=>s.json({ok:true}));
app.use('/api/v1',require('./routes'));
app.use((e,req,res,next)=>{if(!e.status)console.error(e);res.status(e.status||500).json({error:e.status?e.message:'Server error'})});
mongoose.connect(process.env.MONGO_URI).then(()=>app.listen(process.env.PORT||5000,()=>console.log('FoodLoop API running')));
