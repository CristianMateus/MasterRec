const shellFront = 43;
const shellBack = -55;
const shellContour = [
  [82, -56, -Math.PI / 2],
  [82, 51, 0],
  [-82, 51, Math.PI / 2],
  [-82, -56, Math.PI]
].flatMap(([x, y, start]) => Array.from({ length: 9 }, (_, i) => {
  const angle = start + i * Math.PI / 16;
  return [x + 54 * Math.cos(angle), y + 54 * Math.sin(angle)];
}));

const routeContour = [
  [-138, -108], [-78, -108],
  ...Array.from({ length: 21 }, (_, i) => {
    const angle = Math.PI + i * Math.PI / 20;
    return [78 * Math.cos(angle), -108 + 65 * Math.sin(angle)];
  }),
  ...[[138, -97, -Math.PI / 2], [138, 163, 0], [-138, 163, Math.PI / 2], [-138, -97, Math.PI]]
    .flatMap(([x, y, start]) => Array.from({ length: 7 }, (_, i) => {
      const angle = start + i * Math.PI / 12;
      return [x + 11 * Math.cos(angle), y + 11 * Math.sin(angle)];
    }))
];

const paintSpecks = Array.from({ length: 390 }, (_, i) => [
  (i * 113.79) % 298 - 149,
  (i * 57.23) % 347 - 173,
  (i * 1.41) % 1.6 + .4
]);

function trace(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
  ctx.closePath();
}

function drawDepth(ctx, project, contour, frontZ, backZ, backColor, edgeColor) {
  const back = contour.map(([x, y]) => project(x, y, backZ));
  const front = contour.map(([x, y]) => project(x, y, frontZ));
  const [backX, backY] = project(0, 0, backZ);
  const [frontX, frontY] = project(0, 0, frontZ);
  trace(ctx, back);
  ctx.fillStyle = backColor;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.stroke();

  if (Math.hypot(frontX - backX, frontY - backY) <= .8) return;
  const shading = ctx.createLinearGradient(backX, backY, frontX, frontY);
  shading.addColorStop(0, backColor);
  shading.addColorStop(1, edgeColor);
  ctx.beginPath();
  for (let i = 0; i < front.length; i++) {
    const next = (i + 1) % front.length;
    ctx.moveTo(...front[i]);
    ctx.lineTo(...front[next]);
    ctx.lineTo(...back[next]);
    ctx.lineTo(...back[i]);
    ctx.closePath();
  }
  ctx.fillStyle = shading;
  ctx.fill("evenodd");
}

function drawMitten(ctx, hand, street) {
  const { x, y, side, angle, thumb, index, middle, outer } = hand;
  const extension = (index + middle + outer) / 3;
  const top = -23 - 15 * extension;
  const thumbX = -19 - 11 * thumb;
  ctx.save();
  ctx.globalAlpha *= hand.opacity ?? 1;
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(side, 1);
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(-12, 10);
  ctx.quadraticCurveTo(thumbX, 2, thumbX, -13);
  ctx.quadraticCurveTo(thumbX + 1, -24, -15, -16 - 5 * thumb);
  ctx.bezierCurveTo(-13, top - 4, 16, top - 7, 22, top + 5);
  ctx.bezierCurveTo(29, -18, 24, 2, 14, 10);
  ctx.closePath();
  ctx.fillStyle = street ? streetHand : "#eed3a5";
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.stroke();
  box(ctx, -16, 5, 32, 12, 3, street ? "#382725" : "#a97448", ink);
  ctx.restore();
}

const ink = "#181b17";
const gold = "#f1ad68";
const mint = "#d5ecc0";
const closedBlink = .8;
const jacket = "#e95a23";
const skin = "#a56244";
const streetHand = "#b87754";
const streetAngles = Array.from({ length: 24 }, (_, i) => i * Math.PI / 12);
const streetHeadRings = [
  [-95, 47, 44, -13], [-62, 62, 58, -12], [-15, 65, 57, -11],
  [22, 60, 52, -8], [49, 48, 47, -5], [74, 31, 39, 0], [88, 15, 24, 10]
];
const streetHatCrown = [
  [-138, 43, 43, -15], [-126, 54, 53, -15], [-73, 69, 63, -13]
];
const streetHatBrim = [[-73, 69, 63, -13], [-33, 88, 82, -13, 8]];

export function backgroundOverflow(background, width, height) {
  const { media } = background;
  const sourceWidth = media.videoWidth || media.naturalWidth;
  const sourceHeight = media.videoHeight || media.naturalHeight;
  const scale = Math.max(width / sourceWidth, height / sourceHeight) * background.zoom;
  return {
    x: Math.max(0, sourceWidth * scale - width),
    y: Math.max(0, sourceHeight * scale - height)
  };
}

function drawBackground(ctx, width, height, mediaBackground, potaje) {
  const { media, kind } = mediaBackground ?? {};
  if (potaje && !media) {
    ctx.save();
    const scale = height / 768;
    const roomWidth = width / scale;
    ctx.translate((width - 432 * scale) / 2, 0);
    ctx.scale(scale, scale);
    drawPotajeRoom(ctx, (roomWidth - 432) / 2);
    ctx.restore();
    return;
  }
  if (kind !== "video") {
    const background = ctx.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, "#34483a");
    background.addColorStop(1, "#1a241e");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
  }
  if (media) {
    const overflow = backgroundOverflow(mediaBackground, width, height);
    ctx.drawImage(media, overflow.x * (mediaBackground.x - 1) / 2,
      overflow.y * (mediaBackground.y - 1) / 2, width + overflow.x, height + overflow.y);
  }
}

function box(ctx, x, y, w, h, radius, fill, stroke) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 5;
    ctx.stroke();
  }
}

function oval(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
}

function traceBrow(ctx, x, y, halfWidth, furrow) {
  const tilt = -Math.sign(x) * furrow * 8;
  ctx.beginPath();
  ctx.moveTo(x - halfWidth, y - tilt);
  ctx.quadraticCurveTo(x, y - 7 * (1 - furrow), x + halfWidth, y + tilt);
}

function traceMouth(ctx, face, width, y, opening, asymmetry = 0) {
  const corner = y - 9 * face.smile + 11 * face.frown;
  const left = corner + face.skew * 4 + asymmetry;
  const right = corner - face.skew * 4 - asymmetry;
  const middle = y - 7 * face.frown + 2 * face.smile;
  const upper = middle - opening * .6;
  ctx.beginPath();
  ctx.moveTo(-width, left);
  ctx.bezierCurveTo(-width * .57, upper, width * .57, upper, width, right);
  ctx.bezierCurveTo(width * .64, middle + opening, -width * .64, middle + opening, -width, left);
  ctx.closePath();
  return { middle, upper, left, right };
}

function drawRouteEye(ctx, x, face, side, inkColor) {
  const furrow = face[`${side}Furrow`];
  const lift = face[`${side}Brow`];
  const eyeWhite = "#fff9e9";
  const lower = 1.5 + (31 + lift * 2) * (1 - face.blink) * (1 - face[`${side}Squint`] * .4);
  ctx.save();
  ctx.translate(x, 38);
  ctx.rotate(-Math.sign(x) * furrow * .28);
  ctx.fillStyle = eyeWhite;
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 2.9;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  ctx.beginPath();
  ctx.moveTo(-23, 0);
  if (face.blink >= closedBlink) {
    ctx.quadraticCurveTo(0, 6, 23, 0);
    ctx.stroke();
  } else {
    ctx.bezierCurveTo(-23, lower * .63, -12, lower, 0, lower);
    ctx.bezierCurveTo(14, lower, 23, lower * .57, 23, 0);
    ctx.quadraticCurveTo(0, -4 * (1 - furrow), -23, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.clip();
    const pupil = .8 + face.gaze * .66;
    oval(ctx, pupil, 7, 6.1, 6.9, inkColor);
    if (lower > 11) oval(ctx, pupil - 2, 4.7, 1.5, 1.5, eyeWhite);
    ctx.restore();
  }

  ctx.beginPath();
  ctx.moveTo(-23, 0);
  ctx.quadraticCurveTo(-23, -10 - lift * 3, -12, -15 - lift * 3);
  ctx.moveTo(23, 0);
  ctx.quadraticCurveTo(22, -11 - lift * 3, 11, -17 - lift * 3);
  ctx.stroke();
  ctx.restore();
}

function drawRouteMouth(ctx, face, inkColor) {
  const width = 17 + face.smile * 24 + face.jaw * 8 + face.stretch * 10 + face.frown * 5 - face.round * 8;
  const opening = (1.5 + face.jaw * 16 + face.smile * 14 + face.round * 5) * (1 - face.press * .53);
  const { middle, upper, left, right } = traceMouth(ctx, face, width, 81, opening, face.smile * 6);
  ctx.fillStyle = "#562821";
  ctx.fill();
  ctx.strokeStyle = inkColor;
  ctx.lineWidth = 2.7;
  ctx.stroke();
  ctx.save();
  ctx.clip();
  if (opening > 6) {
    oval(ctx, width * .07, middle + opening * .77, width * .46, opening * .32, "#d76a52");
  }
  if (opening > 6 && (face.smile > .15 || face.jaw > .34)) {
    for (let i = 0; i < 6; i++) {
      const t = .24 + i * .105;
      const inverse = 1 - t;
      const center = width * (-(inverse ** 3) - 1.71 * inverse ** 2 * t + 1.71 * inverse * t ** 2 + t ** 3);
      const top = inverse ** 3 * left + 3 * inverse * t * upper + t ** 3 * right;
      const toothWidth = width * .185;
      box(ctx, center - toothWidth / 2, top - 2.5, toothWidth, Math.min(11, opening * .5 + 4), 3, "#fff8e4");
    }
  }
  ctx.restore();
}

const clamp01 = (value) => Math.min(1, Math.max(0, value));
const ease = (value) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};
const mix = (from, to, weight) => from + (to - from) * weight;
const mouthPoseKeys = new Set(["jaw", "round", "stretch", "smile", "frown", "press", "skew"]);

function reactionHand(side, x, y, grip = 0, angle = 0) {
  return { side, x, y, angle, thumb: 1 - grip, index: 1 - grip, middle: 1 - grip, outer: 1 - grip };
}

const bunuelos = new Map([
  ["potaje", { room: true }],
  ["bunuelo-gangster", { room: true, gangster: true, headpiece: drawBunueloBandana }],
  ["bunuelo-celestial", { floating: true }]
]);

export function isBunuelo(character) {
  return bunuelos.has(character);
}

function stageReaction(reaction, face, hands, character, now) {
  if (!reaction) return { face, hands };
  const { kind, duration, startedAt, continuous } = reaction;
  const totalTime = Math.max(0, now - startedAt);
  const sustained = continuous && ["popcorn", "gaming", "angry", "zoom", "damn", "laptop", "wave", "nod", "shake"].includes(kind);
  const elapsed = continuous && !sustained ? totalTime % duration : totalTime;
  const progress = clamp01(elapsed / duration);
  const fadeOut = (ms) => sustained ? 1 : ease((duration - elapsed) / ms);
  const slow = kind === "gaming" || kind === "laptop";
  const weight = ease(elapsed / (slow ? 600 : 240)) * fadeOut(slow ? 680 : 420);
  const mouthActivity = Math.max(face.jaw, face.round * .65, face.stretch * .65);
  const talking = ease((mouthActivity - .035) / .105);
  const pose = { ...face };
  const poseToward = (values) => {
    for (const [key, value] of Object.entries(values)) {
      // Blend in the reaction mouth as live movement subsides.
      const amount = mouthPoseKeys.has(key) ? weight * (1 - talking) : weight;
      pose[key] = mix(face[key], value, amount);
    }
  };
  const stage = { kind, elapsed, progress, weight, face: pose, hands };

  switch (kind) {
    case "wave": {
      const lift = ease(elapsed / 360) * fadeOut(480);
      // Six swings between raising and lowering the hand. Keep the wrist moving in loop mode.
      const waving = Math.max(0, elapsed - 360);
      const phase = waving * 2 * Math.PI / 460;
      const swing = Math.sin(phase) * ease(waving / 115)
        * (sustained ? 1 : ease((duration - 480 - elapsed) / 115));
      const x = isBunuelo(character) ? 362 : 378;
      stage.hands = [reactionHand(1, x + 24 * swing, 525 - 246 * lift + 9 * swing ** 2,
        0, .12 + .62 * swing)];
      poseToward({ x: -14, y: -5 + 3 * Math.cos(phase / 2), roll: -.08 + .03 * swing,
        yaw: 0, gaze: 0, smile: 1, jaw: .25, frown: 0, leftBrow: .65, rightBrow: .65 });
      break;
    }
    case "nod": {
      const dip = Math.sin(elapsed * 2 * Math.PI / 620);
      poseToward({ pitch: .23 * dip, y: 13 * dip, smile: .65, frown: 0 });
      break;
    }
    case "shake": {
      const turn = Math.sin(elapsed * 2 * Math.PI / 620);
      poseToward({ yaw: .43 * turn, x: 15 * turn, roll: .045 * turn, leftFurrow: .5, rightFurrow: .5 });
      break;
    }
    case "zoom":
      stage.zoom = 1 + 1.06 * (1 - (1 - clamp01(elapsed / 240)) ** 3) * fadeOut(520);
      poseToward({ yaw: 0, pitch: 0, smile: 0,
        leftBrow: .84, rightBrow: .84, jaw: .42, round: .85 });
      break;
    case "celebrate": {
      const pulse = (peak) => ease(1 - Math.abs(elapsed - peak) / 285);
      const pump = Math.max(pulse(525), pulse(1340), pulse(2155));
      const lift = ease(elapsed / 480) * fadeOut(660);
      poseToward({ smile: 1, frown: 0, jaw: .58, leftFurrow: 0, rightFurrow: 0, press: 0,
        x: -13 * pump, y: -8 - 24 * pump, roll: -.12 * pump,
        leftSquint: .28, rightSquint: .28 });
      stage.hand = reactionHand(1, 372 + 8 * pump, 473 - 142 * lift - 12 * pump, .94, .36 + .08 * pump);
      stage.hands = [reactionHand(-1, 107 - 36 * pump, 416 - 140 * pump, .94, -.43 + .25 * pump),
        stage.hand];
      break;
    }
    case "angry":
      poseToward({ yaw: 0, pitch: -.1, smile: 0, press: .85, frown: 1, jaw: .1,
        leftBrow: -.6, rightBrow: -.6, leftFurrow: 1, rightFurrow: 1, leftSquint: .65, rightSquint: .65 });
      break;
    case "crash": {
      const fall = ease((elapsed - 250) / 550) * fadeOut(880);
      const impact = clamp01(1 - Math.abs(elapsed - 740) / 270);
      stage.crashAngle = .91 * fall + .052 * Math.sin(elapsed / 11) * impact;
      stage.crashDrop = fall * 138;
      poseToward({ jaw: .8, round: .9, smile: 0, blink: 1 });
      stage.hands = [
        reactionHand(-1, 75 - fall * 23, 457 - weight * 103, 0, -.65 * weight),
        reactionHand(1, 361 + fall * 23, 457 - weight * 143, 0, .72 * weight)
      ];
      break;
    }
    case "burst": {
      const shotAge = [650, 1050, 1450].map((time) => elapsed - time).findLast((age) => age >= 0);
      stage.shotAge = shotAge ?? Infinity;
      const recoil = ease(1 - stage.shotAge / 145);
      const lift = ease(elapsed / 440) * fadeOut(600);
      stage.hand = reactionHand(1, 357 + 17 * lift, 496 - 197 * lift + 15 * recoil, .9, .23 - .22 * recoil);
      stage.hands = character === "kilometro-12"
        ? [reactionHand(-1, 119 + 9 * recoil, 538 - 10 * recoil, .84, .32), stage.hand]
        : [stage.hand];
      poseToward({ yaw: -.14, pitch: .17 + .09 * recoil, roll: -.12, smile: .84, leftFurrow: 0, rightFurrow: 0 });
      break;
    }
    case "damn": {
      const lift = ease(elapsed / 360) * fadeOut(380);
      const t = Math.max(0, elapsed - 300);
      const bounce = Math.sin(t / 56) * Math.exp(-t / 190);
      const x = isBunuelo(character) ? 314 : 360;
      const y = 638 - (isBunuelo(character) ? 360 : 333) * lift - 31 * bounce + 3 * Math.sin(elapsed / 380);
      stage.sign = { x, y, tilt: -.08 + .19 * bounce + .023 * Math.sin(elapsed / 440) };
      stage.hands = [reactionHand(1, x, y, .98, -.08)];
      poseToward({ x: face.x * .4 - 30, roll: -.08, leftBrow: .97, rightBrow: .82,
        jaw: .58, round: .61, smile: .44, gaze: 3 });
      break;
    }
    case "laptop": {
      const scan = Math.sin(elapsed / 590);
      const y = 654 - 84 * weight;
      stage.laptop = { y };
      stage.hands = [-1, 1].map(side =>
        reactionHand(side, 218 + side * 132, y - 43, .32, -side * 1.38));
      poseToward({ pitch: -.14 + .024 * Math.sin(elapsed / 175), gaze: scan * 3,
        y: face.y * .4 - 10 + 3 * Math.sin(elapsed / 185), yaw: scan * .065 });
      break;
    }
    case "gaming": {
      const drift = Math.sin(elapsed / 860);
      const tilt = .022 * drift;
      const x = 218 + 3 * drift;
      const y = 530 - 39 * weight + Math.cos(elapsed / 1050);
      const taps = [Math.max(0, Math.sin(elapsed / 470)) ** 4,
        Math.max(0, Math.sin(elapsed / 590 + 1.7)) ** 4];
      stage.gamepad = { x, y, tilt, taps };
      stage.hands = [-1, 1].map((side, index) => {
        const gripX = side * 64;
        const gripY = 9 - taps[index];
        return reactionHand(side, x + gripX * Math.cos(tilt) - gripY * Math.sin(tilt),
          y + gripX * Math.sin(tilt) + gripY * Math.cos(tilt), .88, tilt - side * .48);
      });
      poseToward({ pitch: face.pitch * .8 - .04, gaze: face.gaze * .85 + drift * 1.1,
        roll: face.roll + tilt * .18 });
      break;
    }
    case "popcorn": {
      const bite = ease((elapsed - 360) / 280) * fadeOut(580)
        * Math.max(0, Math.sin((elapsed - 300) * Math.PI * 2 / 1140)) ** 1.4;
      const chew = Math.max(0, Math.sin(elapsed / 57));
      const mouthY = character === "route" ? 427 : character === "robot" ? 391 : 379;
      stage.cup = { x: 316, y: 538 - 107 * weight };
      stage.hand = reactionHand(-1, mix(stage.cup.x - 44, 208 + pose.x - 18 * talking, bite),
        mix(stage.cup.y - 5, mouthY + 12 + pose.y + 17 * talking, bite), .84, -.55 - .35 * bite);
      stage.hands = [stage.hand, reactionHand(1, stage.cup.x + 36, stage.cup.y + 51, .79, -.54)];
      poseToward({ jaw: .1 + .46 * chew, smile: .27, frown: 0, press: .18, yaw: -.13, pitch: .09 });
      break;
    }
  }
  if (stage.hands !== hands) {
    const choreographed = stage.hands;
    stage.hands = hands.filter(({ side }) => !choreographed.some((hand) => hand.side === side));
    const torso = character === "kilometro-12" ? streetTorsoPose(pose, now) : undefined;
    for (const hand of choreographed) {
      const tracked = hands.find(({ side }) => side === hand.side);
      const release = slow ? weight : ease(weight * 2.6);
      if (tracked) {
        const delta = hand.angle - tracked.angle;
        hand.angle = tracked.angle + Math.atan2(Math.sin(delta), Math.cos(delta)) * weight;
        for (const key of ["x", "y", "thumb", "index", "middle", "outer"]) {
          hand[key] = mix(tracked[key], hand[key], weight);
        }
      } else if (torso) {
        const [restX, restY] = streetTorsoPoint(torso, hand.side * 67, 190);
        hand.x = mix(restX, hand.x, weight);
        hand.y = mix(restY, hand.y, weight);
        hand.angle = mix(hand.side * -.65, hand.angle, weight);
      }
      stage.hands.push({ ...hand, opacity: tracked ? 1 : release, choreographed: true,
        release, controllerGrip: tracked ? 0 : 1 - release });
    }
  }
  return stage;
}

