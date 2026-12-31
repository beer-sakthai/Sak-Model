import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  TRUST_GGUF_ARTIFACTS,
  TRUST_TAMPER_SCENARIOS,
  computeMerkleRoot,
  computeTrustProvenanceReport,
  sha256Hex,
  shortDigest,
} from "../src/app/utils/trust-provenance";

describe("Trust Stage Verifiable Provenance, Cryptographic Hashing & Tamper-Evident Weights", () => {
  it("computes spec-compliant FIPS 180-4 SHA-256 digests matching NIST test vectors", () => {
    assert.equal(
      sha256Hex(""),
      "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
    );
    assert.equal(
      sha256Hex("abc"),
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
    assert.equal(
      sha256Hex("abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq"),
      "248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1"
    );
  });

  it("defines 4 official SakThai GGUF artifacts and 4 tamper-evidence scenarios", () => {
    assert.equal(TRUST_GGUF_ARTIFACTS.length, 4);
    assert.equal(TRUST_TAMPER_SCENARIOS.length, 4);
    assert.equal(shortDigest("abcdef0123456789abcdef", 8), "abcdef01…abcdef");
    assert.equal(computeMerkleRoot([]), sha256Hex("empty-merkle"));
  });

  it("reports Verified Intact when all 4 weight shards and SLSA attestation match", () => {
    const report = computeTrustProvenanceReport("sakthai-0.5b-v9", "clean", "sha256");

    assert.equal(report.verdict, "Verified Intact");
    assert.equal(report.intactShardCount, 4);
    assert.equal(report.totalShardCount, 4);
    assert.equal(report.signatureVerified, true);
    assert.equal(report.observedFileSha256, report.expectedFileSha256);
    assert.equal(report.observedRootHash, report.expectedRootHash);
    assert.ok(report.shards.every((s) => s.intact));
    assert.ok(report.provenanceSteps.every((step) => step.status === "Verified"));
    assert.match(report.verifyCliCommand, /sha256sum -c -/);
    assert.match(report.verifyCliCommand, /cosign verify-blob/);
  });

  it("pinpoints header metadata drift and attention tensor bit-flips as Tamper Detected", () => {
    const headerReport = computeTrustProvenanceReport("sakthai-1.5b", "header-drift", "sha256");
    assert.equal(headerReport.verdict, "Tamper Detected");
    assert.equal(headerReport.intactShardCount, 3);
    assert.equal(headerReport.signatureVerified, false);
    assert.notEqual(headerReport.observedRootHash, headerReport.expectedRootHash);
    assert.notEqual(headerReport.observedFileSha256, headerReport.expectedFileSha256);
    assert.equal(headerReport.shards[0].id, "header");
    assert.equal(headerReport.shards[0].intact, false);
    assert.ok(headerReport.shards.slice(1).every((s) => s.intact));

    const bitflipReport = computeTrustProvenanceReport("sakthai-3b-v8.1", "weight-bitflip", "merkle");
    assert.equal(bitflipReport.verdict, "Tamper Detected");
    assert.equal(bitflipReport.intactShardCount, 3);
    assert.equal(bitflipReport.shards[2].id, "attention");
    assert.equal(bitflipReport.shards[2].intact, false);
    assert.equal(bitflipReport.provenanceSteps[2].status, "Tampered");
    assert.equal(bitflipReport.provenanceSteps[3].status, "Tampered");
    assert.match(bitflipReport.verifyCliCommand, /sakthai-verify merkle/);
    assert.match(bitflipReport.chatPrompt, /SakThai 3B v8\.1.*SHA-256 Merkle Tree.*Tamper Detected/);
  });

  it("flags an unsigned mirror as Attestation Unverified while keeping all 4 shards intact", () => {
    const report = computeTrustProvenanceReport("sakthai-router-1.5b", "unsigned-mirror", "merkle");

    assert.equal(report.verdict, "Attestation Unverified");
    assert.equal(report.intactShardCount, 4);
    assert.equal(report.signatureVerified, false);
    assert.equal(report.observedRootHash, report.expectedRootHash);
    assert.equal(report.provenanceSteps[2].status, "Verified");
    assert.equal(report.provenanceSteps[3].status, "Unverified");
  });
});
