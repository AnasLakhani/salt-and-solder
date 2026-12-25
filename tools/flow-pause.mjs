// The pause card at an awkward size.
export default async ({ evaluate, wait, shot }) => { await evaluate(`document.querySelector('#play').click()`); await wait(1500); await evaluate(`document.querySelector('.hud-btn[aria-label*=ause]').click()`); await wait(900); await shot(process.env.OUT || 'dev/pause.png'); };
