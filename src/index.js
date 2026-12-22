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
  let stopped = false;
  const view = { mobile: navigator.maxTouchPoints > 0 };
  const observer = new ResizeObserver(resize);

  function resize() {
    const width = canvas.clientWidth;
    view.offsetY = canvas.offsetTop;
    // Safari can reset the page to the start of the toolbar padding on rotation.
    if (view.width && width !== view.width && window.scrollY === 0 && view.offsetY < 0) {
      window.scrollTo(0, -view.offsetY);
    }
    view.width = width;
    view.height = canvas.clientHeight;
    view.frameHeight = app.clientHeight;
    view.pixelRatio = window.devicePixelRatio;
    view.scrollY = window.scrollY + view.offsetY;
    worker?.postMessage(view);
  }

  function scroll() {
    view.scrollY = window.scrollY + view.offsetY;
    worker?.postMessage({ scrollY: view.scrollY });
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    observer.disconnect();
    window.removeEventListener('resize', resize);
    window.removeEventListener('scroll', scroll);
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
