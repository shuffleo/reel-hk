import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read = path => JSON.parse(readFileSync('app/'+path+'.json','utf8'));
test('Every marked place has its own bilingual photo chapter along the walk',()=>{
  const walk=read('journey'), pins=read('map-stops'), zh=read('locales/journey.zh-Hant');
  assert.deepEqual(walk.map(b=>b.stop),[0,2,3,4,7,8,6,5,null,1,0]);
  assert.equal(new Set(walk.map(b=>b.stop).filter(i=>i!=null)).size,pins.length);
  assert.deepEqual(walk.at(-1).point,walk[0].point);
  for(const {id} of walk){
    assert.ok(zh[id].title && zh[id].paragraphs.length);
    assert.ok(existsSync('site/assets/images/workshop/'+id+'.jpg'));
    for(const locale of ['en','zh-Hant']) assert.ok(read('locales/'+locale)['landing.workshopPhoto.'+id]);
  }
});
test('Temple loop surrounds its pin and the interior stops follow the hand trace',()=>{
 const walk=read('journey'), pins=read('map-stops');
 const at=id=>walk.find(b=>b.id===id);
 assert.ok(!at('cabaret'));
 const [x,y]=pins[at('temple').stop].point;
 const ring=at('temple').waypoints;
 for(const dx of [-1,1]) for(const dy of [-1,1])
   assert.ok(ring.some(([a,b])=>dx*(a-x)>.1 && dy*(b-y)>.1));
 for(const id of ['market','garden','cinema']){
   const b=at(id), [x,y]=pins[b.stop].point;
   assert.ok(Math.hypot(x-b.point[0],y-b.point[1])<1);
 }
});

import { layouts, zoomBounds, zoomDefaults } from '../../app/state.js';
test('Zoom limits keep fit available and stay independent across all content and layout pairs',()=>{
  const custom={...zoomDefaults,max_label_beams:170,min_pixel_xy:67,min_label_globe:150,max_label_globe:50};
  for(const [type,modes] of Object.entries(layouts)) for(const mode of modes){
    const k=type+'_'+mode;
    const {min,max}=zoomBounds(custom,{type,mode});
    assert.equal(min,k==='pixel_xy'?67:k==='label_globe'?100:10);
    assert.equal(max,k==='label_beams'?170:k==='label_globe'?100:1500);
  }
});
