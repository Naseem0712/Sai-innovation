import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {saveApprovedWindowEstimate,pinApprovedWindowLink,recordWindowCapture,
  queueApprovedEstimateCopy,deliverEstimateDocuments} from '../worker/window-estimate-receipts.js';

function harness() {
 const sqlite=new DatabaseSync(':memory:');
 sqlite.exec('PRAGMA foreign_keys=ON;');
 sqlite.exec(readFileSync(new URL('../migrations/0002_window_estimate_payments.sql',import.meta.url),'utf8'));
 const db={prepare(sql){return {bind(...args){const p=sqlite.prepare(sql);return {
  all:async()=>({results:p.all(...args)}),first:async()=>p.get(...args),run:async()=>({meta:{changes:Number(p.run(...args).changes)}})
 };}};}};
 const encoder=new TextEncoder();
 const original=encoder.encode('%PDF-1.7\nAPPROVED ESTIMATE FIXTURE\n%%EOF');
 const bytes=new Map([['estimates/wm-100-v1.pdf',original]]);
 const store={get:async key=>bytes.has(key)?new Response(bytes.get(key)):null,
  put:async(key,b,opts)=>{assert.equal(opts.onlyIf.etagDoesNotMatch,'*');if(!bytes.has(key))bytes.set(key,b);}};
 const estimate={id:'wm_100_v1',quoteNumber:'WM/100',version:1,totalPaise:1180000,
  customerEmail:'customer@example.invalid',merchantEmail:'owner@example.invalid',
  pdfKey:'estimates/wm-100-v1.pdf',pdfSha256:createHash('sha256').update(original).digest('hex')};
 return {sqlite,db,store,bytes,estimate,original,encoder};
}
function provider(id,amount) {
 const payment={id:'pay_paid'+id,order_id:'order_test'+id,status:'captured',amount,currency:'INR',amount_refunded:0,created_at:1797100000};
 const link={id:'plink_link'+id,reference_id:'wm-ref-'+id,status:'paid',order_id:payment.order_id,
  amount,amount_paid:amount,currency:'INR',payments:[{payment_id:payment.id,amount,status:'captured'}]};
 return {link,payment};
}
async function register(f,t,amount) {
 await pinApprovedWindowLink(f.db,{id:t.link.id,estimateId:f.estimate.id,referenceId:t.link.reference_id,currency:'INR',amountPaise:amount});
}

test('authenticated quote snapshot, two verified payments, and exact copies for buyer and merchant',async()=>{
 const f=harness(); await saveApprovedWindowEstimate(f.db,f.store,f.estimate);
 await queueApprovedEstimateCopy(f.db,f.estimate.id);
 await queueApprovedEstimateCopy(f.db,f.estimate.id);
 const renders=[],mails=[];
 const options={renderPdf:async(html)=>{renders.push(html);return f.encoder.encode('%PDF-1.7\nSLIP FIXTURE\n%%EOF');},
  sendMail:async msg=>mails.push(msg)};
 await deliverEstimateDocuments(f.db,f.store,f.estimate.id+':estimate:customer',options);
 await deliverEstimateDocuments(f.db,f.store,f.estimate.id+':estimate:merchant',options);
 assert.equal(mails.length,2); assert.equal(mails[0].attachments.length,1);
 assert.deepEqual(mails[1].attachments[0].bytes,f.original);
 assert.equal(renders.length,0);
 const first=provider('first',885000);
 await register(f,first,885000);
 const capture=await recordWindowCapture(f.db,first);
 assert.equal(capture.advance_due_paise,0);
 assert.equal(capture.remaining_paise,295000);
 assert.deepEqual(await recordWindowCapture(f.db,first),capture);
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM wm_estimate_document_jobs').get().n,4);
 for (const audience of ['customer','merchant']) {
  assert.equal(await deliverEstimateDocuments(f.db,f.store,first.payment.id+':'+audience,options),true);
  assert.equal(await deliverEstimateDocuments(f.db,f.store,first.payment.id+':'+audience,options),false);
 }
 assert.equal(renders.length,1);
 assert.match(renders[0],/₹8,850.00/);
 assert.match(renders[0],/₹2,950.00/);
 assert.deepEqual(mails[2].attachments,mails[3].attachments);
 assert.deepEqual(mails[2].attachments[0].bytes,f.original);
 const final=provider('final',295000); await register(f,final,295000);
 assert.equal((await recordWindowCapture(f.db,final)).remaining_paise,0);
 await assert.rejects(register(f,provider('third',100),100));
});

