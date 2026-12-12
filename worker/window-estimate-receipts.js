import {windowPaymentTerms} from './window-payment-terms.js';
const idLike=/^[a-zA-Z0-9_-]{1,96}$/;
const emailLike=/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const shaLike=/^[a-f0-9]{64}$/;
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=p=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(p/100);
const safeName=s=>s.replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,90);
const find=(db,query,...args)=>db.prepare(query).bind(...args).first();
const run=(db,query,...args)=>db.prepare(query).bind(...args).run();
const changes=r=>Number(r?.meta?.changes || 0);
const fail=s=>{throw new Error(s);};

async function pdfBytes(object) {
  if (!object || typeof object.arrayBuffer !== 'function') fail('Approved estimate PDF is missing.');
  const bytes=new Uint8Array(await object.arrayBuffer());
  if (bytes.length>8_000_000 || bytes.length<5 || new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-') {
    fail('Approved estimate PDF is invalid.');
  }
  return bytes;
}
async function sha256(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
}

/** Called by an authenticated merchant workflow, never by a public customer payload.
 * The renderer/store must already hold the exact approved estimate PDF.
 */
export async function saveApprovedWindowEstimate (db, pdfStore, v) {
  if (!idLike.test(v.id || '') || !String(v.quoteNumber || '').trim() || String(v.quoteNumber).length>100 ||
      !Number.isSafeInteger(v.version) || v.version<1 || !v.pdfKey || String(v.pdfKey).length>256 ||
      !shaLike.test(v.pdfSha256 || '') || !emailLike.test(v.customerEmail || '') ||
      !emailLike.test(v.merchantEmail || '') || v.customerEmail.length>254 || v.merchantEmail.length>254) {
    fail('Approved estimate details are incomplete.');
  }
  const terms=windowPaymentTerms(v.totalPaise);
  if (await sha256(await pdfBytes(await pdfStore.get(v.pdfKey)))!==v.pdfSha256) fail('Estimate PDF does not match the approved version.');
  await run(db,`INSERT INTO wm_payment_estimates
    (id,quote_number,version,total_paise,advance_paise,customer_email,merchant_email,pdf_key,pdf_sha256)
    VALUES(?,?,?,?,?,?,?,?,?)`,v.id,v.quoteNumber,v.version,v.totalPaise,terms.advancePaise,
    v.customerEmail,v.merchantEmail,v.pdfKey,v.pdfSha256);
}

/** Register only a link independently verified with the merchant's Razorpay account. */
export async function pinApprovedWindowLink (db, v) {
  if (!/^plink_[a-zA-Z0-9]{5,80}$/.test(v.id || '') || !idLike.test(v.estimateId || '') ||
      !idLike.test(v.referenceId || '') || v.currency!=='INR' ||
      !Number.isSafeInteger(v.amountPaise) || v.amountPaise<100) fail('Invalid confirmed payment link.');
  const result=await run(db,`INSERT INTO wm_estimate_payment_links(id,estimate_id,reference_id,amount_paise)
    SELECT ?,id,?,? FROM wm_payment_estimates e WHERE e.id=?
      AND NOT EXISTS (SELECT 1 FROM wm_payment_estimates newer WHERE newer.quote_number=e.quote_number AND newer.version>e.version)
      AND NOT EXISTS (SELECT 1 FROM wm_payment_estimates prior JOIN wm_estimate_payment_links pl ON pl.estimate_id=prior.id
        WHERE prior.quote_number=e.quote_number AND prior.id<>e.id AND pl.state IN ('open','captured'))
      AND ?
      <= e.total_paise-COALESCE((SELECT SUM(amount_paise) FROM wm_estimate_captures WHERE estimate_id=e.id),0)`,
    v.id,v.referenceId,v.amountPaise,v.estimateId,v.amountPaise);
  if (changes(result)!==1) fail('Link exceeds the outstanding estimate amount.');
}

