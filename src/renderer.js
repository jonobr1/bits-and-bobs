// Check the actual drawing surface before fetching Three.js. The composer
// needs renderable half-float textures for its intermediate passes.
export async function start(canvas, view, notify) {
  const context = canvas.getContext('webgl2', {
    alpha: false,
    failIfMajorPerformanceCaveat: true,
  });
  const canRender = context && (
    context.getExtension('EXT_color_buffer_float') ||
    context.getExtension('EXT_color_buffer_half_float')
  );
  if (!canRender) {
    notify('unavailable');
    return;
  }

  canvas.addEventListener('webglcontextlost', () => notify('lost'), { once: true });
  const App = await loadScene();
  if (context.isContextLost()) return;
  return App(context, view, () => notify('ready'));
}

// Only the worker needs a message handler. The main thread calls start directly.
if (typeof document === 'undefined') {
  const view = {};
  self.onmessage = ({ data }) => {
    if (data.canvas) {
      if (typeof self.requestAnimationFrame !== 'function') {
        self.postMessage('unsupported');
        return;
      }
      Object.assign(view, data.view);
      start(data.canvas, view, status => self.postMessage(status))
        .catch(() => self.postMessage('unavailable'));
    } else {
      Object.assign(view, data);
    }
  };
}

// Load the same standalone scene bundle in the worker and direct file previews.
// A dynamic import would require a server even when running on the main thread.
async function loadScene() {
  if (globalThis.BitsAndBobs) return globalThis.BitsAndBobs;
  if (typeof document === 'undefined') {
    importScripts('./app.js');
  } else {
    await new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = './app.js';
      script.onload = resolve;
      script.onerror = reject;
      document.head.appendChild(script);
    });
  }
  return globalThis.BitsAndBobs;
}
