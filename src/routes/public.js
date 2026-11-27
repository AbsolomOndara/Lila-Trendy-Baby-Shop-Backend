import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { query,pool } from '../db.js';
import { config } from '../config.js';
import { requireCustomer } from '../middleware/auth.js';
import { requireTurnstile } from '../services/turnstile.js';
import { normalizePhone } from '../utils/phone.js';
import { mpesaReady, requestStkPush } from '../services/mpesa.js';
export const publicRouter=Router();
const customerSchema=z.object({name:z.string().trim().min(2).max(160),email:z.string().trim().email().max(254),phone:z.string().min(8).max(20),password:z.string().min(10).max(128),emailMarketingConsent:z.boolean().default(false)});
const loginSchema=z.object({email:z.string().trim().email().max(254),password:z.string().min(1).max(128)});
const cookieOptions=`Path=/; HttpOnly; SameSite=${config.nodeEnv==='production'?'None':'Lax'}; Max-Age=${7*24*60*60}${config.nodeEnv==='production'?'; Secure':''}`;
function issueCustomerCookie(res,customer){const token=jwt.sign({sub:customer.id,email:customer.email,role:'customer'},config.jwtSecret||'local-only-change-me',{expiresIn:'7d',issuer:'lila-trendy-baby'});res.setHeader('Set-Cookie',`lila_customer=${encodeURIComponent(token)}; ${cookieOptions}`)}
publicRouter.get('/security',(_req,res)=>res.json({turnstileSiteKey:config.turnstileSiteKey||''}));
publicRouter.post('/customers/register',async(req,res,next)=>{const parsed=customerSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:parsed.error.issues[0]?.message||'Please check your account details.'});if(!await requireTurnstile(req,res))return;let phone;try{phone=normalizePhone(parsed.data.phone)}catch(e){return res.status(400).json({error:e.message})}try{const password_hash=await bcrypt.hash(parsed.data.password,12);const {rows}=await query('INSERT INTO customers(name,email,phone,password_hash,email_marketing_consent) VALUES($1,lower($2),$3,$4,$5) RETURNING id,name,email,phone',[parsed.data.name,parsed.data.email,phone,password_hash,parsed.data.emailMarketingConsent]);issueCustomerCookie(res,rows[0]);res.status(201).json({customer:rows[0]})}catch(e){if(e.code==='23505')return res.status(409).json({error:'An account with that email already exists. Sign in instead.'});next(e)}});
publicRouter.post('/customers/login',async(req,res,next)=>{const parsed=loginSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'Enter a valid email and password.'});if(!await requireTurnstile(req,res))return;try{const {rows}=await query('SELECT id,name,email,phone,password_hash,active FROM customers WHERE lower(email)=lower($1)',[parsed.data.email]);const customer=rows[0];if(!customer||!customer.active||!(await bcrypt.compare(parsed.data.password,customer.password_hash)))return res.status(401).json({error:'Email or password is incorrect.'});issueCustomerCookie(res,customer);res.json({customer:{id:customer.id,name:customer.name,email:customer.email,phone:customer.phone}})}catch(e){next(e)}});
publicRouter.get('/customers/me',requireCustomer,async(req,res,next)=>{try{const {rows}=await query('SELECT id,name,email,phone FROM customers WHERE id=$1 AND active=true',[req.customer.id]);if(!rows[0])return res.status(401).json({error:'Shopper account is no longer active.'});res.json({customer:rows[0]})}catch(e){next(e)}});
publicRouter.post('/customers/logout',(_req,res)=>{res.setHeader('Set-Cookie',`lila_customer=; Path=/; HttpOnly; SameSite=${config.nodeEnv==='production'?'None':'Lax'}; Max-Age=0${config.nodeEnv==='production'?'; Secure':''}`);res.json({ok:true})});
const subscribeSchema=z.object({email:z.string().email().optional().or(z.literal('')),phone:z.string().min(8).max(20).optional().or(z.literal('')),emailConsent:z.boolean().default(false),smsConsent:z.boolean().default(false),source:z.string().max(80).default('website')}).refine(x=>!!x.email||!!x.phone,{message:'Add an email address or phone number.'}).refine(x=>!x.email||x.emailConsent,{message:'Please confirm that you want to receive email updates.'}).refine(x=>!x.phone||x.smsConsent,{message:'Please confirm that you want to receive SMS updates.'});
publicRouter.get('/health',async(_req,res)=>{try{const {rows}=await query("SELECT to_regclass('public.customers') AS customers_table, EXISTS(SELECT 1 FROM admins) AS admin_configured");res.json({ok:true,database:'connected',customerAccounts:!!rows[0]?.customers_table,adminConfigured:Boolean(rows[0]?.admin_configured),release:'lila-shop-r2-auth-2026-11'})}catch{res.status(503).json({ok:false,database:'unavailable',release:'lila-shop-r2-auth-2026-11'})}});
publicRouter.get('/products',async(req,res,next)=>{try{const {rows}=await query(`SELECT id,name,slug,category,description,price,compare_at_price,image_url,stock,sizes,colors,badge,featured,active FROM products WHERE active=true AND price IS NOT NULL AND price>=0 AND btrim(image_url)<>'' ORDER BY created_at DESC`);res.json({products:rows})}catch(e){next(e)}});
publicRouter.get('/notifications',async(_req,res,next)=>{try{const {rows}=await query(`SELECT id,title,message,kind,starts_at,ends_at FROM notifications WHERE active=true AND starts_at<=NOW() AND (ends_at IS NULL OR ends_at>NOW()) ORDER BY created_at DESC LIMIT 5`);res.json({notifications:rows})}catch(e){next(e)}});
publicRouter.post('/marketing/subscribe',async(req,res,next)=>{const parsed=subscribeSchema.safeParse(req.body);if(!parsed.success)return res.status(400).json({error:parsed.error.issues[0]?.message||'Please check your details.'});const x=parsed.data;const email=x.email||null;let phone=null;try{phone=x.phone?normalizePhone(x.phone):null}catch(e){return res.status(400).json({error:e.message})}try{const {rows}=await query(`INSERT INTO subscribers(email,phone,email_consent,sms_consent,source) VALUES($1,$2,$3,$4,$5) ON CONFLICT(email) DO UPDATE SET phone=COALESCE(EXCLUDED.phone,subscribers.phone),email_consent=EXCLUDED.email_consent,sms_consent=EXCLUDED.sms_consent,active=true RETURNING id`,[email,phone,x.emailConsent,x.smsConsent,x.source]);res.status(201).json({ok:true,id:rows[0].id})}catch(e){if(e.code==='23505')return res.status(409).json({error:'This phone number is already subscribed. Please use another number.'});next(e)}});
publicRouter.post('/marketing/unsubscribe',async(req,res,next)=>{const parsed=z.object({id:z.string().uuid(),source:z.enum(['subscriber','customer']).default('subscriber')}).safeParse(req.body);if(!parsed.success)return res.status(400).json({error:'That unsubscribe link is not valid.'});try{let email=null;if(parsed.data.source==='customer'){const r=await query('UPDATE customers SET email_marketing_consent=false,updated_at=NOW() WHERE id=$1 RETURNING email',[parsed.data.id]);email=r.rows[0]?.email||null}else{const r=await query('UPDATE subscribers SET active=false,email_consent=false,sms_consent=false WHERE id=$1 RETURNING email',[parsed.data.id]);email=r.rows[0]?.email||null}if(!email)return res.status(404).json({error:'That subscription was already removed or could not be found.'});await query('UPDATE subscribers SET active=false,email_consent=false,sms_consent=false WHERE lower(email)=lower($1)',[email]);await query('UPDATE customers SET email_marketing_consent=false,updated_at=NOW() WHERE lower(email)=lower($1)',[email]);res.json({ok:true})}catch(e){next(e)}});
const orderSchema=z.object({customer_name:z.string().min(2).max(160),email:z.string().email().optional().or(z.literal('')),phone:z.string().min(8).max(20),payment_phone:z.string().min(8).max(20).optional(),delivery_address:z.string().min(3).max(500),notes:z.string().max(1000).optional().default(''),items:z.array(z.object({product_id:z.string().uuid().optional(),product_name:z.string().min(1).max(200),quantity:z.number().int().min(1).max(50),selected_size:z.string().max(50).optional().nullable(),selected_color:z.string().max(50).optional().nullable()})).min(1).max(50)});
publicRouter.post('/orders',requireCustomer,async(req,res,next)=>{
 const parsed=orderSchema.safeParse(req.body);
 if(!parsed.success)return res.status(400).json({error:parsed.error.issues[0]?.message||'Please check the order details.'});
 if(!await requireTurnstile(req,res))return;
 if(!mpesaReady())return res.status(503).json({error:'M-Pesa checkout is not configured yet. Please contact the shop to complete your order.'});
 const x=parsed.data;
 try{x.phone=normalizePhone(x.phone);x.payment_phone=normalizePhone(x.payment_phone||x.phone)}catch(e){return res.status(400).json({error:e.message})}
 const client=await pool.connect();
 let orderId;
 let stkAccepted=false;
 try{
  await client.query('BEGIN');
  let total=0;const resolved=[];
  for(const item of x.items){
   if(!item.product_id)throw Object.assign(new Error('Please choose products from the live shop catalogue before paying.'),{status:400});
   const r=await client.query('SELECT id,name,price,stock,active,sizes,colors FROM products WHERE id=$1 FOR UPDATE',[item.product_id]);
   const p=r.rows[0];
   if(!p||!p.active)throw Object.assign(new Error('One of the selected products is no longer available.'),{status:400});
   if(p.price===null)throw Object.assign(new Error(`${p.name} needs a price before it can be checked out.`),{status:400});
   if(item.selected_size&&!(p.sizes||[]).includes(item.selected_size))throw Object.assign(new Error(`The selected size for ${p.name} is no longer available.`),{status:409});
   if(item.selected_color&&!(p.colors||[]).includes(item.selected_color))throw Object.assign(new Error(`The selected colour for ${p.name} is no longer available.`),{status:409});
   if(Number(p.stock)<item.quantity)throw Object.assign(new Error(`${p.name} does not have enough stock available.`),{status:409});
   total+=Number(p.price)*item.quantity;
   resolved.push({product_id:p.id,product_name:p.name,quantity:item.quantity,unit_price:Number(p.price),selected_size:item.selected_size||null,selected_color:item.selected_color||null});
  }
  if(!Number.isFinite(total)||total<1)throw Object.assign(new Error('The order total must be at least KSh 1 to start M-Pesa checkout.'),{status:400});
  if(!Number.isInteger(total))throw Object.assign(new Error('M-Pesa checkout requires whole-shilling prices. Update this product price and try again.'),{status:400});
  const account=await client.query('SELECT id,name,email,phone FROM customers WHERE id=$1 AND active=true',[req.customer.id]);
  if(!account.rowCount)throw Object.assign(new Error('Your shopper account is unavailable. Please sign in again.'),{status:401});
  const shopper=account.rows[0];
  const order=await client.query(`INSERT INTO orders(customer_id,customer_name,email,phone,payment_phone,delivery_address,notes,total,payment_status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,'pending') RETURNING id,status,created_at,total,payment_status`,[shopper.id,shopper.name,shopper.email,shopper.phone,x.payment_phone,x.delivery_address,x.notes,total]);
  orderId=order.rows[0].id;
  for(const item of resolved){
   await client.query('INSERT INTO order_items(order_id,product_id,product_name,quantity,unit_price,selected_size,selected_color) VALUES($1,$2,$3,$4,$5,$6,$7)',[orderId,item.product_id,item.product_name,item.quantity,item.unit_price,item.selected_size,item.selected_color]);
   await client.query('UPDATE products SET stock=stock-$1,updated_at=NOW() WHERE id=$2',[item.quantity,item.product_id]);
  }
  await client.query('COMMIT');
  const stk=await requestStkPush({phone:x.payment_phone,amount:total,orderId});
  stkAccepted=true;
  await query('UPDATE orders SET checkout_request_id=$1,merchant_request_id=$2,updated_at=NOW() WHERE id=$3',[stk.CheckoutRequestID,stk.MerchantRequestID,orderId]);
  res.status(201).json({order:{...order.rows[0],payment_status:'pending'},message:stk.CustomerMessage||'Check your phone and enter your M-Pesa PIN to approve the payment.'});
 }catch(e){
  try{await client.query('ROLLBACK')}catch{}
  if(orderId&&!stkAccepted){
   const failed=await pool.connect();
   try{await failed.query('BEGIN');const items=await failed.query("SELECT product_id,quantity FROM order_items WHERE order_id=$1 AND product_id IS NOT NULL",[orderId]);for(const i of items.rows)await failed.query('UPDATE products SET stock=stock+$1,updated_at=NOW() WHERE id=$2',[i.quantity,i.product_id]);await failed.query("UPDATE orders SET payment_status='failed',status='cancelled',updated_at=NOW() WHERE id=$1 AND payment_status='pending'",[orderId]);await failed.query('COMMIT')}catch{await failed.query('ROLLBACK')}finally{failed.release()}
  }
  if(e.status)return res.status(e.status).json({error:e.message});
  next(e);
 }finally{client.release()}
});

