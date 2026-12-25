import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read = path => JSON.parse(readFileSync('app/'+path+'.json','utf8'));
test('The bilingual story has local photos and addresses; Broadway remains on the map only',()=>{
  const walk=read('journey'), pins=read('map-stops'), zh=read('locales/journey.zh-Hant');
  assert.deepEqual(walk.map(b=>b.stop),[0,2,3,4,7,8,6,5,null,1,0,0]);
  assert.equal(new Set(walk.map(b=>b.stop).filter(i=>i!=null)).size,pins.length);
  assert.deepEqual(walk.at(-1).point,walk[0].point);
  assert.equal(walk.at(-1).id,'archive');
  assert.equal(walk.at(-1).photo,null);
  assert.equal(walk[0].title, 'LOKDAY');
  assert.equal(zh.start.title, '樂地文化');
  assert.equal(pins[0].en, 'LOKDAY');
  assert.equal(pins[0].zh, '樂地文化');
  assert.deepEqual(walk.filter(beat=>beat.mapOnly).map(beat=>beat.id),['cinema']);
  assert.match(pins[walk.find(beat=>beat.id==='cinema').stop].en,/Broadway/);
  for(const beat of walk){
    const {id, geo} = beat;
    assert.equal(geo.length, 2);
    assert.ok(geo[0] > 22.30 && geo[0] < 22.32);
    assert.ok(geo[1] > 114.16 && geo[1] < 114.18);
    if (id !== 'archive') assert.match(beat.time, /^\d{2}:\d{2}$/);
    if (beat.mapOnly) continue;
    assert.ok(zh[id].title && zh[id].paragraphs.length);
    if (id !== 'archive') assert.ok(beat.address && zh[id].address, id);
    for (const paragraph of [...beat.paragraphs, ...zh[id].paragraphs])
      assert.doesNotMatch(paragraph, /\d{1,2}:\d{2}/);
    if (beat.photo === null) continue;
    assert.ok(existsSync('site/assets/images/workshop/'+(beat.photo ?? id+'.jpg')));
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

import { formatCoord, leftPrint, nearPin, rightPrint, sampleSteps, trailOpacity } from '../../app/walk-map.js';
test('Walk coordinates format as degrees and footsteps sample the route',()=>{
  assert.equal(formatCoord(22.3136371, 114.1696996), '22°18′49″ N　114°10′11″ E');
  const steps = sampleSteps(read('journey'));
  assert.ok(steps.length > 40);
  assert.ok(steps[0].d < steps.at(-1).d);
  assert.equal(steps[0].side, -1);
  assert.equal(steps[1].side, 1);
  assert.notEqual(steps[0].side, steps[1].side);
  const east = sampleSteps([{ waypoints: [], point: [10, 10] }, { waypoints: [], point: [20, 10] }]);
  assert.ok(east.length >= 2);
  assert.ok(Math.abs(east[0].angle - 90) < 1);
  assert.equal(trailOpacity(40, 40), 1);
  assert.equal(trailOpacity(280, 10), 0);
  assert.ok(trailOpacity(40, 28) > 0 && trailOpacity(40, 28) < 1);
  assert.notEqual(leftPrint, rightPrint);
  assert.equal((leftPrint.match(/M/g) || []).length, 1);
  assert.equal((rightPrint.match(/M/g) || []).length, 1);
  assert.equal(nearPin([885.9, 197.7], { point: [55.36, 23.65] }), true);
  assert.equal(nearPin([885.9, 197.7], { point: [41.28, 31.42] }), false);
});

import { layouts, zoomBounds, zoomDefaults } from '../../app/state.js';
test('Zoom limits keep fit available and stay independent across all content and layout pairs',()=>{
  const custom={...zoomDefaults,max_label_beams:170,min_pixel_xy:67,min_label_globe:150,max_label_globe:50};
  for(const [type,modes] of Object.entries(layouts)) for(const mode of modes){
    const k=type+'_'+mode;
    const {min,max}=zoomBounds(custom,{type,mode});
    assert.equal(min,k==='pixel_xy'?67:k==='label_globe'?100:50);
    assert.equal(max,k==='label_beams'?170:k==='label_globe'?100:1500);
  }
});