function star(ctx, x, y, radius, points, color) {
  const outline = Array.from({ length: points * 2 }, (_, i) => {
    const angle = i * Math.PI / points - Math.PI / 2;
    const size = i % 2 ? radius * .42 : radius;
    return [x + size * Math.cos(angle), y + size * Math.sin(angle)];
  });
  trace(ctx, outline);
  ctx.fillStyle = color;
  ctx.fill();
}

function popcornKernel(ctx, x, y, size) {
  oval(ctx, x, y, size, size * .8, "#ffd479");
  oval(ctx, x - size * .25, y - size * .35, size * .72, size * .62, "#fff2bf");
  oval(ctx, x + size * .32, y - size * .22, size * .58, size * .66, "#fff2bf");
}

function drawCelebrationProp(ctx, { x, y, angle }, opacity) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(x, y - 15);
  ctx.rotate(angle);
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#18171c";
  trace(ctx, [[-12, 2], [8, 6], [25, 42], [21, 58], [-9, 58], [-12, 23]]);
  ctx.fillStyle = "#a76143";
  ctx.fill();
  ctx.stroke();
  box(ctx, -4, -127, 11, 82, 3, "#53606a", "#18171c");
  box(ctx, -7, -130, 17, 12, 3, "#424a52", "#18171c");
  ctx.beginPath();
  ctx.moveTo(8, -50);
  ctx.quadraticCurveTo(43, -48, 56, -18);
  ctx.lineTo(40, -4);
  ctx.quadraticCurveTo(29, -30, 8, -30);
  ctx.closePath();
  ctx.fillStyle = "#45505a";
  ctx.fill();
  ctx.stroke();
  box(ctx, -12, -84, 26, 38, 5, "#b87850", "#18171c");
  box(ctx, -15, -49, 30, 57, 5, "#59636c", "#18171c");
  ctx.restore();
}

function drawPurpleGamepad(ctx, { x, y, tilt, taps }, opacity) {
  ctx.save();
  ctx.globalAlpha *= opacity;
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.beginPath();
  ctx.moveTo(-57, -23);
  ctx.bezierCurveTo(-71, -19, -77, 12, -74, 27);
  ctx.bezierCurveTo(-70, 43, -52, 40, -42, 23);
  ctx.quadraticCurveTo(-36, 14, -25, 14);
  ctx.lineTo(25, 14);
  ctx.quadraticCurveTo(36, 14, 42, 23);
  ctx.bezierCurveTo(52, 40, 70, 43, 74, 27);
  ctx.bezierCurveTo(77, 12, 71, -19, 57, -23);
  ctx.quadraticCurveTo(0, -38, -57, -23);
  ctx.closePath();
  ctx.fillStyle = "#9b63e3";
  ctx.fill();
  ctx.strokeStyle = "#261840";
  ctx.lineWidth = 4;
  ctx.stroke();

  // The front controls face the player. From here only the rear shell and triggers are visible.
  ctx.beginPath();
  ctx.moveTo(-45, -19);
  ctx.quadraticCurveTo(0, -8, 45, -19);
  ctx.quadraticCurveTo(43, 0, 55, 25);
  ctx.quadraticCurveTo(39, 12, 25, 14);
  ctx.lineTo(-25, 14);
  ctx.quadraticCurveTo(-39, 12, -55, 25);
  ctx.quadraticCurveTo(-43, 0, -45, -19);
  ctx.closePath();
  ctx.fillStyle = "#3c285b";
  ctx.fill();
  box(ctx, -23, -11, 46, 17, 6, "#543879");
  box(ctx, -11, -2, 22, 3, 1.5, "#7954a4");

  for (const [index, side] of [-1, 1].entries()) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.translate(0, 1.4 * taps[index]);
    ctx.beginPath();
    ctx.moveTo(30, -21);
    ctx.quadraticCurveTo(40, -32, 56, -26);
    ctx.quadraticCurveTo(63, -23, 64, -17);
    ctx.quadraticCurveTo(45, -14, 32, -16);
    ctx.closePath();
    ctx.fillStyle = "#30213f";
    ctx.fill();
    ctx.strokeStyle = "#261840";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawDamnSign(ctx, { x, y, tilt }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  box(ctx, -8, -115, 16, 156, 5, "#bd713f", ink);
  box(ctx, -5, -92, 4, 125, 2, "#f6bf77");
  box(ctx, -99, -187, 198, 105, 9, "#cc9957", ink);
  box(ctx, -99, -193, 198, 104, 9, "#fff9de", ink);
  for (const dx of [-88, 88]) {
    for (const dy of [-182, -100]) oval(ctx, dx, dy, 3, 3, "#986437");
  }
  ctx.font = '900 69px Impact, "Arial Black", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#82131c";
  orientLettering(ctx, -139);
  ctx.fillText("DAMN.", 1, -135, 177);
  ctx.fillStyle = "#ed1823";
  ctx.fillText("DAMN.", 0, -139, 177);
  ctx.restore();
}

function drawLaptopShelf(ctx, { y }) {
  box(ctx, 33, y - 10, 370, 36, 9, "#a55432", ink);
  box(ctx, 33, y - 13, 370, 21, 8, "#efac69", ink);
  oval(ctx, 218, y - 4, 148, 9, "#572d2766");
  box(ctx, 88, y - 29, 260, 26, 9, "#515874", ink);
  for (let i = 0; i < 16; i++) box(ctx, 99 + i * 15, y - 25, 12, 10, 2, "#202439");
}

// The lid sits between the viewer and the resting hands.
function drawLaptopLid(ctx, { laptop, weight }) {
  if (!laptop) return;
  ctx.save();
  ctx.globalAlpha *= weight;
  ctx.translate(218, laptop.y);
  ctx.scale(.9, 1);
  box(ctx, -124, -115, 248, 113, 12, "#666e97", ink);
  const metal = ctx.createLinearGradient(-105, -115, 90, -4);
  metal.addColorStop(0, "#e0e5ff");
  metal.addColorStop(.48, "#aeb7dc");
  metal.addColorStop(1, "#868db8");
  box(ctx, -119, -110, 238, 102, 8, metal);
  oval(ctx, 0, -58, 22, 22, "#313452");
  trace(ctx, [[-6, -70], [12, -58], [-6, -46]]);
  ctx.fillStyle = "#71f9ec";
  ctx.fill();
  box(ctx, -135, -13, 270, 14, 6, "#c1c9eb", ink);
  box(ctx, 97, -9, 16, 5, 2, "#08796d");
  ctx.restore();
}

function drawReactionProps(ctx, stage) {
  if (stage.sign || stage.laptop) {
    ctx.save();
    ctx.globalAlpha *= stage.weight;
    if (stage.sign) drawDamnSign(ctx, stage.sign);
    if (stage.laptop) drawLaptopShelf(ctx, stage.laptop);
    ctx.restore();
  }
  if (stage.gamepad) drawPurpleGamepad(ctx, stage.gamepad, stage.weight);
  if (stage.kind === "celebrate") drawCelebrationProp(ctx, stage.hand, stage.weight);
  if (stage.kind === "popcorn") {
    const { x, y } = stage.cup;
    ctx.save();
    ctx.globalAlpha = stage.weight;
    trace(ctx, [[x - 42, y], [x + 42, y], [x + 30, y + 71], [x - 30, y + 71]]);
    ctx.fillStyle = "#b72837";
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.stroke();
    for (const offset of [-20, 0, 20]) {
      trace(ctx, [[x + offset - 5, y + 4], [x + offset + 5, y + 4],
        [x + offset * .75 + 4, y + 68], [x + offset * .75 - 4, y + 68]]);
      ctx.fillStyle = "#fff0cc";
      ctx.fill();
    }
    for (let i = 0; i < 8; i++) popcornKernel(ctx, x - 32 + i * 9, y - 2 - (i * 7 % 11), 8);
    popcornKernel(ctx, stage.hand.x + 8, stage.hand.y - 26, 7);
    ctx.restore();
  }
  if (stage.kind === "burst") {
    const { x, y, angle } = stage.hand;
    ctx.save();
    ctx.globalAlpha = stage.weight;
    ctx.translate(x, y - 18);
    ctx.rotate(angle);
    box(ctx, -10, -55, 24, 65, 7, "#a066dc", ink);
    box(ctx, -13, -61, 30, 17, 6, "#ffc262", ink);
    box(ctx, -5, -40, 14, 10, 4, "#eac6ff");
    ctx.restore();
    if (stage.shotAge < 340) {
      const t = stage.shotAge / 340;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      star(ctx, x + 16, y - 89 - 40 * t, 30 + 11 * t, 7, "#ffb84c");
      star(ctx, x + 17, y - 91 - 40 * t, 15 + 6 * t, 6, "#fff5be");
      star(ctx, x - 17 - 17 * t, y - 116 - 52 * t, 13, 4, "#ec91ea");
      star(ctx, x + 52 + 20 * t, y - 119 - 57 * t, 15, 4, "#86e6cb");
      ctx.restore();
    }
  }
}

function drawReactionAccents(ctx, { kind, elapsed, progress, weight, face, crashAngle, crashDrop }) {
  ctx.save();
  if (kind === "celebrate") {
    const colors = ["#ffce65", "#f58184", "#94e6d0", "#c7a4ff", "#ffefd0"];
    ctx.globalAlpha = weight;
    for (let i = 0; i < 46; i++) {
      const t = clamp01(progress * 1.32 - (i % 7) * .026);
      const spread = (i * 37 % 681) - 340;
      ctx.save();
      ctx.translate(218 + spread * (.48 + t * .65) + 11 * Math.sin(i + elapsed / 185),
        207 - (99 + i * 41 % 274) * Math.sin(Math.PI * t * .85) + (370 + i % 80) * t * t);
      ctx.rotate(i + elapsed * (.002 + i % 5 * .0008));
      ctx.fillStyle = colors[i % colors.length];
      ctx.fillRect(-3, -5, 6 + i % 4, 9 + i % 7);
      ctx.restore();
    }
  } else if (kind === "angry") {
    const pulse = (1 + Math.sin(elapsed / 110)) / 2;
    ctx.globalAlpha = weight * (.72 + .28 * pulse);
    ctx.strokeStyle = "#e4514b";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.translate(365 + face.x, 224 + face.y);
    ctx.scale(1 + .12 * pulse, 1 + .12 * pulse);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(6, -18);
      ctx.quadraticCurveTo(5, -4, 18, -6);
      ctx.stroke();
    }
  } else if (kind === "crash") {
    const impact = ease((elapsed - 480) / 250) * ease((2100 - elapsed) / 600);
    ctx.globalAlpha = impact;
    const angle = elapsed / 155;
    const headY = 350 + face.y - 536;
    const x = 218 + face.x * Math.cos(crashAngle) - headY * Math.sin(crashAngle);
    const y = 536 + crashDrop + face.x * Math.sin(crashAngle) + headY * Math.cos(crashAngle);
    for (let i = 0; i < 5; i++) {
      const spin = angle + i * Math.PI * .4;
      star(ctx, x + Math.cos(spin) * 112, y - 95 + Math.sin(spin) * 37, 12 + i * 2, 5,
        i % 2 ? "#fff2bf" : "#ffbf4d");
    }
  }
  ctx.restore();
}

const backgroundLayers = new WeakMap();

function backgroundLayer(ctx, width, height, background, potaje) {
  let layers = backgroundLayers.get(ctx);
  if (!layers) {
    layers = [];
    backgroundLayers.set(ctx, layers);
  }
  const { x, y, zoom } = background ?? {};
  const index = layers.findIndex((layer) => layer.background === background && layer.potaje === potaje && layer.canvas.width === width &&
    layer.canvas.height === height && layer.x === x && layer.y === y && layer.zoom === zoom);
  if (index !== -1) {
    const [layer] = layers.splice(index, 1);
    layers.unshift(layer);
    return layer.canvas;
  }
  const canvas = (layers.length === 2 ? layers.pop().canvas : undefined) ??
    ctx.canvas.ownerDocument.createElement("canvas");
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  drawBackground(canvas.getContext("2d", { alpha: false }), width, height, background, potaje);
  layers.unshift({ canvas, background, x, y, zoom, potaje });
  return canvas;
}

export const backgroundFadeDuration = 900;

export function backgroundVideoReady({ media }) {
  return !media.seeking && media.readyState >= 2 && media.videoWidth > 0 && media.videoHeight > 0;
}

const videoBackgroundFrames = new WeakMap();

function videoBackgroundFrame(ctx, width, height, item, potaje, now) {
  let frames = videoBackgroundFrames.get(ctx);
  if (!frames) {
    frames = [];
    videoBackgroundFrames.set(ctx, frames);
  }
  const index = frames.findIndex(frame => frame.media === item.media);
  let frame = index < 0 ? undefined : frames.splice(index, 1)[0];
  if (backgroundVideoReady(item)) {
    // Keep the outgoing and incoming frames during a crossfade.
    frame ??= { media: item.media, canvas: (frames.length === 2 ? frames.pop().canvas : ctx.canvas.ownerDocument.createElement("canvas")) };
    const { canvas } = frame;
    const { currentTime, duration, loop, paused } = item.media;
    if (loop && !paused && Number.isFinite(duration) && duration > 0 &&
        frame.time >= duration * .65 && currentTime <= duration * .35) {
      // The decoder has wrapped. Save the last frame before replacing it.
      const tail = frame.loopTail ??= ctx.canvas.ownerDocument.createElement("canvas");
      tail.width = canvas.width;
      tail.height = canvas.height;
      tail.getContext("2d", { alpha: false }).drawImage(canvas, 0, 0);
      frame.loopStartedAt = now;
    }
    frame.time = currentTime;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const frameCtx = canvas.getContext("2d", { alpha: false });
    const fade = Math.min(backgroundFadeDuration, duration * 250);
    const elapsed = now - frame.loopStartedAt;
    if (elapsed < fade) {
      frameCtx.drawImage(frame.loopTail, 0, 0, width, height);
      frameCtx.save();
      frameCtx.globalAlpha = ease(elapsed / fade);
      drawBackground(frameCtx, width, height, item, potaje);
      frameCtx.restore();
    } else {
      drawBackground(frameCtx, width, height, item, potaje);
    }
  }
  if (frame) frames.unshift(frame);
  return frame?.canvas;
}

function drawBackgroundTransition(ctx, width, height, background, transition, now, potaje) {
  const draw = (item) => {
    const layer = item?.kind === "video"
      ? videoBackgroundFrame(ctx, width, height, item, potaje, now) ?? backgroundLayer(ctx, width, height, undefined, potaje)
      : backgroundLayer(ctx, width, height, item, potaje);
    ctx.drawImage(layer, 0, 0, width, height);
  };
  draw(transition ? transition.from : background);
  if (!transition || transition.startedAt == null) return;
  ctx.save();
  ctx.globalAlpha = ease((now - transition.startedAt) / transition.duration);
  draw(background);
  ctx.restore();
}

const potajeInk = "#421f20";
// Bake once per studio/output document. A fixed seed keeps pores attached to
// the same spots during tracking, zoom and changes of celestial form.
const crustSprites = new WeakMap();

