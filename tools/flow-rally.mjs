// node tools/shot.mjs web/pebble-rally.html --mobile --script=tools/flow-rally.mjs
import assert from 'node:assert/strict';

export default async ({ evaluate, until, touch, wait, size, key, shot, log }) => {
  const picture = async name => {
    if (process.env.OUT) await shot(process.env.OUT + '/' + name + '.jpg');
  };
  const button = selector => evaluate(`(() => {
    const b = document.querySelector('${selector}').getBoundingClientRect();
    return [b.x + b.width/2,b.y + b.height/2];
  })()`);
  async function tap(selector) {
    await touch('start',[await button(selector)]);
    await touch('end');
    await wait(120);
  }
  await until('!document.querySelector("#drive").disabled');
  await tap('#paint button:nth-child(2)');
  assert.equal(await evaluate('document.querySelector("#paint [aria-pressed=true]").ariaLabel'),'Lake blue');
  await tap('#sound');
  assert.equal(await evaluate('document.querySelector("#sound").ariaPressed'),'false');
  await tap('#sound');
  await picture('garage');
  await tap('#drive');
  await until('Number(document.querySelector("#km").textContent)>32');
  await touch('start',[[160,560]]);
  await touch('move',[[226,565]]);
  await until('!document.querySelector("#stick").hidden');
  await wait(300);
  await picture('steering');
  await touch('end');
  await until('document.querySelector("#stick").hidden');
  await touch('start',[await button('#brake')]);
  await until('document.querySelector("#brake").classList.contains("held")');
  await until('Number(document.querySelector("#km").textContent)<29');
  await touch('end');
  await tap('#pause');
  await until('!document.querySelector("#overlay").hidden');
  const before = await evaluate('document.querySelector("#time").textContent');
  await picture('paused');
  await size(844,390);
  await wait(300);
  await picture('sideways');
  assert.equal(await evaluate('document.querySelector("#time").textContent'),before);
  await tap('#continue');
  await key('ArrowLeft',320);
  await until('document.querySelector("#time").textContent!==' + JSON.stringify(before));
  await picture('driving');
  await key('Escape');
  await tap('#restart');
  await until('Number(document.querySelector("#km").textContent)<30');
  await key('p');
  await tap('#garage');
  await until('!document.querySelector("#home").hidden');
  log('Paint, sound, touch, brake, pause, rotation, resume, keys, restart and garage passed.');
}
