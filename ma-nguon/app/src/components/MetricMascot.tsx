import React,{useEffect,useRef,useState} from 'react';
import type {MetricAssessmentKind,VisualMetric} from '../config/metricVisuals';
export type MascotMetric=VisualMetric|'crs';
export type MascotExpression='happy'|'worried'|'plain';
/** Expressions mirror an existing assessment, never derive a threshold or score. */
export function mascotExpression(metric:MascotMetric,kind?:MetricAssessmentKind):MascotExpression{
 if(['n','p','k','crs'].includes(metric))return 'plain';
 return kind==='within'?'happy':kind==='above'||kind==='below'||kind==='quality'?'worried':'plain';
}
export function MetricMascot({metric,assessment,size=44}:{metric:MascotMetric;assessment?:MetricAssessmentKind;size?:number}){
 const ref=useRef<HTMLSpanElement>(null),[visible,setVisible]=useState(false);
 useEffect(()=>{let inView=false;const sync=()=>setVisible(inView&&!document.hidden);const observer=typeof IntersectionObserver==='undefined'?null:new IntersectionObserver(entries=>{inView=entries[0]?.isIntersecting??false;sync();},{threshold:.25});if(observer&&ref.current)observer.observe(ref.current);else{inView=true;sync();}document.addEventListener('visibilitychange',sync);return()=>{observer?.disconnect();document.removeEventListener('visibilitychange',sync);};},[]);
 const expression=mascotExpression(metric,assessment),asset=metric==='temp'?'temperature':metric;
 return <span ref={ref} data-visible={visible} aria-hidden="true" className={`cdg-metric-mascot cdg-metric-mascot--${expression}`} data-mascot={metric} data-expression={expression} style={{width:size,height:size,backgroundImage:`url(/images/metric-mascots-v1/${asset}.png)`,backgroundPosition:expression==='happy'?'0% 50%':expression==='worried'?'50% 50%':'100% 50%'}}/>;
}
