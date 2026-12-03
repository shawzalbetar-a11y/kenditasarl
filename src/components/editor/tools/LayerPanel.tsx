import React, { useEffect, useRef, useState } from 'react';
import { fabric } from 'fabric';
import { useTranslations } from 'next-intl';
import { Eye, EyeOff, Lock, Unlock, ArrowUp, ArrowDown, Trash2 } from 'lucide-react';

interface LayerPanelProps {
  canvas: fabric.Canvas | null;
  activeObject: fabric.Object | null;
  onSaveHistory: () => void;
  locale?: string;
  onLockToggleToast?: (locked: boolean) => void;
  hideTitle?: boolean;
}

export default function LayerPanel({
  canvas,
  activeObject,
  onSaveHistory,
  locale,
  onLockToggleToast,
  hideTitle = false,
}: LayerPanelProps) {
  const t = useTranslations('Editor');
  const [layers, setLayers] = useState<fabric.Object[]>([]);
  const fallbackKeysRef = useRef<WeakMap<fabric.Object, string>>(new WeakMap());
  const nextKeySeqRef = useRef<number>(1);

  const isObjectLocked = (obj: fabric.Object) =>
    (obj as any).isLocked === true || obj.selectable === false || (obj as any).lockMovementX === true;

  const getStableKey = (obj: fabric.Object): string => {
    const objId = (obj as any).id;
    if (typeof objId === 'string' && objId.trim()) {
      return objId.trim();
    }
    let assigned = fallbackKeysRef.current.get(obj);
    if (!assigned) {
      assigned = `layer_${obj.type || 'obj'}_${nextKeySeqRef.current++}`;
      fallbackKeysRef.current.set(obj, assigned);
    }
    return assigned;
  };

  const isPlaceholderLayerLabel = (val: string): boolean => {
    const low = val.trim().toLowerCase();
    return !low || [
      'sticker', 'textbox', 'i-text', 'text', 'image', 'user_upload',
      'untitled', 'без названия', 'بدون عنوان', 'دون عنوان', 'no name', 'adsız', 'isimsiz',
    ].includes(low);
  };

  const getLayerLabel = (obj: fabric.Object): string => {
    if (obj.type === 'i-text' || obj.type === 'textbox' || obj.type === 'text') {
      const rawText = String((obj as fabric.IText).text || '').replace(/\s+/g, ' ').trim();
      if (rawText) {
        return rawText.length > 22 ? `${rawText.slice(0, 22)}…` : rawText;
      }
      return t('textLayerFallback');
    }

    const assetName = typeof (obj as any).assetName === 'string' ? (obj as any).assetName.trim() : '';
    if (assetName && !isPlaceholderLayerLabel(assetName)) return assetName;

    const rawName = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (rawName && !isPlaceholderLayerLabel(rawName)) {
      return rawName;
    }

    if ((obj as any).isCustomUpload || rawName.toLowerCase() === 'user_upload') {
      return t('uploadedImageLayerFallback');
    }

    return t('stickerLayerFallback');
  };

  const updateLayers = () => {
    if (!canvas) return;
    setLayers([...canvas.getObjects()].reverse());
  };

  useEffect(() => {
    if (!canvas) return;
    updateLayers();
    canvas.on('object:added', updateLayers);
    canvas.on('object:removed', updateLayers);
    canvas.on('object:modified', updateLayers);
    canvas.on('text:changed', updateLayers);
    (canvas as any).on('layers:refresh', updateLayers);
    return () => {
      canvas.off('object:added', updateLayers);
      canvas.off('object:removed', updateLayers);
      canvas.off('object:modified', updateLayers);
      canvas.off('text:changed', updateLayers);
      (canvas as any).off('layers:refresh', updateLayers);
    };
  }, [canvas]);

  const toggleVisibility = (obj: fabric.Object, e: React.MouseEvent) => {
    e.stopPropagation();
    obj.set('visible', !obj.visible);
    canvas?.renderAll();
    onSaveHistory();
    updateLayers();
  };

  const toggleLock = (obj: fabric.Object, e: React.MouseEvent) => {
    e.stopPropagation();
    const isCurrentlyLocked = isObjectLocked(obj);
    const nextLocked = !isCurrentlyLocked;
    const lockProps: Record<string, any> = {
      selectable: true,
      evented: true,
      lockMovementX: nextLocked,
      lockMovementY: nextLocked,
      lockRotation: nextLocked,
      lockScalingX: nextLocked,
      lockScalingY: nextLocked,
      hasControls: !nextLocked,
      hasBorders: true,
    };
    if (obj.type === 'i-text' || obj.type === 'textbox') {
      lockProps.editable = !nextLocked;
    }
    obj.set(lockProps);
    (obj as any).isLocked = nextLocked;
    (canvas as any)?.fire('layers:refresh');
    canvas?.requestRenderAll();
    canvas?.renderAll();
    onSaveHistory();
    updateLayers();
    onLockToggleToast?.(nextLocked);
  };

  const moveUp = (obj: fabric.Object, e: React.MouseEvent) => {
    e.stopPropagation();
    obj.bringForward();
    onSaveHistory();
    updateLayers();
  };

  const moveDown = (obj: fabric.Object, e: React.MouseEvent) => {
    e.stopPropagation();
    obj.sendBackwards();
    onSaveHistory();
    updateLayers();
  };

  const deleteObj = (obj: fabric.Object, e: React.MouseEvent) => {
    e.stopPropagation();
    canvas?.remove(obj);
    canvas?.discardActiveObject();
    onSaveHistory();
  };

  const selectLayer = (obj: fabric.Object) => {
    if (obj.selectable === false) return;
    canvas?.setActiveObject(obj);
    canvas?.renderAll();
  };

  if (!layers.length) return null;

  return (
    <div className={`flex flex-col gap-2 w-full ${hideTitle ? '' : 'mt-4'}`} data-testid="layer-panel">
      {!hideTitle && <h4 className="text-sm font-bold text-gray-700">{t('layers')}</h4>}
      <div className="flex flex-col gap-1.5 max-h-48 overflow-y-auto pe-1">
        {layers.map((obj) => {
          const isActive = activeObject === obj;
          const isLocked = isObjectLocked(obj);
          const isVisible = obj.visible !== false;
          const name = getLayerLabel(obj);
          const stableKey = getStableKey(obj);
          
          return (
            <div 
              key={stableKey}
              data-layer-id={stableKey}
              onClick={() => selectLayer(obj)}
              className={`flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-lg text-sm border transition-colors ${isActive ? 'border-[var(--color-primary)] bg-blue-50' : 'border-gray-100 hover:bg-gray-50 cursor-pointer'}`}
            >
              <span className="font-medium truncate flex-1 min-w-0" title={name}>{name}</span>
              <div className="flex items-center gap-0.5 shrink-0">
                <button type="button" onClick={(e) => moveUp(obj, e)} className="min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 lg:p-1 flex items-center justify-center rounded-md text-gray-400 hover:text-black hover:bg-gray-100 cursor-pointer" aria-label={t('moveUp')}><ArrowUp size={14}/></button>
                <button type="button" onClick={(e) => moveDown(obj, e)} className="min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 lg:p-1 flex items-center justify-center rounded-md text-gray-400 hover:text-black hover:bg-gray-100 cursor-pointer" aria-label={t('moveDown')}><ArrowDown size={14}/></button>
                <button type="button" onClick={(e) => toggleVisibility(obj, e)} className="min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 lg:p-1 flex items-center justify-center rounded-md text-gray-400 hover:text-black hover:bg-gray-100 cursor-pointer" aria-label={t('layerVisibility')}>
                  {isVisible ? <Eye size={14}/> : <EyeOff size={14}/>}
                </button>
                <button type="button" onClick={(e) => toggleLock(obj, e)} className="min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 lg:p-1 flex items-center justify-center rounded-md text-gray-400 hover:text-black hover:bg-gray-100 cursor-pointer" aria-label={t('layerLock')}>
                  {isLocked ? <Lock size={14}/> : <Unlock size={14}/>}
                </button>
                <button type="button" onClick={(e) => deleteObj(obj, e)} className="min-w-[44px] min-h-[44px] lg:min-w-0 lg:min-h-0 lg:p-1 flex items-center justify-center rounded-md text-red-400 hover:text-red-600 hover:bg-red-50 cursor-pointer" aria-label={t('layerDelete')}><Trash2 size={14}/></button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
