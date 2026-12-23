import {it,expect,beforeAll,vi} from 'vitest';
import request from 'supertest';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {OAuth2Client} from 'google-auth-library';

let app:any;
let googleToken:string;
let listingId:string;
const deliveries:{key:string;mail:any}[]=[];
const phone='+919123456789';

beforeAll(async()=>{
  Object.assign(process.env,{
    DATABASE_PATH:join(mkdtempSync(join(tmpdir(),'trustnest-providers-')),'test.db'),
    NODE_ENV:'test',CORS_ORIGIN:'https://trustnest.example',GOOGLE_CLIENT_ID:'client.test',TWILIO_API_KEY_SID:'key',TWILIO_API_KEY_SECRET:'private-test',
    TWILIO_VERIFY_SERVICE_SID:'service',RESEND_API_KEY:'test-resend',MAIL_FROM:'notifications@demo.test',
    ENQUIRY_TO:'office@demo.test',PAYMENT_PROVIDER:'none'
  });
  vi.spyOn(OAuth2Client.prototype,'verifyIdToken').mockImplementation((async (options:any)=>{
    if(options.idToken==='bad' || options.audience!=='client.test') throw new Error('invalid');
    const existing = options.idToken==='existing';
    return {getPayload:()=>({email_verified:true,email:existing?'existing@gmail.com':'testuser@gmail.com',sub:existing?'id-existing':'id-test',name:'Test User'})};
  }) as any);
  vi.stubGlobal('fetch',vi.fn(async (url:string,init:any)=>{
    if(url==='https://api.resend.com/emails'){
      deliveries.push({key:init.headers['Idempotency-Key'],mail:JSON.parse(init.body)});
      return Response.json({id:'accepted'},{status:deliveries.length===1?503:200});
    }
    if(!url.startsWith('https://verify.twilio.com/v2/Services/service/')) throw new Error('Unexpected URL');
    const params=init.body as URLSearchParams;
    if(url.endsWith('/Verifications')){
      expect(params.get('Channel')).toBe('sms');
      expect(params.get('To')).toBe(phone);
    } else {
      expect(url.endsWith('/VerificationCheck')).toBe(true);
      expect(params.get('VerificationSid')).toBe('VEtest');
    }
    return Response.json({sid:'VEtest',to:phone,status:params.get('Code')==='572183'?'approved':'pending'});
  }));
  const {runMigrations}=await import('../src/db/migrate.js');
  const {seedDatabase}=await import('../src/db/seed.js');
  runMigrations();seedDatabase();
  app=(await import('../src/app.js')).app;
  listingId=(await request(app).get('/api/v1/listings?limit=1')).body.data[0].id;
});

