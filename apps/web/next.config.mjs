/** @type {import('next').NextConfig} */
export default {
  output: "standalone", // self-contained server for the Docker image (see apps/web/Dockerfile)
  transpilePackages: ["three"],
};
