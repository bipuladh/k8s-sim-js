const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');

const isExtensionPackageBuild = process.env.EXTENSION_BUILD === '1';
const outputPath = isExtensionPackageBuild
  ? path.resolve(__dirname, '../browser-extension/build/dist')
  : path.resolve(__dirname, '../browser-extension/dist');

module.exports = {
  entry: {
    dashboard: './src/dashboard.tsx',
  },
  output: {
    path: outputPath,
    filename: '[name].js',
    clean: !isExtensionPackageBuild,
  },
  module: {
    rules: [
      {
        test: /\.tsx?$/,
        use: 'ts-loader',
        exclude: /node_modules/,
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader'],
      },
    ],
  },
  resolve: {
    extensions: ['.tsx', '.ts', '.js', '.jsx'],
  },
  plugins: [
    new HtmlWebpackPlugin({
      template: './src/dashboard.html',
      filename: 'dashboard.html',
      chunks: ['dashboard'],
    }),
  ],
  optimization: {
    splitChunks: {
      chunks: 'all',
      name: 'vendor',
    },
  },
};
