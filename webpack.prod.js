const CopyPlugin = require('copy-webpack-plugin');
const { merge } = require('webpack-merge');

const common = require('./webpack.common');

module.exports = merge(common, {
    mode: 'production',
    devtool: 'source-map',
    cache: {
        type: 'filesystem',
        buildDependencies: {
            config: [__filename]
        }
    },
    plugins: [
        new CopyPlugin({
            patterns: [
                { from: 'serviceworker.js', to: 'serviceworker.js' }
            ]
        })
    ]
});
