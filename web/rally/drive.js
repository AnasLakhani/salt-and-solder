/* Fixed-step driving rules, with no dependency on the renderer. */
(() => {
  const R = globalThis.Rally, {width, chute, road, deck, angle, clamp, jumps, length} = R.route;
  const {abs, min, max, sign} = Math;
  // Stars follow racing lines through the bends. Some hang over the water on a jump.
  R.stars = [
    [18, 0], [39, 1.55], [66, -.8], [88, -1.7], [111, 0], [142, 1.8],
    [175, -1.7], [200, 0], [223, 1.35], [259, -1.6], [294, .35], [319, 1.7],
    [353, -1.55], [385, .2], [422, 1.7], [453, -1.75], [489, 1.1], [516, -.95],
    [541, -.55], [582, 1.65], [613, 0], [651, -1.85], [688, 1.2], [727, -1.2],
    [755, .8], [780, .8], [814, -1.65], [853, 1.65], [916, 0], [952, -1.35],
  ].map(([s, side]) => ({s, side, high: jumps.includes(s - 8)}));

  R.newRun = () => ({
    s: 0, side: 0, speed: 0, lateral: 0, steer: 0, braking: false, time: 0,
    y: road(0), vy: 0, air: false, pitch: 0, landing: 0, boost: 0, bump: 0,
    next: 0, count: 0, done: false,
  });

  R.drive = (car, dt, input, emit) => {
    if (car.done) return;
    car.time += dt;
    car.braking = input.brake;
    car.boost = max(0, car.boost - dt);
    car.bump = max(0, car.bump - dt);
    car.landing = max(0, car.landing - dt);
    const s = car.s;
    const steer = clamp(input.steer, -1, 1);
    car.steer += (steer - car.steer) * (1 - Math.exp(-dt * 11));
    // Steering assist follows the road, leaving centrifugal slip to counter-steer.
    const curvature = (angle(s + 2) - angle(s - 2)) / 4;
    if (!car.air) {
      const target = car.braking ? 7 : car.boost > 0 ? 27 : 21;
      car.speed += clamp(target - car.speed, -24 * dt, dt * (car.boost > 0 ? 16 : 10));
      const drift = curvature * car.speed ** 2 * .6;
      const turn = car.steer * (18 + car.speed * .69);
      const assist = input.steer === 0 ? -car.side * 3.8 : 0;
      car.lateral += (turn + drift + assist - car.lateral * 4.25) * dt;
    } else {
      car.lateral += (car.steer * 8 - car.lateral * 3.5) * dt;
    }
    car.s = min(length, s + car.speed * dt);
    car.side += car.lateral * dt;
    const verge = width(car.s) - .98 - .44 * chute(car.s);
    if (abs(car.side) > verge) {
      const edge = sign(car.side);
      car.side = edge * verge;
      if (car.bump <= 0 && !car.air && car.speed > 9) {
        car.speed *= .68;
        car.boost = 0;
        car.bump = .56;
        emit('bump');
      }
      car.lateral = -edge * max(abs(car.lateral) * .35, 1.6);
    }
    // The springboard kicks even a braking car far enough to clear the gap.
    const lip = jumps.find(j => s < j && car.s >= j);
    if (lip !== undefined) {
      car.air = true;
      car.y = road(lip);
      car.speed = max(16, car.speed);
      car.vy = 7.5;
      car.lateral *= .52;
      emit('jump');
    }
    let slope;
    if (car.air) {
      car.vy -= 23 * dt;
      car.y += car.vy * dt;
      slope = clamp(car.vy / car.speed, -.30, .30);
      if (car.vy < 0 && car.y <= deck(car.s)) {
        car.air = false;
        car.landing = .28;
        car.y = deck(car.s);
        car.vy = 0;
        emit('land');
      }
    } else {
      car.y = road(car.s);
      slope = (road(car.s) - road(car.s - 1.7)) / 1.7;
    }
    car.pitch += (Math.atan(slope) - car.pitch) * (1 - Math.exp(-dt * 16));
    const star = R.stars[car.next];
    if (star && car.s >= star.s - .85) {
      if (abs(car.side - star.side) <= 1.12) {
        car.next++;
        car.count++;
        car.boost = 1.15;
        emit('star');
      } else if (car.s > star.s + .65) car.next++;
    }
    if (car.s >= length) {
      car.done = true;
      emit('finish');
    }
  };
})();