function friedCrust(document) {
  const cached = crustSprites.get(document);
  if (cached) return cached;
  const sprite = document.createElement("canvas");
  sprite.width = sprite.height = 768;
  const ctx = sprite.getContext("2d");
  ctx.scale(3, 3);
  ctx.translate(128, 128);
  const light = ctx.createRadialGradient(-48, -64, 0, 0, 0, 122);
  light.addColorStop(0, "#ffe59a");
  light.addColorStop(.24, "#ffc456");
  light.addColorStop(.53, "#f39a28");
  light.addColorStop(.78, "#d86a15");
  light.addColorStop(.94, "#aa4213");
  light.addColorStop(1, "#ee8a2c");

  let seed = 471;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  // Broad patches of uneven browning, then increasingly fine fried flecks.
  for (const [count, radius] of [[280, 15], [1400, 5], [6000, 1.6]]) {
    for (let i = 0; i < count; i++) {
      const x = random() * 256 - 128;
      const y = random() * 256 - 128;
      const r = radius * (.25 + random() * .75);
      ctx.globalAlpha = .03 + random() * .09;
      oval(ctx, x, y, r, r * .8, random() < .5 ? "#9b3609" : "#fff1a8");
    }
  }
  // Recessed pores catch light along the lower lip. Soften under the face.
  for (let i = 0; i < 1250; i++) {
    const angle = random() * Math.PI * 2;
    const distance = Math.sqrt(random());
    const x = 121 * distance * Math.cos(angle);
    const y = 121 * distance * Math.sin(angle);
    const r = .35 + 2.15 * random() ** 5;
    const h = r * (.55 + random() * .4);
    ctx.globalAlpha = (.14 + random() * .35) * (.28 + .72 * distance ** 2);
    oval(ctx, x + r * .16, y + h * .54, r, h, "#fff2a0");
    oval(ctx, x, y, r, h, "#822c0a");
  }
  // Use a small central sample for the limbs so their grain stays fine.
  const grain = document.createElement("canvas");
  grain.width = grain.height = 96;
  grain.getContext("2d").drawImage(sprite, 240, 240, 288, 288, 0, 0, 96, 96);
  // Keep the lighting out of the repeating pattern to avoid visible seams.
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "destination-over";
  ctx.fillStyle = light;
  ctx.fillRect(-128, -128, 256, 256);
  const crust = { sprite, grain: ctx.createPattern(grain, "repeat") };
  crustSprites.set(document, crust);
  return crust;
}

function drawPotajeRoom(ctx, sideSpace) {
  const roomWidth = 432 + sideSpace * 2;
  const pictureOffset = Math.min(155, sideSpace * .55);
  const fireplaceOffset = Math.min(195, sideSpace * .65);
  const wall = ctx.createLinearGradient(-sideSpace, 0, 406 + sideSpace, 505);
  wall.addColorStop(0, "#342031");
  wall.addColorStop(1, "#854435");
  ctx.fillStyle = wall;
  ctx.fillRect(-sideSpace, 0, roomWidth, 768);

  const fireX = 332 + fireplaceOffset;
  const light = ctx.createRadialGradient(fireX, 290, 40, fireX, 290, 228);
  light.addColorStop(0, "#ffad5677");
  light.addColorStop(1, "#ffad5600");
  ctx.fillStyle = light;
  ctx.fillRect(-sideSpace, 0, roomWidth, 545);
  box(ctx, -sideSpace, 508, roomWidth, 260, 0, "#523237");
  box(ctx, -sideSpace, 496, roomWidth, 12, 0, "#b57053");
  oval(ctx, 213, 674, 243, 66, "#744149");
  oval(ctx, 213, 674, 224, 51, "#875054");
  oval(ctx, 212, 656, 189, 24, "#612f3f");

  ctx.save();
  ctx.translate(-pictureOffset, 0);
  box(ctx, 44, 105, 85, 118, 5, "#ab644a", potajeInk);
  box(ctx, 52, 113, 69, 102, 2, "#e5a878");
  oval(ctx, 86, 149, 14, 14, "#ffca76");
  trace(ctx, [[53, 194], [75, 166], [89, 182], [106, 159], [120, 179], [120, 214], [53, 214]]);
  ctx.fillStyle = "#84474e";
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(fireplaceOffset, 0);
  box(ctx, 217, 150, 215, 325, 4, "#9b5646", potajeInk);
  ctx.fillStyle = "#be7658";
  for (let y = 175; y < 463; y += 27) {
    ctx.fillRect(220, y, 212, 2);
    const offset = (Math.floor((y - 175) / 27) % 2) * 22;
    for (let x = 237 + offset; x < 432; x += 44) ctx.fillRect(x, y, 2, 27);
  }
  box(ctx, 204, 140, 228, 17, 4, "#623138", potajeInk);
  box(ctx, 250, 214, 158, 232, [78, 78, 6, 6], "#4a2533", potajeInk);
  box(ctx, 262, 227, 134, 204, [65, 65, 5, 5], "#682d33");
  drawPotajeFire(ctx);
  box(ctx, 207, 448, 225, 20, 4, "#a96751", potajeInk);
  ctx.restore();
}

function drawPotajeFire(ctx) {
  oval(ctx, 331, 375, 48, 46, "#a84a34");
  ctx.beginPath();
  ctx.moveTo(314, 408);
  ctx.bezierCurveTo(282, 393, 289, 359, 304, 336);
  ctx.quadraticCurveTo(305, 359, 317, 358);
  ctx.bezierCurveTo(309, 322, 343, 316, 340, 284);
  ctx.bezierCurveTo(362, 313, 344, 339, 352, 351);
  ctx.quadraticCurveTo(364, 348, 365, 331);
  ctx.bezierCurveTo(388, 374, 367, 408, 348, 410);
  ctx.closePath();
  ctx.fillStyle = "#ee7840";
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(322, 410);
  ctx.bezierCurveTo(305, 389, 334, 379, 334, 345);
  ctx.bezierCurveTo(349, 368, 367, 389, 344, 412);
  ctx.closePath();
  ctx.fillStyle = "#ffcc71";
  ctx.fill();
  oval(ctx, 331, 411, 41, 8, "#582932");
  oval(ctx, 345, 408, 21, 4, "#ac5838");
}

function drawPotajeSofa(ctx) {
  box(ctx, 48, 601, 22, 51, 5, "#63383b", potajeInk);
  box(ctx, 359, 601, 22, 51, 5, "#63383b", potajeInk);
  box(ctx, 32, 439, 369, 181, 43, "#68454c", potajeInk);
  box(ctx, 49, 452, 333, 115, 34, "#a16a62");
  box(ctx, 29, 537, 373, 93, 20, "#8b5655", potajeInk);
  box(ctx, 46, 546, 338, 36, 12, "#b47c6d", potajeInk);
  box(ctx, 18, 505, 63, 91, 21, "#a16a62", potajeInk);
  box(ctx, 351, 505, 63, 91, 21, "#a16a62", potajeInk);
  box(ctx, 26, 513, 47, 23, 11, "#c08a78");
  box(ctx, 359, 513, 47, 23, 11, "#c08a78");
}

function drawCrustOval(ctx, crust, x, y, rx, ry) {
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(crust.sprite, x - rx * 1.05, y - ry * 1.05, rx * 2.1, ry * 2.1);
  if (crust.strength) {
    ctx.globalAlpha *= crust.strength * .18;
    ctx.fillStyle = crust.tint;
    ctx.fill();
  }
  ctx.restore();
}

// Offset the narrower strokes toward the same upper-left light as the face.
function drawCrustLimb(ctx, crust, start, bend, end, width, outline, rear = false) {
  const path = new Path2D();
  path.moveTo(...start);
  path.quadraticCurveTo(...bend, ...end);
  ctx.save();
  ctx.lineCap = "round";
  function stroke(size, color, opacity = 1, offset = 0) {
    ctx.save();
    ctx.translate(-offset, -offset);
    ctx.globalAlpha *= opacity;
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.stroke(path);
    ctx.restore();
  }
  stroke(outline, potajeInk);
  stroke(width, "#ca5c16");
  stroke(width * .84, "#ed841c", .8, width * .05);
  stroke(width * .55, "#ffb534", .67, width * .12);
  stroke(width * .21, "#ffda73", .36, width * .19);
  stroke(width, crust.grain, .9);
  if (crust.strength) stroke(width, crust.tint, crust.strength * .18);
  if (rear) stroke(width, "#742909", .34);
  ctx.restore();
}

function drawPotajeLegs(ctx, floating, now, crust) {
  ctx.lineCap = "round";
  const swing = floating ? 3 * Math.sin(now / 1100 - .8) : 0;
  const legs = floating ? [
    [[174, 474], [154, 526], [164 + swing, 567], true],
    [[252, 474], [249, 524], [277 + swing, 548], false]
  ] : [
    [[226, 497], [216, 553], [195, 602], true],
    [[165, 498], [208, 503], [281, 568], false]
  ];
  for (const [start, knee, end, rear] of legs) {
    drawCrustLimb(ctx, crust, start, knee, end, 33, 43, rear);
    oval(ctx, end[0] + 7, end[1] + 2, 28, 19, potajeInk);
    drawCrustOval(ctx, crust, end[0] + 7, end[1] + 1, 23, 14);
    if (rear) oval(ctx, end[0] + 7, end[1] + 1, 23, 14, "#74290957");
  }
}

function drawBunueloBandana(ctx) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#143e27";
  ctx.fillStyle = "#28794a";
  // The fabric wraps over the crown and gathers at the right temple.
  ctx.beginPath();
  ctx.moveTo(-112, -51);
  ctx.bezierCurveTo(-98, -105, -52, -126, -6, -124);
  ctx.bezierCurveTo(46, -128, 98, -101, 112, -51);
  ctx.quadraticCurveTo(0, -82, -112, -51);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#42a362";
  ctx.beginPath();
  ctx.moveTo(-85, -86);
  ctx.quadraticCurveTo(-30, -145, 65, -101);
  ctx.quadraticCurveTo(-9, -118, -85, -86);
  ctx.fill();
  ctx.fillStyle = "#185738";
  ctx.beginPath();
  ctx.moveTo(98, -70);
  ctx.quadraticCurveTo(70, -99, 31, -106);
  ctx.quadraticCurveTo(68, -91, 77, -80);
  ctx.lineTo(36, -89);
  ctx.lineTo(80, -68);
  ctx.fill();

  ctx.fillStyle = "#28794a";
  trace(ctx, [[96, -73], [113, -101], [135, -105], [119, -79], [105, -66]]);
  ctx.fill();
  ctx.stroke();
  trace(ctx, [[102, -73], [125, -78], [148, -62], [124, -57], [99, -65]]);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-97, -78);
  ctx.quadraticCurveTo(0, -105, 99, -78);
  ctx.quadraticCurveTo(110, -65, 114, -47);
  ctx.quadraticCurveTo(0, -77, -114, -47);
  ctx.quadraticCurveTo(-110, -65, -97, -78);
  ctx.closePath();
  ctx.fillStyle = "#2c9051";
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(105, -72, 12, 15, -.55, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = "#c1e6bc";
  ctx.lineWidth = 1.4;
  for (const x of [-40, -9, 22]) {
    const y = -105 + x * x / 250;
    ctx.beginPath();
    ctx.moveTo(x + 11, y - 4);
    ctx.bezierCurveTo(x - 8, y - 14, x - 12, y + 6, x - 3, y + 6);
    ctx.quadraticCurveTo(x + 3, y + 6, x + 3, y);
    ctx.quadraticCurveTo(x + 4, y - 4, x + 11, y - 4);
    ctx.stroke();
    oval(ctx, x - 3, y, 1.6, 1.6, "#c1e6bc");
  }
  for (const x of [-82, -55, -27, 0, 27, 55, 82]) {
    const y = -80 + x * x / 570;
    trace(ctx, [[x, y - 5], [x + 5, y], [x, y + 5], [x - 5, y]]);
    ctx.stroke();
    oval(ctx, x, y, 1, 1, "#c1e6bc");
  }
  ctx.restore();
}

function drawBunueloTattoo(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = "#9e2e46";
  ctx.strokeStyle = "#522635";
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(0, 3);
  ctx.bezierCurveTo(-24, -9, -10, -24, 0, -15);
  ctx.bezierCurveTo(10, -24, 24, -9, 0, 3);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-24, -2);
  ctx.lineTo(22, -18);
  ctx.moveTo(16, -20);
  ctx.lineTo(22, -18);
  ctx.lineTo(19, -12);
  ctx.stroke();
  ctx.fillStyle = "#522635";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 10px system-ui, sans-serif";
  ctx.strokeStyle = "#ffd579";
  ctx.lineWidth = 1.6;
  orientLettering(ctx, 9);
  ctx.strokeText("Buñuelina", 0, 9, 43);
  ctx.fillText("Buñuelina", 0, 9, 43);
  ctx.restore();
}

function drawWings(ctx, now) {
  // Mirror one silhouette around the body. Both shoulders stay fixed during the stroke.
  const lift = .045 * Math.sin(now / 950 - .6);
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.translate(side * 94, 0);
    ctx.scale(side * .8, .88);
    ctx.rotate(lift);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-12, -15);
    ctx.bezierCurveTo(12, -110, 53, -76, 91, -142);
    ctx.bezierCurveTo(105, -164, 116, -101, 82, -69);
    ctx.bezierCurveTo(116, -90, 99, -40, 68, -29);
    ctx.bezierCurveTo(102, -43, 81, 1, 49, 4);
    ctx.bezierCurveTo(68, 4, 55, 29, 5, 27);
    ctx.closePath();
    const feathers = ctx.createLinearGradient(0, -112, 0, 25);
    feathers.addColorStop(0, "#fff9e2");
    feathers.addColorStop(.48, "#fffef8");
    feathers.addColorStop(1, "#c6d5ef");
    ctx.fillStyle = feathers;
    ctx.fill();
    ctx.strokeStyle = "#473044";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = "#a2accb";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(82, -69);
    ctx.quadraticCurveTo(70, -57, 53, -51);
    ctx.moveTo(68, -29);
    ctx.quadraticCurveTo(56, -23, 43, -22);
    ctx.moveTo(49, 4);
    ctx.lineTo(32, 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(7, -46);
    ctx.quadraticCurveTo(36, -52, 59, -75);
    ctx.quadraticCurveTo(61, -54, 40, -40);
    ctx.quadraticCurveTo(65, -47, 33, -19);
    ctx.quadraticCurveTo(49, -20, 21, 1);
    ctx.fillStyle = "#fffdf6";
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

const palettes = [
  null,
  { core: "#ffcb4c", iris: "#18c9b2", glow: "#ffcc36", edge: "#ffe975", shade: "#ff8a14", ink: "#713512" },
  { core: "#ffdd60", iris: "#309dff", glow: "#ffae13", edge: "#fff581", shade: "#ed6608", ink: "#783513", bolt: "#65caff" },
  { core: "#ff9668", iris: "#ff3159", glow: "#ff4465", edge: "#ff8190", shade: "#d61142", ink: "#6c1430" },
  { core: "#e67a49", iris: "#ffd62a", glow: "#ba2148", edge: "#ff843d", shade: "#471b39", ink: "#271629" },
  { core: "#ffbf70", iris: "#42efff", glow: "#129eff", edge: "#6dfaff", shade: "#2147cf", ink: "#112f64" },
  { core: "#ff8260", iris: "#ec2536", glow: "#ef1934", edge: "#ff8472", flare: 1 },
  { core: "#ff4236", iris: "#ffecbd", glow: "#ff002b", edge: "#ffb5a1", flare: 2 },
  { core: "#ffd25a", iris: "#0ac3aa", glow: "#ffad08", edge: "#fff376", shade: "#f89506", ink: "#853914" },
  { core: "#ee98fd", iris: "#bd30ff", glow: "#9716ff", edge: "#ed9fff", shade: "#8411bd", ink: "#370964" },
  { core: "#ffcf9b", iris: "#8cdbff", glow: "#8cdcff", edge: "#f2ffff", shade: "#a8bcd5", ink: "#34476c", shimmer: true }
];

function drawAura(ctx, now, strength, palette, effects) {
  ctx.save();
  ctx.translate(215, 387);
  ctx.globalAlpha *= strength;
  const pulse = Math.sin(now / (palette.flare === 2 ? 260 : 850));
  ctx.scale(1 + .018 * pulse, 1.23 + .025 * pulse);
  if (effects.aura) drawWidgetGlow(ctx, 0, 0, 200, palette.glow + "ed");
  if (effects.aura && palette.flare) {
    for (const side of [-1, 1]) for (let i = 0; i < palette.flare; i++) {
      ctx.save();
      ctx.scale(side * (1 + i * .13), 1);
      const peak = -126 - i * 42 - pulse * 9;
      ctx.beginPath();
      ctx.moveTo(32, 146);
      ctx.quadraticCurveTo(194, 84, 159, peak + 39);
      ctx.lineTo(142, peak + 66);
      ctx.lineTo(99, peak);
      ctx.quadraticCurveTo(162, 62, 32, 146);
      ctx.fillStyle = palette.glow + (i ? "dc" : "99");
      ctx.fill();
      ctx.restore();
    }
  }
  if (effects.aura) for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(6, 165);
    ctx.bezierCurveTo(142, 146, 185, 60, 153, -45);
    ctx.lineTo(144, -12);
    ctx.quadraticCurveTo(148, -92, 83, -142 - pulse * 6);
    ctx.quadraticCurveTo(108, -88, 67, -74);
    ctx.quadraticCurveTo(190, 46, 6, 165);
    ctx.fillStyle = palette.glow + "88";
    ctx.fill();
    ctx.strokeStyle = palette.edge;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }
  if (effects.lightning) for (const sign of [-1, 1]) {
    ctx.save();
    ctx.scale(sign, 1);
    ctx.translate(159 + 6 * Math.sin(now / 620 + sign), 11 * Math.sin(now / 850 + sign));
    ctx.globalAlpha *= .68 + .22 * Math.sin(now / 480 + sign);
    trace(ctx, [[19,-97],[-12,-22],[1,-27],[-20,32],[-4,26],[-16,91],[18,9],[3,15],[22,-47],[7,-42]]);
    ctx.strokeStyle = palette.bolt ?? palette.edge;
    ctx.lineWidth = 4;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.fillStyle = "#f5ffff";
    ctx.fill();
    ctx.restore();
  }
  const count = palette.flare === 2 ? 20 : 14;
  if (effects.particles) for (let i = 0; i < count; i++) {
    const t = (now / (palette.flare === 2 ? 1850 : 3600) + i * .618) % 1;
    const x = (i % 2 ? -1 : 1) * (113 + (i * 37) % 76 + 6 * Math.sin(t * 6));
    const size = palette.shimmer ? 8 + 5 * Math.sin(32 * t) : 4 + i % 5;
    star(ctx, x, 158 - 300 * t, size * Math.sin(Math.PI * t), 4, i % 3 ? palette.edge : "#fffef0");
  }
  ctx.restore();
}

