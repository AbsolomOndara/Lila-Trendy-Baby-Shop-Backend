import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { query } from '../db.js';

export async function ensureConfiguredAdmin() {
  if (!config.adminEmail || !config.adminPassword) {
    console.warn('[admin] ADMIN_EMAIL or ADMIN_PASSWORD is missing. Admin login is not provisioned.');
    return false;
  }
  if (config.adminPassword.length < 12) {
    console.error('[admin] ADMIN_PASSWORD must contain at least 12 characters. Admin login is not provisioned.');
    return false;
  }
  const passwordHash = await bcrypt.hash(config.adminPassword, 12);
  await query(`INSERT INTO admins(email,password_hash,name) VALUES($1,$2,$3)
    ON CONFLICT(email) DO UPDATE SET password_hash=EXCLUDED.password_hash,name=EXCLUDED.name`,
  [config.adminEmail,passwordHash,config.adminName]);
  console.log(`[admin] Configured administrator is ready for ${config.adminEmail}.`);
  return true;
}
