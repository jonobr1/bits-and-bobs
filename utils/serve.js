const es = require('esbuild');
const options = require('./build');

// Keep the committed production bundles intact during development.
es.context({ ...options, write: false }).then((ctx) => {
  ctx.serve({
    port: 8080,
    servedir: 'public',
  });
});