// Each lock has a curved root and its own tip. Back locks are painted first.
const saiyanHair = [
  null,
  [[-82,-142,-98,-68,58],[-117,-112,-74,-77,62],[118,-144,78,-77,68],
    [93,-174,49,-89,68],[18,-195,2,-91,79],[-46,-167,-41,-93,68],[54,-154,41,-79,71]],
  [[-117,-149,-97,-75,56],[115,-158,86,-74,56],[-69,-185,-59,-91,64],
    [85,-189,56,-87,56],[-26,-202,-24,-92,59],[42,-201,13,-95,69],[73,-169,39,-79,52]],
  [[-102,-126,-90,-70,55],[104,-121,86,-74,55],[-72,-150,-58,-87,63],
    [79,-153,54,-86,66],[21,-167,5,-92,75],[-28,-148,-30,-86,62],[57,-139,35,-78,60]],
  [[-141,-99,-96,-55,60],[137,-98,98,-54,60],[-141,-148,-82,-74,64],
    [143,-150,76,-77,64],[-71,-182,-52,-87,78],[86,-180,49,-89,73],
    [21,-198,0,-93,82],[58,-163,40,-80,76],[-50,-157,-40,-80,70]],
  [[-124,-128,-95,-73,54],[133,-137,91,-71,59],[-86,-169,-63,-88,62],
    [110,-174,65,-85,63],[-41,-193,-29,-93,64],[56,-201,11,-94,77],[77,-158,45,-79,64]],
  null, null,
  [[-148,-126,-93,-65,70],[147,-137,95,-64,70],[-115,-182,-68,-85,73],
    [116,-194,63,-83,72],[-53,-210,-29,-98,75],[64,-213,18,-94,83],[12,-174,5,-81,64]],
  [[-154,-117,-93,-60,64],[154,-117,93,-60,64],[-127,-180,-69,-83,74],
    [123,-185,70,-83,74],[-72,-209,-36,-91,65],[72,-209,36,-91,65],[0,-163,0,-71,48]],
  [[-152,-86,-96,-58,55],[144,-108,100,-57,62],[-125,-148,-77,-86,66],
    [130,-162,75,-79,75],[-83,-178,-46,-92,76],[85,-195,34,-96,83],[-17,-181,2,-85,85]]
];

