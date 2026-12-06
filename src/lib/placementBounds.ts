import type { PlacementSpec } from "./printPlacementConfig";
import { fitAspectIntegerRect } from "./coordinateMapping";
import { computePhoneCaseLowerBadgeRect } from "./phoneCaseGeometry";

// Both the editor and checkout resolve a placement in the same native mockup coordinates.
export function placementBounds(
  spec: PlacementSpec,
  config: any,
  family: string,
  resolvedFace: string,
  nw: number,
  nh: number,
  panorama: boolean,
) {
  const box = spec.canvasBox;
  const rawX = (box.leftPercent / 100) * nw;
  const rawY = (box.topPercent / 100) * nh;
  const rawW = (box.maxWidthPercent / 100) * nw;
  const rawH = (box.maxHeightPercent / 100) * nh;

  // Physical dimensions from spec (e.g. 30x40 cm for full front, 23x9.5 cm for mug wrap)
  const recW = spec.dimensions?.recommended?.widthCm || 30;
  const recH = spec.dimensions?.recommended?.heightCm || 40;

  let fabricLeft: number;
  let fabricTop: number;
  let fabricWidth: number;
  let fabricHeight: number;
  let calibratedWidthCm: number | undefined;
  let calibratedHeightCm: number | undefined;

  // 0. Unwrapped 23x9.5 Panoramic Mug Sheet Workspace (1:1 coordinate fidelity = 80 px/cm)
  if (panorama && spec.id === "mug_full_wrap") {
    return {
      fabricLeft: 0,
      fabricTop: 0,
      fabricWidth: 1840,
      fabricHeight: 760,
      calibratedWidthCm: recW,
      calibratedHeightCm: recH,
    };
  }

  // 1. Highest priority: Admin-calibrated placement rectangle (with face-aware Mug overrides)
  const calibratedMap = config?.calibratedPlacements as
    | Record<string, any>
    | undefined;
  let calibrated = calibratedMap?.[spec.id];
  if (family === "mug" && calibratedMap) {
    if (
      spec.id === "mug_full_wrap" &&
      resolvedFace === "back" &&
      calibratedMap["mug_full_wrap_back"]
    ) {
      calibrated = calibratedMap["mug_full_wrap_back"];
    } else if (
      spec.id === "mug_full_wrap" &&
      resolvedFace === "other" &&
      calibratedMap["mug_full_wrap_other"]
    ) {
      calibrated = calibratedMap["mug_full_wrap_other"];
    } else if (
      spec.id === "mug_front" &&
      resolvedFace === "other" &&
      calibratedMap["mug_front_other"]
    ) {
      calibrated = calibratedMap["mug_front_other"];
    } else if (spec.id === "mug_front" && resolvedFace === "back") {
      calibrated =
        calibratedMap["mug_front_back"] ||
        calibratedMap["mug_back"] ||
        calibrated;
    }
  }

  const facePa = config?.faces?.[resolvedFace]?.printArea;

  if (calibrated && calibrated.width > 0 && calibrated.height > 0) {
    const cNw = calibrated.nativeWidth || nw;
    const cNh = calibrated.nativeHeight || nh;
    const scaledLeft = (calibrated.x / cNw) * nw;
    const scaledTop = (calibrated.y / cNh) * nh;
    const scaledW = (calibrated.width / cNw) * nw;
    const scaledH = (calibrated.height / cNh) * nh;
    // Preserve full floating-point precision for calibrated placements so premature integer
    // rounding never introduces artificial physical/pixel aspect drift. Hats keep their
    // aspect-locked integer solver for backward-compatible raster alignment.
    fabricLeft = family === "hat" ? Math.round(scaledLeft) : scaledLeft;
    fabricTop = family === "hat" ? Math.round(scaledTop) : scaledTop;
    fabricWidth = family === "hat" ? Math.round(scaledW) : scaledW;
    fabricHeight = family === "hat" ? Math.round(scaledH) : scaledH;
    calibratedWidthCm = calibrated.physicalWidthCm;
    calibratedHeightCm = calibrated.physicalHeightCm;
    if (
      family === "hat" &&
      typeof calibratedWidthCm === "number" &&
      calibratedWidthCm > 0 &&
      typeof calibratedHeightCm === "number" &&
      calibratedHeightCm > 0
    ) {
      const targetRatio = calibratedWidthCm / calibratedHeightCm;
      const roundedDelta = Math.abs(targetRatio / (fabricWidth / Math.max(1, fabricHeight)) - 1);
      if (roundedDelta > 0.0008) {
        const fitted = fitAspectIntegerRect(
          scaledW,
          scaledH,
          targetRatio,
          nw - fabricLeft,
          nh - fabricTop,
          20,
        );
        fabricWidth = fitted.width;
        fabricHeight = fitted.height;
      }
    }
  } else if (
    family === "mug" &&
    spec.id === "mug_full_wrap" &&
    facePa &&
    facePa.width > 0 &&
    facePa.height > 0 &&
    (facePa.nativeWidth ? facePa.nativeWidth > 400 : facePa.width > 400)
  ) {
    // Auto-detected or face-calibrated mug cylinder wrap bounds from uploaded mockup
    const fNw = facePa.nativeWidth || nw;
    const fNh = facePa.nativeHeight || nh;
    fabricLeft = Math.round((facePa.left / fNw) * nw);
    fabricTop = Math.round((facePa.top / fNh) * nh);
    fabricWidth = Math.round((facePa.width / fNw) * nw);
    fabricHeight = Math.round((facePa.height / fNh) * nh);
  } else if (
    family === "phone_case" &&
    facePa &&
    facePa.width > 0 &&
    facePa.height > 0 &&
    (facePa.nativeWidth ? facePa.nativeWidth > 400 : facePa.width > 400)
  ) {
    const fNw = facePa.nativeWidth || nw;
    const fNh = facePa.nativeHeight || nh;
    const fullLeft = (facePa.left / fNw) * nw;
    const fullTop = (facePa.top / fNh) * nh;
    const fullW = (facePa.width / fNw) * nw;
    const fullH = (facePa.height / fNh) * nh;
    const physW = typeof facePa.physicalWidthCm === "number" && facePa.physicalWidthCm > 0 ? facePa.physicalWidthCm : recW;
    const physH = typeof facePa.physicalHeightCm === "number" && facePa.physicalHeightCm > 0 ? facePa.physicalHeightCm : recH;

    if (spec.id === "phone_lower_badge") {
      const studioGeo = config?.activePhoneCaseGeometry;
      if (studioGeo?.printRect) {
        const gNw = studioGeo.nativeWidth || fNw;
        const gNh = studioGeo.nativeHeight || fNh;
        const lowerNat = computePhoneCaseLowerBadgeRect(studioGeo, calibrated || null);
        fabricLeft = Math.round((lowerNat.left / gNw) * nw);
        fabricTop = Math.round((lowerNat.top / gNh) * nh);
        fabricWidth = Math.max(24, Math.round((lowerNat.width / gNw) * nw));
        fabricHeight = Math.max(24, Math.round((lowerNat.height / gNh) * nh));
        calibratedWidthCm = lowerNat.physicalWidthCm;
        calibratedHeightCm = lowerNat.physicalHeightCm;
      } else {
        fabricLeft = Math.round(fullLeft + fullW * 0.08);
        fabricTop = Math.round(fullTop + fullH * 0.38);
        fabricWidth = Math.max(24, Math.round(fullW * 0.84));
        fabricHeight = Math.max(24, Math.round(fullH * 0.56));
        calibratedWidthCm = Math.round(physW * 0.84 * 100) / 100;
        calibratedHeightCm = Math.round(physH * 0.56 * 100) / 100;
      }
    } else {
      // Calibration is continuous native geometry, not a raster. Keep it intact;
      // aspect validation still runs at checkout and production (0.1% tolerance).
      fabricLeft = fullLeft;
      fabricTop = fullTop;
      fabricWidth = fullW;
      fabricHeight = fullH;
      calibratedWidthCm = physW;
      calibratedHeightCm = physH;
    }
  } else if (family !== "apparel") {
    // Non-apparel (Mug front/back single faces, Hat, Phone Case, Generic): honor calibrated canvasBox percentages directly
    fabricWidth = Math.max(40, Math.round(rawW));
    fabricHeight = Math.max(40, Math.round(rawH));
    fabricLeft = Math.round(rawX);
    fabricTop = Math.round(rawY);
  } else {
    // Apparel pixel density: calibrated to standard ~55cm chest over ~65% of mockup width
    const pxPerCm = (nw * 0.65) / 55;
    fabricWidth = Math.round(recW * pxPerCm);
    fabricHeight = Math.round(recH * pxPerCm);

    // Safeguard: do not exceed garment printable zone bounds
    const maxAllowedW = nw * 0.75;
    const maxAllowedH = nh * 0.58;
    if (fabricWidth > maxAllowedW || fabricHeight > maxAllowedH) {
      const scaleFit = Math.min(
        maxAllowedW / fabricWidth,
        maxAllowedH / fabricHeight,
      );
      fabricWidth = Math.round(fabricWidth * scaleFit);
      fabricHeight = Math.round(fabricHeight * scaleFit);
    }

    const isCentered =
      spec.id === "full_front" ||
      spec.id === "center_chest" ||
      spec.id === "full_back" ||
      spec.id === "back_collar";
    fabricLeft = isCentered
      ? Math.round((nw - fabricWidth) / 2)
      : Math.round(rawX);
    fabricTop = Math.round(rawY);
  }

  return {
    fabricLeft,
    fabricTop,
    fabricWidth,
    fabricHeight,
    calibratedWidthCm,
    calibratedHeightCm,
  };
}

