import {managementMotion,type MotionLevel} from './motionSettings';
import {flushSync} from 'react-dom';
/** Expand the selected card into its own page; honor app and OS motion preferences. */
export function expandManagement(card:HTMLElement,open:()=>void){
 const from=card.getBoundingClientRect();
 const reduced=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 const level=(document.documentElement.dataset.motion||'balanced') as MotionLevel;
 const motion=managementMotion(level,reduced);
 flushSync(open);
 const page=document.querySelector<HTMLElement>('[data-management-expanded]');
 if(!page||!motion.duration||typeof page.animate!=='function')return;
 page.getAnimations().forEach(animation=>animation.cancel());
 if(!motion.zoom){page.animate([{opacity:.65},{opacity:1}],{duration:motion.duration,easing:'ease-out'});return;}
 const to=page.getBoundingClientRect();
 if(!from.width||!from.height||!to.width||!to.height)return;
 const frames:Keyframe[]=[{transformOrigin:'top left',transform:`translate(${from.left-to.left}px,${from.top-to.top}px) scale(${from.width/to.width},${from.height/to.height})`,opacity:.55,borderRadius:'24px'}];
 if(level==='full')frames.push({offset:.8,transformOrigin:'top left',transform:'translate(0,-2px) scale(1.008,1.008)',opacity:1,borderRadius:'4px'});
 frames.push({transformOrigin:'top left',transform:'translate(0,0) scale(1,1)',opacity:1,borderRadius:'0px'});
 page.animate(frames,{duration:motion.duration,easing:level==='full'?'cubic-bezier(.16,1,.3,1)':'cubic-bezier(.2,.8,.2,1)'});
}
