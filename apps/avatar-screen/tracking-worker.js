let vision;
let faceDetector;
let handDetector;
let loadingHands;
let measureFace;

self.addEventListener("message", async ({ data }) => {
  if (data.type === "init") {
    try {
      const { visionUrl, modelUrl } = data;
      const [module, motion] = await Promise.all([
        import(`${visionUrl}/vision_bundle.mjs`),
        import("./motion.mjs")
      ]);
      const fileset = await module.FilesetResolver.forVisionTasks(`${visionUrl}/wasm`);
      vision = { HandLandmarker: module.HandLandmarker, fileset };
      measureFace = motion.measureFace;
      faceDetector = await module.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: modelUrl },
        runningMode: "VIDEO",
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true
      });
      self.postMessage({ type: "ready" });
    } catch (error) {
      self.postMessage({ type: "failed", message: String(error) });
    }
    return;
  }

  if (data.type === "hands") {
    if (loadingHands) return;
    try {
      loadingHands = true;
      handDetector ??= await vision.HandLandmarker.createFromOptions(vision.fileset, {
        baseOptions: { modelAssetPath: data.modelUrl },
        runningMode: "VIDEO",
        numHands: 2
      });
      self.postMessage({ type: "hands-ready" });
    } catch (error) {
      self.postMessage({ type: "hands-error", message: String(error) });
    } finally {
      loadingHands = false;
    }
    return;
  }

  const { frame, now, session, trackHands } = data;
  try {
    const aspect = frame.width / frame.height;
    const measured = measureFace(faceDetector.detectForVideo(frame, now), aspect);
    let handLandmarks;
    let handError;
    if (trackHands && handDetector) {
      try {
        const result = handDetector.detectForVideo(frame, now);
        handLandmarks = { landmarks: result.landmarks, handedness: result.handedness };
      } catch (error) {
        handError = String(error);
        handDetector.close();
        handDetector = undefined;
      }
    }
    self.postMessage({ type: "frame", session, now, aspect, measured, handLandmarks, handError });
  } catch (error) {
    self.postMessage({ type: "failed", message: String(error) });
  } finally {
    frame.close();
  }
});
