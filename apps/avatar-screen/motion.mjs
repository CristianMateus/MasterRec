export const neutral = Object.freeze({
  roll: 0, yaw: 0, pitch: 0, x: 0, y: 0, scale: 1, gaze: 0,
  jaw: 0, round: 0, stretch: 0, smile: 0, skew: 0, frown: 0, press: 0,
  blink: 0, leftBrow: 0, rightBrow: 0,
  leftFurrow: 0, rightFurrow: 0, leftSquint: 0, rightSquint: 0
});

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));

export function voiceJaw(samples) {
  let power = 0;
  for (const sample of samples) power += sample * sample;
  const decibels = 10 * Math.log10(power / samples.length);
  return clamp((decibels + 45) / 25) ** 1.3;
}

export function measureFace(result, aspect) {
  const points = result.faceLandmarks[0];
  if (!points) return null;
  const scores = new Map(result.faceBlendshapes[0]?.categories.map(({ categoryName, score }) => [categoryName, score]));
  const score = (name) => scores.get(name) ?? 0;
  const distance = (a, b) => Math.hypot(
    points[a].x - points[b].x, (points[a].y - points[b].y) / aspect, points[a].z - points[b].z
  );
  const a = points[33];
  const b = points[263];
  const eyeX = b.x - a.x;
  const eyeY = (b.y - a.y) / aspect;
  const centerX = (a.x + b.x) / 2;
  const centerY = (a.y + b.y) / 2;
  const span = Math.max(.001, distance(33, 263));
  const eyeRun = Math.max(.001, Math.hypot(eyeX, eyeY));
  // Measure inner brow height perpendicular to the eye line so head roll does not change it.
  const browGap = (brow, eye) => (
    eyeX * (points[eye].y - points[brow].y) / aspect - eyeY * (points[eye].x - points[brow].x)
  ) / (eyeRun * span);
  const gap = distance(13, 14) / span;
  const leftSmile = score("mouthSmileLeft");
  const rightSmile = score("mouthSmileRight");
  const matrix = result.facialTransformationMatrixes?.[0]?.data;
  // MediaPipe serializes its pose matrix in column-major order.
  // Mirror yaw to match the existing selfie-style horizontal motion and roll.
  const yaw = matrix
    ? Math.atan2(matrix[2], Math.hypot(matrix[0], matrix[1]))
    : Math.atan2(a.z - b.z, Math.hypot(b.x - a.x, (b.y - a.y) / aspect));
  const pitch = matrix ? Math.atan2(matrix[6], matrix[10]) : 0;
  return {
    centerX, centerY, span,
    roll: -Math.atan2(eyeY, eyeX),
    yaw, pitch,
    // A physical look to the right moves the pupils to screen-right in the mirrored avatar.
    gaze: clamp(15 * (score("eyeLookOutRight") + score("eyeLookInLeft")
      - score("eyeLookInRight") - score("eyeLookOutLeft")), -15, 15),
    lookDown: Math.min(score("eyeLookDownLeft"), score("eyeLookDownRight")),
    jaw: clamp(Math.max((gap - .011) * 5.6, (score("jawOpen") - .022) * 1.57)),
    round: clamp(Math.max(score("mouthFunnel") * 1.35, score("mouthPucker") * 1.55)),
    stretch: clamp((score("mouthStretchLeft") + score("mouthStretchRight")) * .9),
    smile: clamp((leftSmile + rightSmile) * .72),
    skew: clamp(rightSmile - leftSmile, -1, 1),
    frown: (score("mouthFrownLeft") + score("mouthFrownRight")) / 2,
    press: (score("mouthPressLeft") + score("mouthPressRight")) / 2,
    leftBlink: clamp((score("eyeBlinkLeft") - .09) * 1.26),
    rightBlink: clamp((score("eyeBlinkRight") - .09) * 1.26),
    leftBrow: clamp(score("browOuterUpLeft") * 1.2 + score("browInnerUp") * .5),
    rightBrow: clamp(score("browOuterUpRight") * 1.2 + score("browInnerUp") * .5),
    leftFurrow: score("browDownLeft"), rightFurrow: score("browDownRight"),
    leftBrowGap: browGap(336, 362), rightBrowGap: browGap(107, 133),
    noseSneer: Math.max(score("noseSneerLeft"), score("noseSneerRight"))
  };
}

