const { createProxyMiddleware } = require('http-proxy-middleware');

function stripSensitiveHeaders(proxyReq) {
  proxyReq.removeHeader('cookie');
  proxyReq.removeHeader('authorization');
  proxyReq.removeHeader('proxy-authorization');
}

function isLocalIndexerTarget(target) {
  try {
    return new URL(target).port === '9090';
  } catch {
    return false;
  }
}

function indexerProxy(target) {
  const local = isLocalIndexerTarget(target);
  return createProxyMiddleware('/api/indexer', {
    target,
    changeOrigin: true,
    secure: true,
    pathRewrite: local
      ? {
          '^/api/indexer/status/?$': '/status',
          '^/api/indexer/address': '/api/address',
        }
      : { '^/api/indexer': '/v1/indexer' },
    onProxyReq: stripSensitiveHeaders,
  });
}

module.exports = function setupProxy(app) {
  const indexerApiUrl = process.env.REACT_APP_INDEXER_API_URL || '/api/indexer';
  const target = process.env.REACT_APP_INDEXER_PROXY_TARGET;
  if (!target) {
    if (indexerApiUrl === '/v1/indexer') {
      throw new Error('REACT_APP_INDEXER_PROXY_TARGET is required when REACT_APP_INDEXER_API_URL is /v1/indexer');
    }
    return;
  }
  app.use(indexerProxy(target));
  app.use(
    createProxyMiddleware('/v1/indexer', {
      target,
      changeOrigin: true,
      secure: true,
      onProxyReq: stripSensitiveHeaders,
    }),
  );
};
