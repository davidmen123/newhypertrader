/* eslint-disable no-unused-vars -- SDK method declarations describe parameter names only. */
export interface TCPlayerInstance {
  on(event: string, handler: () => void): void;
  currentTime(seconds?: number): number;
  duration(): number;
  dispose(): void;
  addRemoteTextTrack(options: Record<string, unknown>, manualCleanup?: boolean): unknown;
}
export type TCPlayerFactory = (element: string, options: Record<string, unknown>) => TCPlayerInstance;
declare global { interface Window { TCPlayer?: TCPlayerFactory } }
const BASE = 'https://tcsdk.com/player/tcplayer/release/v5.3.4';
let pending: Promise<TCPlayerFactory> | undefined;
export function loadTCPlayer(): Promise<TCPlayerFactory> {
  if (window.TCPlayer) return Promise.resolve(window.TCPlayer);
  if (pending) return pending;
  pending = new Promise<TCPlayerFactory>((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = `${BASE}/tcplayer.min.css`;
    document.head.appendChild(css);
    const script = document.createElement('script');
    script.src = `${BASE}/tcplayer.v5.3.4.min.js`; script.async = true;
    const timer = window.setTimeout(() => fail(), 20000);
    function fail() {
      window.clearTimeout(timer); script.remove(); css.remove();
      reject(new Error('腾讯云播放器 SDK 加载失败，请检查网络后重试'));
    }
    script.onerror = fail;
    script.onload = () => {
      window.clearTimeout(timer);
      if (window.TCPlayer) resolve(window.TCPlayer); else fail();
    };
    document.head.appendChild(script);
  }).catch(error => { pending = undefined; throw error; });
  return pending;
}
