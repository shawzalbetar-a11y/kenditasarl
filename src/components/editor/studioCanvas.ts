import { fabric } from "fabric";
import { setupSmartGuidesOnCanvas } from "@/lib/fabricSmartGuides";

export function createStudioCanvas(
  element: HTMLCanvasElement,
  width: number,
  height: number,
  interacting: () => boolean,
) {
  const canvas = new fabric.Canvas(element, {
    width,
    height,
    preserveObjectStacking: true,
    selection: true,
    stopContextMenu: true,
    imageSmoothingEnabled: true,
    enableRetinaScaling: true,
  });
  Object.assign(canvas, { printAreaWidth: width, printAreaHeight: height });
  canvas.viewportTransform = [1, 0, 0, 1, 0, 0];
  setupSmartGuidesOnCanvas(canvas, interacting);
  return canvas;
}
