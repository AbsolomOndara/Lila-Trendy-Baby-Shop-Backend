import pg from 'pg';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { config } from './config.js';
const {Pool}=pg;
if(!config.databaseUrl)throw new Error('DATABASE_URL is required. Create a Neon PostgreSQL database and add its connection string.');
export const pool=new Pool({connectionString:config.databaseUrl,ssl:config.nodeEnv==='production'?{rejectUnauthorized:false}:undefined,max:10,idleTimeoutMillis:30000,connectionTimeoutMillis:10000});
export const query=(text,params)=>pool.query(text,params);
export async function initSchema(){const here=dirname(fileURLToPath(import.meta.url));const sql=await readFile(resolve(here,'../sql/schema.sql'),'utf8');await pool.query(sql);}
