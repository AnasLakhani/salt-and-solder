/* Salt & Solder: all shared game data. Positions are frozen (world, models and view depend on them).
   Numbers marked TUNE may be changed by the simulation only. Works in the browser and in Node. */
(function () {
  const SS = globalThis.SS = globalThis.SS || {};
  const D = SS.data = {};

  // --- Products. price in coins, mend in seconds per unit. (TUNE price, mend)
  D.ITEMS = {
    salvage: { name: 'Salvage', plural: 'salvage' },
    radio:   { name: 'Radio', plural: 'radios', price: 12, mend: 4 },
    lamp:    { name: 'Storm lamp', plural: 'storm lamps', price: 20, mend: 5.5 },
    camera:  { name: 'Box camera', plural: 'box cameras', price: 37, mend: 7.5 },
    gram:    { name: 'Record player', plural: 'record players', price: 64, mend: 9.5 },
    telly:   { name: 'Little telly', plural: 'little tellies', price: 105, mend: 12 },
    robot:   { name: 'Wind-up robot', plural: 'wind-up robots', price: 190, mend: 14.5 },
  };
  D.PRODUCTS = ['radio', 'lamp', 'camera', 'gram', 'telly', 'robot'];

  // --- Decks. x = east, z = south (towards the camera), y = up. 1 unit is about one bird wide. FROZEN.
  D.ZONES = {
    A: { name: 'The Boathouse', x0: -10, x1: 8, z0: -7, z1: 6 },
    B: { name: 'The Boardwalk', x0: 8, x1: 24, z0: -7, z1: 6, dock: 'dockB' },
    C: { name: 'Lantern End', x0: 24, x1: 40, z0: -7, z1: 6, dock: 'dockCWest' },
  };
  D.PROM = { x0: -34, z0: 6, z1: 9.6 };              // public walkway south of the shop; runs east to the last open zone's x1
  D.SHORE = { x: -32, z: 7.8 };                       // villagers walk on from here
  D.FERRY = { x: -2, z: 13.2, len: 9, gang: { x: -2, z: 9.2 } }; // berth centre and where passengers step ashore
  D.LIGHTHOUSE = { x: 35, z: -13 };                   // stands on its own rock behind zone C
  D.RAILS = [ { x0: -10, x1: -6.6, z: 6 }, { x0: 21.6, x1: 24, z: 6 }, { x0: 37, x1: 40, z: 6 } ]; // low rails on the shop's south edge; the rest is open

  // --- Stations. x,z = centre; w = size along x; d = size along z (collision footprint). FROZEN positions, TUNE caps/rates.
  D.STATIONS = {
    dockA:      { type: 'dock', zone: 'A', x: -9.1, z: -1.5, w: 1.4, d: 3.4, cap: 12, rate: .6 },
    bin:        { type: 'bin', zone: 'A', x: -9.2, z: 3.2, w: 1.0, d: 1.0 },
    benchRadio: { type: 'bench', item: 'radio', zone: 'A', x: -4.8, z: -5.7, w: 2.6, d: 1.3, capIn: 8, capOut: 8 },
    benchLamp:  { type: 'bench', item: 'lamp', zone: 'A', x: -0.4, z: -5.7, w: 2.6, d: 1.3, capIn: 8, capOut: 8 },
    dispRadio:  { type: 'display', item: 'radio', zone: 'A', x: -4.8, z: 0.8, w: 2.8, d: 1.5, cap: 6 },
    dispLamp:   { type: 'display', item: 'lamp', zone: 'A', x: -0.4, z: 0.8, w: 2.8, d: 1.5, cap: 6 },
    tillA:      { type: 'till', zone: 'A', x: 4.6, z: -1.6, w: 2.2, d: 1.0, serve: { x: 4.6, z: -2.9 }, cash: { x: 6.6, z: -1.8 }, queue: { x: 4.6, z: -0.4, dx: 0, dz: 0.95, n: 6 } },
    dockB:      { type: 'dock', zone: 'B', x: 8.9, z: -1.5, w: 1.4, d: 3.4, cap: 12, rate: .6, local: true },
    benchCamera:{ type: 'bench', item: 'camera', zone: 'B', x: 11.6, z: -5.7, w: 2.6, d: 1.3, capIn: 8, capOut: 8 },
    benchGram:  { type: 'bench', item: 'gram', zone: 'B', x: 16.4, z: -5.7, w: 2.6, d: 1.3, capIn: 8, capOut: 8 },
    dispCamera: { type: 'display', item: 'camera', zone: 'B', x: 11.6, z: 0.8, w: 2.8, d: 1.5, cap: 6 },
    dispGram:   { type: 'display', item: 'gram', zone: 'B', x: 16.0, z: 0.8, w: 2.8, d: 1.5, cap: 6 },
    tillB:      { type: 'till', zone: 'B', x: 20.6, z: -1.6, w: 2.2, d: 1.0, serve: { x: 20.6, z: -2.9 }, cash: { x: 22.6, z: -1.8 }, queue: { x: 20.6, z: -0.4, dx: 0, dz: 0.95, n: 6 } },
    dockCWest:  { type: 'dock', zone: 'C', x: 24.9, z: -1.5, w: 1.4, d: 3.4, cap: 12, rate: .6, local: true },
    benchTelly: { type: 'bench', item: 'telly', zone: 'C', x: 27.6, z: -5.7, w: 2.6, d: 1.3, capIn: 8, capOut: 8 },
    benchRobot: { type: 'bench', item: 'robot', zone: 'C', x: 32.2, z: -5.7, w: 2.6, d: 1.3, capIn: 8, capOut: 8 },
    dispTelly:  { type: 'display', item: 'telly', zone: 'C', x: 27.6, z: 0.8, w: 2.8, d: 1.5, cap: 6 },
    dispRobot:  { type: 'display', item: 'robot', zone: 'C', x: 32.2, z: 0.8, w: 2.8, d: 1.5, cap: 6 },
    dockC:      { type: 'dock', zone: 'C', x: 39.1, z: -1.5, w: 1.4, d: 3.4, cap: 12, rate: .6 },
  };
  D.START = { money: 25, built: ['dockA', 'bin', 'benchRadio', 'tillA'], player: { x: -5, z: 3.6 } }; // TUNE money

  // --- Build pads, in order. A pad shows once everything in `needs` is built. Station pads sit on the station's own spot. (TUNE cost)
  const hire = { tiller: 90, hand: 310 }; // Same fee for the same job on every deck. Shift pay is based on this too.
  D.UNLOCKS = [
    { id: 'dispRadio', kind: 'station', cost: 20, needs: [], name: 'Radio shelf' },
    { id: 'tillerA', kind: 'hire', role: 'tiller', till: 'tillA', cost: hire.tiller, at: { x: 7, z: -4.6 }, needs: ['dispRadio'], minServed: 3, name: 'Hire Tilly' },
    { id: 'benchLamp', kind: 'station', cost: 160, needs: ['dispRadio'], minServed: 3, name: 'Lamp bench' },
    { id: 'dispLamp', kind: 'station', cost: 130, needs: ['benchLamp'], name: 'Lamp shelf' },
    { id: 'hand1', kind: 'hire', role: 'hand', cost: hire.hand, at: { x: -7.0, z: 4.0 }, needs: ['dispLamp'], name: 'Hire Bosun' },
    { id: 'zoneB', kind: 'zone', zone: 'B', cost: 720, at: { x: 7.0, z: 2.6 }, needs: ['hand1'], name: 'The Boardwalk' },
    { id: 'benchCamera', kind: 'station', cost: 360, needs: ['zoneB'], name: 'Camera bench' },
    { id: 'dispCamera', kind: 'station', cost: 220, needs: ['benchCamera'], name: 'Camera shelf' },
    { id: 'hand2', kind: 'hire', role: 'hand', cost: hire.hand, at: { x: 9.6, z: 4.2 }, needs: ['dispCamera'], name: 'Hire Dab' },
    { id: 'tillB', kind: 'station', cost: 650, needs: ['dispCamera'], name: 'Second till' },
    { id: 'tillerB', kind: 'hire', role: 'tiller', till: 'tillB', cost: hire.tiller, at: { x: 22.9, z: -4.6 }, needs: ['tillB'], name: 'Hire Penny' },
    { id: 'benchGram', kind: 'station', cost: 1000, needs: ['hand2'], name: 'Record bench' },
    { id: 'dispGram', kind: 'station', cost: 600, needs: ['benchGram'], name: 'Record shelf' },
    { id: 'tubeA', kind: 'tube', till: 'tillA', cost: 1200, at: { x: 2.2, z: -3.4 }, needs: ['dispGram'], name: 'Cash tube' },
    { id: 'zoneC', kind: 'zone', zone: 'C', cost: 3800, at: { x: 22.9, z: 2.6 }, needs: ['dispGram', 'tillB'], name: 'Lantern End' },
    { id: 'tubeB', kind: 'tube', till: 'tillB', cost: 2200, at: { x: 18.2, z: -3.4 }, needs: ['zoneC'], name: 'Cash tube' },
    { id: 'benchTelly', kind: 'station', cost: 3000, needs: ['zoneC'], name: 'Telly bench' },
    { id: 'dispTelly', kind: 'station', cost: 2000, needs: ['benchTelly'], name: 'Telly shelf' },
    { id: 'dockC', kind: 'station', cost: 2400, needs: ['dispTelly'], name: 'East tide dock' },
    { id: 'hand3', kind: 'hire', role: 'hand', cost: hire.hand, at: { x: 25.8, z: 4.2 }, needs: ['dispTelly'], name: 'Hire Moss' },
    { id: 'benchRobot', kind: 'station', cost: 6000, needs: ['dockC'], name: 'Robot bench' },
    { id: 'dispRobot', kind: 'station', cost: 4800, needs: ['benchRobot'], name: 'Robot shelf' },
    { id: 'hand4', kind: 'hire', role: 'hand', cost: hire.hand, at: { x: 30.2, z: 4.2 }, needs: ['dispRobot'], name: 'Hire Wick' },
    { id: 'beacon', kind: 'beacon', cost: 14500, at: { x: 36.4, z: -4.4 }, needs: ['dispRobot'], name: 'Relight the lighthouse' },
  ];
  D.PAD = 1.7; // pad side length

  // --- Permanent upgrades, bought from the ledger panel. cost(level) = base * mult^level, level starts at 0. (TUNE base, mult, step)
  D.UPGRADES = {
    pack:      { name: 'Taller stack', who: 'pim', desc: 'Carry 1 more', max: 8, base: 50, mult: 1.65, step: 1 },
    boots:     { name: 'Sea legs', who: 'pim', desc: 'Waddle 8% faster', max: 6, base: 60, mult: 1.8, step: 0.08 },
    polish:    { name: 'Brass polish', who: 'shop', desc: 'Everything sells for 15% more', max: 8, base: 85, mult: 2.4, step: 0.15 },
    solder:    { name: 'Hotter irons', who: 'shop', desc: 'Benches mend 20% faster', max: 6, base: 75, mult: 2.15, step: 0.2 },
    shelf:     { name: 'Deeper shelves', who: 'shop', desc: 'Every shelf holds 2 more', max: 4, base: 120, mult: 2.2, step: 2 },
    tide:      { name: 'Stronger tide', who: 'shop', desc: 'Salvage lands 25% faster', max: 4, base: 110, mult: 2.1, step: 0.25 },
    lemonade:  { name: 'Free lemonade', who: 'shop', desc: 'Customers wait 10% longer', max: 5, base: 90, mult: 2.2, step: 0.1 },
    paint:     { name: 'Fresh paint', who: 'shop', desc: '8% more visitors', max: 6, base: 115, mult: 2.35, step: 0.08 },
    crewBoots: { name: 'Brisk crew', who: 'crew', desc: 'Crew walk 10% faster', max: 5, base: 130, mult: 2.3, step: 0.1, needs: 'hand1' },
    crewPack:  { name: 'Strong wings', who: 'crew', desc: 'Crew carry 1 more', max: 5, base: 140, mult: 2.3, step: 1, needs: 'hand1' },
    quickTill: { name: 'Nimble tills', who: 'crew', desc: 'Checkout 20% faster', max: 4, base: 170, mult: 2.3, step: 0.2, needs: 'tillerA' },
    crewShift: { name: 'Longer shifts', who: 'crew', desc: 'Crew stay 1 minute longer', max: 5, base: 120, mult: 2.1, step: 60, needs: 'tillerA' },
  };

  // --- What Pim wears. Bought in the ledger. Every outfit Pim owns keeps its perk, whichever one is on. (TUNE cost, perk.by)
  D.OUTFITS = [
    { id: 'mender', name: 'Mender', cost: 0, desc: 'Mustard apron, trusty tool belt', perk: null, note: 'Where it all began' },
    { id: 'deckhand', name: 'Deckhand', cost: 100, desc: 'Striped jersey, clean white cap', perk: { id: 'speed', by: .06 }, note: 'Waddle 6% faster' },
    { id: 'rain', name: 'Rain gear', cost: 400, desc: 'Yellow oilskins for wet salvage', perk: { id: 'tide', by: .15 }, note: 'Salvage lands 15% faster' },
    { id: 'diver', name: 'Diver', cost: 1200, desc: 'Copper helmet, canvas suit', perk: { id: 'carry', by: 1 }, note: 'Carry 1 more' },
    { id: 'captain', name: 'Captain', cost: 2800, desc: 'Navy coat, eight brass buttons', perk: { id: 'crew', by: .1 }, note: 'Crew walk 10% faster' },
    { id: 'pirate', name: 'Pirate', cost: 5500, desc: 'Big hat, borrowed eye patch', perk: { id: 'boost', by: 15 }, note: 'Bottled boosts last 15 seconds longer' },
    { id: 'robot', name: 'Tin robot', cost: 9500, desc: 'Riveted suit with a working key', perk: { id: 'help', by: .4 }, note: 'Benches beside Pim mend 40% faster' },
    { id: 'royal', name: 'Pier royalty', cost: 18000, desc: 'A crown, a cape, good posture', perk: { id: 'tips', by: 1 }, note: 'Glad customers tip double' },
    { id: 'keeper', name: 'Lightkeeper', cost: 0, needs: 'beacon', desc: 'Gran\u2019s own coat, buttons polished', perk: { id: 'patience', by: .2 }, note: 'Customers wait 20% longer' },
  ];
  // Pim's own two upgrades can be seen as well: `from` is the level at which each look starts.
  D.GEAR = {
    pack: { from: [0, 1, 3, 6], names: ['No pack', 'Satchel', 'Rucksack', 'Brass-framed pack'] },
    boots: { from: [0, 1, 3, 5], names: ['Bare feet', 'Yellow wellies', 'Red wellies', 'Golden wellies'] },
  };
  D.gear = (id, level) => { const f = D.GEAR[id].from; let i = f.length - 1; while (i > 0 && level < f[i]) i--; return i; };

  // --- How customers feel, happiest first: a mood lasts until joy (1 to 0) drops below `from`. `rep` is what a sale in that mood does for the shop's name.
  D.MOODS = [
    { id: 'glad', from: .72, rep: 2, name: 'Glad' }, { id: 'fine', from: .46, rep: 1, name: 'Fine' },
    { id: 'fed', from: .2, rep: 0, name: 'Fed up' }, { id: 'cross', from: 0, rep: 0, name: 'Cross' },
  ];
  D.SAYS = { // what a customer says on the way out; %s is what they came for
    quick: 'In and out in no time', all: 'Found everything I wanted', shelf: 'Had to wait for the %s', line: 'That line was slow',
    gone: 'They ran out of %s', none: 'Went home without any %s', left: 'Gave up waiting in line',
  };
  D.DAY = 420; // seconds in a simulated test day. The game uses local time.

  // --- Crew.
  D.CREW = {
    tillerA: { name: 'Tilly', species: 'tern', acc: 'bow' }, tillerB: { name: 'Penny', species: 'penguin', acc: 'glasses' },
    hand1: { name: 'Bosun', species: 'gull', acc: 'cap' }, hand2: { name: 'Dab', species: 'duck', acc: 'souwester' },
    hand3: { name: 'Moss', species: 'cormorant', acc: 'beanie' }, hand4: { name: 'Wick', species: 'owl', acc: 'scarf' },
  };
  D.PLAYER = { name: 'Pim', species: 'puffin', acc: 'none' };
  // Customers: any species but puffin, any accessory; `tint` 0..4 picks an accessory colour.
  D.SPECIES = ['puffin', 'gull', 'duck', 'tern', 'owl', 'heron', 'penguin', 'robin', 'pelican', 'flamingo', 'kingfisher', 'cormorant'];
  D.ACCS = ['none', 'scarf', 'beanie', 'sunhat', 'souwester', 'glasses', 'bow', 'cap'];

  // --- First goals; after these the sim points at the cheapest open pad and mixes in milestone goals.
  D.GOALS = [
    { id: 'g_build', type: 'build', target: 1, what: 'dispRadio', at: 'dispRadio', text: 'Stand on the pad to build the radio shelf' },
    { id: 'g_haul', type: 'pickup', target: 3, what: 'salvage', at: 'dockA', text: 'Gather salvage from the tide dock' },
    { id: 'g_mend', type: 'drop', target: 3, at: 'benchRadio', text: 'Drop it at the radio bench' },
    { id: 'g_stock', type: 'stock', target: 2, at: 'dispRadio', text: 'Put mended radios on the shelf' },
    { id: 'g_sell', type: 'serve', target: 1, at: 'tillA', text: 'Stand behind the till to serve' },
    { id: 'g_cash', type: 'cash', target: 1, at: 'tillA', text: 'Scoop up your takings' },
  ];

  // --- Reputation. A glad customer counts for two, a fine one for one; level up at `need(level)`. (TUNE)
  D.REP = { need: l => Math.round(7 * Math.pow(1.5, l - 1)), max: 12 };
  D.POSTCARDS = { // shown on reaching that reputation level
    2: { from: 'Odile, ferry pilot', text: 'Your radio reached my wheelhouse loud and clear. First voice from that pier in years. I will steer a boatload your way.' },
    3: { from: 'Bracken, baker', text: 'The lamp you mended hangs over my ovens. The bread finally browns on both sides. Come by, the crusty end is yours.' },
    4: { from: 'The Quill twins', text: 'We took a picture of the pier with your camera. In our old picture there is a light out on the rock. Where did it go?' },
    5: { from: 'Odile, ferry pilot', text: 'Your gran kept that light. The lamp is still up there, stone cold. Nobody has had the parts, or the patience.' },
    6: { from: 'Hesper, retired captain', text: 'Played a record on the quay last night. Eleven boats drifted in to listen. Not one of them could see the rocks.' },
    7: { from: 'Bracken, baker', text: 'Every shop on the hill keeps a jar for the lighthouse now. Mine is half crumbs, but it counts.' },
    8: { from: 'The Quill twins', text: 'Our robot marched off the shelf, down the hill and out along your pier. We think it wants to see the light come on.' },
    10: { from: 'Hesper, retired captain', text: 'I have kept my old chart of the bay. There is a gap in it where the light used to be. I left it blank on purpose.' },
    finale: { from: 'Everyone on the hill', text: 'We saw it from our windows, sweeping right across the bay. Eleven winters, Pim. Your gran would say the soldering is a bit messy. Then she would ask you to put the kettle on.' },
  };

  // --- Things that wash in as a floating bottle: free boosts, never ads.
  D.BOOSTS = {
    pay:   { name: 'Double pay', desc: 'Sales pay double', secs: 40 },
    feet:  { name: 'Tail wind', desc: 'Everyone moves faster', secs: 40 },
    bench: { name: 'Bright sparks', desc: 'Benches mend twice as fast', secs: 40 },
    coins: { name: 'Lost purse', desc: 'A purse of coins' },
  };

  SS.fmt = n => { n = Math.floor(n); if (n < 1e4) return n.toLocaleString('en-US'); const u = ['K', 'M', 'B', 'T']; let i = -1; while (n >= 1000 && i < 3) { n /= 1000; i++; } return (n < 10 ? n.toFixed(2) : n < 100 ? n.toFixed(1) : Math.floor(n)) + u[i]; };
  SS.rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
})();
