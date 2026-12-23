import { start } from './renderer.js';

const app = document.querySelector('#app');
const content = document.querySelector('#seo');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const connection = navigator.connection;
let unmount;

function update() {
  if (reducedMotion.matches || connection?.saveData) {
    unmount?.();
    unmount = undefined;
  } else if (!unmount && !document.hidden) {
    unmount = mount();
  }
}

function mount() {
  let canvas = document.createElement('canvas');
  let worker;
  let dispose;
  let scrollEnd;
  let stopped = false;
  const view = { mobile: navigator.maxTouchPoints > 0 };
  const observer = new ResizeObserver(resize);

  function resize() {
    view.offsetY = canvas.offsetTop;
    if (scroller === content) {
      scrollEnd = content.scrollHeight - content.clientHeight;
      // Only the content moves. Keep the root inset behind Safari's toolbars.
      if (window.visualViewport?.scale === 1 && window.scrollY !== -view.offsetY) {
        window.scrollTo({ top: -view.offsetY });
      }
    }
    view.width = canvas.clientWidth;
    view.height = canvas.clientHeight;
    view.frameHeight = app.clientHeight;
    view.pixelRatio = window.devicePixelRatio;
    view.scrollY = contentY();
    worker?.postMessage(view);
  }

  // Ignore elastic overscroll in the camera's parallax.
  function contentY() {
    if (scroller === window) return window.scrollY;
    return Math.max(0, Math.min(content.scrollTop, scrollEnd));
  }

  function scroll() {
    view.scrollY = contentY();
    worker?.postMessage({ scrollY: view.scrollY });
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    observer.disconnect();
    window.removeEventListener('resize', resize);
    scroller.removeEventListener('scroll', scroll);
    worker?.terminate();
    dispose?.();
    const top = contentY();
    canvas.remove();
    app.classList.remove('ready');
    if (scroller === content) window.scrollTo({ top });
  }

  function onStatus(status) {
    if (stopped) return;
    if (status === 'ready') app.classList.add('ready');
    else if (status === 'unsupported') startOnMainThread();
    else stop();
  }

  async function startOnMainThread() {
    if (stopped) return;
    if (worker) {
      // A transferred canvas cannot be reclaimed by the main thread.
      worker.terminate();
      worker = undefined;
      canvas.remove();
      canvas = document.createElement('canvas');
      app.appendChild(canvas);
    }
    try {
      dispose = await start(canvas, view, onStatus);
      if (stopped) dispose?.();
    } catch (error) {
      console.warn('Keeping the static background.', error);
      stop();
    }
  }

  const top = window.scrollY;
  app.appendChild(canvas);
  const scroller = canvas.offsetTop < 0 ? content : window;
  if (scroller === content) content.scrollTop = top;
  resize();
  // Safari can update viewport units without firing a window resize.
  observer.observe(app);
  window.addEventListener('resize', resize);
  scroller.addEventListener('scroll', scroll, { passive: true });

  // Local files have opaque origins and cannot reliably launch a worker.
  if (location.protocol !== 'file:' && canvas.transferControlToOffscreen && window.Worker) {
    try {
      worker = new Worker('./renderer.js');
      worker.onmessage = ({ data }) => onStatus(data);
      worker.onerror = () => {
        if (app.classList.contains('ready')) stop();
        else startOnMainThread();
      };
      const surface = canvas.transferControlToOffscreen();
      worker.postMessage({ canvas: surface, view }, [surface]);
    } catch {
      startOnMainThread();
    }
  } else {
    startOnMainThread();
  }
  return stop;
}

reducedMotion.addEventListener('change', update);
connection?.addEventListener('change', update);
document.addEventListener('visibilitychange', update);
requestAnimationFrame(update);
