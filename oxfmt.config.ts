// SPDX-FileCopyrightText: Sister Software
// SPDX-License-Identifier: MIT

/**
 * Oxfmt configuration for n8n-nodes-mailwoman.
 */

import { sisterSoftwareOxfmtConfig } from "@sister.software/oxfmt-config"
import type { OxfmtConfig } from "oxfmt"

const config: OxfmtConfig = {
	...sisterSoftwareOxfmtConfig,
	// Keep `eslint.config.mjs` byte-unmodified for `n8n-node lint` strict cloud-support mode.
	ignorePatterns: [".yarn", "eslint.config.mjs"],
}

export default config
