import express, {type RequestHandler, type ErrorRequestHandler} from 'express';
import cors from 'cors';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import {Prisma} from '@prisma/client';
import {z} from 'zod';
import {db} from './db.js';

export const app=express();
const api=express.Router();
app.use(cors({origin:process.env.CORS_ORIGIN || 'http://localhost:5173'}));
app.use(express.json({limit:'32kb'}));
app.use('/api',api);

class ApiError extends Error {
  constructor(public status:number, public code:string, message:string){super(message);}
}
const fail=(status:number,code:string,message:string):never=>{throw new ApiError(status,code,message);};
const safeUser={id:true,name:true,email:true,role:true} as const;
function secret(){if(!process.env.JWT_SECRET)throw new Error('JWT_SECRET is required');return process.env.JWT_SECRET;}
const auth:RequestHandler=async(req,res,next)=>{
  const token=req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if(!token){next(new ApiError(401,'UNAUTHORIZED','Please log in'));return;}
  try {
    const payload=jwt.verify(token,secret(),{algorithms:['HS256']});
    if(typeof payload==='string' || !payload.sub) throw new Error();
    const user=await db.user.findUnique({where:{id:String(payload.sub)},select:safeUser});
    if(!user) throw new Error();
    res.locals.user=user;next();
  } catch {next(new ApiError(401,'UNAUTHORIZED','Invalid or expired session'));}
};
const admin:RequestHandler=(_req,res,next)=>{res.locals.user.role==='admin'?next():next(new ApiError(403,'FORBIDDEN','Administrator access required'));};
api.get('/health',(_req,res)=>{res.json({status:'ok'});});
const email=z.email().trim().toLowerCase();
const registration=z.object({name:z.string().trim().min(1).max(100),email,password:z.string().min(8).max(72)});
const login=z.object({email,password:z.string().min(1).max(72)});
api.post('/auth/register',async(req,res)=>{
  const input=registration.parse(req.body);
  const passwordHash=await bcrypt.hash(input.password,10);
  const user=await db.user.create({data:{name:input.name,email:input.email,passwordHash,role:'user'},select:safeUser});
  res.status(201).json({user,token:jwt.sign({sub:user.id},secret(),{expiresIn:'8h'})});
});
api.post('/auth/login',async(req,res)=>{
  const input=login.parse(req.body);
  const user=await db.user.findUnique({where:{email:input.email}});
  // A fixed valid hash keeps nonexistent-user attempts on the bcrypt path too.
  const valid=await bcrypt.compare(input.password,user?.passwordHash || '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy');
  if(!user || !valid)fail(401,'INVALID_CREDENTIALS','Invalid email or password');
  res.json({user:{id:user.id,name:user.name,email:user.email,role:user.role},token:jwt.sign({sub:user.id},secret(),{expiresIn:'8h'})});
});
api.use(auth);
app.use((_req,_res,next)=>next(new ApiError(404,'NOT_FOUND','Resource not found')));
const errors:ErrorRequestHandler=(err,_req,res,_next)=>{
  if(err instanceof z.ZodError){res.status(400).json({error:{code:'VALIDATION_ERROR',message:err.issues.map(i=>i.path.join('.')+': '+i.message).join('; ')}});return;}
  if(err instanceof ApiError){res.status(err.status).json({error:{code:err.code,message:err.message}});return;}
  if(err instanceof Prisma.PrismaClientKnownRequestError){
    if(err.code==='P2002'){res.status(409).json({error:{code:'DUPLICATE',message:'Email or event code already exists'}});return;}
    if(err.code==='P2025'){res.status(404).json({error:{code:'NOT_FOUND',message:'Resource not found'}});return;}
    if(['P2003','P2034','P2028','P1008'].includes(err.code)){res.status(409).json({error:{code:'CONFLICT',message:'Resource changed or is in use; please retry'}});return;}
  }
  if(err instanceof SyntaxError && 'body' in err){res.status(400).json({error:{code:'INVALID_JSON',message:'Invalid JSON body'}});return;}
  console.error(err);
  res.status(500).json({error:{code:'INTERNAL_ERROR',message:'Unexpected server error'}});
};
app.use(errors);
