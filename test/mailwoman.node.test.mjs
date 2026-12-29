// SPDX-FileCopyrightText: Sister Software
// SPDX-License-Identifier: MIT

import assert from "node:assert/strict"
import test from "node:test"

import { MailwomanApi } from "../dist/credentials/MailwomanApi.credentials.js"
import { Mailwoman } from "../dist/nodes/Mailwoman/Mailwoman.node.js"

function createMockExecuteContext({
	items,
	parametersByItem,
	credentials = { baseUrl: "http://localhost:9895", apiKey: "" },
	continueOnFail = false,
	httpRequestImpl,
	httpRequestWithAuthImpl,
}) {
	const calls = {
		httpRequest: [],
		httpRequestWithAuthentication: [],
	}

	const context = {
		getInputData: () => items,
		getNodeParameter: (name, itemIndex, fallback) => {
			const itemParams = parametersByItem[itemIndex] ?? parametersByItem[0] ?? {}

			return name in itemParams ? itemParams[name] : fallback
		},
		getCredentials: async (type) => {
			assert.equal(type, "mailwomanApi")

			return credentials
		},
		getNode: () => ({
			id: "mailwoman-test-node",
			name: "Mailwoman",
			type: "n8n-nodes-mailwoman.mailwoman",
			typeVersion: 1,
			position: [0, 0],
			parameters: {},
		}),
		continueOnFail: () => continueOnFail,
		helpers: {
			httpRequest: async (options) => {
				calls.httpRequest.push(options)

				if (httpRequestImpl) return await httpRequestImpl(options)

				return { ok: true }
			},
			httpRequestWithAuthentication: async (credentialType, options) => {
				calls.httpRequestWithAuthentication.push({ credentialType, options })

				if (httpRequestWithAuthImpl) return await httpRequestWithAuthImpl(credentialType, options)

				return { ok: true }
			},
		},
	}

	return { context, calls }
}

await test("MailwomanApi credential defines baseUrl, optional apiKey, Bearer auth, and /health test", () => {
	const cred = new MailwomanApi()
	assert.equal(cred.name, "mailwomanApi")
	assert.equal(cred.displayName, "Mailwoman API")

	const baseUrlProp = cred.properties.find((p) => p.name === "baseUrl")
	const apiKeyProp = cred.properties.find((p) => p.name === "apiKey")

	assert.equal(baseUrlProp?.default, "http://localhost:9895")
	assert.equal(baseUrlProp?.required, true)
	assert.equal(apiKeyProp?.required, false)
	assert.equal(apiKeyProp?.typeOptions?.password, true)

	assert.equal(cred.test.request.url, "/health")
	assert.equal(cred.test.request.method, "GET")
	assert.equal(cred.authenticate.type, "generic")
})

await test("Mailwoman node enables usableAsTool and requires mailwomanApi credentials", () => {
	const node = new Mailwoman()
	assert.equal(node.description.usableAsTool, true)
	assert.equal(node.description.name, "mailwoman")
	assert.deepEqual(node.description.credentials, [{ name: "mailwomanApi", required: true }])
})

await test("parse operation sends POST /parse with address and options using httpRequest when apiKey is empty", async () => {
	const node = new Mailwoman()

	const mockResponse = {
		input: "350 5th Ave, New York, NY 10118",
		components: [
			{ tag: "house_number", value: "350" },
			{ tag: "street", value: "5th Ave" },
			{ tag: "locality", value: "New York" },
			{ tag: "region", value: "NY" },
			{ tag: "postcode", value: "10118" },
		],
		tree: { raw: "350 5th Ave, New York, NY 10118", roots: [] },
		debug: null,
	}

	const { context, calls } = createMockExecuteContext({
		items: [{ json: {} }],
		credentials: { baseUrl: "http://localhost:9895/", apiKey: "" },
		parametersByItem: [
			{
				operation: "parse",
				address: "350 5th Ave, New York, NY 10118",
				parseOptions: { inputMode: "formatted", debug: true },
			},
		],
		httpRequestImpl: async () => mockResponse,
	})

	const [output] = await node.execute.call(context)

	assert.equal(calls.httpRequest.length, 1)
	assert.equal(calls.httpRequestWithAuthentication.length, 0)
	assert.equal(calls.httpRequest[0].method, "POST")
	assert.equal(calls.httpRequest[0].url, "http://localhost:9895/parse")

	assert.deepEqual(calls.httpRequest[0].body, {
		address: "350 5th Ave, New York, NY 10118",
		debug: true,
		input_mode: "formatted",
	})

	assert.deepEqual(output, [{ json: mockResponse, pairedItem: { item: 0 } }])
})

