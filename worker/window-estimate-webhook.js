import {hmacSha256Hex,timingSafeEqual,jsonResponse,workerErr} from './http.js';
import {getRazorpayCredentials} from './razorpay.js';
import {deliverEstimateDocuments,estimateDocumentMailer,recordWindowCapture} from './window-estimate-receipts.js';
import {renderQuotePdf} from './pdf.js';

const linkPattern=/^plink_[a-zA-Z0-9]{5,80}$/;
const paymentPattern=/^pay_[a-zA-Z0-9]{5,80}$/;
const maxBody=32768;

async function readBody(request) {
  const reader=request.body?.getReader();
  if (!reader) throw workerErr('Missing webhook body.','VALIDATION');
  const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
  let raw='',size=0;
  for (;;) {
    const {value,done}=await reader.read();
    if(done) break;
    size+=value.length;
    if(size>maxBody){await reader.cancel();throw workerErr('Webhook body too large.','VALIDATION');}
    raw+=decoder.decode(value,{stream:true});
  }
  return raw+decoder.decode();
}

async function readProviderJson (credentials, request, path) {
  const response=await request('https://api.razorpay.com/v1/'+path,{
    headers:{Authorization:'Basic '+btoa(credentials.keyId+':'+credentials.keySecret)},
    redirect:'error',signal:AbortSignal.timeout(12000),
  });
  if (!response.ok) throw workerErr('Could not confirm hosted payment with Razorpay.','RAZORPAY');
  return response.json();
}

export async function drainWindowEstimateDocuments (env, opts={}) {
  if (env.WINDOW_ESTIMATE_WEBHOOK_ENABLED!=='1' || env.WINDOW_ESTIMATE_EMAIL_ENABLED!=='1' ||
      !env.DB || !env.WINDOW_ESTIMATE_PDFS) return {sent:0,failed:0};
  const renderPdf=opts.renderPdf || (html=>renderQuotePdf(env,html));
  const sendMail=opts.sendMail || estimateDocumentMailer(env);
  // Process only jobs still inside the provider idempotency window. Historic,
  // uncertain sends must be reconciled by staff, not resent automatically.
  const cutoff=Math.floor(Date.now()/1000)-20*60*60;
  const scoped=opts.paymentId ? ' AND j.payment_id=?' : '';
  const args=opts.paymentId ? [cutoff,opts.paymentId] : [cutoff];
  const jobs=await env.DB.prepare(`SELECT j.id FROM wm_estimate_document_jobs j
    LEFT JOIN wm_estimate_captures p ON p.payment_id=j.payment_id
    WHERE j.state='pending' AND COALESCE(p.captured_at,j.created_at)>=?${scoped} ORDER BY COALESCE(p.captured_at,j.created_at) LIMIT 10`).bind(...args).all();
  let sent=0,failed=0;
  for(const job of jobs.results || []){
    try {
      if(await deliverEstimateDocuments(env.DB,env.WINDOW_ESTIMATE_PDFS,job.id,{renderPdf,sendMail}))sent++;
    } catch { failed++; }
  }
  return {sent,failed};
}

/** Separate provider endpoint for registered Standard Payment Links. Legacy mirror
 * checkout and its webhook are untouched. Credentials and delivery are off by default.
 */
export async function handleWindowEstimateWebhook (request,env,ctx,deps={}) {
  if (env.WINDOW_ESTIMATE_WEBHOOK_ENABLED!=='1') return jsonResponse({success:false},404,request);
  const secret=String(env.WINDOW_ESTIMATE_WEBHOOK_SECRET || '');
  if (secret.length<24 || !env.DB) throw workerErr('Hosted estimate webhook is not configured.','CONFIG');
  const signature=request.headers.get('X-Razorpay-Signature') || '';
  if(!/^[a-f0-9]{64}$/.test(signature))throw workerErr('Invalid webhook signature.','SIGNATURE');
  const raw=await readBody(request);
  if(!timingSafeEqual(await hmacSha256Hex(secret,raw),signature))throw workerErr('Invalid webhook signature.','SIGNATURE');
  let data;
  try{data=JSON.parse(raw);}catch{throw workerErr('Invalid webhook JSON.','VALIDATION');}
  if(data?.event!=='payment_link.paid')return jsonResponse({success:true,ignored:true},200,request);
  const linkId=data.payload?.payment_link?.entity?.id || '';
  if(!linkPattern.test(linkId))throw workerErr('Webhook did not identify a Standard Payment Link.','VALIDATION');
  const registered=await env.DB.prepare('SELECT id FROM wm_estimate_payment_links WHERE id=?').bind(linkId).first();
  if(!registered)return jsonResponse({success:true,ignored:true},200,request);
  const credentials=getRazorpayCredentials(env);
  const providerRequest=deps.request || fetch;
  const link=await readProviderJson(credentials,providerRequest,'payment_links/'+encodeURIComponent(linkId));
  const paymentId=link.payments?.length===1 ? link.payments[0].payment_id : '';
  if(link.id!==linkId || !paymentPattern.test(paymentId))throw workerErr('Razorpay capture not available yet.','RAZORPAY');
  const payment=await readProviderJson(credentials,providerRequest,'payments/'+encodeURIComponent(paymentId));
  // This does not trust amount, status or buyer info from the webhook payload.
  await recordWindowCapture(env.DB,{link,payment});
  if(ctx?.waitUntil)ctx.waitUntil(drainWindowEstimateDocuments(env,{paymentId}).catch(()=>{}));
  return jsonResponse({success:true},200,request);
}
