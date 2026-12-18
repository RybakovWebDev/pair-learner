/** @type {import('next').NextConfig} */
const nextConfig = {
  // Every page becomes a file in `out`, and nothing of ours runs on a server. `npm start` serves them like Vercel does.
  output: "export",
  // A page for addresses that aren't pages, besides the two trees of pages (app/global-not-found.tsx).
  experimental: { globalNotFound: true },
  images: { unoptimized: true }, // making smaller ones takes a server
  env: { BUILD_YEAR: String(new Date().getFullYear()) },
  // Only for `next dev`: lets a phone on the same Wi-Fi open the site by this computer's address.
  allowedDevOrigins: ["192.168.*.*"],
};

export default nextConfig;