/** The caller must fetch link and payment from Razorpay after authenticating the callback.
 * No browser-provided amount, receipt or payment status is accepted.
 */
export async function recordWindowCapture (db, {link, payment}) {
  const row=link?.payments?.length===1 ? link.payments[0] : null;
  if (!/^plink_[a-zA-Z0-9]{5,80}$/.test(link?.id || '') || !/^pay_[a-zA-Z0-9]{5,80}$/.test(payment?.id || '') ||
      !/^order_[a-zA-Z0-9]{5,80}$/.test(link?.order_id || '') || link.order_id!==payment.order_id ||
      link.status!=='paid' || link.currency!=='INR' || link.amount!==link.amount_paid ||
      row?.payment_id!==payment.id || row?.status!=='captured' || row.amount!==payment.amount ||
      payment.status!=='captured' || payment.currency!=='INR' || payment.amount_refunded!==0 ||
      !Number.isSafeInteger(payment.amount) || payment.amount<100 || link.amount!==payment.amount ||
      !Number.isSafeInteger(payment.created_at) || payment.created_at<=0) fail('Matching captured payment not confirmed.');
  const existing=()=>find(db,'SELECT * FROM wm_estimate_captures WHERE payment_id=?',payment.id);
  let capture=await existing();
  if (!capture) {
    await run(db,`INSERT INTO wm_estimate_captures
      (payment_id,link_id,estimate_id,amount_paise,captured_at,cumulative_paise,remaining_paise,advance_due_paise)
      SELECT ?,l.id,e.id,l.amount_paise,?,
        l.amount_paise+COALESCE(p.paid,0), e.total_paise-l.amount_paise-COALESCE(p.paid,0),
        MAX(0,e.advance_paise-l.amount_paise-COALESCE(p.paid,0))
      FROM wm_estimate_payment_links l JOIN wm_payment_estimates e ON e.id=l.estimate_id
      LEFT JOIN (SELECT estimate_id,SUM(amount_paise) paid FROM wm_estimate_captures GROUP BY estimate_id) p ON p.estimate_id=e.id
      WHERE l.id=? AND l.reference_id=? AND l.amount_paise=? AND l.state='open'
        AND l.amount_paise+COALESCE(p.paid,0)<=e.total_paise
      ON CONFLICT(payment_id) DO NOTHING`,
      payment.id,payment.created_at,link.id,link.reference_id,payment.amount);
    capture=await existing();
  }
  if (!capture || capture.link_id!==link.id || capture.amount_paise!==payment.amount) fail('Payment link is not registered to this estimate.');
  return capture;
}

export async function queueApprovedEstimateCopy (db, estimateId) {
  if (!idLike.test(estimateId || '')) fail('Invalid approved estimate.');
  // An authenticated estimate-share request should call this, not a page view or PDF download.
  return run(db,`INSERT INTO wm_estimate_document_jobs(id,estimate_id,payment_id,audience,recipient)
    SELECT id||':estimate:customer',id,NULL,'customer',customer_email FROM wm_payment_estimates WHERE id=?
    UNION ALL SELECT id||':estimate:merchant',id,NULL,'merchant',merchant_email FROM wm_payment_estimates WHERE id=?
    ON CONFLICT(id) DO NOTHING`,estimateId,estimateId);
}

function slipHtml (row) {
  const lines=[['Estimate',row.quote_number+' · v'+row.version],['Payment reference',row.payment_id],
    ['Payment date',new Date(row.captured_at*1000).toISOString().slice(0,10)+' UTC'],
    ['Total incl. GST and confirmed delivery',money(row.total_paise)],['Paid now',money(row.amount_paise)],
    ['Paid to date',money(row.cumulative_paise)],['Advance still due',money(row.advance_due_paise)],
    ['Balance before delivery',money(row.remaining_paise)]];
  return '<!doctype html><html lang="en"><meta charset="utf-8"><style>@page{size:A4;margin:19mm}body{font:14px Arial;color:#17263a}h1{font-size:24px}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:12px;border-bottom:1px solid #ccd3dc}</style>'+
    '<h1>WoodenMax · Payment Receipt</h1><p>'+ (row.advance_due_paise>0?'Payment received. Minimum advance is not yet complete.':'Minimum advance received.')+
    '</p><table>'+lines.map(([k,v])=>'<tr><th>'+escapeHtml(k)+'</th><td>'+escapeHtml(v)+'</td></tr>').join('')+'</table></html>';
}

