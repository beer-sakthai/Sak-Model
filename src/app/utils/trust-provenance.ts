export type TrustArtifactId =
  | "sakthai-0.5b-v9"
  | "sakthai-1.5b"
  | "sakthai-3b-v8.1"
  | "sakthai-router-1.5b";

export type TrustTamperMode =
  | "clean"
  | "header-drift"
  | "weight-bitflip"
  | "unsigned-mirror";

export type TrustHashMode = "sha256" | "merkle";

export interface TrustGgufArtifact {
  id: TrustArtifactId;
  name: string;
  repoId: string;
  filename: string;
  quantization: string;
  sizeLabel: string;
  tensorCount: number;
  baseCheckpoint: string;
  slsaLevel: string;
  signerIdentity: string;
  shardSeedPrefix: string;
}

export interface TrustWeightShard {
  id: string;
  label: string;
  byteRange: string;
  expectedHash: string;
  observedHash: string;
  intact: boolean;
}

export interface TrustProvenanceStep {
  id: string;
  label: string;
  actor: string;
  digestShort: string;
  status: "Verified" | "Tampered" | "Unverified";
}

export interface ComputedTrustProvenanceReport {
  artifact: TrustGgufArtifact;
  tamperMode: TrustTamperMode;
  hashMode: TrustHashMode;
  verdict: "Verified Intact" | "Tamper Detected" | "Attestation Unverified";
  expectedRootHash: string;
  observedRootHash: string;
  expectedFileSha256: string;
  observedFileSha256: string;
  intactShardCount: number;
  totalShardCount: number;
  signatureVerified: boolean;
  shards: TrustWeightShard[];
  provenanceSteps: TrustProvenanceStep[];
  verifyCliCommand: string;
  chatPrompt: string;
}

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

/**
 * Pure, spec-compliant synchronous SHA-256 implementation (FIPS 180-4)
 * for deterministic browser + Node verification without external crypto dependencies.
 */
export function sha256Hex(message: string): string {
  const utf8 = new TextEncoder().encode(message);
  const bitLen = utf8.length * 8;
  const paddedLen = Math.ceil((utf8.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(utf8);
  padded[utf8.length] = 0x80;

  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, "0"))
    .join("");
}

export const TRUST_GGUF_ARTIFACTS: TrustGgufArtifact[] = [
  {
    id: "sakthai-0.5b-v9",
    name: "SakThai 0.5B v9",
    repoId: "Nanthasit/sakthai-context-0.5b-merged-v9-GGUF",
    filename: "sakthai-context-0.5b-merged-v9-Q4_K_M.gguf",
    quantization: "Q4_K_M",
    sizeLabel: "379 MB",
    tensorCount: 290,
    baseCheckpoint: "Qwen/Qwen2.5-0.5B-Instruct",
    slsaLevel: "SLSA Build L2",
    signerIdentity: "release-ci@nanthasit-hub.org",
    shardSeedPrefix: "sakthai:0.5b:v9:q4_k_m",
  },
  {
    id: "sakthai-1.5b",
    name: "SakThai 1.5B",
    repoId: "Nanthasit/sakthai-context-1.5b-merged-GGUF",
    filename: "sakthai-context-1.5b-merged-Q4_K_M.gguf",
    quantization: "Q4_K_M",
    sizeLabel: "1.02 GB",
    tensorCount: 338,
    baseCheckpoint: "Qwen/Qwen2.5-1.5B-Instruct",
    slsaLevel: "SLSA Build L2",
    signerIdentity: "release-ci@nanthasit-hub.org",
    shardSeedPrefix: "sakthai:1.5b:merged:q4_k_m",
  },
  {
    id: "sakthai-3b-v8.1",
    name: "SakThai 3B v8.1",
    repoId: "Nanthasit/sakthai-context-3b-merged-v8.1-GGUF",
    filename: "sakthai-context-3b-merged-v8.1-Q4_K_M.gguf",
    quantization: "Q4_K_M",
    sizeLabel: "1.93 GB",
    tensorCount: 434,
    baseCheckpoint: "Qwen/Qwen2.5-3B-Instruct",
    slsaLevel: "SLSA Build L3",
    signerIdentity: "release-ci@nanthasit-hub.org",
    shardSeedPrefix: "sakthai:3b:v8.1:q4_k_m",
  },
  {
    id: "sakthai-router-1.5b",
    name: "Router 1.5B",
    repoId: "Nanthasit/house-of-sak-router-1.5b-GGUF",
    filename: "house-of-sak-router-1.5b-Q5_K_M.gguf",
    quantization: "Q5_K_M",
    sizeLabel: "1.18 GB",
    tensorCount: 338,
    baseCheckpoint: "Qwen/Qwen2.5-1.5B-Instruct",
    slsaLevel: "SLSA Build L2",
    signerIdentity: "release-ci@nanthasit-hub.org",
    shardSeedPrefix: "sakthai:router-1.5b:q5_k_m",
  },
];

