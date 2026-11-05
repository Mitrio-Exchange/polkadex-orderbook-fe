import { verifyArtifact } from "./ipfsArtifact.mjs";
const manifest = verifyArtifact(process.argv[2] ?? "dist-ipfs");
console.log(`IPFS package verified: ${Object.keys(manifest.files).length} files; source ${manifest.source.commit}${manifest.source.dirty ? " (uncommitted changes)" : ""}`);