await test("geocode operation sends POST /geocode via httpRequestWithAuthentication when apiKey is provided", async () => {
	const node = new Mailwoman()

	const mockResponse = {
		input: "1600 Pennsylvania Ave NW, Washington, DC 20500",
		lat: 38.8977,
		lon: -77.0365,
		resolution_tier: "address_point",
		epistemic_status: "observed",
		countryCode: "US",
	}

	const { context, calls } = createMockExecuteContext({
		items: [{ json: {} }],
		credentials: { baseUrl: "https://api.example.com/mailwoman", apiKey: "mw-secret-token" },
		parametersByItem: [
			{
				operation: "geocode",
				address: "1600 Pennsylvania Ave NW, Washington, DC 20500",
				geocodeOptions: {
					inputMode: "auto",
					profile: "legal",
					includeTree: true,
					includePositions: true,
					positionPreference: "rooftop",
					includeStandardized: true,
					postalStandard: "usps-pub28",
					biasLat: 38.9,
					biasLon: -77.03,
					biasWeight: 0.75,
					parentId: 85_633_793,
					parentScope: "soft",
					outcomeHint: "address",
				},
			},
		],
		httpRequestWithAuthImpl: async () => mockResponse,
	})

	const [output] = await node.execute.call(context)

	assert.equal(calls.httpRequest.length, 0)
	assert.equal(calls.httpRequestWithAuthentication.length, 1)
	assert.equal(calls.httpRequestWithAuthentication[0].credentialType, "mailwomanApi")
	assert.equal(calls.httpRequestWithAuthentication[0].options.url, "https://api.example.com/mailwoman/geocode")

	assert.deepEqual(calls.httpRequestWithAuthentication[0].options.body, {
		address: "1600 Pennsylvania Ave NW, Washington, DC 20500",
		input_mode: "auto",
		profile: "legal",
		include_tree: true,
		include_positions: true,
		position_preference: "rooftop",
		include_standardized: true,
		postal_standard: "usps-pub28",
		outcome_hint: "address",
		bias: [{ lat: 38.9, lon: -77.03, weight: 0.75 }],
		parent: { id: 85_633_793, scope: "soft" },
	})

	assert.deepEqual(output, [{ json: mockResponse, pairedItem: { item: 0 } }])
})

await test("reverse operation sends POST /reverse with lat, lon, parsed layers, and limit", async () => {
	const node = new Mailwoman()

	const mockResponse = {
		lat: 40.7484,
		lon: -73.9857,
		containment: "polygon",
		hierarchy: [
			{ id: 85_977_539, name: "New York", placetype: "locality", country: "US" },
			{ id: 85_688_543, name: "New York", placetype: "region", country: "US" },
		],
	}

	const { context, calls } = createMockExecuteContext({
		items: [{ json: {} }],
		parametersByItem: [
			{
				operation: "reverse",
				latitude: 40.7484,
				longitude: -73.9857,
				reverseOptions: {
					layers: "locality, region , country",
					limit: 3,
				},
			},
		],
		httpRequestImpl: async () => mockResponse,
	})

	const [output] = await node.execute.call(context)

	assert.equal(calls.httpRequest[0].url, "http://localhost:9895/reverse")

	assert.deepEqual(calls.httpRequest[0].body, {
		lat: 40.7484,
		lon: -73.9857,
		layers: ["locality", "region", "country"],
		limit: 3,
	})

	assert.deepEqual(output, [{ json: mockResponse, pairedItem: { item: 0 } }])
})

