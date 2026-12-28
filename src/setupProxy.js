const { createProxyMiddleware } = require('http-proxy-middleware');

module.exports = function setupProxy(app) {
  const indexerApiUrl = process.env.REACT_APP_INDEXER_API_URL;
  const target = process.env.REACT_APP_INDEXER_PROXY_TARGET;
  if (indexerApiUrl !== '/v1/indexer') return;
  if (!target) {
    throw new Error('REACT_APP_INDEXER_PROXY_TARGET is required when REACT_APP_INDEXER_API_URL is /v1/indexer');
  }
  app.use(
    createProxyMiddleware('/v1/indexer', {
      target,
      changeOrigin: true,
      secure: true,
    }),
  );
};
