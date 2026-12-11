import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import App from './App.tsx';
import {registerAppUpdateController} from './hooks/useAppUpdate.ts';
import './index.css';

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    registerAppUpdateController({updateSW, needRefresh: true});
  },
  onRegisteredSW(_swUrl, registration) {
    registerAppUpdateController({updateSW, registration});
    if (registration) {
      // Check politely every 30 minutes for instant OTA updates on long sessions
      window.setInterval(() => {
        void registration.update().catch(() => {});
      }, 30 * 60 * 1000);
    }
  },
});

registerAppUpdateController({updateSW});

createRoot(document.getElementById('root')!).render(<App />);
