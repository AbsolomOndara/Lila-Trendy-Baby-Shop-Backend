import jwt from 'jsonwebtoken';
import { config } from '../config.js';
export function requireAdmin(req,res,next){const header=req.headers.authorization||'';const token=header.startsWith('Bearer ')?header.slice(7):'';if(!token)return res.status(401).json({error:'Please sign in again.'});try{req.admin=jwt.verify(token,config.jwtSecret||'local-only-change-me');next()}catch{return res.status(401).json({error:'Your session has expired. Please sign in again.'})}}
