import { spawnSync } from 'node:child_process';
import path from 'node:path';

const projectRoot = process.cwd();
const firebaseCli = path.join(
  projectRoot,
  'node_modules',
  'firebase-tools',
  'lib',
  'bin',
  'firebase.js',
);

const result = spawnSync(
  process.execPath,
  [
    firebaseCli,
    'emulators:exec',
    '--project',
    'demo-cdguard-rules-test',
    '--only',
    'database',
    'node --test tests/firebase.rules.test.mjs',
  ],
  {
    cwd: projectRoot,
    stdio: 'inherit',
    env: {
      ...process.env,
      CI: 'true',
      FIREBASE_EMULATORS_PATH: path.join(projectRoot, '.firebase-emulators'),
      XDG_CONFIG_HOME: path.join(projectRoot, '.firebase-config'),
    },
  },
);

process.exit(result.status ?? 1);
