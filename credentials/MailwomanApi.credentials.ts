// SPDX-FileCopyrightText: Sister Software
// SPDX-License-Identifier: MIT

import type { IAuthenticateGeneric, ICredentialTestRequest, ICredentialType, Icon, INodeProperties } from "n8n-workflow"

export class MailwomanApi implements ICredentialType {
	name = "mailwomanApi"

	displayName = "Mailwoman API"

	icon: Icon = {
		light: "file:../nodes/Mailwoman/mailwoman.svg",
		dark: "file:../nodes/Mailwoman/mailwoman.dark.svg",
	}

	documentationUrl = "https://github.com/mailwoman/n8n-nodes-mailwoman#credentials"

	properties: INodeProperties[] = [
		{
			displayName: "Base URL",
			name: "baseUrl",
			type: "string",
			default: "http://localhost:9895",
			placeholder: "http://localhost:9895",
			required: true,
			description:
				"Base URL of your Mailwoman HTTP API server (default port 9895 for mailwoman serve, Docker, and Helm deployments)",
		},
		{
			displayName: "API Key",
			name: "apiKey",
			type: "string",
			typeOptions: { password: true },
			default: "",
			required: false,
			description:
				"Optional Bearer token for authenticated reverse proxies or hosted Mailwoman endpoints. Leave blank for unauthenticated local servers.",
		},
	]

	authenticate: IAuthenticateGeneric = {
		type: "generic",
		properties: {
			headers: {
				Authorization: '={{$credentials.apiKey ? "Bearer " + $credentials.apiKey : undefined}}',
			},
		},
	}

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
			url: "/health",
			method: "GET",
		},
	}
}