publicRouter.post('/payments/mpesa/callback',async(req,res,next)=>{
 const callback=req.body?.Body?.stkCallback;
 const checkoutId=callback?.CheckoutRequestID;
 if(!checkoutId)return res.status(400).json({error:'M-Pesa callback is missing its checkout reference.'});
 const client=await pool.connect();
 try{
  await client.query('BEGIN');
  const found=await client.query('SELECT id,payment_status FROM orders WHERE checkout_request_id=$1 FOR UPDATE',[checkoutId]);
  if(!found.rowCount){await client.query('COMMIT');return res.json({ResultCode:0,ResultDesc:'Callback received.'})}
  if(found.rows[0].payment_status==='pending'){
   if(Number(callback.ResultCode)===0){
    const metadata=callback.CallbackMetadata?.Item||[];
    const receipt=metadata.find(x=>x.Name==='MpesaReceiptNumber')?.Value||null;
    await client.query("UPDATE orders SET payment_status='paid',mpesa_receipt=$1,updated_at=NOW() WHERE id=$2",[receipt,found.rows[0].id]);
   }else{
    const items=await client.query('SELECT product_id,quantity FROM order_items WHERE order_id=$1 AND product_id IS NOT NULL',[found.rows[0].id]);
    for(const item of items.rows)await client.query('UPDATE products SET stock=stock+$1,updated_at=NOW() WHERE id=$2',[item.quantity,item.product_id]);
    await client.query("UPDATE orders SET payment_status='failed',status='cancelled',updated_at=NOW() WHERE id=$1",[found.rows[0].id]);
   }
  }
  await client.query('COMMIT');
  res.json({ResultCode:0,ResultDesc:'Callback received.'});
 }catch(e){await client.query('ROLLBACK');next(e)}finally{client.release()}
});
