import bcrypt from 'bcryptjs';
import { query,pool } from '../src/db.js';
const email=process.env.ADMIN_EMAIL;const password=process.env.ADMIN_PASSWORD;const name=process.env.ADMIN_NAME||'Shop Admin';
if(!email||!password||password.length<12){console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters) in the backend environment.');process.exitCode=1}else{try{const hash=await bcrypt.hash(password,12);await query(`INSERT INTO admins(email,password_hash,name) VALUES($1,$2,$3) ON CONFLICT(email) DO UPDATE SET password_hash=EXCLUDED.password_hash,name=EXCLUDED.name`,[email.toLowerCase(),hash,name]);console.log(`Admin account ready for ${email}.`)}catch(e){console.error(e.message);process.exitCode=1}finally{await pool.end()}}
