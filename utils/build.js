const path = require('path');
const es = require('esbuild');

const options = {
  entryPoints: ['index.js', 'renderer.js', 'app.js'].map(file =>
    path.resolve(__dirname, '../src', file)
  ),
  bundle: true,
  // Classic scripts can also load when public/index.html is opened directly.
  format: 'iife',
  sourcemap: true,
  outdir: path.resolve(__dirname, '../public'),
};

if (require.main === module) {
  es.buildSync({ ...options, minify: true });
}

module.exports = options;