export const TRUST_TAMPER_SCENARIOS: Array<{
  id: TrustTamperMode;
  label: string;
  description: string;
}> = [
  {
    id: "clean",
    label: "Intact Weights",
    description: "All 4 tensor shards and SLSA transparency signature match expected digests.",
  },
  {
    id: "header-drift",
    label: "Metadata Drift",
    description: "Simulates an unauthorized edit to the GGUF chat template or tokenizer header.",
  },
  {
    id: "weight-bitflip",
    label: "Tensor Bit-Flip",
    description: "Simulates a 1-bit silent corruption or supply-chain weight modification in attention blocks.",
  },
  {
    id: "unsigned-mirror",
    label: "Unverified Mirror",
    description: "Weight digests match, but the Sigstore/SLSA release attestation cannot be verified.",
  },
];

export function getTrustArtifactById(id: TrustArtifactId): TrustGgufArtifact {
  return TRUST_GGUF_ARTIFACTS.find((a) => a.id === id) ?? TRUST_GGUF_ARTIFACTS[0];
}

export function shortDigest(hex: string, len = 14): string {
  if (hex.length <= len) return hex;
  return `${hex.slice(0, len)}…${hex.slice(-6)}`;
}

export function computeMerkleRoot(hashes: string[]): string {
  if (hashes.length === 0) return sha256Hex("empty-merkle");
  let level = [...hashes];
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = level[i + 1] ?? left;
      next.push(sha256Hex(`${left}:${right}`));
    }
    level = next;
  }
  return level[0];
}