/** Isolated worker job. Load the original PDF and use one stored slip for both copies.
 * Mail adapter must supply provider-side idempotency for the given delivery key.
 */
export async function deliverEstimateDocuments (db, store, jobId, {renderPdf, sendMail}) {
  const row=await find(db,`SELECT j.id job_id,j.recipient,j.state,j.payment_id,e.*,
    p.amount_paise,p.captured_at,p.cumulative_paise,p.remaining_paise,p.advance_due_paise
    FROM wm_estimate_document_jobs j JOIN wm_payment_estimates e ON e.id=j.estimate_id
    LEFT JOIN wm_estimate_captures p ON p.payment_id=j.payment_id WHERE j.id=?`,jobId);
  if (!row || row.state==='sent') return false;
  const original=await pdfBytes(await store.get(row.pdf_key));
  if (await sha256(original)!==row.pdf_sha256) fail('Estimate PDF no longer matches its approved version.');
  const filename=safeName(row.quote_number);
  const attachments=[{filename:filename+'-Estimate.pdf',bytes:original}];
  if (row.payment_id) {
    const key='payment-slips/'+row.payment_id+'.pdf';
    let slip=await store.get(key);
    if (!slip) {
      const bytes=await renderPdf(slipHtml(row));
      await pdfBytes(new Response(bytes));
      await store.put(key,bytes,{onlyIf:{etagDoesNotMatch:'*'},httpMetadata:{contentType:'application/pdf'}});
      slip=await store.get(key);
    }
    attachments.push({filename:filename+'-Payment-Receipt.pdf',bytes:await pdfBytes(slip)});
  }
  await sendMail({idempotencyKey:'woodenmax-estimate/'+row.job_id,to:row.recipient,
    subject:'WoodenMax '+row.quote_number+(row.payment_id?' · Payment received':' · Estimate'),
    text:row.payment_id ? 'Your estimate and payment receipt are attached.' : 'Your requested estimate is attached.',
    attachments});
  await run(db,"UPDATE wm_estimate_document_jobs SET state='sent' WHERE id=? AND state='pending'",jobId);
  return true;
}

/** Merchant-configured Resend adapter, not used by the smoke preview.
 * Never accepts a provider URL or sender from the browser.
 */
export function estimateDocumentMailer (env, request=fetch) {
  const key=String(env.RESEND_API_KEY || '');
  const from=String(env.ORDER_FROM_EMAIL || '');
  if (env.WINDOW_ESTIMATE_EMAIL_ENABLED!=='1' || !key.startsWith('re_') || !from) fail('Estimate email delivery is disabled.');
  return async function sendMail({idempotencyKey,to,subject,text,attachments}) {
    if (!emailLike.test(to) || !/^woodenmax-estimate\/[A-Za-z0-9_:-]{1,150}$/.test(idempotencyKey)) {
      fail('Invalid estimate email destination or identifier.');
    }
    const response=await request('https://api.resend.com/emails',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
      headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':idempotencyKey},
      body:JSON.stringify({from,to:[to],subject,text,
        attachments:attachments.map(({filename,bytes})=>({filename,content:pdfBase64(bytes)}))})
    });
    if (!response.ok || !(await response.json()).id) fail('Estimate email was not accepted by the provider.');
  };
}

function pdfBase64 (bytes) {
  if (typeof bytes.toBase64==='function') return bytes.toBase64();
  let binary='';
  for (let i=0;i<bytes.length;i+=16384) binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(binary);
}
