/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // 输出独立可运行目录（.next/standalone），用于 Docker / 云托管部署
  output: 'standalone',
};

export default nextConfig;
