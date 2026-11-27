import { initSchema,pool } from '../src/db.js';
try{await initSchema();console.log('Database schema is ready.')}catch(error){console.error(error.message);process.exitCode=1}finally{await pool.end()}
