import { editorFrame, faceCoordinates, serializeEditorFace, readSavedFrame, templateRevision } from "../src/lib/faceCoordinates";
import { getPlacementsForGarment } from "../src/lib/printPlacementConfig";

async function testSamsungCoordinates() {
  console.log("=== TESTING SAMSUNG COORDINATES ===");

  const samsungPrintArea = {
    id: "front",
    name: "FRONT",
    left: 331.08,
    top: 119.31,
    width: 345.56,
    height: 765.97,
    nativeWidth: 1000,
    nativeHeight: 1000,
    physicalWidthCm: 7.5,
    physicalHeightCm: 16.62,
    targetDPI: 300,
    printMethod: "Sublimation",
    bleed: 0,
    safeMarginMm: 2,
    outputBleedMm: 0,
    mirrorHorizontal: false,
    mirrorMode: "NONE",
    mirrorByMethod: {
      DTF: "NONE",
      Sublimation: "NONE"
    },
    offsetFromCollarCm: 0
  };

  const effectiveStudioConfig: any = {
    productType: "phone_cases",
    garmentType: "phone_case",
    allowedPlacements: ["phone_full_back", "phone_lower_badge"],
    defaultPlacementId: "phone_full_back",
    faces: {
      front: {
        name: "FRONT",
        enabled: true,
        printArea: samsungPrintArea,
      }
    }
  };

  const rev = await templateRevision(effectiveStudioConfig);
  console.log("Calculated revision:", rev);

  const frame = editorFrame("front", false, 1000, 1000, rev, null);
  console.log("editorFrame with null loaded:", frame);

  const coords = faceCoordinates(frame!, effectiveStudioConfig, "phone_case", "phone_case", ["phone_full_back"], false, "Sublimation");
  console.log("faceCoordinates result:", coords ? "SUCCESS" : "NULL");
  if (!coords) {
    console.log("faceCoordinates returned null!");
  } else {
    console.log("Coords:", JSON.stringify(coords, null, 2));
  }

  // Now test serializeEditorFace
  const rawJson = {
    version: "5.3.0",
    objects: [
      {
        type: "rect",
        name: "user_box",
        left: 400,
        top: 300,
        width: 100,
        height: 100,
      }
    ]
  };

  const serialized = serializeEditorFace(
    rawJson,
    {
      face: "front",
      panorama: false,
      nativeWidth: 1000,
      nativeHeight: 1000,
      canvasWidth: 1000,
      canvasHeight: 1000,
    },
    {
      revision: rev,
      config: effectiveStudioConfig,
      family: "phone_case",
      garment: "phone_case",
      selected: ["phone_full_back"],
      free: false,
      method: "Sublimation",
    }
  );

  console.log("Serialized coordinates present?", Boolean(serialized.coordinates));
  const readFrame = readSavedFrame(serialized);
  console.log("readSavedFrame:", readFrame);
}

testSamsungCoordinates().catch(console.error);