function drawMane(ctx, now, strength, palette) {
  ctx.save();
  ctx.globalAlpha *= strength;
  ctx.lineWidth = 4;
  ctx.strokeStyle = palette.ink;
  ctx.lineJoin = "round";
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    for (let i = 0; i < 4; i++) {
      const x = 90 + i * 27 + 5 * Math.sin(now / 430 + i + side);
      const y = 183 - i * 39;
      const gold = ctx.createLinearGradient(70, -60, x, y);
      gold.addColorStop(0, palette.edge);
      gold.addColorStop(.6, palette.shade);
      gold.addColorStop(1, palette.edge);
      ctx.beginPath();
      ctx.moveTo(36, -128);
      ctx.bezierCurveTo(143, -134, x + 12, y - 76, x, y);
      ctx.quadraticCurveTo(x - 70, y - 35, 36, -128);
      ctx.fillStyle = gold;
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawSaiyanHair(ctx, now, strength, form, palette) {
  if (!saiyanHair[form]) return;
  ctx.save();
  ctx.globalAlpha *= strength;
  ctx.lineJoin = "round";
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = palette.ink;
  const roots = ctx.createLinearGradient(0, -120, 0, -79);
  roots.addColorStop(0, palette.shade);
  roots.addColorStop(1, palette.ink);
  ctx.beginPath();
  ctx.moveTo(-101, -69);
  ctx.bezierCurveTo(-73, -136, 70, -141, 103, -68);
  ctx.quadraticCurveTo(78, -75, 56, -82);
  ctx.quadraticCurveTo(29, -90, 15, -80);
  ctx.lineTo(23, -92);
  ctx.quadraticCurveTo(-51, -90, -101, -69);
  ctx.fillStyle = roots;
  ctx.fill();

  for (const [tipX, tipY, rootX, rootY, width] of saiyanHair[form]) {
    const tip = tipX + Math.sin(now / 470 + rootX / 37) * 3;
    const y = rootY + (tipY - rootY) * (.8 + .2 * strength);
    const left = rootX - width * .5;
    const right = rootX + width * .5;
    const hair = ctx.createLinearGradient(tip, y, rootX + 17, rootY);
    hair.addColorStop(0, palette.shimmer ? "#ffffff" : "#fff8dc");
    hair.addColorStop(.3, palette.edge);
    hair.addColorStop(.75, palette.shade);
    hair.addColorStop(1, palette.ink);

    ctx.beginPath();
    ctx.moveTo(left, rootY - 9);
    ctx.quadraticCurveTo(left - 11, y + 34, tip, y);
    ctx.quadraticCurveTo(tip - 9, y + 26, right, rootY - 15);
    ctx.quadraticCurveTo(right + 3, rootY - 3, rootX + 4, rootY + 4);
    ctx.quadraticCurveTo(left + 10, rootY + 6, left, rootY - 9);
    ctx.fillStyle = hair;
    ctx.fill();
    ctx.stroke();

    // A tapered glint follows the bend of each lock.
    ctx.beginPath();
    ctx.moveTo(tip - 2, y + 8);
    ctx.quadraticCurveTo(left + 3, y + 36, rootX - width * .25, rootY - 13);
    ctx.quadraticCurveTo(rootX - width * .05, rootY - 15, tip - 2, y + 8);
    ctx.fillStyle = palette.edge + "b8";
    ctx.fill();
  }
  // Interleave the hairline with the crown, leaving room for the eyebrows.
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    const fringe = ctx.createLinearGradient(0, -128, 0, -51);
    fringe.addColorStop(0, palette.edge);
    fringe.addColorStop(.62, palette.shade);
    fringe.addColorStop(1, palette.ink);
    ctx.beginPath();
    ctx.moveTo(54, -96);
    ctx.quadraticCurveTo(98, -105, 126, -119);
    ctx.quadraticCurveTo(108, -90, 112, -26);
    ctx.quadraticCurveTo(95, -46, 89, -76);
    ctx.lineTo(82, -53);
    ctx.quadraticCurveTo(73, -82, 54, -96);
    ctx.fillStyle = fringe;
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(6, -93);
    ctx.quadraticCurveTo(50, -118, 62, -140 + 3 * Math.sin(now / 510 + side));
    ctx.quadraticCurveTo(82, -96, 55, -68);
    ctx.quadraticCurveTo(59, -92, 6, -93);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  const fall = form === 9 ? -49 : form === 1 || form === 10 ? -46 : -64;
  ctx.beginPath();
  ctx.moveTo(-48, -85);
  ctx.quadraticCurveTo(-19, -100, -15, -144);
  ctx.quadraticCurveTo(39, -119, form === 9 ? 0 : 15, fall);
  ctx.quadraticCurveTo(9, -98, -48, -85);
  ctx.fillStyle = palette.edge;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-34, -88);
  ctx.quadraticCurveTo(-5, -95, -7, -123);
  ctx.quadraticCurveTo(13, -104, 12, -70);
  ctx.quadraticCurveTo(2, -94, -34, -88);
  ctx.fillStyle = palette.shade;
  ctx.fill();
  ctx.restore();
}

function drawHalo(ctx, now) {
  ctx.save();
  ctx.translate(0, 3 * Math.sin(now / 900 - .7));
  ctx.rotate(-.075 + .03 * Math.sin(now / 1350));
  ctx.save();
  ctx.scale(1, .43);
  drawWidgetGlow(ctx, 0, 0, 135, "#ffcc4866");
  ctx.restore();

  const gold = ctx.createLinearGradient(-86, 0, 86, 0);
  gold.addColorStop(0, "#ffb526");
  gold.addColorStop(.24, "#fff9ad");
  gold.addColorStop(.58, "#ffc11f");
  gold.addColorStop(.86, "#fff18a");
  gold.addColorStop(1, "#ffad19");
  function ring(y, width, color) {
    ctx.beginPath();
    ctx.ellipse(0, y, 82, 18, 0, 0, Math.PI * 2);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ring(2, 18, "#8c480f");
  ring(3, 12, "#e48813");
  ring(-1, 11, gold);
  ring(-4, 3, "#fffbd0");
  const shimmer = .6 * Math.sin(now / 920);
  star(ctx, -63, 11, 12 + 4 * shimmer, 4, "#ffffff");
  star(ctx, 76, -9, 9 - 4 * shimmer, 4, "#fffde5");
  ctx.restore();
}

const defaultWings = [{ key: "wings" }];
const defaultHalo = [{ key: "halo" }];
const mounts = {
  potaje: { eyes: -7, mouth: 29, top: -118, width: 1, depth: 31 },
  robot: { eyes: -18, mouth: 32, top: -166, width: 1.08, depth: 43 },
  route: { eyes: 38, mouth: 81, top: -173, width: 1.22, depth: 15 },
  "kilometro-12": { eyes: -7, mouth: 45, top: -138, width: .76, depth: 40 }
};

function followBunueloHead(ctx, stage, now) {
  ctx.translate(0, Math.sin(now / 980) * 1.6 + (stage.crashDrop ?? 0) * .25);
  ctx.rotate(stage.face.roll * .7 + (stage.crashAngle ?? 0) * .38);
  ctx.scale(1 - Math.abs(stage.face.yaw) * .12, 1);
}

function drawPieces(ctx, pieces, now, stage, character, x, y, strength = 0) {
  if (!pieces?.length) return;
  const { face } = stage;
  const mount = mounts[character] ?? mounts.robot;
  for (const { key, x: dx = 0, y: dy = 0, rotation = 0, scale = 100, animated = true, flipX, flipY } of pieces) {
    const time = animated ? now : 0;
    ctx.save();
    ctx.translate(x, y);
    const body = key === "wings" || key === "angel" || key === "devil" || key === "orbit";
    if (!body) {
      if (character === "potaje") {
        followBunueloHead(ctx, stage, now);
      } else {
        ctx.rotate(face.roll);
        ctx.scale(face.scale, face.scale);
      }
    }
    let size = scale / 100;
    if (key === "wings") {
      ctx.translate(0, character === "kilometro-12" ? 116 : 2);
      if (character === "robot" || character === "route") size *= 1.23;
    } else if (key === "halo") ctx.translate(0, mount.top - 56 - 55 * strength);
    else if (key === "hat" || key === "horns") {
      ctx.translate(0, mount.top + 24 - 38 * strength);
      size *= mount.width;
    } else if (!body) {
      const y = key === "beard" ? mount.mouth + 31 : mount.eyes;
      if (character === "potaje") ctx.translate(31 * face.yaw, y + 23 * face.pitch);
      else {
        ctx.translate(mount.depth * Math.sin(face.yaw), y * Math.cos(face.pitch) + mount.depth * Math.sin(face.pitch));
        ctx.scale(Math.cos(face.yaw), 1);
      }
      size *= mount.width;
    } else if (key !== "orbit") ctx.translate(key === "angel" ? -158 : 158, -95);
    ctx.translate(dx, dy);
    ctx.rotate(rotation * Math.PI / 180);
    ctx.scale(flipX ? -size : size, flipY ? -size : size);
    ctx.lineCap = ctx.lineJoin = "round";
    if (key === "halo") drawHalo(ctx, time);
    else if (key === "wings") drawWings(ctx, time);
    else drawDecoration(ctx, key, time);
    ctx.restore();
  }
}

function drawDecoration(ctx, key, time) {
  const ink = "#402336";
  const snow = "#fff9ed";
  const red = "#de3541";
  ctx.lineWidth = 4;
  ctx.strokeStyle = ink;
  const sway = Math.sin(time / 940);
  if (key === "glasses") {
    box(ctx, -94, -17, 188, 9, 4, ink);
    for (const side of [-1, 1]) {
      const x = side * 43;
      box(ctx, x - 38, -26, 76, 54, [10, 10, 26, 26], "#202036", ink);
      ctx.fillStyle = "#557789";
      const glint = x + 3 * sway;
      trace(ctx, [[glint - 6,-21],[glint + 9,-21],[glint - 19,17],[glint - 28,9]]);
      ctx.fill();
    }
  } else if (key === "hat") {
    ctx.beginPath();
    ctx.moveTo(-89, 0);
    ctx.quadraticCurveTo(-8, -175, 111, -54 + 4 * sway);
    ctx.lineTo(62, -62);
    ctx.lineTo(88, 0);
    ctx.closePath();
    ctx.fillStyle = red;
    ctx.fill();
    ctx.stroke();
    oval(ctx, 111, -54 + 4 * sway, 24, 24, ink);
    oval(ctx, 111, -54 + 4 * sway, 20, 20, snow);
    box(ctx, -100, -19, 200, 38, 18, snow, ink);
  } else if (key === "beard") {
    ctx.rotate(.025 * sway);
    ctx.beginPath();
    ctx.moveTo(-83, -47);
    ctx.quadraticCurveTo(0, 18, 83, -47);
    ctx.bezierCurveTo(93, 9, 65, 38, 47, 38);
    ctx.quadraticCurveTo(39, 64, 18, 61);
    ctx.quadraticCurveTo(9, 81, -6, 87);
    ctx.quadraticCurveTo(-64, 66, -64, 30);
    ctx.quadraticCurveTo(-93, 14, -83, -47);
    ctx.fillStyle = snow;
    ctx.fill();
    ctx.stroke();
    for (const x of [-32, 0, 32]) oval(ctx, x, 22 - Math.abs(x) / 3, 12, 6, "#e6dcd6");
  } else if (key === "horns") {
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(side, 1);
      ctx.beginPath();
      ctx.moveTo(41, -7);
      ctx.quadraticCurveTo(91, -24, 100, -73 + 3 * sway);
      ctx.quadraticCurveTo(121, -20, 84, 18);
      ctx.closePath();
      ctx.fillStyle = red;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (key === "bruises") {
    ctx.globalAlpha *= .72 + .05 * sway;
    oval(ctx, -46, 14, 26, 12, "#64395f");
    oval(ctx, -42, 11, 19, 8, "#92537d");
    ctx.rotate(-.4);
    box(ctx, 34, 42, 42, 17, 5, "#ffd4a2", "#874740");
    box(ctx, 48, 43, 14, 15, 3, "#d59366");
  } else if (key === "orbit") {
    for (let i = 0; i < 3; i++) {
      const angle = time / 2200 + i * Math.PI * 2 / 3;
      ctx.save();
      ctx.translate(163 * Math.cos(angle), -133 + 32 * Math.sin(angle));
      ctx.scale(.55, .55);
      drawCompanion(ctx, false);
      ctx.restore();
    }
  } else {
    ctx.translate(0, 6 * sway);
    drawCompanion(ctx, key === "devil");
  }
}

function drawCompanion(ctx, devil) {
  const ink = "#472135";
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    if (devil) {
      trace(ctx, [[8,-19],[29,-43],[25,-5]]);
      ctx.fillStyle = ink;
      ctx.fill();
    } else {
      ctx.rotate(-.42);
      oval(ctx, 28, 12, 19, 11, ink);
      oval(ctx, 28, 12, 16, 8, "#fff9e9");
    }
    ctx.restore();
  }
  if (!devil) {
    oval(ctx, 0, -36, 21, 5, "#ffdf54");
    oval(ctx, 0, -36, 14, 2, "#99562b");
  }
  oval(ctx, 0, 0, 30, 29, ink);
  oval(ctx, 0, 0, 27, 26, devil ? "#fa6257" : "#ffc16c");
  for (const side of [-1, 1]) oval(ctx, side * 10, -3, 3, 5, ink);
  ctx.beginPath();
  ctx.moveTo(-6, 7);
  ctx.quadraticCurveTo(0, 13, 6, 7);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  ctx.stroke();
}

function drawPotaje(ctx, stage, now, { floating, gangster, headpiece }, celestial) {
  const { face } = stage;
  if (!floating) drawPotajeSofa(ctx);
  ctx.save();
  // Body space is shared by limbs, props and accessories, including reaction zoom.
  if (floating) ctx.translate(2 * Math.sin(now / 1570), -8 + 7 * Math.sin(now / 1100));
  ctx.translate(215, 387);
  const zoom = stage.zoom ? 1 + (stage.zoom - 1) * .55 : 1;
  ctx.scale(zoom, zoom);
  // Seated feet stay on the sofa. In flight the whole body follows the face.
  const dx = face.x * .55;
  const dy = face.y * .55;
  ctx.translate(-215, -387);
  if (floating) ctx.translate(dx, dy);
  const start = celestial?.power?.startedAt;
  const form = celestial?.appearance ?? celestial?.power?.form ?? 1;
  const palette = palettes[form];
  const strength = start == null || !palette ? 0 : ease(clamp01((now - start) / 950));
  if (strength) drawAura(ctx, now, strength, palette, celestial.effects ?? { aura: true, particles: true });
  const layers = celestial?.layers;
  const back = layers?.back ?? (floating && celestial?.wings !== false ? defaultWings : []);
  const front = layers?.front ?? (floating && celestial?.halo !== false ? defaultHalo : []);
  const anchorX = floating ? 215 : 215 + dx;
  const anchorY = floating ? 387 : 387 + dy;
  drawPieces(ctx, back, now, stage, "potaje", anchorX, anchorY, strength);
  if (strength && form === 8) {
    ctx.save();
    ctx.translate(anchorX, anchorY);
    followBunueloHead(ctx, stage, now);
    drawMane(ctx, now, strength, palette);
    ctx.restore();
  }
  const crust = { ...friedCrust(ctx.canvas.ownerDocument), strength, tint: palette?.core };
  drawPotajeLegs(ctx, floating, now, crust);

  ctx.save();
  ctx.translate(anchorX, anchorY);
  followBunueloHead(ctx, stage, now);
  // The ellipse remains the current path after the clipped fill.
  drawCrustOval(ctx, crust, 0, 0, 122, 120);
  ctx.strokeStyle = potajeInk;
  ctx.lineWidth = 6;
  ctx.stroke();

  // Head space tracks tilt and position independently of gaze and lip sync.
  if (strength) drawSaiyanHair(ctx, now, strength, form, palette);
  headpiece?.(ctx);

  ctx.translate(face.yaw * 31, face.pitch * 23);
  oval(ctx, -74, 23, 14, 7, "#dc8358");
  oval(ctx, 74, 23, 14, 7, "#dc8358");
  for (const [side, x] of [["left", -42], ["right", 42]]) {
    ctx.lineWidth = 4;
    traceBrow(ctx, x, -40 - face[side + "Brow"] * 12, 12, face[side + "Furrow"]);
    ctx.stroke();
    if (face.blink >= closedBlink) {
      ctx.beginPath();
      ctx.moveTo(x - 8, -5);
      ctx.quadraticCurveTo(x, 1, x + 8, -5);
      ctx.stroke();
    } else {
      const openness = (1 - face.blink) * (1 - face[side + "Squint"] * .61);
      oval(ctx, x + face.gaze * .58, -7, 7, 12 * openness, potajeInk);
      if (strength) {
        ctx.save();
        ctx.globalAlpha *= strength;
        oval(ctx, x + face.gaze * .58, -7, 4, 9 * openness, palette.iris);
        ctx.restore();
      }
    }
  }
  const smile = .48 + face.smile * .52 - face.frown * .45;
  const width = 23 + face.stretch * 12 + smile * 7 - face.round * 11;
  const opening = (2 + face.jaw * 27 + face.round * 10) * (1 - face.press * .75);
  const { middle } = traceMouth(ctx, { ...face, smile }, width, 29, opening);
  ctx.fillStyle = potajeInk;
  ctx.fill();
  if (opening > 13) oval(ctx, 0, middle + opening * .47, width * .38, opening * .19, "#e27570");
  ctx.restore();
  drawPieces(ctx, front, now, stage, "potaje", anchorX, anchorY, strength);

  const arms = floating ? [[-1, 51, 476], [1, 379, 476]] : [[-1, 62, 526], [1, 261, 516]];
  for (const [side, x, y] of arms) {
    const hand = stage.hands.find((entry) => entry.side === side);
    const endX = hand ? mix(x, hand.x, hand.release) : x;
    const endY = hand ? mix(y, hand.y + 38, hand.release) : y;
    drawCrustLimb(ctx, crust, [215 + 102 * side, 440], [215 + 121 * side, endY],
      [endX, endY], gangster ? 35 : 21, gangster ? 43 : 29);
    if (gangster) {
      const bicepX = 215 + 109 * side + (endX - (215 + 109 * side)) * .16;
      const bicepY = mix(440, endY, .46);
      oval(ctx, bicepX, bicepY, 29, 27, potajeInk);
      drawCrustOval(ctx, crust, bicepX, bicepY - 1, 25, 23);
      ctx.beginPath();
      ctx.moveTo(bicepX - 12 * side, bicepY + 17);
      ctx.quadraticCurveTo(bicepX, bicepY + 25, bicepX + 15 * side, bicepY + 12);
      ctx.strokeStyle = "#cf7b37";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      if (side === -1) drawBunueloTattoo(ctx, bicepX, bicepY, -.14);
    }
  }
  if (stage.kind) {
    ctx.save();
    ctx.translate(0, 38);
    drawReactionProps(ctx, stage);
    if (stage.sign || stage.laptop || stage.kind === "wave") {
      for (const hand of stage.hands) drawMitten(ctx, hand, false);
      drawLaptopLid(ctx, stage);
    }
    drawReactionAccents(ctx, stage);
    ctx.restore();
  }
  ctx.restore();
}

export function tickerDistanceAt(ticker, now) {
  return ticker.distance + Math.max(0, now - ticker.startedAt) * ticker.velocity / 720000;
}

function drawTicker(ctx, width, height, ticker, now) {
  const bar = widgetBounds("ticker", width, height, ticker, width, height);
  const font = Math.min(height * .035 * ticker.size / 100, bar.height * .7);
  const accentHeight = height / 240;
  ctx.save();
  ctx.translate(bar.left, bar.top);
  ctx.fillStyle = ticker.background;
  ctx.fillRect(0, 0, bar.width, bar.height);
  ctx.fillStyle = "#f1b671";
  ctx.fillRect(0, 0, bar.width, accentHeight);
  ctx.beginPath();
  ctx.rect(0, accentHeight, bar.width, bar.height - accentHeight);
  ctx.clip();
  ctx.font = `650 ${font}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const textWidth = ctx.measureText(ticker.text).width;
  const cycle = Math.max(textWidth + height * .15, bar.width * .55);
  const distance = (tickerDistanceAt(ticker, now) * height - height * .04) % cycle;
  const offset = (distance + cycle) % cycle;
  ctx.fillStyle = ticker.color;
  for (let x = -offset; x < bar.width; x += cycle) {
    if (x + textWidth >= 0) ctx.fillText(ticker.text, x, bar.height * .53);
  }
  ctx.restore();
  return bar;
}

function drawWidgetGlow(ctx, x, y, radius, color) {
  const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, "#ffc17500");
  ctx.fillStyle = light;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function drawWidgetFlame(ctx, x, y, size, now) {
  const sway = Math.sin(now / 130) * .16;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  ctx.beginPath();
  ctx.moveTo(-.42, -.13);
  ctx.bezierCurveTo(-.62, -.52, -.22, -.7, sway, -1.36);
  ctx.bezierCurveTo(.03 + sway, -.78, .59, -.73, .46, -.23);
  ctx.quadraticCurveTo(.22, .14, -.42, -.13);
  ctx.fillStyle = "#f68043";
  ctx.fill();
  oval(ctx, .04, -.24, .22, .29, "#ffd085");
  ctx.restore();
}

function drawFireplaceWidget(ctx, now, widget) {
  const lit = widget.powered !== false;
  if (lit) drawWidgetGlow(ctx, 0, 10, 102, "#ffc17555");
  box(ctx, -79, -55, 158, 117, 8, "#81473d", "#392628");
  ctx.fillStyle = "#aa6352";
  for (let row = 0; row < 4; row++) ctx.fillRect(-75, -46 + row * 25, 150, 2);
  box(ctx, -53, -35, 106, 90, [40, 40, 4, 4], "#301f25", "#593138");
  if (lit) drawWidgetGlow(ctx, 0, 27, 46, "#ff954977");
  box(ctx, -32, 40, 64, 9, 4, "#704139");
  if (lit) {
    drawWidgetFlame(ctx, -17, 43, 28, now + 200);
    drawWidgetFlame(ctx, 14, 43, 34, now);
  }
  box(ctx, -87, -66, 174, 14, 4, "#b5775e", "#4e3031");
  box(ctx, -90, 53, 180, 12, 4, "#a16a55", "#4e3031");
}

function drawWidgetTable(ctx) {
  oval(ctx, 0, 70, 70, 9, "#24172255");
  box(ctx, -55, 40, 9, 29, 3, "#70433a");
  box(ctx, 46, 40, 9, 29, 3, "#70433a");
  box(ctx, -68, 32, 136, 14, 7, "#a4694b", "#50312b");
  box(ctx, -62, 33, 124, 4, 2, "#cb906c");
}

function traceCarpet(ctx, back, front, top, bottom) {
  trace(ctx, [[-back, top], [back, top], [front, bottom], [-front, bottom]]);
}

function drawCarpetWidget(ctx) {
  oval(ctx, 0, 31, 222, 24, "#21182250");
  ctx.lineCap = "round";
  for (const { y, width, length, color } of [
    { y: -43, width: 170, length: -10, color: "#b99376" },
    { y: 43, width: 211, length: 11, color: "#d3b391" }
  ]) {
    ctx.beginPath();
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    for (let x = -width + 6, i = 0; x < width - 4; x += 7, i++) {
      ctx.moveTo(x, y);
      ctx.lineTo(x + x / width * 3, y + length + Math.sin(i * 2) * 1.6);
    }
    ctx.stroke();
  }

  traceCarpet(ctx, 172, 214, -44, 44);
  const fabric = ctx.createLinearGradient(0, -44, 0, 44);
  fabric.addColorStop(0, "#775056");
  fabric.addColorStop(1, "#9d5350");
  ctx.fillStyle = fabric;
  ctx.fill();
  ctx.strokeStyle = "#4d2d38";
  ctx.lineWidth = 3;
  ctx.stroke();

  traceCarpet(ctx, 160, 193, -36, 35);
  ctx.strokeStyle = "#dcb080";
  ctx.lineWidth = 2;
  ctx.stroke();
  traceCarpet(ctx, 151, 179, -29, 27);
  ctx.fillStyle = "#573845";
  ctx.fill();
  ctx.strokeStyle = "#ab7269";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  for (let y = -24; y <= 26; y += 4) {
    const halfWidth = 148 + (y + 29) * .5;
    ctx.fillStyle = y % 8 ? "#d1977620" : "#281c2e33";
    ctx.fillRect(-halfWidth, y, halfWidth * 2, 1);
  }
  for (const x of [-104, 0, 104]) {
    const outer = x === 0 ? 45 : 29;
    trace(ctx, [[x - outer, -1], [x, -22], [x + outer, -1], [x, 22]]);
    ctx.fillStyle = "#ad6259";
    ctx.fill();
    ctx.strokeStyle = "#daab7e";
    ctx.stroke();
    trace(ctx, [[x - outer * .4, -1], [x, -10], [x + outer * .4, -1], [x, 10]]);
    ctx.fillStyle = "#d4a27a";
    ctx.fill();
    oval(ctx, x, -1, 4.5, 3, "#68414c");
  }
}

function drawCoffeeWidget(ctx, now) {
  drawWidgetTable(ctx);
  oval(ctx, 0, 31, 39, 7, "#d2a884");
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#ca8564";
  ctx.beginPath();
  ctx.ellipse(28, 12, 12, 9, 0, 0, Math.PI * 2);
  ctx.stroke();
  box(ctx, -28, -2, 56, 32, [4, 4, 15, 15], "#df9c7c");
  oval(ctx, 0, -2, 27, 7, "#f5c5a0");
  oval(ctx, 0, -2, 22, 4, "#653e35");
  for (let i = 0; i < 3; i++) {
    const rise = (now / 1800 + i / 3) % 1;
    const x = (i - 1) * 13 + Math.sin(now / 460 + i * 2) * 5;
    const y = -9 - 43 * rise;
    ctx.strokeStyle = `rgba(255, 239, 218, ${Math.sin(rise * Math.PI) * .6})`;
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x - 3, y);
    ctx.bezierCurveTo(x + 12, y - 8, x - 11, y - 13, x + 4, y - 22);
    ctx.stroke();
  }
}

function drawCandleWidget(ctx, now, widget) {
  const lit = widget.powered !== false;
  if (lit) drawWidgetGlow(ctx, 0, -14, 77 + Math.sin(now / 240) * 3, "#ffc17566");
  drawWidgetTable(ctx);
  oval(ctx, 0, 31, 35, 6, "#be8d61");
  box(ctx, -15, -13, 30, 43, 4, "#f1d1a6");
  box(ctx, 7, -9, 5, 34, 2, "#d9aa80");
  oval(ctx, 0, -12, 15, 4, "#ffe7c1");
  box(ctx, -1, -20, 2, 9, 1, "#49362c");
  if (lit) drawWidgetFlame(ctx, 0, -18, 15, now);
}

const staticColors = ["#363844", "#535265", "#737286", "#9594a4", "#bbb9c5"];

function drawTelevisionWidget(ctx, now, widget, clock, video) {
  drawWidgetTable(ctx);
  box(ctx, -44, 20, 12, 12, 3, "#392a2a");
  box(ctx, 32, 20, 12, 12, 3, "#392a2a");
  box(ctx, -64, -61, 128, 84, 12, "#855548", "#392a2a");
  box(ctx, -57, -53, 96, 65, 8, "#292630");
  oval(ctx, 50, -34, 6, 6, "#ba8c77");
  oval(ctx, 50, -15, 5, 5, "#49342e");
  if (widget.powered === false) return;
  ctx.save();
  ctx.beginPath();
  const screen = { x: -53, y: -49, width: 88, height: 57 };
  ctx.roundRect(screen.x, screen.y, screen.width, screen.height, 5);
  ctx.clip();
  if (widget.source === "live") {
    ctx.fillStyle = "#121116";
    ctx.fillRect(screen.x, screen.y, screen.width, screen.height);
    if (video?.readyState >= 2 && video.videoWidth && video.videoHeight) {
      const { a: scaleX, d: scaleY } = ctx.getTransform();
      const fit = Math.min(screen.width * scaleX / video.videoWidth, screen.height * scaleY / video.videoHeight);
      const width = video.videoWidth * fit / scaleX;
      const height = video.videoHeight * fit / scaleY;
      ctx.drawImage(video, screen.x + (screen.width - width) / 2, screen.y + (screen.height - height) / 2, width, height);
    }
    ctx.restore();
    return;
  }
  const frame = Math.floor(now / 85);
  for (let row = 0; row < 15; row++) {
    for (let column = 0; column < 22; column++) {
      const noise = Math.imul(column + frame * 23, 374761393) ^ Math.imul(row + 1, 668265263);
      ctx.fillStyle = staticColors[((noise ^ noise >>> 13) >>> 0) % staticColors.length];
      ctx.fillRect(-53 + column * 4, -49 + row * 4, 4, 4);
    }
  }
  ctx.fillStyle = "#2b233b55";
  ctx.fillRect(-53, -49 + frame % 54, 88, 4);
  ctx.restore();
}

export function timerRemaining(widget, now) {
  return Math.max(0, widget.deadline ? widget.deadline - now : widget.remaining ?? widget.seconds * 1000);
}

export function formatTimer(milliseconds) {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function drawNumberWidget(ctx, label, value, color) {
  box(ctx, -93, -45, 186, 90, 13, "#28212bee", "#583b44");
  box(ctx, -78, -31, 3, 62, 1.5, color);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.font = '650 15px "Segoe UI", system-ui, sans-serif';
  ctx.fillText(label, 4, -22, 139);
  ctx.fillStyle = "#fff5e5";
  ctx.font = '700 35px Consolas, monospace';
  ctx.fillText(value, 4, 12, 142);
}

function drawTimerWidget(ctx, now, widget, clock) {
  const remaining = timerRemaining(widget, clock);
  drawNumberWidget(ctx, "COUNTDOWN", formatTimer(remaining), remaining ? "#f1b671" : "#ff927d");
}

function drawCounterWidget(ctx, now, widget) {
  drawNumberWidget(ctx, widget.label.trim() || "COUNT", String(widget.count), "#bfdbb5");
}

export function wheelOptions(value) {
  return value.split(/\r?\n/).map((option) => option.trim()).filter(Boolean);
}

export function wheelOptionCountIsValid(options) {
  return options.length >= 2 && options.length <= 10;
}

export function wheelRotationAt(widget, now) {
  if (!(widget.spinEndsAt > now)) return widget.rotation ?? 0;
  const progress = Math.max(0, (now - widget.spinStartedAt) / (widget.spinEndsAt - widget.spinStartedAt));
  return widget.from + (widget.rotation - widget.from) * (1 - (1 - progress) ** 4);
}

const wheelColors = ["#925344", "#554782", "#406d69", "#805e36", "#8e5167"];

function drawWheelWidget(ctx, now, widget, clock) {
  const options = wheelOptions(widget.options);
  const radius = 93;
  ctx.save();
  ctx.translate(0, -14);
  oval(ctx, 0, 0, radius + 5, radius + 5, "#2d242e");
  if (!wheelOptionCountIsValid(options)) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '650 14px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#fff1dc";
    ctx.fillText("Enter 2 to 10 options", 0, 0, 165);
    ctx.restore();
    return;
  }
  const slice = Math.PI * 2 / options.length;
  const rotation = wheelRotationAt(widget, clock);
  ctx.font = '650 12px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  options.forEach((option, index) => {
    const angle = rotation - Math.PI / 2 + index * slice;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, angle - slice / 2, angle + slice / 2);
    ctx.closePath();
    ctx.fillStyle = wheelColors[index % wheelColors.length];
    ctx.fill();
    ctx.strokeStyle = "#332635";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.save();
    ctx.rotate(angle);
    ctx.translate(radius * .62, 0);
    if (Math.cos(angle) < 0) ctx.rotate(Math.PI);
    ctx.fillStyle = "#fff5e5";
    ctx.fillText(option, 0, 0, radius * .65);
    ctx.restore();
  });
  oval(ctx, 0, 0, 13, 13, "#d1aa7e");
  oval(ctx, 0, 0, 6, 6, "#61432e");
  trace(ctx, [[-10, -111], [10, -111], [0, -87]]);
  ctx.fillStyle = "#ffd393";
  ctx.fill();
  ctx.restore();
  if (widget.winner && widget.spinEndsAt <= clock) {
    box(ctx, -103, 90, 206, 30, 7, "#28212bee", "#6d4751");
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = '650 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = "#ffd393";
    ctx.fillText(widget.winner, 0, 105, 182);
  }
}

const retroTelevisionSprites = new WeakMap();

function drawRetroTelevision(ctx) {
  const document = ctx.canvas.ownerDocument;
  let sprite = retroTelevisionSprites.get(document);
  if (!sprite) {
    sprite = document.createElement("canvas");
    sprite.width = 728;
    sprite.height = 598;
    const art = sprite.getContext("2d");
    art.setTransform(2, 0, 0, 2, 160, 450);

    // The cabinet masks the source. Only the spill on the avatar's side is visible.
    art.save();
    art.translate(56, -27);
    art.rotate(-.76);
    art.scale(2.5, .84);
    drawWidgetGlow(art, 27, 0, 68, "#8ed9ff40");
    drawWidgetGlow(art, 3, 0, 37, "#a4dfff4c");
    art.restore();

    oval(art, -7, 57, 63, 9, "#251e29a6");
    box(art, -53, 33, 19, 23, 4, "#3c2b30");
    box(art, 25, 29, 20, 25, 4, "#3c2b30");

    art.strokeStyle = "#796669";
    art.lineWidth = 3.5;
    art.lineCap = "round";
    art.beginPath();
    art.moveTo(-12, -41);
    art.lineTo(-37, -72);
    art.moveTo(-12, -41);
    art.lineTo(12, -76);
    art.stroke();
    oval(art, -37, -72, 3, 3, "#a28880");
    oval(art, 12, -76, 3, 3, "#a28880");

    trace(art, [[19, -53], [43, -62], [59, -45], [58, 19], [32, 40], [19, -16]]);
    art.fillStyle = "#624542";
    art.fill();
    art.strokeStyle = "#332630";
    art.lineWidth = 4;
    art.lineJoin = "round";
    art.stroke();

    trace(art, [[-60, -37], [-16, -56], [43, -62], [55, -48], [5, -42]]);
    art.fillStyle = "#846054";
    art.fill();
    art.stroke();
    art.beginPath();
    art.moveTo(49, -42);
    art.quadraticCurveTo(52, -14, 51, 18);
    art.strokeStyle = "#4d373b";
    art.lineWidth = 2;
    art.stroke();

    art.beginPath();
    art.moveTo(-57, -40);
    art.lineTo(17, -53);
    art.quadraticCurveTo(33, -56, 37, -42);
    art.lineTo(43, 28);
    art.quadraticCurveTo(42, 41, 27, 43);
    art.lineTo(-53, 43);
    art.quadraticCurveTo(-69, 43, -70, 28);
    art.lineTo(-70, -26);
    art.quadraticCurveTo(-69, -37, -57, -40);
    art.closePath();
    art.fillStyle = "#956755";
    art.fill();
    art.strokeStyle = "#332630";
    art.lineWidth = 4;
    art.stroke();
    box(art, -56, -28, 79, 59, 9, "#6b4c46");
    for (let row = 0; row < 5; row++) box(art, -45, -19 + row * 6, 56, 2.5, 1, "#3b2e35");
    box(art, -22, 16, 26, 7, 2, "#49353a");
    oval(art, -13, 20, 1.4, 1.4, "#ab8270");
    oval(art, -7, 20, 1.4, 1.4, "#ab8270");

    retroTelevisionSprites.set(document, sprite);
  }
  ctx.drawImage(sprite, -80, -225, 364, 299);
}

const christmasSprites = new WeakMap();

function drawChristmasLights(ctx) {
  const document = ctx.canvas.ownerDocument;
  let sprite = christmasSprites.get(document);
  if (!sprite) {
    sprite = document.createElement("canvas");
    sprite.width = 1440;
    sprite.height = 244;
    const art = sprite.getContext("2d");
    art.scale(2, 2);
    art.beginPath();
    art.moveTo(10, 12);
    art.quadraticCurveTo(360, 100, 710, 12);
    art.lineWidth = 4.5;
    art.strokeStyle = "#1c2925";
    art.stroke();
    art.lineWidth = 1.4;
    art.strokeStyle = "#5b7461";
    art.stroke();

    const colors = ["#ff5366", "#ffd26a", "#64efa7", "#73bcff", "#ef91ff"];
    for (let index = 0; index < 15; index++) {
      const progress = (index + .5) / 15;
      const x = 10 + 700 * progress;
      const y = 12 + 176 * progress * (1 - progress);
      const color = colors[index % colors.length];
      art.save();
      art.translate(x, y);
      art.rotate((progress - .5) * .53);
      const glow = art.createRadialGradient(0, 16, 3, 0, 16, 28);
      glow.addColorStop(0, color + "9a");
      glow.addColorStop(1, color + "00");
      oval(art, 0, 16, 28, 28, glow);
      box(art, -4, -1, 8, 10, 2, "#334235");
      oval(art, 0, 15, 5.8, 9.2, color);
      oval(art, -1.5, 13, 2, 4.4, "#fff8dfb8");
      art.restore();
    }
    christmasSprites.set(document, sprite);
  }
  ctx.drawImage(sprite, -360, -61, 720, 122);
}

function drawCheems(ctx, now, widget, clock, video, musicLevel) {
  const ink = "#492b23", cream = "#fff0cc", honey = "#e5a147";
  function fur(path, fill, outline = true) {
    const shape = new Path2D(path);
    ctx.fillStyle = fill;
    ctx.fill(shape);
    if (outline) ctx.stroke(shape);
  }
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.strokeStyle = ink;
  ctx.lineWidth = 3;
  oval(ctx, 0, 83, 86, 9, "#23130f44");
  // Curled tail, hunch and folded hind leg.
  fur("M39 48 C80 60 87 15 65 20 C90 1 104 76 45 77Z", cream);
  fur("M-45 -27 Q-57 8 -44 54 Q-53 61 -65 69 Q-74 83 -44 81 L42 81 C82 77 73 22 36 1 L0 -32Z", honey);
  fur("M-43 -18 Q-58 15 -33 55 L-57 71 Q-68 80 -44 79 L24 78 Q47 36 7 -21Z", cream, false);
  fur("M55 65 C66 29 25 20 15 51 L4 71 C-25 67 -31 87 -4 86 L40 82 Q56 79 55 65", "#cf8037");
  fur("M-9 10 Q-9 48 -30 72 C-46 75 -43 89 -17 88 Q-4 88 12 40", cream);
  const nod = ease(musicLevel) * (.5 - .5 * Math.cos(now * 2 * Math.PI / 720));
  ctx.translate(0, 5 * nod);
  ctx.rotate(-.11 - .085 * nod);
  fur("M-61 -42 Q-67 -69 -60 -84 Q-52 -91 -31 -69 Q-14 -74 3 -67 Q27 -90 30 -77 L30 -45 C52 -1 5 18 -35 7 Q-84 -1 -61 -42Z", honey);
  fur("M-56 -53 L-57 -76 L-43 -64Z M12 -61 L24 -73 L23 -50Z", "#994e30", false);
  fur("M-63 -25 Q-46 -34 -30 -25 Q-14 -18 5 -32 Q23 -43 33 -27 Q29 6 -21 7 Q-65 6 -63 -25", cream, false);
  oval(ctx, -50, -44, 6, 3, cream);
  oval(ctx, -12, -44, 8, 3, cream);
  fur("M-58 -35 Q-52 -39 -45 -34 Q-52 -30 -58 -35Z M-23 -34 Q-14 -40 -6 -35 Q-14 -29 -23 -34Z", ink);
  oval(ctx, -40, -23, 9, 6, "#291f20");
  oval(ctx, -43, -25, 3, 1.4, "#fff9");
  ctx.stroke(new Path2D("M-40 -18 Q-36 -8 -19 -15 M-40 -18 Q-42 -13 -49 -15"));
}

function drawCat(ctx, now, widget, clock, video, musicLevel) {
  const ink = "#292637", grey = "#9394a1", dark = "#626374", white = "#fffdf6";
  const t = now + (widget.phase ?? 0);
  const beat = ease(musicLevel) * (.5 - .5 * Math.cos(now * Math.PI / 360));
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.lineWidth = 3;
  ctx.strokeStyle = ink;
  function fur(path, color, outline = true) {
    const shape = new Path2D(path);
    ctx.fillStyle = color;
    ctx.fill(shape);
    if (outline) ctx.stroke(shape);
  }
  oval(ctx, 0, 83, 84, 9, "#241d3144");
  ctx.save();
  ctx.translate(39, 66);
  ctx.rotate(.11 * Math.sin(t / 510));
  fur("M-5 -6 C39 0 9 -61 30 -74 C43 -82 51 -68 42 -59 C32 -45 61 23 -5 13Z", grey);
  fur("M23 -62 Q26 -79 38 -75 Q51 -70 40 -57Z", white, false);
  fur("M21 -49 L38 -45 L39 -37 L21 -41Z M21 -27 L39 -23 L38 -14 L20 -19Z", dark, false);
  ctx.restore();
  fur("M-46 -7 Q-53 28 -40 63 Q-67 88 -23 82 L39 82 C72 73 57 23 16 -12Z", grey);
  fur("M-39 -7 Q-56 29 -30 77 L2 77 Q20 30 8 -9Z", white, false);
  fur("M48 64 C57 34 19 24 13 59 L5 72 Q-13 72 -8 83 L33 83", grey);
  fur("M-40 41 L-43 68 C-63 73 -53 88 -27 84 L-17 52 M-20 43 L-17 69 C-35 79 -22 90 1 85 Q10 81 12 44", white);
  ctx.translate(-17, -35 + 4 * beat + 1.4 * Math.sin(t / 670));
  ctx.rotate(-.055 - .09 * beat);
  fur("M-51 -10 Q-56 -55 -47 -52 L-20 -36 Q0 -41 19 -36 L48 -52 Q54 -50 50 -12 C72 54 -70 54 -51 -10Z", grey);
  fur("M-46 -20 L-46 -44 L-27 -31Z M28 -31 L45 -44 L45 -19Z", "#f1adad", false);
  fur("M-17 -35 L-12 -22 L-8 -37 L-2 -37 L3 -19 L9 -36 L15 -35 L11 -22 L23 -34 Q2 -39 -17 -35", dark, false);
  fur("M-49 4 Q-18 14 -5 -15 Q6 12 50 4 C43 42 -40 45 -49 4", white, false);
  const open = Math.min(1, Math.abs(t % 3850 - 1900) / 92);
  for (const x of [-26, 18]) {
    ctx.save();
    ctx.translate(x, -5);
    ctx.scale(1, .08 + .92 * open);
    oval(ctx, 0, 0, 12, 13, ink);
    oval(ctx, 0, 0, 10, 11, "#4fc485");
    oval(ctx, 0, 4, 8, 6, "#bcf178");
    oval(ctx, -4, 0, 5, 10, ink);
    oval(ctx, -1, -5, 3, 3, white);
    ctx.restore();
  }
  ctx.lineWidth = 2;
  fur("M-10 9 Q-4 6 2 9 L-4 15Z", "#f698a0");
  ctx.stroke(new Path2D("M-4 15 Q-9 23 -16 16 M-4 15 Q2 23 8 16 M-34 12 L-64 7 M-33 17 L-61 22 M28 12 L60 7 M28 17 L58 23"));
}

import { drawNeon } from "../neon-sign.mjs";

function drawSign(ctx, now, widget) {
  drawNeon(ctx, widget, -200, -60, 400, 120, now);
}

const sceneProps = {
  neon: { width: 400, height: 120, draw: drawSign },
  neon2: { width: 400, height: 120, draw: drawSign },
  cat: { width: 186, height: 198, draw: drawCat },
  cat2: { width: 186, height: 198, draw: drawCat },
  cheems: { width: 186, height: 188, draw: drawCheems },
  christmas: { width: 720, height: 122, draw: drawChristmasLights },
  carpet: { width: 446, height: 112, draw: drawCarpetWidget },
  fireplace: { width: 186, height: 145, draw: drawFireplaceWidget },
  coffee: { width: 142, height: 156, draw: drawCoffeeWidget },
  candle: { width: 142, height: 156, draw: drawCandleWidget },
  television: { width: 142, height: 156, draw: drawTelevisionWidget },
  retroTV: { width: 158, height: 164, draw: drawRetroTelevision },
  timer: { width: 191, height: 95, draw: drawTimerWidget },
  wheel: { width: 212, height: 252, draw: drawWheelWidget },
  counter: { width: 191, height: 95, draw: drawCounterWidget }
};

const backgroundProps = ["carpet", "christmas", "cat", "cat2", "cheems"];
const defaultLayerOrder = [...backgroundProps, "avatar",
  ...Object.keys(sceneProps).filter((name) => !backgroundProps.includes(name)), "text", "ticker"];

export function sceneLayerOrder(order) {
  if (!Array.isArray(order)) return defaultLayerOrder;
  const existing = order.filter((name) => defaultLayerOrder.includes(name));
  existing.unshift(...backgroundProps.filter((name) => name !== "cheems" && !existing.includes(name)));
  if (!existing.includes("cheems")) {
    const avatar = existing.indexOf("avatar");
    existing.splice(avatar < 0 ? existing.length : avatar, 0, "cheems");
  }
  return [...new Set([...existing, ...defaultLayerOrder])];
}

function widgetBounds(name, sceneWidth, sceneHeight, widget, baseWidth, baseHeight, margin = 0) {
  const widthScale = (name === "ticker" ? widget.width : widget.widthScale ?? 100) / 100;
  const heightScale = (name === "ticker" ? widget.height : widget.heightScale ?? 100) / 100;
  const width = Math.min(baseWidth * widthScale, sceneWidth - margin * 2);
  const height = Math.min(baseHeight * heightScale, sceneHeight - margin * 2);
  const travelX = sceneWidth - width - margin * 2;
  const travelY = sceneHeight - height - margin * 2;
  return { name, width, height, baseWidth, baseHeight, margin, travelX, travelY,
    left: margin + travelX * widget.x / 100, top: margin + travelY * widget.y / 100 };
}

function drawSceneProp(ctx, width, height, name, widget, now, clock, televisionVideo, avatarX, musicLevel) {
  const prop = sceneProps[name];
  const unit = Math.min(width, height) / 680;
  const margin = unit * 12;
  const scale = unit * widget.size / 100;
  const bounds = widgetBounds(name, width, height, widget, prop.width * scale, prop.height * scale, margin);
  ctx.save();
  ctx.translate(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
  const facing = name === "retroTV" && widget.x > avatarX ? -1 : 1;
  ctx.scale(facing * (widget.flipX ? -1 : 1) * bounds.width / prop.width,
    (widget.flipY ? -1 : 1) * bounds.height / prop.height);
  prop.draw(ctx, now, widget, clock, televisionVideo, musicLevel);
  ctx.restore();
  return bounds;
}

function drawSceneText(ctx, width, height, text) {
  if (!text.text.trim()) return;
  const unit = Math.min(width, height) / 680;
  const margin = unit * 12;
  ctx.save();
  const font = unit * 28 * text.size / 100;
  const padding = font * .52;
  const maxWidth = Math.min(width * .83, font * 24) - padding * 2;
  const lines = [];
  ctx.font = `650 ${font}px "Segoe UI", system-ui, sans-serif`;
  for (const paragraph of text.text.trim().split(/\r?\n/)) {
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const joined = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(joined).width > maxWidth) {
        lines.push(line);
        line = word;
      } else {
        line = joined;
      }
    }
    lines.push(line);
  }
  const lineHeight = Math.min(font * 1.23, (height - margin * 2 - padding * 2) / lines.length);
  const panelWidth = Math.min(maxWidth, Math.max(...lines.map((line) => ctx.measureText(line).width))) + padding * 2;
  const panelHeight = lines.length * lineHeight + padding * 2;
  const bounds = widgetBounds("text", width, height, text, panelWidth, panelHeight, margin);
  ctx.translate(bounds.left, bounds.top);
  ctx.scale(bounds.width / panelWidth, bounds.height / panelHeight);
  box(ctx, 0, 0, panelWidth, panelHeight, padding * .6, "#291e27ed");
  box(ctx, 0, padding * .5, Math.max(2, unit * 3), panelHeight - padding, unit * 2, "#e7ab75");
  ctx.fillStyle = "#fff1dc";
  ctx.font = `650 ${Math.min(font, lineHeight * .82)}px "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  lines.forEach((line, index) => ctx.fillText(line, padding, padding + lineHeight * (index + .5), panelWidth - padding * 2));
  ctx.restore();
  return bounds;
}

const characterBounds = {
  potaje: { left: 15, top: 255, width: 402, height: 400 },
  "bunuelo-celestial": { left: 25, top: 154, width: 380, height: 442 },
  route: { left: 66, top: 168, width: 304, height: 425 },
  robot: { left: 45, top: 191, width: 350, height: 433 },
  "kilometro-12": { left: 64, top: 140, width: 308, height: 631 }
};

// Keep lettering readable in the local coordinates of the sign or costume.
const mirroredCharacters = new WeakMap();
function orientLettering(ctx, centerY) {
  const position = mirroredCharacters.get(ctx);
  if (!position) return;
  ctx.translate(0, centerY);
  ctx.scale(position.flipX ? -1 : 1, position.flipY ? -1 : 1);
  ctx.translate(0, -centerY);
}

function drawCharacter(ctx, width, height, avatarHeight, face, hands, character, now, reaction, position, celestial) {
  const potaje = bunuelos.get(character);
  const street = character === "kilometro-12";
  const framingCenterY = street ? 352 : 357;
  const scale = potaje ? Math.min(width / 432, height / 768) : Math.min(width / 515, avatarHeight / (street ? 722 : 568));
  const originX = width / 2 - (potaje ? 216 : 218) * scale;
  const originY = potaje ? (height - 768 * scale) / 2 : avatarHeight / 2 - framingCenterY * scale;
  const box = characterBounds[character] ?? (potaje ? characterBounds.potaje : characterBounds.robot);
  const travelX = Math.max(width - box.width * scale, width * .25);
  const travelY = Math.max(height - box.height * scale, height * .25);
  const offsetX = travelX * ((position?.x ?? 50) - 50) / 100;
  const offsetY = travelY * ((position?.y ?? 50) - 50) / 100;
  // Keep the saved position and movement range independent of zoom.
  const zoom = (position?.size ?? 100) / 100;
  const x = originX + offsetX + (box.left + box.width / 2) * scale * (1 - zoom);
  const y = originY + offsetY + (box.top + box.height / 2) * scale * (1 - zoom);
  const drawScale = scale * zoom;
  const bounds = {
    name: "avatar", left: x + box.left * drawScale, top: y + box.top * drawScale,
    width: box.width * drawScale, height: box.height * drawScale, travelX, travelY
  };
  // The sofa belongs to the seated character. Its cushion is in local artwork coordinates.
  if (potaje && !potaje.floating) {
    bounds.seat = {
      x: x + (position?.flipX ? 329 : 103) * drawScale,
      y: y + (position?.flipY ? 354 : 556) * drawScale
    };
  }
  ctx.save();
  if (position?.flipX || position?.flipY) {
    mirroredCharacters.set(ctx, position);
    ctx.translate(position.flipX ? 2 * bounds.left + bounds.width : 0,
      position.flipY ? 2 * bounds.top + bounds.height : 0);
    ctx.scale(position.flipX ? -1 : 1, position.flipY ? -1 : 1);
  }
  ctx.translate(x, y);
  ctx.scale(drawScale, drawScale);
  // Fit the shared aura to the same local bounds as the avatar, before its layers.
  const power = celestial?.power;
  const palette = palettes[celestial?.appearance ?? power?.form];
  if ((!potaje || !palette) && power?.startedAt != null) {
    const strength = ease(clamp01((now - power.startedAt) / 950));
    ctx.save();
    ctx.translate(box.left + box.width / 2, box.top + box.height / 2);
    ctx.scale(box.width / 350, box.height / 480);
    ctx.translate(-215, -387);
    drawAura(ctx, now, strength, palette ?? palettes[1],
      celestial.effects ?? { aura: true, particles: true });
    ctx.restore();
  }
  if (potaje) {
    drawPotaje(ctx, stageReaction(reaction, face, [], character, now), now, potaje, celestial);
  } else {
    drawFramedCharacter(ctx, face, hands, character, now, reaction, framingCenterY, street, celestial?.layers);
  }
  mirroredCharacters.delete(ctx);
  ctx.restore();
  return bounds;
}

function drawFramedCharacter(ctx, face, hands, character, now, reaction, framingCenterY, street, layers) {
  const stage = stageReaction(reaction, face, hands, character, now);
  ctx.save();
  if (stage.zoom) {
    ctx.translate(218, framingCenterY);
    ctx.scale(stage.zoom, stage.zoom);
    ctx.translate(-218 - stage.face.x * (stage.zoom - 1) / 2,
      -framingCenterY - (stage.face.y - (street ? 18 : 0)) * (stage.zoom - 1) / 2);
  }
  if (stage.kind === "crash") {
    ctx.translate(218, 536 + stage.crashDrop);
    ctx.rotate(stage.crashAngle);
    ctx.translate(-218, -536);
  }
  drawAvatar(ctx, stage.face, stage.hands, character, now, stage, layers);
  ctx.restore();
  if (reaction) drawReactionAccents(ctx, stage);
}

export function renderAvatarWindow(ctx, face, hands, character = "route", now = 0, background, reaction, {
  transition, ticker, widgets, televisionVideo, sceneOwner = character, musicLevel = 0, celestial
} = {}) {
  const { width, height } = ctx.canvas;
  drawBackgroundTransition(ctx, width, height, background, transition, now, !!bunuelos.get(sceneOwner)?.room);
  const avatarHeight = ticker ? Math.round(height * .922) : height;
  const regions = [];
  const clock = Date.now();
  for (const name of sceneLayerOrder(widgets?.order)) {
    const widget = widgets?.[name];
    let region;
    if (name === "avatar") region = drawCharacter(ctx, width, height, avatarHeight, face, hands, character, now, reaction, widget, celestial);
    else if (name === "ticker" && ticker) region = drawTicker(ctx, width, height, ticker, now);
    else if (name === "text" && widget?.enabled) region = drawSceneText(ctx, width, height, widget);
    else if (sceneProps[name] && widget?.enabled) region = drawSceneProp(ctx, width, height, name, widget, now, clock, televisionVideo, widgets.avatar?.x ?? 50, musicLevel);
    if (region) regions.push(region);
  }
  return { width, height, regions };
}

function drawAvatar(ctx, face, hands, character, now, stage, layers) {
  const route = character === "route";
  const street = character === "kilometro-12";
  const headX = 218 + face.x;
  const headY = 359 + face.y - (route ? 13 + 5 * Math.sin(now / 450) : street ? 25 : 0);
  const cosYaw = Math.cos(face.yaw);
  const sinYaw = Math.sin(face.yaw);
  const cosPitch = Math.cos(face.pitch);
  const sinPitch = Math.sin(face.pitch);
  const cosRoll = Math.cos(face.roll);
  const sinRoll = Math.sin(face.roll);
  const torso = street ? streetTorsoPose(face, now) : null;
  drawPieces(ctx, layers?.back, now, stage, character, headX, headY);

  // Project the front panel, back panel, and side details from the same head space.
  function project(x, y, z) {
    const depth = z * cosYaw - x * sinYaw;
    return [x * cosYaw + z * sinYaw, y * cosPitch + depth * sinPitch];
  }

  function frontPlane(z) {
    ctx.transform(cosYaw, -sinYaw * sinPitch, 0, cosPitch, ...project(0, 0, z));
  }

  if (route) {
    ctx.save();
    ctx.translate(218 + face.x * .48, 573);
    ctx.scale(1, .14);
    const shadow = ctx.createRadialGradient(0, 0, 18, 0, 0, 126);
    shadow.addColorStop(0, "#11191377");
    shadow.addColorStop(1, "#11191300");
    oval(ctx, 0, 0, 126, 126, shadow);
    ctx.restore();
  } else if (!street) {
    oval(ctx, 219, 374, 173, 181, "#648064");
    oval(ctx, 219, 374, 151, 159, "#70916e");
    oval(ctx, 221, 601, 154, 21, "#111a1488");
  }

  ctx.save();
  ctx.lineCap = "round";
  for (const hand of hands) {
    const { side, x, y, angle, opacity = 1 } = hand;
    if (torso && hand.choreographed) {
      drawStreetReactionSleeve(ctx, torso, hand, (stage.cup || stage.gamepad || stage.laptop || stage.sign) ? "upper" : "whole");
      continue;
    }
    ctx.globalAlpha = opacity;
    let shoulderX = 218 + side * 103;
    let shoulderY = 513;
    if (route) {
      const [anchorX, anchorY] = project(side * 127, 114, -4);
      shoulderX = headX + face.scale * (anchorX * cosRoll - anchorY * sinRoll);
      shoulderY = headY + face.scale * (anchorX * sinRoll + anchorY * cosRoll);
    } else if (torso) {
      [shoulderX, shoulderY] = streetTorsoPoint(torso, side * 100, 21);
    }
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.quadraticCurveTo(shoulderX + side * 56, (y + shoulderY) / 2 + 3, x - 13 * Math.sin(angle), y + 13 * Math.cos(angle));
    ctx.strokeStyle = ink;
    ctx.lineWidth = street ? 37 : 17;
    ctx.stroke();
    ctx.strokeStyle = street ? jacket : "#9c5c42";
    ctx.lineWidth = street ? 27 : 9;
    ctx.stroke();
  }
  ctx.restore();

  if (torso) {
    drawStreetJacket(ctx, torso, headX, headY, face.scale, hands);
    drawStreetController(ctx, torso, hands);
    if (stage.cup || stage.gamepad || stage.laptop || stage.sign) {
      for (const hand of hands) {
        if (hand.choreographed) drawStreetReactionSleeve(ctx, torso, hand, "forearm");
      }
    }
  } else if (!route) {
    box(ctx, 86, 458, 264, 132, 63, "#733e33", ink);
    box(ctx, 108, 475, 219, 106, 49, "#af694a");
    box(ctx, 170, 512, 100, 21, 10, "#3b3026");
    box(ctx, 197, 509, 46, 27, 12, gold, ink);
  }
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(face.roll);
  ctx.scale(face.scale, face.scale);

  if (route) drawRouteSign(ctx, face, project, frontPlane);
  else if (street) drawStreetFace(ctx, face, project, frontPlane);
  else drawRobot(ctx, face, project, frontPlane, sinYaw, cosYaw, sinPitch, cosPitch);
  ctx.restore();
  drawPieces(ctx, layers?.front, now, stage, character, headX, headY);
  drawReactionProps(ctx, stage);
  for (const hand of hands) drawMitten(ctx, hand, street);
  drawLaptopLid(ctx, stage);
}

function streetTorsoPose(face, now) {
  const breath = Math.sin(now / 1000);
  const sway = Math.sin(now / 1500);
  const turn = face.yaw * .68;
  const lean = (face.x * .49 + 28 * Math.sin(turn) + 1.5 * sway) / 184;
  const shoulderLift = 2.8 * breath - face.y * .33 - 12 * face.pitch;
  const tilt = face.roll * .35 + turn * .075 + sway * .007;
  return {
    width: Math.cos(turn) * (1 + (face.scale - 1) * .32 + breath * .006),
    shoulderTilt: Math.max(-.1, Math.min(.1, tilt)),
    lean,
    height: 1.14 + shoulderLift / 184,
    x: 218 + face.x * .16 + lean * 184,
    y: 448 - shoulderLift
  };
}

function streetTorsoPoint(torso, x, y) {
  return [
    torso.x + x * torso.width - y * torso.lean,
    torso.y + x * torso.shoulderTilt + y * torso.height
  ];
}

function drawStreetReactionSleeve(ctx, torso, hand, part) {
  const { x, y, side, angle, opacity } = hand;
  const [shoulderX, shoulderY] = streetTorsoPoint(torso, side * 101, 24);
  const cuffX = x - 13 * Math.sin(angle);
  const cuffY = y + 13 * Math.cos(angle);
  const elbowX = mix(shoulderX, cuffX, .35) + side * 55;
  const elbowY = shoulderY + Math.min(111, Math.max(-53, (cuffY - shoulderY) * .53 + 42));
  const upperX = shoulderX + side * 38;
  const upperY = mix(shoulderY, elbowY, .5) + 8;
  const controlX = cuffX - 37 * Math.sin(angle);
  const controlY = cuffY + 37 * Math.cos(angle);
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [color, width] of [[ink, 45], [jacket, 36]]) {
    ctx.beginPath();
    if (part === "forearm") {
      ctx.moveTo(elbowX, elbowY);
    } else {
      ctx.moveTo(shoulderX, shoulderY);
      ctx.quadraticCurveTo(upperX, upperY, elbowX, elbowY);
    }
    if (part !== "upper") ctx.quadraticCurveTo(controlX, controlY, cuffX, cuffY);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  if (part !== "forearm") {
    for (const [amount, color] of [[.52, "#ffead4"], [.69, "#402a29"]]) {
      const fromX = mix(shoulderX, upperX, amount);
      const fromY = mix(shoulderY, upperY, amount);
      const toX = mix(upperX, elbowX, amount);
      const toY = mix(upperY, elbowY, amount);
      const cx = mix(fromX, toX, amount);
      const cy = mix(fromY, toY, amount);
      const dx = toX - fromX;
      const dy = toY - fromY;
      const distance = Math.hypot(dx, dy);
      ctx.beginPath();
      ctx.moveTo(cx - 14 * dy / distance, cy + 14 * dx / distance);
      ctx.lineTo(cx + 14 * dy / distance, cy - 14 * dx / distance);
      ctx.lineCap = "butt";
      ctx.strokeStyle = color;
      ctx.lineWidth = 6;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawStreetController(ctx, torso, hands) {
  const grippingSides = [-1, 1].map((side) => {
    const hand = hands.find((item) => item.side === side);
    return { side, opacity: hand ? hand.controllerGrip ?? 0 : 1 };
  }).filter(({ opacity }) => opacity > 0);
  if (grippingSides.length === 0) return;

  ctx.save();
  ctx.transform(torso.width, torso.shoulderTilt, -torso.lean, torso.height, torso.x, torso.y);
  ctx.translate(0, 185);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const { side, opacity } of grippingSides) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.scale(side, 1);
    trace(ctx, [[130, -48], [139, -29], [130, -7], [103, 9], [73, 17], [66, -7],
      [95, -21], [109, -45]]);
    ctx.fillStyle = jacket;
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4;
    ctx.stroke();
    trace(ctx, [[68, -7], [82, -13], [91, 13], [74, 17]]);
    ctx.fillStyle = "#382725";
    ctx.fill();
    oval(ctx, 66, 2, 15, 15, ink);
    oval(ctx, 65, 1, 13, 13, streetHand);
    ctx.restore();
  }

  ctx.globalAlpha = Math.max(...grippingSides.map(({ opacity }) => opacity));
  ctx.beginPath();
  ctx.moveTo(-27, -23);
  ctx.quadraticCurveTo(-45, -29, -58, -22);
  ctx.bezierCurveTo(-72, -14, -78, 6, -79, 23);
  ctx.quadraticCurveTo(-77, 35, -65, 33);
  ctx.quadraticCurveTo(-55, 32, -45, 19);
  ctx.quadraticCurveTo(-36, 10, -22, 12);
  ctx.lineTo(22, 12);
  ctx.quadraticCurveTo(36, 10, 45, 19);
  ctx.quadraticCurveTo(55, 32, 65, 33);
  ctx.quadraticCurveTo(77, 35, 79, 23);
  ctx.bezierCurveTo(78, 6, 72, -14, 58, -22);
  ctx.quadraticCurveTo(45, -29, 27, -23);
  ctx.closePath();
  const shell = ctx.createLinearGradient(-35, -25, 48, 32);
  shell.addColorStop(0, "#7cc967");
  shell.addColorStop(.48, "#479e4e");
  shell.addColorStop(1, "#24663d");
  ctx.fillStyle = shell;
  ctx.fill();
  ctx.strokeStyle = "#1b2720";
  ctx.lineWidth = 4.5;
  ctx.stroke();

  // The player sees the face buttons. The audience sees the back and shoulder triggers.
  ctx.beginPath();
  ctx.moveTo(-31, -18);
  ctx.quadraticCurveTo(0, -10, 31, -18);
  ctx.lineTo(40, -7);
  ctx.quadraticCurveTo(45, 5, 52, 20);
  ctx.quadraticCurveTo(38, 10, 25, 12);
  ctx.lineTo(-25, 12);
  ctx.quadraticCurveTo(-38, 10, -52, 20);
  ctx.quadraticCurveTo(-45, 5, -40, -7);
  ctx.closePath();
  ctx.fillStyle = "#23593a";
  ctx.fill();
  box(ctx, -16, -18, 32, 9, 4, "#336949");
  box(ctx, -7, -17, 14, 6, 3, "#18241f");
  box(ctx, -4, -15, 8, 2, 1, "#78978a");

  for (const side of [-1, 1]) {
    ctx.save();
    ctx.scale(side, 1);
    ctx.beginPath();
    ctx.moveTo(30, -22);
    ctx.quadraticCurveTo(41, -29, 56, -25);
    ctx.quadraticCurveTo(63, -22, 64, -14);
    ctx.quadraticCurveTo(55, -9, 39, -11);
    ctx.lineTo(33, -15);
    ctx.closePath();
    ctx.fillStyle = "#25322e";
    ctx.fill();
    ctx.strokeStyle = "#1b2720";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(36, -21);
    ctx.quadraticCurveTo(48, -24, 57, -21);
    ctx.moveTo(54, -4);
    ctx.quadraticCurveTo(63, 8, 64, 23);
    ctx.strokeStyle = "#ffffff38";
    ctx.lineWidth = 1.7;
    ctx.stroke();
    ctx.restore();
  }

  for (const { side, opacity } of grippingSides) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.scale(side, 1);
    ctx.translate(65, 10);
    ctx.rotate(-.4);
    box(ctx, -3, -8, 15, 24, 7, streetHand, ink);
    ctx.restore();
  }
  ctx.restore();
}

function drawStreetJacket(ctx, torso, headX, headY, scale, hands) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(headX - 25 * scale, headY + 52 * scale);
  ctx.lineTo(headX + 25 * scale, headY + 52 * scale);
  ctx.lineTo(...streetTorsoPoint(torso, 36, 4));
  ctx.lineTo(...streetTorsoPoint(torso, -36, 4));
  ctx.closePath();
  ctx.fillStyle = "#794632";
  ctx.fill();

  ctx.transform(torso.width, torso.shoulderTilt, -torso.lean, torso.height, torso.x, torso.y);
  const armRelease = (side) => hands.find((hand) => hand.side === side)?.release ?? 0;
  const jacketEdge = (side) => {
    const release = armRelease(side);
    return [[108, 12], [mix(137, 110, release), 63], [mix(145, 106, release), 118],
      [mix(132, 100, release), 161], [96, 185], [91, 285]].map(([x, y]) => [x * side, y]);
  };
  trace(ctx, [[-57, -13], [-29, 2], [29, 2], [57, -13], ...jacketEdge(1), ...jacketEdge(-1).reverse()]);
  const fabric = ctx.createLinearGradient(-105, 15, 113, 170);
  fabric.addColorStop(0, "#ff873f");
  fabric.addColorStop(.53, jacket);
  fabric.addColorStop(1, "#c33e1e");
  ctx.fillStyle = fabric;
  ctx.fill();
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.save();
  ctx.clip();
  for (const side of [-1, 1]) {
    ctx.save();
    ctx.globalAlpha = 1 - armRelease(side);
    ctx.scale(side, 1);
    trace(ctx, [[84, 80], [148, 101], [148, 112], [84, 92]]);
    ctx.fillStyle = "#ffead4";
    ctx.fill();
    trace(ctx, [[84, 98], [148, 119], [148, 129], [84, 110]]);
    ctx.fillStyle = "#402a29";
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Keep the number on a dark jersey panel between the orange sleeves.
  ctx.beginPath();
  ctx.moveTo(-100, 70);
  ctx.quadraticCurveTo(-73, 58, -23, 59);
  ctx.quadraticCurveTo(49, 59, 100, 49);
  ctx.lineTo(92, 150);
  ctx.quadraticCurveTo(75, 177, 0, 182);
  ctx.quadraticCurveTo(-72, 181, -94, 151);
  ctx.closePath();
  const panel = ctx.createLinearGradient(0, 49, 0, 184);
  panel.addColorStop(0, "#3c3231");
  panel.addColorStop(1, "#211b1d");
  ctx.fillStyle = panel;
  ctx.fill();
  ctx.strokeStyle = "#2b2020";
  ctx.lineWidth = 5;
  ctx.stroke();

  trace(ctx, [[-46, -5], [-25, 1], [25, 1], [46, -5], [22, 47], [0, 64], [-22, 47]]);
  ctx.fillStyle = "#292224";
  ctx.fill();
  trace(ctx, [[-57, -13], [-36, -9], [-21, 24], [0, 54], [-29, 43], [-62, 7]]);
  ctx.fillStyle = "#ff813b";
  ctx.fill();
  ctx.strokeStyle = "#a93d21";
  ctx.lineWidth = 3;
  ctx.stroke();
  trace(ctx, [[57, -13], [36, -9], [21, 24], [0, 54], [29, 43], [62, 7]]);
  ctx.fillStyle = "#f46529";
  ctx.fill();
  ctx.stroke();
  box(ctx, -4, 47, 8, 15, 2, "#fbba83");

  const digits = [
    [[-62, 88], [-44, 75], [-24, 75], [-24, 147], [-12, 147], [-12, 163],
      [-60, 163], [-60, 147], [-46, 147], [-46, 97], [-62, 104]],
    [[1, 85], [13, 75], [49, 75], [62, 87], [62, 112], [22, 135],
      [22, 146], [62, 146], [62, 163], [1, 163], [1, 127], [41, 103],
      [41, 93], [21, 93], [21, 103], [1, 103]]
  ];
  for (const digit of digits) {
    trace(ctx, digit);
    ctx.fillStyle = "#fc7433";
    ctx.strokeStyle = "#ffe6cc";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fill();
  }
  ctx.beginPath();
  ctx.moveTo(-74, 185);
  ctx.quadraticCurveTo(-67, 215, -72, 275);
  ctx.moveTo(74, 185);
  ctx.quadraticCurveTo(67, 215, 72, 275);
  ctx.strokeStyle = "#87341e70";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
}

function traceStreetVolume(ctx, project, rings) {
  const points = rings.flatMap(([y, width, depth, center, dip = 0]) =>
    streetAngles.map((angle) =>
      project(Math.sin(angle) * width, y + Math.cos(angle) * dip, center + Math.cos(angle) * depth))
  ).sort((a, b) => a[0] - b[0] || a[1] - b[1]);

  // The outline is the convex hull of the projected cross-sections.
  const outline = [];
  for (const edge of [points, points.slice().reverse()]) {
    const start = outline.length;
    for (const point of edge) {
      while (outline.length >= start + 2) {
        const a = outline[outline.length - 2];
        const b = outline[outline.length - 1];
        const cross = (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]);
        if (cross > 0) break;
        outline.pop();
      }
      outline.push(point);
    }
    outline.pop();
  }
  trace(ctx, outline);
}

function drawStreetFace(ctx, face, project, frontPlane) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = "#261d1c";
  ctx.lineWidth = 4.5;
  for (const side of [-1, 1]) {
    const [x, y] = project(side * 62, 4, -34);
    oval(ctx, x, y, 13, 22, "#332320");
    oval(ctx, x, y, 10, 18, skin);
    const [innerX, innerY] = project(side * 64, 4, -31);
    oval(ctx, innerX, innerY, 5, 10, "#774332");
    if (side < 0) oval(ctx, x - 2, y + 17, 3.8, 4.5, "#f4c376");
  }

  traceStreetVolume(ctx, project, streetHeadRings);
  const [faceX] = project(0, 18, 44);
  const complexion = ctx.createLinearGradient(faceX - 55, -46, faceX + 46, 63);
  complexion.addColorStop(0, "#bc7c57");
  complexion.addColorStop(.52, skin);
  complexion.addColorStop(1, "#79432f");
  ctx.fillStyle = complexion;
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.clip();
  for (const side of [-1, 1]) {
    const visibility = Math.max(0, Math.min(1, (0.62 - side * face.yaw) / .4));
    if (visibility === 0) continue;
    ctx.globalAlpha = visibility;
    trace(ctx, [
      project(side * 62, -15, -18), project(side * 53, 22, 5),
      project(side * 40, 53, 21), project(side * 25, 72, 29),
      project(side * 12, 79, 36), project(side * 16, 88, 12),
      project(side * 45, 74, -7), project(side * 57, 48, -14)
    ]);
    ctx.fillStyle = "#593b31";
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  trace(ctx, [[-54, -26, 28], [-29, -35, 44], [28, -35, 44], [55, -29, 25],
    [48, -9, 31], [21, -13, 46], [0, -11, 48], [-22, -8, 46], [-48, -5, 28]]
    .map(([x, y, z]) => project(x, y, z)));
  ctx.fillStyle = "#4d30294d";
  ctx.fill();
  for (const [side, angle] of [["left", -.54], ["right", .54]]) {
    const facing = Math.cos(face.yaw + angle);
    if (facing <= .18) continue;
    const point = project(Math.sin(angle) * 63, -7, Math.cos(angle) * 56 - 9);
    ctx.save();
    ctx.translate(...point);
    ctx.scale(Math.min(1, facing / .86), Math.cos(face.pitch));
    ctx.globalAlpha = Math.min(1, (facing - .18) / .30);
    drawStreetEye(ctx, face, side);
    ctx.restore();
  }

  ctx.save();
  frontPlane(42);
  drawStreetMouth(ctx, face);
  ctx.restore();
  ctx.restore();

  // Push the nose forward so it forms part of the profile when the head turns.
  const bridge = project(0, -18, 48);
  const tip = project(0, 15, 67);
  const noseLeft = project(-13, 20, 46);
  const noseRight = project(13, 20, 46);
  const septum = project(0, 24, 56);
  trace(ctx, [bridge, tip, noseRight, septum, noseLeft]);
  ctx.fillStyle = "#814831";
  ctx.fill();
  trace(ctx, [bridge, tip, septum, noseLeft]);
  ctx.fillStyle = "#be7d57";
  ctx.fill();
  const nearNostril = face.yaw > .22 ? -5 : face.yaw < -.22 ? 5 : -5;
  const [nostrilX, nostrilY] = project(nearNostril, 20, 57);
  oval(ctx, nostrilX, nostrilY, 2.8, 1.5, "#66392e");

  drawStreetHat(ctx, project, face.yaw);
  ctx.restore();
}

function drawStreetMouth(ctx, face) {
  // The lip and beard sit on the front of the rounded jaw. The far edge
  // moves inward as that side of the jaw turns away from the camera.
  const farEdge = 42 * Math.cos(1.48 * Math.abs(face.yaw));
  const leftEdge = face.yaw < 0 ? -farEdge : -42;
  const rightEdge = face.yaw > 0 ? farEdge : 42;
  ctx.beginPath();
  ctx.rect(leftEdge, 26, rightEdge - leftEdge, 58);
  ctx.clip();

  const mouthWidth = 14 + 12 * face.smile + 6 * face.stretch - 6 * face.round;
  const opening = (2 + 17 * face.jaw + 5 * face.round) * (1 - .55 * face.press);
  ctx.fillStyle = "#4b3029";
  trace(ctx, [[-19, 40], [-11, 33], [10, 33], [19, 39], [12, 37], [-8, 37]]);
  ctx.fill();
  const { middle, upper } = traceMouth(ctx, face, mouthWidth, 45, opening);
  ctx.fillStyle = "#392421";
  ctx.fill();
  if (opening > 5) {
    ctx.save();
    ctx.clip();
    box(ctx, -mouthWidth, upper, mouthWidth * 2, 5 + opening * .32, 2, "#edcea9");
    oval(ctx, 0, middle + opening * .52, mouthWidth * .52, opening * .23, "#aa6158");
    ctx.restore();
  }
  trace(ctx, [[-11, 66], [-3, 63], [10, 65], [6, 71], [-6, 71]]);
  ctx.fillStyle = "#56352d";
  ctx.fill();
}

function drawStreetEye(ctx, face, side) {
  const open = (1 - face.blink) * (1 - face[`${side}Squint`] * .7);
  const sign = side === "left" ? -1 : 1;
  ctx.scale(sign, 1);
  ctx.strokeStyle = "#3a261f";
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  const brow = -10 - face[`${side}Brow`] * 5;
  ctx.moveTo(-13, brow + face[`${side}Furrow`] * 5);
  ctx.quadraticCurveTo(-1, brow - 4, 13, brow);
  ctx.stroke();

  ctx.strokeStyle = "#3a251f";
  ctx.lineWidth = 1.7;
  if (face.blink >= closedBlink) {
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.quadraticCurveTo(1, 3, 14, -2);
    ctx.stroke();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.quadraticCurveTo(-3, -1 - 8 * open, 14, -2);
  ctx.quadraticCurveTo(3, 1 + 6 * open, -14, 0);
  ctx.closePath();
  ctx.fillStyle = "#d4b896";
  ctx.fill();
  ctx.save();
  ctx.clip();
  const pupil = sign * face.gaze * .34;
  oval(ctx, pupil, -.6, 5, 5.7, "#493021");
  oval(ctx, pupil, -.5, 2.9, 4.4, "#2a201e");
  oval(ctx, pupil - sign * 1.6, -2.2, 1, 1, "#e5c7a2");
  ctx.restore();
  ctx.stroke();
}

function drawStreetHat(ctx, project, yaw) {
  const [crownX] = project(0, -115, 20);
  const fabric = ctx.createLinearGradient(crownX - 66, -137, crownX + 46, -68);
  fabric.addColorStop(0, "#544b4d");
  fabric.addColorStop(1, "#302a2c");
  traceStreetVolume(ctx, project, streetHatCrown);
  ctx.fillStyle = fabric;
  ctx.fill();
  ctx.strokeStyle = "#221c1e";
  ctx.stroke();

  traceStreetVolume(ctx, project, streetHatBrim);
  ctx.fillStyle = "#30292c";
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = "#554a4e";
  ctx.lineWidth = 1.5;
  for (const [y, width, depth, dip] of [[-59, 75, 70, 3], [-50, 80, 74, 5]]) {
    const exposed = streetAngles.filter((angle) => Math.cos(angle + yaw) >= 0)
      .map((angle) => project(Math.sin(angle) * width, y + Math.cos(angle) * dip, Math.cos(angle) * depth - 13));
    exposed.sort((a, b) => a[0] - b[0]);
    ctx.beginPath();
    ctx.moveTo(...exposed[0]);
    for (const point of exposed.slice(1)) ctx.lineTo(...point);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRobot(ctx, face, project, frontPlane, sinYaw, cosYaw, sinPitch, cosPitch) {
  ctx.strokeStyle = ink;
  ctx.lineWidth = 8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(...project(-29, -101, 2));
  ctx.lineTo(...project(-55, -159, 2));
  ctx.moveTo(...project(12, -101, 2));
  ctx.lineTo(...project(44, -166, 2));
  ctx.stroke();
  oval(ctx, ...project(-55, -159, 2), 10, 10, gold);
  oval(ctx, ...project(44, -166, 2), 10, 10, mint);

  ctx.save();
  frontPlane(11);
  box(ctx, -157, -51, 43, 92, 15, "#9c5c42", ink);
  box(ctx, 114, -51, 43, 92, 15, "#9c5c42", ink);
  ctx.restore();

  drawDepth(ctx, project, shellContour, shellFront, shellBack, "#754332", "#b97d50");

  if (Math.abs(sinYaw) > .025) {
    const side = sinYaw > 0 ? -136 : 136;
    ctx.save();
    ctx.transform(sinYaw, cosYaw * sinPitch, 0, cosPitch, ...project(side, 0, 0));
    for (const y of [-24, -8, 8, 24]) box(ctx, -34, y, 52, 6, 3, "#513126");
    ctx.restore();
  }

  ctx.save();
  frontPlane(shellFront);
  box(ctx, -136, -110, 272, 215, 54, gold, ink);
  box(ctx, -116, -91, 232, 162, 40, "#33443b", ink);
  box(ctx, -105, -81, 210, 140, 34, "#22352d");
  for (const [side, x] of [["left", -44], ["right", 44]]) {
    const brow = face[`${side}Brow`];
    const eyeX = x + face.gaze * .45;
    ctx.strokeStyle = mint;
    ctx.lineWidth = 4;
    if (face.blink >= closedBlink) {
      ctx.beginPath();
      ctx.moveTo(eyeX - 17, -18);
      ctx.lineTo(eyeX + 17, -18);
      ctx.stroke();
    } else {
      const openness = (1 - face.blink) * (1 - face[`${side}Squint`] * .53);
      oval(ctx, eyeX, -18, 17, 2 + 19 * openness, mint);
    }
    traceBrow(ctx, eyeX, -46 - brow * 9, 12, face[`${side}Furrow`]);
    ctx.stroke();
  }

  const halfWidth = 13 + 18 * face.smile + 12 * face.stretch + 5 * face.frown - 7 * face.round;
  const opening = (1.8 + 22 * face.jaw + 5 * face.round) * (1 - face.press * .53);
  traceMouth(ctx, face, halfWidth, 32, opening);
  ctx.fillStyle = mint;
  ctx.fill();
  oval(ctx, 0, 88, 5, 5, "#6b4935");
  oval(ctx, -17, 88, 5, 5, "#6b4935");
  oval(ctx, 17, 88, 5, 5, "#6b4935");
  ctx.restore();
}

function drawRouteSign(ctx, face, project, frontPlane) {
  const front = 15;
  drawDepth(ctx, project, routeContour, front, -12, "#61431e", "#b67a23");
  ctx.save();
  frontPlane(front);
  const enamel = ctx.createLinearGradient(-72, -164, 72, 174);
  enamel.addColorStop(0, "#ffdb57");
  enamel.addColorStop(.52, "#f9c934");
  enamel.addColorStop(1, "#f3b929");
  trace(ctx, routeContour);
  ctx.fillStyle = enamel;
  ctx.fill();
  ctx.strokeStyle = "#66421d";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = "#8847122b";
  for (const [x, y, size] of paintSpecks) ctx.fillRect(x, y, size * 1.8, size);
  ctx.scale(.968, .976);
  trace(ctx, routeContour);
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#fce278";
  ctx.stroke();
  ctx.restore();

  const red = "#a72517";
  const green = "#1d4b29";
  const dark = "#281c13";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  function lettering(text, x, y, fontSize, width, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.font = `${fontSize}px Impact, "Arial Black", sans-serif`;
    ctx.scale(width / ctx.measureText(text).width, 1);
    ctx.fillStyle = color;
    if (y < 100) orientLettering(ctx, -ctx.measureText(text).actualBoundingBoxAscent / 2);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  lettering("R-3", 0, -116, 40, 77, dark);
  lettering("SOACHA", 0, -55, 64, 271, red);
  lettering("COMPARTIR", 0, -17, 43, 276, dark);
  lettering("MATATIGRES", 0, 15, 36, 271, red);
  ctx.save();
  orientLettering(ctx, 132);
  lettering("A.", -117, 125, 29, 30, green);
  lettering("V.", -118, 159, 29, 31, green);
  lettering("1", -76, 160, 80, 49, green);
  lettering("ª", -41, 120, 33, 24, dark);
  lettering("AV. 1º MAYO", 55, 123, 26, 155, dark);
  lettering("APOGEO", 55, 157, 36, 147, red);

  ctx.restore();
  drawRouteEye(ctx, -53, face, "left", dark);
  drawRouteEye(ctx, 53, face, "right", dark);

  drawRouteMouth(ctx, face, dark);
  ctx.restore();
}
