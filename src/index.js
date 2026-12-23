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
  let inset = 0;
  let scrollEnd;
  let stopped = false;
  const view = { mobile: navigator.maxTouchPoints > 0 };
  const observer = new ResizeObserver(resize);

  function resize() {
    const frameHeight = app.clientHeight;
    let y = view.frameHeight ? window.scrollY - inset : initialY;
    view.offsetY = canvas.offsetTop;
    if (view.offsetY < 0) {
      // Move section boundaries with 100lvh unless Safari already repositioned the link.
      if (view.frameHeight && y % view.frameHeight === 0) {
        y = (y / view.frameHeight) * frameHeight;
      }
      inset = parseFloat(getComputedStyle(content, '::after').height);
      scrollEnd = content.scrollHeight - window.innerHeight - inset;
    }
    view.width = canvas.clientWidth;
    view.height = canvas.clientHeight;
    view.frameHeight = frameHeight;
    view.pixelRatio = window.devicePixelRatio;
    view.scrollY = syncScroll(y + inset);
    worker?.postMessage(view);
  }

  // Keep Safari's native scroll momentum between the first and last sections.
  // Only correct an overshoot into the extra space behind the toolbars.
  function syncScroll(y) {
    if (!inset) return y;
    const top = Math.max(inset, Math.min(y, scrollEnd));
    if (Math.abs(top - window.scrollY) >= 1 && window.visualViewport?.scale === 1) {
      window.scrollTo({ top });
    }
    return top - inset;
  }

  function scroll() {
    const scrollY = syncScroll(window.scrollY);
    if (view.scrollY === scrollY) return;
    view.scrollY = scrollY;
    worker?.postMessage({ scrollY });
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    observer.disconnect();
    window.removeEventListener('resize', resize);
    window.removeEventListener('scroll', scroll);
    worker?.terminate();
    dispose?.();
    const top = window.scrollY - inset;
    canvas.remove();
    app.classList.remove('ready');
    if (inset) window.scrollTo({ top });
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

  // Read before inserting the canvas, which adds the Safari spacers.
  const initialY = window.scrollY;
  app.appendChild(canvas);
  resize();
  // Safari can update viewport units without firing a window resize.
  observer.observe(app);
  if (inset) observer.observe(content);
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
