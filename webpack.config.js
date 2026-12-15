const path = require('path');
const webpack = require('webpack');
const HtmlWebpackPlugin = require('html-webpack-plugin');

module.exports = (env = {}, argv = {}) => {
    const isProduction = argv.mode === 'production';
    const lessLoaders = isProduction
        ? [path.resolve(__dirname, 'scripts/inject_css_loader.js'), path.resolve(__dirname, 'scripts/minify_css.js')]
        : ['style-loader', 'css-loader'];
    lessLoaders.push('less-loader');

    return {
        entry: { 'layout-grid-viewer.lite': './src/lite/index.js' },
        output: {
            filename: isProduction ? '[name].min.js' : '[name].js',
            path: path.resolve(__dirname, 'dist/lite'),
            publicPath: 'auto',
            library: { type: 'umd', name: 'LayoutGridViewer', export: 'LayoutGridViewer' },
            globalObject: 'this',
        },
        module: {
            rules: [
                { test: /\.less$/i, use: lessLoaders },
                {
                    // Only the translation keys listed in src/lite/string-keys.json are bundled.
                    test: /src[\\/]i18n[\\/]locales[\\/][a-z]+\.js$/,
                    resourceQuery: /^\?lite$/,
                    use: [path.resolve(__dirname, 'scripts/pick_locale_keys.js')],
                },
            ],
        },
        plugins: [
            new webpack.DefinePlugin({
                __LGV_PLAN__: JSON.stringify('lite'),
                __LGV_IS_PRO_BUILD__: 'false',
                __LGV_EXTENSION_BUILD__: 'false',
            }),
            new HtmlWebpackPlugin({ template: './demo-lite.html', filename: 'index.html' }),
        ],
        devServer: {
            static: { directory: path.join(__dirname, 'dist/lite') },
            compress: true,
            port: 3011,
            hot: true,
            open: true,
            watchFiles: ['src/**/*', 'demo-lite.html'],
        },
        optimization: { minimize: isProduction },
    };
};
