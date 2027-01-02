// Traffic on the road: the vehicles of vehicles.js, driven by the rules of drive.js.
import * as THREE from 'three';
import { sd } from './plaza.js';
import { createDrive } from './drive.js';
import { createFleet } from './vehicles.js';
import { pts } from './city.js';

const UP = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion();

export async function traffic(map, scene, { world, clock, weather }, count = 27) {
  const make = await createFleet(), drive = createDrive(map.roads.filter(r => r.k === 0).map(r => ({ p: pts(r.p), w: r.w, o: r.o }))), cars = drive.list, rnd = (a, b) => a + Math.random() * (b - a); let parked = [], age = 9, blinkT = 0;
  for (let k = 0; k < count; k++) { const o = await make(k); o.root.visible = false; scene.add(o.root); drive.add({ L: o.L, W: o.W, bike: o.bike, fore: o.fore, aft: o.aft, v0: rnd(...o.v), front: o.front, body: o }); }
  drive.fill(clock.hour);
  const api = {
    cars, drive, onHorn: null,
    /** The clock jumped: as many on the road as belong to this hour. */
    jump() { drive.fill(clock.hour); },
    /** `you` is the player on the street; `crossing` = everyone waiting at or walking over a zebra. */
    step(dt, you, crossing = []) {
      if ((age += dt) > 1) { age = 0; parked = world.items.filter(i => i.drive && i.obj && i !== you?.on).map(i => ({ x: i.obj.position.x, z: i.obj.position.z, a: i.obj.rotation.y + Math.PI, v: 0, L: (i.box.max.z - i.box.min.z) * i.obj.scale.x, W: (i.box.max.x - i.box.min.x) * i.obj.scale.x })).filter(p => { const d = sd(p.x, p.z)[1]; return d > 16.5; }); }
      const extra = parked.slice(); if (you) { const on = you.on; extra.push(on ? { you: true, x: you.x, z: you.z, a: you.h + Math.PI, v: Math.max(0, you.v), L: (on.box.max.z - on.box.min.z) * on.obj.scale.x, W: (on.box.max.x - on.box.min.x) * on.obj.scale.x } : { you: true, x: you.x, z: you.z, v: 0, L: .6, W: .9 }); }
      for (let left = dt; left > 1e-4; left -= .05) drive.step(Math.min(.05, left), { hour: clock.hour, rain: weather.mix.rain, walkers: crossing, extra, full: weather.mix.rain > .5 ? .85 : 1 });
      blinkT += dt; const flash = blinkT % .8 < .42;
      for (const c of cars) { const o = c.body; if (!(o.root.visible = !!c.r)) continue;
        const grow = Math.min(1, c.age * 2.5 + .02, (c.r.n - 2 - c.s) * .5 + .02); o.root.scale.setScalar(grow); // arrive and leave at the edge of the map
        o.root.position.set(c.x, 0, c.z); o.root.rotation.set(0, c.a + Math.PI, c.bike ? -Math.max(-.5, Math.min(.5, c.lean)) : 0); for (const s of o.steers) s.o.quaternion.copy(s.q).multiply(turn.setFromAxisAngle(UP, c.bike ? Math.max(-.35, Math.min(.35, c.steer)) : c.steer)); for (const w of o.wheels) w.w.rotation.x = (w.w.rotation.x + c.v * dt / w.r) % (Math.PI * 2);
        if (!c.bike) { o.dip = (o.dip || 0) + (-c.acc * .006 - (o.dip || 0)) * Math.min(1, dt * 5); o.sprung.rotation.x = o.dip; o.sprung.rotation.z = Math.max(-.04, Math.min(.04, c.lean * .18)); } // the nose dips when braking
        o.brake.visible = c.brake; for (const b of o.blink[0]) b.visible = flash && c.sign < 0; for (const b of o.blink[1]) b.visible = flash && c.sign > 0;
        if (c.who?.you && c.stuck > 2.5 && (c.horn = (c.horn || 0) - dt) < 0) { c.horn = rnd(3, 7); api.onHorn?.(c); } }
    },
  };
  return api;
}
