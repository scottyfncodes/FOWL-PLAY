import './styles/main.css';
import { App } from './ui/app';
import { registerSW } from 'virtual:pwa-register';

const mount = document.getElementById('app');
if (!mount) throw new Error('missing #app');
const hook: { app?: App } = {};
// For the end-to-end tests: the outing adds its live world here too.
(window as unknown as { __fowl?: unknown }).__fowl = hook;
hook.app = new App(mount);

if (import.meta.env.PROD) {
  registerSW({ immediate: true });
}
