import { start } from './renderer.js';

const app = document.querySelector('#app');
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
    const width = canvas.clientWidth;
    view.offsetY = canvas.offsetTop;
    if (view.offsetY < 0) {
      scrollEnd = document.documentElement.scrollHeight - window.innerHeight + view.offsetY;
      if (width !== view.width) alignEdges();
    }
    view.width = width;
    view.height = canvas.clientHeight;
    view.frameHeight = app.clientHeight;
    view.pixelRatio = window.devicePixelRatio;
    view.scrollY = contentY() + view.offsetY;
    worker?.postMessage(view);
  }

  // Keep the camera with the content while the toolbar spacers scroll past.
  function contentY() {
    if (view.offsetY >= 0) return window.scrollY;
    return Math.max(-view.offsetY, Math.min(window.scrollY, scrollEnd));
  }

  // Only leave a spacer at rest, never during a swipe or its momentum.
  function alignEdges() {
    if (window.visualViewport?.scale > 1) return;
    const top = contentY();
    if (Math.abs(window.scrollY - top) >= 1) window.scrollTo({ top });
  }

  function scroll() {
    view.scrollY = contentY() + view.offsetY;
    worker?.postMessage({ scrollY: view.scrollY });
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    observer.disconnect();
    window.removeEventListener('resize', resize);
    window.removeEventListener('scroll', scroll);
    document.removeEventListener('scrollend', alignEdges);
    worker?.terminate();
    dispose?.();
    canvas.remove();
    app.classList.remove('ready');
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

  app.appendChild(canvas);
  resize();
  // Safari can update viewport units without firing a window resize.
  observer.observe(app);
  window.addEventListener('resize', resize);
  window.addEventListener('scroll', scroll, { passive: true });
  document.addEventListener('scrollend', alignEdges);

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