export function computeTrustProvenanceReport(
  artifactId: TrustArtifactId,
  tamperMode: TrustTamperMode,
  hashMode: TrustHashMode
): ComputedTrustProvenanceReport {
  const artifact = getTrustArtifactById(artifactId);

  const shardSpecs: Array<{ id: string; label: string; byteRange: string }> = [
    { id: "header", label: "GGUF Header & Chat Template", byteRange: "0x00000000 – 0x00040000" },
    { id: "embeddings", label: "Token Embedding Table", byteRange: "0x00040000 – 0x05800000" },
    { id: "attention", label: "Attention & FFN Blocks", byteRange: "0x05800000 – 0x16C00000" },
    { id: "lm-head", label: "Output Head & RMSNorm", byteRange: "0x16C00000 – EOF" },
  ];

  const shards: TrustWeightShard[] = shardSpecs.map((spec) => {
    const baseInput = `${artifact.shardSeedPrefix}:${spec.id}:v1`;
    const expectedHash = sha256Hex(baseInput);

    let observedInput = baseInput;
    if (tamperMode === "header-drift" && spec.id === "header") {
      observedInput = `${baseInput}:tampered-template-injection`;
    } else if (tamperMode === "weight-bitflip" && spec.id === "attention") {
      observedInput = `${baseInput}:bitflip-layer14-qproj`;
    }

    const observedHash = sha256Hex(observedInput);
    return {
      ...spec,
      expectedHash,
      observedHash,
      intact: expectedHash === observedHash,
    };
  });

  const expectedRootHash = computeMerkleRoot(shards.map((s) => s.expectedHash));
  const observedRootHash = computeMerkleRoot(shards.map((s) => s.observedHash));

  const expectedFileSha256 = sha256Hex(
    `${artifact.filename}:manifest:${shards.map((s) => s.expectedHash).join("|")}`
  );
  const observedFileSha256 = sha256Hex(
    `${artifact.filename}:manifest:${shards.map((s) => s.observedHash).join("|")}`
  );

  const intactShardCount = shards.filter((s) => s.intact).length;
  const totalShardCount = shards.length;
  const hashesMatch = intactShardCount === totalShardCount;
  const signatureVerified = hashesMatch && tamperMode !== "unsigned-mirror";

  const verdict: "Verified Intact" | "Tamper Detected" | "Attestation Unverified" = !hashesMatch
    ? "Tamper Detected"
    : !signatureVerified
      ? "Attestation Unverified"
      : "Verified Intact";

  const provenanceSteps: TrustProvenanceStep[] = [
    {
      id: "base",
      label: `Base Checkpoint (${artifact.baseCheckpoint})`,
      actor: "Upstream Hugging Face Commit",
      digestShort: shortDigest(sha256Hex(artifact.baseCheckpoint), 12),
      status: "Verified",
    },
    {
      id: "sft-merge",
      label: "Bilingual Thai/EN QLoRA Merge",
      actor: "Deterministic Trainer Seed",
      digestShort: shortDigest(sha256Hex(`${artifact.id}:qlora-merge`), 12),
      status: "Verified",
    },
    {
      id: "gguf-pack",
      label: `GGUF ${artifact.quantization} Packing (${artifact.tensorCount} tensors)`,
      actor: "llama-quantize + imatrix",
      digestShort: shortDigest(observedRootHash, 12),
      status: hashesMatch ? "Verified" : "Tampered",
    },
    {
      id: "attestation",
      label: `${artifact.slsaLevel} Transparency Log`,
      actor: artifact.signerIdentity,
      digestShort: shortDigest(observedFileSha256, 12),
      status: signatureVerified ? "Verified" : hashesMatch ? "Unverified" : "Tampered",
    },
  ];

  const primaryExpected = hashMode === "merkle" ? expectedRootHash : expectedFileSha256;
  const verifyCliCommand =
    hashMode === "merkle"
      ? `sakthai-verify merkle --file ${artifact.filename} --expected-root ${expectedRootHash}\n` +
        `cosign verify-blob --bundle ${artifact.filename}.sigstore.json --certificate-identity ${artifact.signerIdentity} ${artifact.filename}`
      : `echo "${expectedFileSha256}  ${artifact.filename}" | sha256sum -c -\n` +
        `cosign verify-blob --bundle ${artifact.filename}.sigstore.json --certificate-identity ${artifact.signerIdentity} ${artifact.filename}`;

  const chatPrompt =
    `Draft a Sak Cycle Trust-stage provenance & tamper-evidence audit for ${artifact.name} (${artifact.repoId}, ${artifact.quantization}) ` +
    `using ${hashMode === "merkle" ? "SHA-256 Merkle Tree" : "SHA-256 File Digest"} verification — status: ${verdict} ` +
    `(${intactShardCount}/${totalShardCount} shards intact, expected digest ${shortDigest(primaryExpected, 16)}). ` +
    `Outline step-by-step quarantine and re-verification procedures for local zero-key GGUF deployments.`;

  return {
    artifact,
    tamperMode,
    hashMode,
    verdict,
    expectedRootHash,
    observedRootHash,
    expectedFileSha256,
    observedFileSha256,
    intactShardCount,
    totalShardCount,
    signatureVerified,
    shards,
    provenanceSteps,
    verifyCliCommand,
    chatPrompt,
  };
}