test('custom payment below advance records exact outstanding; incomplete verification or modified PDFs stop the job',async()=>{
 const f=harness();
 await assert.rejects(saveApprovedWindowEstimate(f.db,f.store,{...f.estimate,pdfSha256:'0'.repeat(64)}));
 await saveApprovedWindowEstimate(f.db,f.store,f.estimate);
 const custom=provider('custom',500000);
 await register(f,custom,500000);
 await assert.rejects(register(f,provider('other',500000),500000));
 await assert.rejects(recordWindowCapture(f.db,{...custom,payment:{...custom.payment,status:'authorized'}}));
 const c=await recordWindowCapture(f.db,custom);
 assert.equal(c.remaining_paise,680000); assert.equal(c.advance_due_paise,385000);
 f.bytes.set(f.estimate.pdfKey,f.encoder.encode('%PDF-1.7\nCHANGED\n%%EOF'));
 await assert.rejects(deliverEstimateDocuments(f.db,f.store,custom.payment.id+':customer',{
  renderPdf:()=>assert.fail('Do not render mismatched estimate'),sendMail:()=>assert.fail('Do not email mismatched estimate')
 }),/matches its approved version/);
 const pending=f.sqlite.prepare('SELECT state FROM wm_estimate_document_jobs WHERE id=?').get(custom.payment.id+':customer');
 assert.equal(pending.state,'pending');
});

test('mail adapter uses a stable idempotency key and never silently sends while disabled',async()=>{
 const {estimateDocumentMailer}=await import('../worker/window-estimate-receipts.js');
 assert.throws(()=>estimateDocumentMailer({RESEND_API_KEY:'re_fixture',ORDER_FROM_EMAIL:'owner@example.invalid'}));
 const f=harness();
 const send=estimateDocumentMailer({WINDOW_ESTIMATE_EMAIL_ENABLED:'1',RESEND_API_KEY:'re_fixture',
  ORDER_FROM_EMAIL:'owner@example.invalid'},async(url,options)=>{
   assert.equal(url,'https://api.resend.com/emails');
   assert.equal(options.headers['Idempotency-Key'],'woodenmax-estimate/pay_test111:customer');
   const body=JSON.parse(options.body);
   assert.deepEqual(body.to,['customer@example.invalid']);
   assert.deepEqual(Buffer.from(body.attachments[0].content,'base64'),Buffer.from(f.original));
   return Response.json({id:'fixture-delivery'});
 });
 await send({idempotencyKey:'woodenmax-estimate/pay_test111:customer',to:'customer@example.invalid',
  subject:'Estimate',text:'Copy attached.',attachments:[{filename:'WM-100-Estimate.pdf',bytes:f.original}]});
});

test('dedicated Razorpay notification verifies provider capture, queues both PDFs and can recover a transient mail failure',async()=>{
 const {handleWindowEstimateWebhook,drainWindowEstimateDocuments}=await import('../worker/window-estimate-webhook.js');
 const {hmacSha256Hex}=await import('../worker/http.js');
 const f=harness(); await saveApprovedWindowEstimate(f.db,f.store,f.estimate);
 const capture=provider('hook',885000); capture.payment.created_at=Math.floor(Date.now()/1000);
 await register(f,capture,885000);
 const env={DB:f.db,WINDOW_ESTIMATE_PDFS:f.store,WINDOW_ESTIMATE_WEBHOOK_ENABLED:'1',
   WINDOW_ESTIMATE_WEBHOOK_SECRET:'synthetic-webhook-secret-fixture',RAZORPAY_KEY_ID:'rzp_test_fixture',
   RAZORPAY_KEY_SECRET:'synthetic-test-fixture'};
 const raw=JSON.stringify({event:'payment_link.paid',payload:{payment_link:{entity:{id:capture.link.id}}}});
 const req=()=>new Request('https://worker.invalid/api/window-estimate/payment-webhook',{
  method:'POST',body:raw,headers:{'X-Razorpay-Signature':sig}
 });
 const sig=await hmacSha256Hex(env.WINDOW_ESTIMATE_WEBHOOK_SECRET,raw);
 const fetchFixture=async url=>{
   if(url.endsWith('/payment_links/'+capture.link.id))return Response.json(capture.link);
   assert.ok(url.endsWith('/payments/'+capture.payment.id));
   return Response.json(capture.payment);
 };
 assert.equal((await handleWindowEstimateWebhook(req(),{},null)).status,404);
 assert.equal((await handleWindowEstimateWebhook(req(),env,null,{request:fetchFixture})).status,200);
 assert.equal((await handleWindowEstimateWebhook(req(),env,null,{request:fetchFixture})).status,200);
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM wm_estimate_captures').get().n,1);
 assert.equal(f.sqlite.prepare('SELECT count(*) n FROM wm_estimate_document_jobs').get().n,2);
 const mailed=[];
 let temporaryFailure=true;
 const opts={
   renderPdf:async()=>f.encoder.encode('%PDF-1.7\nSLIP\n%%EOF'),
   sendMail:async payload=>{
     if (temporaryFailure && payload.to===f.estimate.customerEmail) throw Error('temporary');
     mailed.push(payload);
   }
 };
 assert.deepEqual(await drainWindowEstimateDocuments(env,opts),{sent:0,failed:0});
 env.WINDOW_ESTIMATE_EMAIL_ENABLED='1';
 assert.deepEqual(await drainWindowEstimateDocuments(env,opts),{sent:1,failed:1});
 temporaryFailure=false;
 assert.deepEqual(await drainWindowEstimateDocuments(env,opts),{sent:1,failed:0});
 assert.deepEqual(mailed[0].attachments,mailed[1].attachments);
 assert.deepEqual(await drainWindowEstimateDocuments(env,opts),{sent:0,failed:0});
});
