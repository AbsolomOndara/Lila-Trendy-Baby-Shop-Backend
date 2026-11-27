import { config } from '../config.js';

export async function verifyTurnstile(token, remoteIp) {
  if (!config.turnstileSecretKey) {
    if (config.nodeEnv !== 'production') return true;
    return false;
  }
  if (!token || typeof token !== 'string' || token.length > 2048) return false;
  const body = new URLSearchParams({ secret: config.turnstileSecretKey, response: token });
  if (remoteIp) body.set('remoteip', remoteIp);
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body, signal: AbortSignal.timeout(5000),
    });
    const result = await response.json();
    return response.ok && result.success === true;
  } catch {
    return false;
  }
}

export async function requireTurnstile(req, res) {
  if (await verifyTurnstile(req.body?.turnstileToken, req.ip)) return true;
  res.status(config.nodeEnv === 'production' && !config.turnstileSecretKey ? 503 : 403).json({
    error: config.nodeEnv === 'production' && !config.turnstileSecretKey
      ? 'Security verification is not configured. Please contact the shop.'
      : 'Please complete the security check and try again.',
  });
  return false;
}
