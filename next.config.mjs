const headers = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  // Browsers ignore this over plain http, so local development is unaffected
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
];

export default {
  poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers }],
};