export function freePlacementBounds(
  config: any,
  family: string,
  activeFace: string,
  nw: number,
  nh: number,
) {
  const freeBounds = config?.freeModeBounds?.[activeFace];
  if (freeBounds && freeBounds.width > 0 && freeBounds.height > 0) {
    const fbNw = freeBounds.nativeWidth || nw;
    const fbNh = freeBounds.nativeHeight || nh;
    return {
      left: (freeBounds.x / fbNw) * nw,
      top: (freeBounds.y / fbNh) * nh,
      width: (freeBounds.width / fbNw) * nw,
      height: (freeBounds.height / fbNh) * nh,
      nativeWidth: nw,
      nativeHeight: nh,
    };
  }

  const facePa = config?.faces?.[activeFace]?.printArea;
  if (
    family !== "apparel" &&
    facePa &&
    facePa.width > 0 &&
    facePa.height > 0 &&
    (facePa.nativeWidth ? facePa.nativeWidth > 400 : facePa.width > 400) &&
    (facePa.nativeWidth || nw) > 0 &&
    (facePa.nativeHeight || nh) > 0
  ) {
    const fNw = facePa.nativeWidth || nw;
    const fNh = facePa.nativeHeight || nh;
    return {
      left: (facePa.left / fNw) * nw,
      top: (facePa.top / fNh) * nh,
      width: (facePa.width / fNw) * nw,
      height: (facePa.height / fNh) * nh,
      nativeWidth: nw,
      nativeHeight: nh,
    };
  }

  if (family === "mug") {
    const fw = Math.round(nw * 0.56);
    const fh = Math.round(nh * 0.48);
    const fx = Math.round(nw * 0.22);
    const fy = Math.round(nh * 0.27);
    return {
      left: fx,
      top: fy,
      width: fw,
      height: fh,
      nativeWidth: nw,
      nativeHeight: nh,
    };
  }

  if (family === "hat") {
    const fw = Math.round(nw * 0.38);
    const fh = Math.round(nh * 0.24);
    const fx = Math.round((nw - fw) / 2);
    const fy = Math.round(nh * 0.3);
    return {
      left: fx,
      top: fy,
      width: fw,
      height: fh,
      nativeWidth: nw,
      nativeHeight: nh,
    };
  }

  if (family === "phone_case") {
    const fw = Math.round(nw * 0.4);
    const fh = Math.round(nh * 0.68);
    const fx = Math.round((nw - fw) / 2);
    const fy = Math.round(nh * 0.16);
    return {
      left: fx,
      top: fy,
      width: fw,
      height: fh,
      nativeWidth: nw,
      nativeHeight: nh,
    };
  }

  const isSleeve =
    activeFace === "left" ||
    activeFace === "right" ||
    activeFace === "left_shoulder" ||
    activeFace === "right_shoulder";
  const fw = Math.round(nw * (isSleeve ? 0.48 : 0.62));
  const fh = Math.round(nh * (isSleeve ? 0.68 : 0.76));
  const fx = Math.round((nw - fw) / 2);
  const fy = Math.round(nh * (isSleeve ? 0.16 : 0.13));
  return {
    left: fx,
    top: fy,
    width: fw,
    height: fh,
    nativeWidth: nw,
    nativeHeight: nh,
  };
}
