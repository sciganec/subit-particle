import { useEffect, useRef } from 'react';
import bodyHtml from './legacyBody.html?raw';
import engineScript from './legacyEngine.js?raw';

export default function App() {
  const hostRef = useRef<HTMLDivElement>(null);
  const bootedRef = useRef(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || bootedRef.current) return;
    bootedRef.current = true;

    host.innerHTML = bodyHtml;

    // Run legacy engine after DOM is mounted.
    try {
      const fn = new Function(engineScript);
      fn();
    } catch (e) {
      console.error('[SUBIT] legacy engine boot failed', e);
      const pre = document.createElement('pre');
      pre.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;background:#300;color:#fff;padding:10px;white-space:pre-wrap;font:12px monospace;max-height:40vh;overflow:auto';
      pre.textContent = 'SUBIT boot error: ' + (e instanceof Error ? e.stack || e.message : String(e));
      document.body.appendChild(pre);
    }

    // Small enhancement: URL debug flag + share URL helper (non-invasive).
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('debug') === '1') {
        (window as any).__SUBIT_DEBUG__ = true;
        console.info('[SUBIT] debug mode on. window.__SUBIT__ available.');
      }

      // Add Copy Share URL button into Data tab (if present) without altering engine logic.
      const dataTab = document.getElementById('tab-data');
      if (dataTab && !document.getElementById('subit-share-url-btn')) {
        const wrap = document.createElement('div');
        wrap.className = 'btn-row';
        wrap.style.marginTop = '8px';
        const btn = document.createElement('button');
        btn.id = 'subit-share-url-btn';
        btn.className = 'btn';
        btn.type = 'button';
        btn.textContent = 'Copy Share URL (state)';
        btn.addEventListener('click', async () => {
          try {
            const api = (window as any).__SUBIT__;
            if (!api?.buildSnapshot) throw new Error('Snapshot API unavailable');
            const snap = api.buildSnapshot();
            const json = JSON.stringify(snap);
            const b64 = btoa(unescape(encodeURIComponent(json)));
            const url = new URL(window.location.href);
            url.searchParams.set('state', b64);
            url.searchParams.delete('debug');
            const text = url.toString();
            await navigator.clipboard.writeText(text);
            btn.textContent = 'Share URL copied ✓';
            setTimeout(() => { btn.textContent = 'Copy Share URL (state)'; }, 1400);
          } catch (err) {
            console.warn('Share URL failed', err);
            btn.textContent = 'Share URL failed';
            setTimeout(() => { btn.textContent = 'Copy Share URL (state)'; }, 1400);
          }
        });
        wrap.appendChild(btn);
        dataTab.appendChild(wrap);
      }

      // Restore state from URL (?state=...)
      const stateParam = sp.get('state');
      if (stateParam) {
        void (async () => {
          try {
            const api = (window as any).__SUBIT__;
            if (api?.prepareLoad && api?.commitLoad) {
              const json = decodeURIComponent(escape(atob(stateParam)));
              const snap = JSON.parse(json);
              const prep = await api.prepareLoad(snap);
              await api.commitLoad(prep);
              console.info('[SUBIT] state restored from URL');
            }
          } catch (err) {
            console.warn('[SUBIT] URL state restore failed', err);
          }
        })();
      }
    } catch {}
  }, []);

  return <div ref={hostRef} style={{ display: 'contents' }} />;
}
