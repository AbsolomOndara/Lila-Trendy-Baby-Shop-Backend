import { config } from '../config.js';

const apiBase = config.mpesaEnvironment === 'production'
  ? 'https://api.safaricom.co.ke'
  : 'https://sandbox.safaricom.co.ke';

export function mpesaReady() {
  return Boolean(config.mpesaConsumerKey && config.mpesaConsumerSecret && config.mpesaShortcode && config.mpesaPasskey && config.mpesaCallbackUrl);
}

function darajaTimestamp(date = new Date()) {
  const pad = value => String(value).padStart(2, '0');
  const nairobi = new Date(date.getTime() + 3 * 60 * 60 * 1000);
  return `${nairobi.getUTCFullYear()}${pad(nairobi.getUTCMonth() + 1)}${pad(nairobi.getUTCDate())}${pad(nairobi.getUTCHours())}${pad(nairobi.getUTCMinutes())}${pad(nairobi.getUTCSeconds())}`;
}

async function getAccessToken() {
  const credentials = Buffer.from(`${config.mpesaConsumerKey}:${config.mpesaConsumerSecret}`).toString('base64');
  const response = await fetch(`${apiBase}/oauth/v1/generate?grant_type=client_credentials`, {
    headers: { Authorization: `Basic ${credentials}` }
  });
  const body = await response.json();
  if (!response.ok || !body.access_token) throw new Error(body.errorMessage || 'M-Pesa could not authorize this checkout.');
  return body.access_token;
}

export async function requestStkPush({ phone, amount, orderId }) {
  if (!mpesaReady()) throw Object.assign(new Error('M-Pesa checkout is not configured yet. Add the Daraja credentials and callback URL to the backend environment.'), { status: 503 });
  const timestamp = darajaTimestamp();
  const password = Buffer.from(`${config.mpesaShortcode}${config.mpesaPasskey}${timestamp}`).toString('base64');
  const token = await getAccessToken();
  const response = await fetch(`${apiBase}/mpesa/stkpush/v1/processrequest`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      BusinessShortCode: config.mpesaShortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: config.mpesaTransactionType,
      Amount: Math.max(1, Math.round(Number(amount))),
      PartyA: phone.replace(/^\+/, ''),
      PartyB: config.mpesaShortcode,
      PhoneNumber: phone.replace(/^\+/, ''),
      CallBackURL: config.mpesaCallbackUrl,
      AccountReference: `Lila-${String(orderId).slice(-8)}`,
      TransactionDesc: 'Baby shop order'
    })
  });
  const body = await response.json();
  if (!response.ok || String(body.ResponseCode) !== '0') throw Object.assign(new Error(body.errorMessage || body.ResponseDescription || 'M-Pesa could not start the payment. Please check the phone number and try again.'), { status: 502 });
  return body;
}

