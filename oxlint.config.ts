// SPDX-FileCopyrightText: Sister Software
// SPDX-License-Identifier: MIT

/**
 * Oxlint configuration for n8n-nodes-mailwoman.
 */

import { createOxlintConfig, DefaultIgnorePatterns } from "@sister.software/oxlint-config"

export default createOxlintConfig({
	copyrightText: "Sister Software",
	spdxLicenseIdentifier: "MIT",
	// Keep `eslint.config.mjs` byte-unmodified for `n8n-node lint` strict cloud-support mode.
	ignorePatterns: [...DefaultIgnorePatterns, "eslint.config.mjs"],
})
