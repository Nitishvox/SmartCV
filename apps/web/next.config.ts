import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dirname = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  // Keep Next from treating the user's home folder as the workspace root.
  outputFileTracingRoot: dirname,
};

export default nextConfig;
