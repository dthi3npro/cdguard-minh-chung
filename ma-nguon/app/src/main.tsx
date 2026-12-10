import {StrictMode,Suspense,lazy} from 'react';
import {createRoot} from 'react-dom/client';
const App=lazy(()=>import('./App.tsx'));
const FieldUiDemo=lazy(()=>import('./components/FieldUiDemo'));
const GardenCSimulation=lazy(()=>import('./components/GardenCSimulation'));
import './index.css';
import { Capacitor } from '@capacitor/core';
import { initializeMotionSettings } from './services/motionSettings';
import {FeatureBoundary} from './components/FeatureBoundary';
import {installModuleRecovery} from './services/moduleRecovery';
import {LocalPhonePreview,shouldShowLocalPhonePreview} from './components/LocalPhonePreview';
import {ENTRY_ONLY} from './services/gardenAccount';

const params = new URLSearchParams(window.location.search);
const fieldUiDemo = !ENTRY_ONLY && params.get('ui-demo') === '1';
const gardenCDemo = !ENTRY_ONLY && params.get('garden-c-demo') === '1';
const isolatedDemo = gardenCDemo || fieldUiDemo;
const androidPreview = !isolatedDemo
  && shouldShowLocalPhonePreview(window.location.hostname, Capacitor.isNativePlatform(), window.self !== window.top, window.innerWidth,
    window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints >= 2);
if (!isolatedDemo && !androidPreview) {
  initializeMotionSettings();
  installModuleRecovery();
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isolatedDemo
      ? <FeatureBoundary><Suspense fallback={<p className="p-6" role="status">Đang mở bản thử giao diện…</p>}>{gardenCDemo?<GardenCSimulation/>:<FieldUiDemo/>}</Suspense></FeatureBoundary>
      : androidPreview
        ? <LocalPhonePreview appUrl={window.location.href} showCaptureTools={false}/>
        : <div className="cdg-phone-shell"><FeatureBoundary><Suspense fallback={<p>Đang mở CDGuard…</p>}><App/></Suspense></FeatureBoundary></div>}
  </StrictMode>,
);

if (!isolatedDemo && localStorage.getItem('cdguard-text-size') === 'large') document.documentElement.dataset.textSize = 'large';
if (!isolatedDemo && import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
  if (['localhost','127.0.0.1','[::1]'].includes(window.location.hostname)) {
    // A local rebuild should never reuse the installed site's offline HTML and chunks.
    navigator.serviceWorker.getRegistration().then(registration => {
      if (registration?.active?.scriptURL === new URL('/sw.js', window.location.origin).href) return registration.unregister();
    }).catch(() => {});
  } else {
    window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
  }
}
