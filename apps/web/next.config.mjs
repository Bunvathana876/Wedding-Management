export default {
  async redirects() { return [{source:'/',destination:'/km',permanent:false}]; },
  async rewrites() { return [{source:'/api/:path*',destination:(process.env.API_INTERNAL_URL || 'http://127.0.0.1:4000') + '/api/:path*'}]; }
};
