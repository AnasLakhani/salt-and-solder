// Run with node tools/shot.mjs web/city-sprint.html --mobile --script=tools/flow-city.mjs
import assert from 'node:assert/strict';
export default async ({evaluate, until, touch, wait, size, key, shot, log}) => {
  const picture = name => process.env.OUT && shot(process.env.OUT+'/city-'+name+'.jpg');
  const button = id => evaluate(`(() => {
    const b = document.getElementById('${id}').getBoundingClientRect();
    return [b.x+b.width/2,b.y+b.height/2];
  })()`);
  async function tap(id) {
    await touch('start',[await button(id)]);
    await touch('end');
    await wait(100);
  }
  const state = name => until(`document.body.dataset.state==='${name}'`);
  const pressed = (id,on) => until(`document.getElementById('${id}').getAttribute('aria-pressed')==='${on}'`);
  await until('!document.getElementById("start").disabled');
  await picture('grid');
  await tap('sound');
  await pressed('sound',false);
  await tap('sound');
  await pressed('sound',true);
  await tap('start');
  await state('race');
  await until('Number(document.getElementById("km").textContent)>115');
  await touch('start',[[115,575]]);
  await touch('move',[[157,575]]);
  await until('!document.getElementById("stick").hidden');
  await picture('steer');
  await touch('end');
  await until('document.getElementById("stick").hidden');
  await touch('start',[await button('brake')]);
  await until('document.getElementById("brake").classList.contains("held")');
  await until('Number(document.getElementById("km").textContent)<100');
  await touch('end');
  await tap('tire');
  await pressed('tire',true);
  await wait(880);
  await picture('tire');
  await tap('pause');
  await state('paused');
  const time = await evaluate('document.getElementById("timer").textContent');
  await picture('pause');
  await size(844,390);
  await wait(225);
  assert.equal(await evaluate('document.getElementById("timer").textContent'),time);
  await tap('continue');
  await state('race');
  await tap('tire');
  await pressed('tire',false);
  await key('ArrowLeft',320);
  await wait(700);
  await picture('race-wide');
  await key('Escape');
  await state('paused');
  await tap('restart');
  await state('race');
  assert.equal(await evaluate('document.getElementById("rank").textContent'),'7');
  await key('Escape');
  await state('paused');
  await tap('grid');
  await state('grid');
  await wait(250);
  await picture('wide');
  log('City touch controls, sound, tire camera, rotation, pause, restart and grid passed.');
}
