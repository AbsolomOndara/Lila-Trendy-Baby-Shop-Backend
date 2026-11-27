import { pool } from '../src/db.js';
import { ensureConfiguredAdmin } from '../src/services/admin-bootstrap.js';
try { if(!await ensureConfiguredAdmin()) process.exitCode=1; }
catch(e) { console.error(e.message); process.exitCode=1; }
finally { await pool.end(); }
