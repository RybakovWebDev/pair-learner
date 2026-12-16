/** @type {import('next').NextConfig} */
const nextConfig = {
  // Only for `next dev`: lets a phone on the same Wi-Fi open the site by this computer's address.
  allowedDevOrigins: ["192.168.*.*"],
};

export default nextConfig;
