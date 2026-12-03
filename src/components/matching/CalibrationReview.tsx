"use client";
import {useEffect,useState} from "react";
import {useTranslations} from "next-intl";
import {ProductSurface,raster} from "./ProductPreview";
import type {Layer,Target} from "@/lib/matchingStudio";
import styles from "./studio.module.css";

export default function CalibrationReview({label,target,layers,compatible,onAccept}:{
  label:string;target:Target;layers:Layer[];compatible:boolean;onAccept:()=>void;
}) {
  const t=useTranslations("MatchingStudio");
  const signature=JSON.stringify([target,layers]);
  const [result,setResult]=useState({signature:"",ready:false});
  useEffect(()=>{
    let live=true;
    const decode=(src:string)=>{
      const image=new Image();
      image.src=src;
      return image.decode();
    };
    Promise.all([decode(target.image),target.mask && decode(target.mask),layers.length && raster(layers,target.rect)])
      .then(()=>{if(live)setResult({signature,ready:true});},()=>{if(live)setResult({signature,ready:false});});
    return ()=>{live=false;};
  },[signature]);
  const ready=result.signature===signature && result.ready;
  return <div className={styles.edit}>
    <h3>{label}</h3><p>{t("calibrationPreview")}</p>
    <div className={styles.calibrationPreview}><ProductSurface target={target} layers={layers} guide /></div>
    {!ready && <p role="status">{t(result.signature===signature?"assetFailed":"assetLoading")}</p>}
    {compatible ? <button className={styles.primary} disabled={!ready} onClick={onAccept}>{t("acceptCalibration")}</button>
      : <p role="status">{t("incompatibleGeometry")}</p>}
  </div>;
}
