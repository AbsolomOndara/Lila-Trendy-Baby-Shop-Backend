export function normalizePhone(value){
 const raw=String(value||'').trim().replace(/[\s().-]/g,'');
 if(/^0[17]\d{8}$/.test(raw))return `+254${raw.slice(1)}`;
 if(/^254[17]\d{8}$/.test(raw))return `+${raw}`;
 if(/^\+\d{8,15}$/.test(raw))return raw;
 throw Object.assign(new Error('Enter a valid phone number, for example 0712 345 678 or +254 712 345 678.'),{status:400});
}
