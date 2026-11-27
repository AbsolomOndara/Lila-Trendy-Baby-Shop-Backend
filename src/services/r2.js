import { randomUUID } from 'node:crypto';
import { PutObjectCommand,S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { config } from '../config.js';

const imageTypes={
  'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif'
};
const ready=()=>Boolean(config.r2AccountId&&config.r2AccessKeyId&&config.r2SecretAccessKey&&config.r2BucketName&&config.r2PublicBaseUrl);
const client=ready()?new S3Client({region:'auto',endpoint:`https://${config.r2AccountId}.r2.cloudflarestorage.com`,credentials:{accessKeyId:config.r2AccessKeyId,secretAccessKey:config.r2SecretAccessKey}}):null;

export async function createProductImageUpload({contentType,size}){
  if(!ready())throw Object.assign(new Error('Product image storage is not configured. Add the Cloudflare R2 settings to Render.'),{status:503});
  if(!imageTypes[contentType])throw Object.assign(new Error('Choose a JPEG, PNG, WebP or AVIF product photo.'),{status:400});
  if(!Number.isInteger(size)||size<1||size>10*1024*1024)throw Object.assign(new Error('Product photos must be 10 MB or smaller.'),{status:400});
  const key=`products/${randomUUID()}.${imageTypes[contentType]}`;
  const uploadUrl=await getSignedUrl(client,new PutObjectCommand({Bucket:config.r2BucketName,Key:key,ContentType:contentType}),{expiresIn:300});
  return {uploadUrl,publicUrl:`${config.r2PublicBaseUrl}/${key}`,key,contentType,maxBytes:10*1024*1024};
}
