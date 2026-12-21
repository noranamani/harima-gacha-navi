import {test} from 'node:test';
import assert from 'node:assert/strict';
import {serve,recent} from './gacha-feed.mjs';
const now=Date.now(),at=new Date(now).toISOString(),writer='a'.repeat(64),reader='d'.repeat(64);
const history={schemaVersion:1,lastComparedAt:at,coverage:{checkedAt:at},retentionDays:9,
 events:[0,28800000,28800001].map(age=>({name:'test',detectedAt:new Date(now-age).toISOString(),private:true}))};
const snapshot={schemaVersion:1,coverage:history.coverage,stores:[]};
test('8 hours exclusive, no extra fields, future events or samples',()=>{
 const out=recent(history,now);
 assert.equal(out.events.length,1);assert.equal(out.events[0].private,undefined);
 assert.equal(recent(history,now-1).events.length,1);
 assert.equal(recent(history,now+28800000).events.length,0);
});
test('only writer can put, reader can read, recent binds committed slot and digest',async()=>{
 const data=new Map();
 const env={WRITER:writer,READER:reader,FEED:{get:k=>data.get(k),put:(k,v,opt)=>{assert.equal(opt.expirationTtl,86400);data.set(k,v)}}};
 const body=JSON.stringify({history,snapshot});
 const call=(token,method='GET',path='/weekly/0',get)=>serve(new Request('https://example.org'+path,
  {method,headers:{authorization:'Bearer '+token,'content-length':String(body.length)},body:method==='PUT'?body:undefined}),env,get);
 assert.equal((await call('undefined')).status,403);
 assert.equal((await call(reader,'PUT')).status,403);
 assert.equal((await call(reader,'GET','/weekly/3')).status,404);
 const {ref}=await (await call(writer,'PUT')).json();
 assert.equal((await call(reader)).headers.get('access-control-allow-origin'),null);
 assert.equal(await (await call(reader)).text(),body);
 const manifest=()=>Response.json({privateSlot:0,privateRef:ref,events:[],lastComparedAt:at});
 const out=await call('','GET','/recent',manifest);
 assert.match(out.headers.get('cache-control'),/no-store/);
 assert.equal((await out.json()).events.length,1);
 data.set('v1:0',body+' ');
 assert.equal((await call('','GET','/recent',manifest)).status,503);
});