it('only returns public authentication settings',async()=>{
  const response=await request(app).get('/api/v1/auth/providers');
  expect(response.headers['cross-origin-opener-policy']).toBe('same-origin-allow-popups');
  expect(response.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(response.body.data).toEqual({googleClientId:'client.test',phoneOtp:true});
});
it('rejects a failed Google check and provisions a stable ID only after verification',async()=>{
  const login=(googleCredential:string)=>request(app).post('/api/v1/auth/login').send({googleCredential});
  expect((await login('bad')).status).toBe(401);
  const good=await login('test');
  expect(good.status).toBe(200);
  expect(good.body.data.user.role).toBe('USER');
  googleToken=good.body.data.token;
  expect((await login('test')).body.data.user.id).toBe(good.body.data.user.id);
  expect((await request(app).get('/api/v1/auth/me').set('Authorization','Bearer '+googleToken)).body.data.email).toBe('testuser@gmail.com');
});
it('protects SMS with country validation, resend limits, verification and single use',async()=>{
  const start=(number:string)=>request(app).post('/api/v1/auth/otp/start').send({phone:number});
  expect((await start('+14155550100')).status).toBe(400);
  const sent=await start('91234 56789');
  expect(sent.status).toBe(200);
  expect((await start(phone)).status).toBe(429);
  const verify=(code:string)=>request(app).post('/api/v1/auth/otp/verify').send({challengeId:sent.body.data.challengeId,code});
  expect((await verify('123456')).status).toBe(401);
  const result=await verify('572183');
  expect(result.status).toBe(200);
  expect(result.body.data.user.phone).toBe(phone);
  expect(result.body.data.user.email).toBe('');
  expect((await verify('572183')).status).toBe(401);
});
it('saves a lead before delivery and retries with the same mail key',async()=>{
  const lead=await request(app).post('/api/v1/leads').send({listingId,buyerName:'Riya',buyerPhone:phone,buyerEmail:'buyer@demo.test',message:'<b>Visit</b>',channel:'EMAIL'});
  expect(lead.status).toBe(201);
  expect(lead.body.data.emailStatus).toBe('queued');
  const {getDatabase}=await import('../src/db/connection.js');
  const db=getDatabase();
  db.prepare('UPDATE enquiry_outbox SET next_try=0 WHERE lead_id=?').run(lead.body.data.id);
  const {LeadService}=await import('../src/services/lead.service.js');
  await Promise.all([LeadService.retryMail(),LeadService.retryMail()]);
  expect(deliveries).toHaveLength(2);
  expect(deliveries[0].key).toBe(deliveries[1].key);
  expect(deliveries[1].mail.to).toBe('office@demo.test');
  expect(deliveries[1].mail.reply_to).toBe('buyer@demo.test');
  expect(deliveries[1].mail.html).toContain('&lt;b&gt;Visit');
  expect(db.prepare('SELECT state FROM enquiry_outbox WHERE lead_id=?').get(lead.body.data.id)?.state).toBe('accepted');
});
it('does not accept payment without an enabled payment provider',async()=>{
  const checkout=await request(app).post('/api/v1/subscriptions/checkout').set('Authorization','Bearer '+googleToken).send({planId:'BUYER_MONTHLY'});
  expect(checkout.status).toBe(503);
});

it('requires the existing session before attaching a Google identity to a password account',async()=>{
  const signup=await request(app).post('/api/v1/auth/register').send({name:'Existing user',phone:'9421112345',password:'Sample.Account.23',email:'existing@gmail.com'});
  expect(signup.status).toBe(201);
  const credentials={googleCredential:'existing'};
  expect((await request(app).post('/api/v1/auth/login').send(credentials)).status).toBe(409);
  expect((await request(app).post('/api/v1/auth/link/google').send(credentials)).status).toBe(401);
  const linked=await request(app).post('/api/v1/auth/link/google').set('Authorization','Bearer '+signup.body.data.token).send(credentials);
  expect(linked.body.data.user.id).toBe(signup.body.data.user.id);
  const signIn=await request(app).post('/api/v1/auth/login').send(credentials);
  expect(signIn.body.data.user.id).toBe(signup.body.data.user.id);
});

it('never charges a reveal when the seller has no phone',async()=>{
  const {getDatabase}=await import('../src/db/connection.js');
  const db=getDatabase();
  db.prepare("UPDATE listings SET seller_phone='' WHERE id=?").run(listingId);
  const response=await request(app).post('/api/v1/listings/'+listingId+'/contact').set('Authorization','Bearer '+googleToken);
  expect(response.status).toBe(409);
  expect(db.prepare('SELECT COUNT(*) AS n FROM contact_reveals WHERE listing_id=?').get(listingId)?.n).toBe(0);
});

it('makes a featured listing available only for an active paid owner plan',async()=>{
  const {getDatabase}=await import('../src/db/connection.js');
  const db=getDatabase();
  const seller=db.prepare('SELECT seller_id FROM listings WHERE id=?').get(listingId)!;
  const now=new Date().toISOString();
  db.prepare("INSERT INTO subscriptions(id,user_id,plan_id,status,amount_inr,provider,reveals_limit,created_at,expires_at) VALUES(?,?,'SELLER_FEATURED','ACTIVE',499,'razorpay',0,?,?)")
    .run('fixture-sub',seller.seller_id,now,new Date(Date.now()+86400000).toISOString());
  expect(db.prepare('SELECT COUNT(*) AS n FROM paid_features').get()?.n).toBe(1);
  db.prepare("UPDATE subscriptions SET status='REFUNDED' WHERE id='fixture-sub'").run();
  expect(db.prepare('SELECT COUNT(*) AS n FROM paid_features').get()?.n).toBe(0);
});
