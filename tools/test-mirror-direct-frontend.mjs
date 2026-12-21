import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
const js = readFileSync(new URL('../js/wm-mirror-direct-checkout.js', import.meta.url), 'utf8');
const series = ['rectangular-touch','round-slim','rectangular-backlit','c-type'];
for (const slug of series) {
  const html = readFileSync(new URL('../products/mirror-profiles/standard-'+slug+'-led-mirror.html', import.meta.url),'utf8');
  const variants = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]).hasVariant;
  assert.equal(variants.length,3);
  for (const v of variants) {
    const id = new URL(v.url).searchParams.get('variant');
    const article = html.match(new RegExp('<article id="'+id+'"[\\s\\S]*?<\\/article>'))[0];
    assert.ok(article.includes('data-mirror-sku="'+v.sku+'"'));
    assert.ok(article.includes('data-total-paise="'+Math.round(Number(v.offers.price)*100)+'" hidden>Buy Now'));
    assert.ok(article.includes('Order via WhatsApp'));
  }
  assert.ok(html.includes('wm-standard-telescopic.js'));
  assert.ok(html.includes('id="mirror-direct-checkout"'));
}
const wait = () => new Promise(r => setImmediate(r));
function setup(overrides={}) {
  const control = (extra={}) => {
    const events={};
    return Object.assign({hidden:true,disabled:false,textContent:'',value:'',addEventListener:(n,f)=>events[n]=f,
      async fire(n,p={}) { if(events[n]) return events[n]({preventDefault(){},...p}); }, reportValidity:()=>true,
      matches:()=>false,focus(){}},extra);
  };
  const pin=control(), btn=control({dataset:{mirrorSku:'WM-MIR-RECT-18X24-V120',totalPaise:'230100'},closest:()=>({querySelector:()=>({textContent:'18 × 24 in · Selected'})})});
  const els={pincode:pin};
  ['name','mobile','email','address','city','state'].forEach(k=>els[k]=control({value:'test'}));
  const nodes = {form:control({elements:els,reset(){}}),'#mirror-pin':pin};
  for (const k of ['detail','checked','check','pay','retry','close','current']) nodes['[data-'+k+']']=control();
  nodes['[role="status"]']=control();
  const dlg=control({open:false,showModal(){this.open=true;},close(){this.open=false;},querySelector:k=>nodes[k]});
  const log={calls:[],go:[],modal:null};
  const estimate={success:true,sku:btn.dataset.mirrorSku,pincode:'500001',currency:'INR',subtotal_paise:195000,gst_paise:35100,shipping_paise:0,total_paise:230100};
  const config = {
    document:{getElementById:()=>dlg,querySelectorAll:()=>[btn]},
    location:{origin:'https://woodenmax.in',hostname:'woodenmax.in',assign(u){log.go.push(u);}},
    window:{Razorpay:class {constructor(o){log.modal=o;} on(){} open(){assert.equal(dlg.open,false,'native dialog must not overlay payment modal');}}},
    setTimeout,clearTimeout,Intl,URL,AbortController,
    fetch:async (uri, opt={})=>{
      const action=uri.split('/').pop();
      const body=opt.body?JSON.parse(opt.body):null;
      log.calls.push([action,body]);
      const out=(overrides[action]||(()=>({
        health:{mirror_direct_ready:true},
        quote:estimate,
        'create-order':{...estimate,key_id:'rzp_live_mock1',order_id:'order_mock1',amount:230100},
        'verify-payment':{success:true,verified:true,total_paise:230100,balance_paise:0,order_no:'WM-ORDER-TEST',order_url:'/order/WM-ORDER-TEST'}
      }[action])))();
      return {ok:!(out.status>=400),status:out.status||200,json:async()=>out};
    }
  };
  runInNewContext(js,config);
  return {nodes,pin,btn,dlg,log,estimate};
}
async function quote(s) {
  await wait();
  assert.equal(s.btn.hidden,false);
  await s.btn.fire('click');
  s.pin.value='500001';
  await s.nodes['[data-check]'].fire('click');
}
let s=setup();
await quote(s);
assert.match(s.nodes['[data-checked]'].textContent,/₹2,301\.00/);
assert.equal(s.log.calls.filter(c=>c[0]==='create-order').length,0);
await s.nodes.form.fire('submit');
assert.equal(s.log.modal.amount,230100);
s.log.modal.handler({razorpay_order_id:'order_mock1',razorpay_payment_id:'pay_mock1',razorpay_signature:'simulation-only'});
await wait();
assert.deepEqual(s.log.go,['https://jolly-field-be49.finilexnaseem.workers.dev/order/WM-ORDER-TEST']);
assert.equal(s.log.calls.find(c=>c[0]==='create-order')[1].sku,'WM-MIR-RECT-18X24-V120');
assert.equal(Object.hasOwn(s.log.calls.find(c=>c[0]==='create-order')[1],'amount'),false);
s=setup({health:()=>({mirror_direct_ready:false})});
await wait();
assert.ok(s.btn.hidden);
s=setup({quote:()=>({success:false,status:422,code:'PINCODE_UNSERVICEABLE'})});
await quote(s);
assert.ok(s.nodes['[data-pay]'].disabled);
assert.match(s.nodes['[role="status"]'].textContent,/not available for this PIN/);
await s.nodes.form.fire('submit');
assert.ok(!s.log.modal);
s=setup({'verify-payment':()=>({success:true,verified:false,pending:true})});
await quote(s);
await s.nodes.form.fire('submit');
s.log.modal.handler({razorpay_order_id:'order_mock1',razorpay_payment_id:'pay_mock1',razorpay_signature:'simulation-only'});
await wait();
assert.equal(s.log.go.length,0);
assert.equal(s.nodes['[data-retry]'].hidden,false);
assert.match(s.nodes['[role="status"]'].textContent,/Do not pay again/);
s=setup({'verify-payment':()=>({success:true,verified:true,total_paise:230100,balance_paise:0,order_no:'WM-ORDER-TEST',order_url:'https://example.com/order/WM-ORDER-TEST'})});
await quote(s);
await s.nodes.form.fire('submit');
s.log.modal.handler({razorpay_order_id:'order_mock1',razorpay_payment_id:'pay_mock1',razorpay_signature:'simulation-only'});
await wait();
assert.equal(s.log.go.length,0);
assert.match(s.nodes['[role="status"]'].textContent,/Do not pay again/);
s=setup({'create-order':()=>({success:true,sku:'WM-MIR-RECT-18X24-V120',pincode:'500001',currency:'INR',subtotal_paise:195000,gst_paise:35100,shipping_paise:0,total_paise:230100,key_id:'rzp_test_mock1',order_id:'order_mock1',amount:230100})});
await quote(s);
await s.nodes.form.fire('submit');
assert.ok(!s.log.modal,'test key must not open on production hostname');
s=setup({'create-order':()=>({success:true,sku:'WM-MIR-RECT-18X24-V120',pincode:'500001',currency:'INR',subtotal_paise:195000,gst_paise:35100,shipping_paise:0,total_paise:230100,key_id:'rzp_live_mock1',order_id:'order_mock1',amount:195000})});
await quote(s);
await s.nodes.form.fire('submit');
assert.ok(!s.log.modal,'provider order must match full gross amount');
console.log('PASS: 12 exact variant cards, readiness gate, serviceability, payable total, pending and confirmed routing, external URL rejection.');