export function poseForAvatar(measured, center) {
  const yaw = clamp((measured.yaw - center.yaw) * 1.42, -.98, .98);
  const pitch = clamp((measured.pitch - center.pitch) * 1.18, -.64, .64);
  // Turning away or looking down can appear as a squint or furrow to the model.
  const eyeWeight = 1 - Math.max(
    clamp((Math.abs(yaw) - .18) / .26),
    clamp((Math.abs(pitch) - .12) / .23),
    clamp((measured.lookDown - center.lookDown - .15) / .26)
  );
  const leftBrowDown = Math.max(measured.leftFurrow - center.leftFurrow, 6 * (center.leftBrowGap - measured.leftBrowGap));
  const rightBrowDown = Math.max(measured.rightFurrow - center.rightFurrow, 6 * (center.rightBrowGap - measured.rightBrowGap));
  const bothBrows = Math.min(leftBrowDown, rightBrowDown);
  const press = clamp((measured.press - Math.min(center.press, .24) - .045) * 2.15);
  const noseWrinkle = clamp((measured.noseSneer - center.noseSneer - .12) * 3);
  // Require movement on both brows. A nose wrinkle can confirm a subtler furrow.
  const browIntent = Math.max(
    clamp((bothBrows - .16) / .14),
    clamp((bothBrows - .095) / .14) * noseWrinkle
  ) * eyeWeight;
  const leftFurrow = clamp((leftBrowDown - .07) / .19) * browIntent;
  const rightFurrow = clamp((rightBrowDown - .07) / .19) * browIntent;
  const furrow = (leftFurrow + rightFurrow) / 2;
  const frown = Math.max(
    clamp((measured.frown - Math.min(center.frown, .18) - .04) * 2.75),
    furrow * (.7 + press * .3)
  );
  const smile = clamp((measured.smile - Math.min(center.smile, .19) - .035) * 1.5) * (1 - Math.max(frown, furrow));
  // Either eye can trigger a full blink. Require more confidence when looking away.
  const blink = Math.max(measured.leftBlink, measured.rightBlink) >= .5 + .14 * (1 - eyeWeight) ? 1 : 0;
  return {
    x: clamp((center.centerX - measured.centerX) * 215, -47, 47),
    y: clamp((measured.centerY - center.centerY) * 180, -36, 36),
    scale: clamp(1 + (measured.span / center.span - 1) * .37, .84, 1.18),
    roll: clamp(measured.roll - center.roll, -.6, .6),
    yaw, pitch,
    gaze: measured.gaze,
    jaw: measured.jaw, round: measured.round, stretch: measured.stretch,
    smile, skew: measured.skew * (1 - frown), frown, press,
    blink,
    leftBrow: measured.leftBrow * (1 - leftFurrow) * eyeWeight,
    rightBrow: measured.rightBrow * (1 - rightFurrow) * eyeWeight,
    leftFurrow, rightFurrow,
    leftSquint: leftFurrow * .76, rightSquint: rightFurrow * .76
  };
}

export function createBlinkFilter() {
  const minimumOpenTime = 700;
  let wasClosed = false;
  let acceptedBlink = 0;
  let nextBlinkAt = -Infinity;

  return (blink, now) => {
    if (!blink) {
      if (acceptedBlink) nextBlinkAt = now + minimumOpenTime;
      acceptedBlink = 0;
    } else if (!wasClosed && now >= nextBlinkAt) {
      acceptedBlink = 1;
    }
    // A rejected closure must reopen before it can trigger another blink.
    wasClosed = Boolean(blink);
    return acceptedBlink;
  };
}

export function smoothFace(face, target, elapsed, poseSmoothing = 72) {
  const poseWeight = -Math.expm1(-elapsed / poseSmoothing);
  const profile = clamp((Math.max(Math.abs(face.yaw), Math.abs(target.yaw)) - .24) / .37);
  // Height, size, and tilt fluctuate more when fewer landmarks are visible.
  const profileWeight = -Math.expm1(-elapsed / (poseSmoothing + 165 * profile));
  const mouthWeight = -Math.expm1(-elapsed / (target.jaw > face.jaw ? 26 : 41));
  const browWeight = -Math.expm1(-elapsed / 84);
  for (const key of ["x", "yaw", "pitch", "gaze"]) {
    face[key] += (target[key] - face[key]) * poseWeight;
  }
  for (const key of ["y", "scale", "roll"]) {
    face[key] += (target[key] - face[key]) * profileWeight;
  }
  for (const key of ["jaw", "round", "stretch", "smile", "skew", "frown", "press"]) {
    face[key] += (target[key] - face[key]) * mouthWeight;
  }
  for (const key of ["leftBrow", "rightBrow", "leftFurrow", "rightFurrow", "leftSquint", "rightSquint"]) {
    face[key] += (target[key] - face[key]) * browWeight;
  }
  // Close on the detected frame so a brief blink can still reach full closure.
  face.blink = target.blink ? 1 : face.blink * Math.exp(-elapsed / 25);
}

export function measureHands(result, reference, aspect, previous) {
  if (!reference) return [];
  const { centerX, centerY, span } = reference;
  const faceHeight = Math.max(.075, span * aspect);
  const shoulderLine = Math.min(.88, centerY + faceHeight * 1.38);
  const hands = [];
  for (const [index, points] of result.landmarks.entries()) {
    const wrist = points[0];
    const middle = points[9];
    const palmY = (wrist.y + middle.y) / 2;
    if (palmY > shoulderLine || wrist.x < 0 || wrist.x > 1 || wrist.y < 0 || wrist.y > 1) continue;

    const name = result.handedness?.[index]?.[0]?.categoryName;
    const side = name ? (name === "Left" ? -1 : 1) : (wrist.x >= centerX ? -1 : 1);
    const distance = (a, b) => Math.hypot(
      points[a].x - points[b].x, (points[a].y - points[b].y) / aspect, points[a].z - points[b].z
    );
    const extension = (base) => {
      const length = distance(base, base + 1) + distance(base + 1, base + 2) + distance(base + 2, base + 3);
      return clamp((distance(base, base + 3) / Math.max(length, .001) - .47) / .45);
    };
    const hand = {
      side,
      x: clamp(218 + 94 * (centerX - wrist.x) / span, 48, 385),
      y: clamp(399 + 107 * (wrist.y - centerY) / faceHeight, 222, 523),
      angle: Math.atan2(wrist.x - middle.x, (wrist.y - middle.y) / aspect),
      thumb: extension(1),
      index: extension(5),
      middle: extension(9),
      outer: (extension(13) + extension(17)) / 2
    };
    const last = previous.find((item) => item.side === side);
    if (last) {
      for (const key of ["x", "y", "thumb", "index", "middle", "outer"]) {
        hand[key] = last[key] + (hand[key] - last[key]) * .67;
      }
      const delta = hand.angle - last.angle;
      hand.angle = last.angle + Math.atan2(Math.sin(delta), Math.cos(delta)) * .67;
    }
    hands.push(hand);
  }
  return hands;
}
