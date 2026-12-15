const CleanCSS = require('clean-css');

module.exports = function minifyCss(source) {
  const result = new CleanCSS({
    level: 1,
    rebase: false,
    inline: ['none'],
  }).minify(String(source || ''));

  (result.warnings || []).forEach((warning) => this.emitWarning(new Error(warning)));
  if (result.errors && result.errors.length) {
    throw new Error(result.errors.join('\n'));
  }
  return result.styles;
};
