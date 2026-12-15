/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  transpilePackages: ['three', '@pixiv/three-vrm'],
  devIndicators: false,
  // Either option makes `next dev` write managed blocks into AGENTS.md, and agentUpgrade also stops an agent's
  // build at upgrade reminders. AGENTS.md already covers upgrades.
  agentRules: false,
  experimental: { agentUpgrade: false },
}

export default nextConfig
