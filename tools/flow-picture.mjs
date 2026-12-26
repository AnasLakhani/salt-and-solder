// The harbour must really be painted: plenty of colours and no big black hole. Works without a graphics card too, only slowly.
export default async ({ evaluate, wait, shot, log }) => {
  const look = async what => { const r = await evaluate(`(() => { const n = 96, c = document.createElement('canvas'), x = c.getContext('2d'), seen = new Set(); c.width = c.height = n; let dark = 0;
    SS.game.view.update(1 / 60, false); x.drawImage(document.getElementById('game'), 0, 0, n, n); const d = x.getImageData(0, 0, n, n).data;
    for (let i = 0; i < d.length; i += 4) { seen.add([d[i] >> 4, d[i + 1] >> 4, d[i + 2] >> 4].join()); if (d[i] + d[i + 1] + d[i + 2] < 24) dark++; } return { colours: seen.size, dark: Math.round(dark / n / n * 100) }; })()`);
    log(r.colours > 60 && r.dark < 20 ? 'PASS' : 'FAIL', what, `${r.colours} colours, ${r.dark}% black`); };
  await look('the harbour is on the title'); await evaluate(`document.querySelector('#play').click()`); await wait(4000); await look('the shop is there after Play'); await shot('dev/picture.png');
};
