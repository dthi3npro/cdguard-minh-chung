import {execSync} from 'node:child_process';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  const entry = process.env.VITE_CDGUARD_DISTRIBUTION === 'entry';
  let commit='không rõ'; try { commit=execSync('git rev-parse --short=7 HEAD',{encoding:'utf8'}).trim(); } catch {}
  return {
    define:{__CDG_BUILD_TIME__:JSON.stringify(new Date().toISOString()),__CDG_BUILD_COMMIT__:JSON.stringify(commit)},
    plugins: [react(), tailwindcss(), ...(entry ? [{
      name: 'entry-excludes-project-readings',
      enforce: 'pre' as const,
      transform(code: string, id: string) {
        const file = id.replaceAll('\\', '/').split('?')[0];
        if (file.endsWith('/src/data/localFirebaseNov20.json')) return '[]';
        if (file.endsWith('/src/data/tuanTuongReadings.json')) return '{"rows":[],"source":""}';
        const replaceProfile = (pattern: RegExp, replacement: string) => {
          if (!pattern.test(code)) throw new Error(`Không loại được dữ liệu dự án khỏi ${file}`);
          return code.replace(pattern, replacement);
        };
        if (file.endsWith('/src/data/phiYenReadings.ts')) {
          return replaceProfile(/^export const PHI_YEN_READINGS: PhiYenReading\[\] = .*$/m, 'export const PHI_YEN_READINGS: PhiYenReading[] = [];');
        }
        if (file.endsWith('/src/data/starterOrchardProfiles.ts')) {
          return replaceProfile(/(const profiles: [^\n]+? = )\{[\s\S]*?^\};/m, '$1{};');
        }
        if (file.endsWith('/src/services/demoDataService.ts')) {
          return replaceProfile(/export const DEFAULT_GARDEN: Garden = \{[\s\S]*?^\};/m,
            `export const DEFAULT_GARDEN: Garden = {
              id: PHI_YEN_GARDEN_ID, deviceId: '', name: 'Vườn mới', province: '', district: '',
              shape: 'custom', crop: 'sầu riêng', soilType: '', soilTexture: 'unknown', area: null, age: null,
              waterSource: '', fertilizerType: '', ph: null, ec: null, moisture: null, temperature: null, battery: null,
              online: false, hasVerifiedReading: false, lastUpdated: 0
            };`);
        }
      },
    }] : [])],
    // Keep hashed chunks needed by tabs that were opened before the next local build.
    build: {emptyOutDir: false},
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