await test("format operation parses JSON components and sends POST /format", async () => {
	const node = new Mailwoman()

	const mockResponse = {
		formatted: "350 5th Ave\nNew York, NY 10118",
		canonicalKey: "us|ny|new york|10118|5th ave|350",
		lines: ["350 5th Ave", "New York, NY 10118"],
		standard: "usps-pub28",
	}

	const { context, calls } = createMockExecuteContext({
		items: [{ json: {} }],
		parametersByItem: [
			{
				operation: "format",
				country: "US",
				components: JSON.stringify({
					house_number: "350",
					street: "5th Ave",
					locality: "New York",
					region: "NY",
					postcode: "10118",
				}),
				formatOptions: {
					standard: "usps-pub28",
					includeS42Elements: true,
					singleLine: true,
					separator: ", ",
					script: "latin",
				},
			},
		],
		httpRequestImpl: async () => mockResponse,
	})

	const [output] = await node.execute.call(context)

	assert.equal(calls.httpRequest[0].url, "http://localhost:9895/format")

	assert.deepEqual(calls.httpRequest[0].body, {
		country: "US",
		components: {
			house_number: "350",
			street: "5th Ave",
			locality: "New York",
			region: "NY",
			postcode: "10118",
		},
		standard: "usps-pub28",
		includeS42Elements: true,
		options: {
			singleLine: true,
			separator: ", ",
			script: "latin",
		},
	})

	assert.deepEqual(output, [{ json: mockResponse, pairedItem: { item: 0 } }])
})

await test("standardize operation sends POST /standardize with options", async () => {
	const node = new Mailwoman()

	const mockResponse = {
		action: "ACCEPT",
		formatted: "350 5TH AVE\nNEW YORK NY 10118",
		standard: "usps-pub28",
	}

	const { context, calls } = createMockExecuteContext({
		items: [{ json: {} }],
		parametersByItem: [
			{
				operation: "standardize",
				address: "350 5th Ave, New York, NY 10118",
				standardizeOptions: {
					country: "US",
					postalStandard: "usps-pub28",
					inputMode: "formatted",
					allowOsmStandardization: false,
				},
			},
		],
		httpRequestImpl: async () => mockResponse,
	})

	const [output] = await node.execute.call(context)

	assert.equal(calls.httpRequest[0].url, "http://localhost:9895/standardize")

	assert.deepEqual(calls.httpRequest[0].body, {
		address: "350 5th Ave, New York, NY 10118",
		country: "US",
		postal_standard: "usps-pub28",
		input_mode: "formatted",
		allow_osm_standardization: false,
	})

	assert.deepEqual(output, [{ json: mockResponse, pairedItem: { item: 0 } }])
})

await test("continueOnFail captures per-item errors and continues processing subsequent items", async () => {
	const node = new Mailwoman()
	let callCount = 0

	const { context } = createMockExecuteContext({
		items: [{ json: { id: 1 } }, { json: { id: 2 } }],
		continueOnFail: true,
		parametersByItem: [
			{ operation: "parse", address: "bad address" },
			{ operation: "parse", address: "10 Downing St, London" },
		],
		httpRequestImpl: async () => {
			callCount += 1

			if (callCount === 1) {
				throw new Error("Service unavailable (503)")
			}

			return { input: "10 Downing St, London", components: [] }
		},
	})

	const [output] = await node.execute.call(context)

	assert.equal(output.length, 2)
	assert.equal(output[0].json.error, "Service unavailable (503)")
	assert.deepEqual(output[0].pairedItem, { item: 0 })

	assert.deepEqual(output[1], {
		json: { input: "10 Downing St, London", components: [] },
		pairedItem: { item: 1 },
	})
})

await test("throws NodeApiError when continueOnFail is false", async () => {
	const node = new Mailwoman()

	const { context } = createMockExecuteContext({
		items: [{ json: {} }],
		continueOnFail: false,
		parametersByItem: [{ operation: "geocode", address: "350 5th Ave" }],
		httpRequestImpl: async () => {
			throw new Error("Geocoder unavailable")
		},
	})

	await assert.rejects(() => node.execute.call(context), /Geocoder unavailable/)
})

await test("format operation throws NodeOperationError on invalid JSON components", async () => {
	const node = new Mailwoman()

	const { context } = createMockExecuteContext({
		items: [{ json: {} }],
		continueOnFail: false,
		parametersByItem: [
			{
				operation: "format",
				country: "US",
				components: '["not", "an", "object"]',
				formatOptions: {},
			},
		],
	})

	await assert.rejects(() => node.execute.call(context), /Components must be a JSON object/)
})

await test("parse operation omits unset optional fields from request body", async () => {
	const node = new Mailwoman()

	const { context, calls } = createMockExecuteContext({
		items: [{ json: {} }],
		parametersByItem: [
			{
				operation: "parse",
				address: "10 Downing St, London",
				parseOptions: {},
			},
		],
		httpRequestImpl: async () => ({ input: "10 Downing St, London", components: [] }),
	})

	await node.execute.call(context)
	assert.deepEqual(calls.httpRequest[0].body, { address: "10 Downing St, London" })
})
