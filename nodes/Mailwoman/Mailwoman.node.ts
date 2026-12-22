import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

const DEFAULT_BASE_URL = 'http://localhost:9895';

const POSTAL_STANDARD_OPTIONS = [
	{
		name: 'AFNOR NF Z 10-011 (France)',
		value: 'afnor-nf-z-10-011',
	},
	{
		name: 'DIN 5008 (Germany)',
		value: 'din-5008',
	},
	{
		name: 'National Default',
		value: 'national',
	},
	{
		name: 'UPU S42 (International)',
		value: 'upu-s42',
	},
	{
		name: 'USPS Publication 28 (US)',
		value: 'usps-pub28',
	},
];

const INPUT_MODE_OPTIONS = [
	{
		name: 'Auto',
		value: 'auto',
	},
	{
		name: 'Formatted',
		value: 'formatted',
	},
	{
		name: 'Fragmented',
		value: 'fragmented',
	},
];

function normalizeBaseUrl(rawUrl: unknown): string {
	const value = typeof rawUrl === 'string' && rawUrl.trim() ? rawUrl.trim() : DEFAULT_BASE_URL;
	return value.replace(/\/+$/, '');
}

async function mailwomanRequest(
	context: IExecuteFunctions,
	path: string,
	body: IDataObject,
): Promise<IDataObject> {
	const credentials = await context.getCredentials('mailwomanApi');
	const baseUrl = normalizeBaseUrl(credentials.baseUrl);
	const apiKey = typeof credentials.apiKey === 'string' ? credentials.apiKey.trim() : '';

	const options: IHttpRequestOptions = {
		method: 'POST',
		url: `${baseUrl}${path}`,
		body,
		json: true,
		headers: {
			Accept: 'application/json',
			'Content-Type': 'application/json',
		},
	};

	if (apiKey) {
		return (await context.helpers.httpRequestWithAuthentication.call(
			context,
			'mailwomanApi',
			options,
		)) as IDataObject;
	}

	return (await context.helpers.httpRequest.call(context, options)) as IDataObject;
}

export class Mailwoman implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Mailwoman',
		name: 'mailwoman',
		icon: {
			light: 'file:mailwoman.svg',
			dark: 'file:mailwoman.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description:
			'Parse, geocode, reverse-geocode, format, and standardize international postal addresses with Mailwoman',
		defaults: {
			name: 'Mailwoman',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: 'mailwomanApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Format Address',
						value: 'format',
						description:
							'Render structured address components into formatted envelope lines and a canonical match key',
						action: 'Format an address from structured components',
					},
					{
						name: 'Geocode Address',
						value: 'geocode',
						description:
							'Resolve a postal address string to WGS-84 coordinates, hierarchy, and provenance',
						action: 'Geocode an address to coordinates',
					},
					{
						name: 'Parse Address',
						value: 'parse',
						description:
							'Parse a postal address string into structured components and a decoded address tree',
						action: 'Parse an address into structured components',
					},
					{
						name: 'Reverse Geocode',
						value: 'reverse',
						description:
							'Resolve WGS-84 coordinates to their containing administrative hierarchy',
						action: 'Reverse geocode coordinates to administrative places',
					},
					{
						name: 'Standardize Address',
						value: 'standardize',
						description:
							'Verify an address against postal registers and return standardized fields with diffs and provenance',
						action: 'Verify and standardize an address',
					},
				],
				default: 'parse',
			},

			// Shared address input (parse, geocode, standardize)
			{
				displayName: 'Address',
				name: 'address',
				type: 'string',
				required: true,
				default: '',
				placeholder: '350 5th Ave, New York, NY 10118',
				description: 'Postal address text to process',
				displayOptions: {
					show: {
						operation: ['parse', 'geocode', 'standardize'],
					},
				},
			},

			// Parse options
			{
				displayName: 'Additional Fields',
				name: 'parseOptions',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						operation: ['parse'],
					},
				},
				options: [
					{
						displayName: 'Debug',
						name: 'debug',
						type: 'boolean',
						default: false,
						description: 'Whether to include parser diagnostic output in the response',
					},
					{
						displayName: 'Input Mode',
						name: 'inputMode',
						type: 'options',
						options: INPUT_MODE_OPTIONS,
						default: 'auto',
						description: 'Parse register hint for how the input address is structured',
					},
				],
			},

			// Geocode options
			{
				displayName: 'Additional Fields',
				name: 'geocodeOptions',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						operation: ['geocode'],
					},
				},
				options: [
					{
						displayName: 'Allow OSM Standardization',
						name: 'allowOsmStandardization',
						type: 'boolean',
						default: false,
						description:
							'Whether to allow OpenStreetMap-assisted field standardization (subject to server data policy)',
					},
					{
						displayName: 'Bias Latitude',
						name: 'biasLat',
						type: 'number',
						typeOptions: {
							minValue: -90,
							maxValue: 90,
						},
						default: 0,
						description:
							'Optional latitude (-90 to 90) to prefer nearby candidates when paired with Bias Longitude',
					},
					{
						displayName: 'Bias Longitude',
						name: 'biasLon',
						type: 'number',
						typeOptions: {
							minValue: -180,
							maxValue: 180,
						},
						default: 0,
						description:
							'Optional longitude (-180 to 180) to prefer nearby candidates when paired with Bias Latitude',
					},
					{
						displayName: 'Bias Weight',
						name: 'biasWeight',
						type: 'number',
						typeOptions: {
							minValue: 0.01,
							maxValue: 1,
						},
						default: 1,
						description: 'Relative pull weight (0 to 1) for the bias point',
					},
					{
						displayName: 'Include Positions',
						name: 'includePositions',
						type: 'boolean',
						default: false,
						description:
							'Whether to include ranked address-point placement candidates in the response',
					},
					{
						displayName: 'Include Standardized',
						name: 'includeStandardized',
						type: 'boolean',
						default: false,
						description:
							'Whether to attach canonical postal standardization fields and provenance to the response',
					},
					{
						displayName: 'Include Tree',
						name: 'includeTree',
						type: 'boolean',
						default: false,
						description: 'Whether to include the decoded address tree in the response',
					},
					{
						displayName: 'Input Mode',
						name: 'inputMode',
						type: 'options',
						options: INPUT_MODE_OPTIONS,
						default: 'auto',
						description: 'Parse register hint for how the input address is structured',
					},
					{
						displayName: 'Outcome Hint',
						name: 'outcomeHint',
						type: 'string',
						default: '',
						placeholder: 'natural.mountain',
						description:
							'Expected outcome kind to prioritize without removing alternative candidates',
					},
					{
						displayName: 'Parent Place ID',
						name: 'parentId',
						type: 'number',
						default: 0,
						description:
							'Who\'s On First integer ID of an administrative parent place to scope lookups',
					},
					{
						displayName: 'Parent Scope',
						name: 'parentScope',
						type: 'options',
						options: [
							{
								name: 'Hard',
								value: 'hard',
							},
							{
								name: 'Soft',
								value: 'soft',
							},
						],
						default: 'hard',
						description: 'How strictly the Parent Place ID restricts matching candidates',
					},
					{
						displayName: 'Position Preference',
						name: 'positionPreference',
						type: 'options',
						options: [
							{
								name: 'Access',
								value: 'access',
							},
							{
								name: 'Entrance',
								value: 'entrance',
							},
							{
								name: 'Parcel',
								value: 'parcel',
							},
							{
								name: 'Rooftop',
								value: 'rooftop',
							},
						],
						default: 'rooftop',
						description: 'Preferred address-point placement class when multiple positions exist',
					},
					{
						displayName: 'Postal Standard',
						name: 'postalStandard',
						type: 'options',
						options: POSTAL_STANDARD_OPTIONS,
						default: 'national',
						description:
							'Postal standardization profile applied when Include Standardized is enabled',
					},
					{
						displayName: 'Profile',
						name: 'profile',
						type: 'options',
						options: [
							{
								name: 'Functional',
								value: 'functional',
							},
							{
								name: 'Legal',
								value: 'legal',
							},
						],
						default: 'functional',
						description:
							'Response profile; legal mode withholds coordinates for bare spatial grid references',
					},
				],
			},

			// Reverse geocode parameters
			{
				displayName: 'Latitude',
				name: 'latitude',
				type: 'number',
				required: true,
				typeOptions: {
					minValue: -90,
					maxValue: 90,
				},
				default: 40.7484,
				description: 'Latitude in WGS-84 decimal degrees (-90 to 90)',
				displayOptions: {
					show: {
						operation: ['reverse'],
					},
				},
			},
			{
				displayName: 'Longitude',
				name: 'longitude',
				type: 'number',
				required: true,
				typeOptions: {
					minValue: -180,
					maxValue: 180,
				},
				default: -73.9857,
				description: 'Longitude in WGS-84 decimal degrees (-180 to 180)',
				displayOptions: {
					show: {
						operation: ['reverse'],
					},
				},
			},
			{
				displayName: 'Additional Fields',
				name: 'reverseOptions',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						operation: ['reverse'],
					},
				},
				options: [
					{
						displayName: 'Layers',
						name: 'layers',
						type: 'string',
						default: '',
						placeholder: 'locality,region,country',
						description:
							'Comma-separated Who\'s On First placetypes to include in the returned hierarchy',
					},
					{
						displayName: 'Limit',
						name: 'limit',
						type: 'number',
						typeOptions: {
							minValue: 1,
							maxValue: 64,
						},
						default: 50,
						description: 'Max number of results to return',
					},
				],
			},

			// Format parameters
			{
				displayName: 'Country Code',
				name: 'country',
				type: 'string',
				required: true,
				default: 'US',
				placeholder: 'US',
				description: 'ISO 3166-1 alpha-2 country code governing envelope layout rules',
				displayOptions: {
					show: {
						operation: ['format'],
					},
				},
			},
			{
				displayName: 'Components (JSON)',
				name: 'components',
				type: 'json',
				required: true,
				default:
					'{\n  "house_number": "350",\n  "street": "5th Ave",\n  "locality": "New York",\n  "region": "NY",\n  "postcode": "10118"\n}',
				description: 'JSON object mapping Mailwoman component tags to string values',
				displayOptions: {
					show: {
						operation: ['format'],
					},
				},
			},
			{
				displayName: 'Additional Fields',
				name: 'formatOptions',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						operation: ['format'],
					},
				},
				options: [
					{
						displayName: 'Include S42 Elements',
						name: 'includeS42Elements',
						type: 'boolean',
						default: false,
						description:
							'Whether to include UPU S42 / ISO 19160-4 U40.* element projections in the response',
					},
					{
						displayName: 'Script',
						name: 'script',
						type: 'options',
						options: [
							{
								name: 'Latin',
								value: 'latin',
							},
							{
								name: 'Local',
								value: 'local',
							},
						],
						default: 'local',
						description: 'Preferred output script when the country defines dual-script templates',
					},
					{
						displayName: 'Separator',
						name: 'separator',
						type: 'string',
						default: '',
						placeholder: ', ',
						description: 'Custom line separator when rendering into a single line',
					},
					{
						displayName: 'Single Line',
						name: 'singleLine',
						type: 'boolean',
						default: false,
						description: 'Whether to join rendered envelope lines onto a single line',
					},
					{
						displayName: 'Standard',
						name: 'standard',
						type: 'options',
						options: POSTAL_STANDARD_OPTIONS,
						default: 'national',
						description: 'Optional postal standardization profile to apply while formatting',
					},
				],
			},

			// Standardize options
			{
				displayName: 'Additional Fields',
				name: 'standardizeOptions',
				type: 'collection',
				placeholder: 'Add Field',
				default: {},
				displayOptions: {
					show: {
						operation: ['standardize'],
					},
				},
				options: [
					{
						displayName: 'Allow OSM Standardization',
						name: 'allowOsmStandardization',
						type: 'boolean',
						default: false,
						description:
							'Whether to allow OpenStreetMap-assisted field standardization (subject to server data policy)',
					},
					{
						displayName: 'Country Hint',
						name: 'country',
						type: 'string',
						default: '',
						placeholder: 'US',
						description:
							'Optional ISO 3166-1 alpha-2 country code hint for ambiguous inputs',
					},
					{
						displayName: 'Input Mode',
						name: 'inputMode',
						type: 'options',
						options: INPUT_MODE_OPTIONS,
						default: 'auto',
						description: 'Parse register hint for how the input address is structured',
					},
					{
						displayName: 'Postal Standard',
						name: 'postalStandard',
						type: 'options',
						options: POSTAL_STANDARD_OPTIONS,
						default: 'national',
						description: 'Postal standardization profile to apply',
					},
				],
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const operation = this.getNodeParameter('operation', itemIndex) as string;
				let responseData: IDataObject;

				if (operation === 'parse') {
					const address = this.getNodeParameter('address', itemIndex) as string;
					const parseOptions = this.getNodeParameter('parseOptions', itemIndex, {}) as IDataObject;
					const body: IDataObject = { address };

					if (typeof parseOptions.debug === 'boolean') {
						body.debug = parseOptions.debug;
					}
					if (typeof parseOptions.inputMode === 'string' && parseOptions.inputMode) {
						body.input_mode = parseOptions.inputMode;
					}

					responseData = await mailwomanRequest(this, '/parse', body);
				} else if (operation === 'geocode') {
					const address = this.getNodeParameter('address', itemIndex) as string;
					const geocodeOptions = this.getNodeParameter(
						'geocodeOptions',
						itemIndex,
						{},
					) as IDataObject;
					const body: IDataObject = { address };

					if (typeof geocodeOptions.inputMode === 'string' && geocodeOptions.inputMode) {
						body.input_mode = geocodeOptions.inputMode;
					}
					if (typeof geocodeOptions.profile === 'string' && geocodeOptions.profile) {
						body.profile = geocodeOptions.profile;
					}
					if (typeof geocodeOptions.includeTree === 'boolean') {
						body.include_tree = geocodeOptions.includeTree;
					}
					if (typeof geocodeOptions.includePositions === 'boolean') {
						body.include_positions = geocodeOptions.includePositions;
					}
					if (
						typeof geocodeOptions.positionPreference === 'string' &&
						geocodeOptions.positionPreference
					) {
						body.position_preference = geocodeOptions.positionPreference;
					}
					if (typeof geocodeOptions.includeStandardized === 'boolean') {
						body.include_standardized = geocodeOptions.includeStandardized;
					}
					if (
						typeof geocodeOptions.postalStandard === 'string' &&
						geocodeOptions.postalStandard
					) {
						body.postal_standard = geocodeOptions.postalStandard;
					}
					if (typeof geocodeOptions.allowOsmStandardization === 'boolean') {
						body.allow_osm_standardization = geocodeOptions.allowOsmStandardization;
					}
					if (typeof geocodeOptions.outcomeHint === 'string' && geocodeOptions.outcomeHint.trim()) {
						body.outcome_hint = geocodeOptions.outcomeHint.trim();
					}
					if (
						typeof geocodeOptions.biasLat === 'number' &&
						typeof geocodeOptions.biasLon === 'number'
					) {
						const biasPoint: IDataObject = {
							lat: geocodeOptions.biasLat,
							lon: geocodeOptions.biasLon,
						};
						if (typeof geocodeOptions.biasWeight === 'number') {
							biasPoint.weight = geocodeOptions.biasWeight;
						}
						body.bias = [biasPoint];
					}
					if (typeof geocodeOptions.parentId === 'number' && geocodeOptions.parentId > 0) {
						body.parent = {
							id: geocodeOptions.parentId,
							scope:
								typeof geocodeOptions.parentScope === 'string'
									? geocodeOptions.parentScope
									: 'hard',
						};
					}

					responseData = await mailwomanRequest(this, '/geocode', body);
				} else if (operation === 'reverse') {
					const lat = this.getNodeParameter('latitude', itemIndex) as number;
					const lon = this.getNodeParameter('longitude', itemIndex) as number;
					const reverseOptions = this.getNodeParameter(
						'reverseOptions',
						itemIndex,
						{},
					) as IDataObject;
					const body: IDataObject = { lat, lon };

					if (typeof reverseOptions.layers === 'string' && reverseOptions.layers.trim()) {
						const layers = reverseOptions.layers
							.split(',')
							.map((entry) => entry.trim())
							.filter((entry) => entry.length > 0);
						if (layers.length > 0) {
							body.layers = layers;
						}
					}
					if (typeof reverseOptions.limit === 'number' && reverseOptions.limit > 0) {
						body.limit = reverseOptions.limit;
					}

					responseData = await mailwomanRequest(this, '/reverse', body);
				} else if (operation === 'format') {
					const country = (this.getNodeParameter('country', itemIndex) as string).trim();
					const rawComponents = this.getNodeParameter('components', itemIndex);
					const formatOptions = this.getNodeParameter('formatOptions', itemIndex, {}) as IDataObject;

					let components: IDataObject;
					if (typeof rawComponents === 'string') {
						let parsed: unknown;
						try {
							parsed = JSON.parse(rawComponents);
						} catch (parseError) {
							throw new NodeOperationError(
								this.getNode(),
								`Invalid Components JSON: ${parseError instanceof Error ? parseError.message : String(parseError)}`,
								{ itemIndex },
							);
						}
						if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
							throw new NodeOperationError(this.getNode(), 'Components must be a JSON object', {
								itemIndex,
							});
						}
						components = parsed as IDataObject;
					} else if (
						typeof rawComponents === 'object' &&
						rawComponents !== null &&
						!Array.isArray(rawComponents)
					) {
						components = rawComponents as IDataObject;
					} else {
						throw new NodeOperationError(this.getNode(), 'Components must be a JSON object', {
							itemIndex,
						});
					}

					const body: IDataObject = { country, components };
					const nestedOptions: IDataObject = {};

					if (typeof formatOptions.standard === 'string' && formatOptions.standard) {
						body.standard = formatOptions.standard;
					}
					if (typeof formatOptions.includeS42Elements === 'boolean') {
						body.includeS42Elements = formatOptions.includeS42Elements;
					}
					if (typeof formatOptions.singleLine === 'boolean') {
						nestedOptions.singleLine = formatOptions.singleLine;
					}
					if (typeof formatOptions.separator === 'string' && formatOptions.separator) {
						nestedOptions.separator = formatOptions.separator;
					}
					if (typeof formatOptions.script === 'string' && formatOptions.script) {
						nestedOptions.script = formatOptions.script;
					}
					if (Object.keys(nestedOptions).length > 0) {
						body.options = nestedOptions;
					}

					responseData = await mailwomanRequest(this, '/format', body);
				} else if (operation === 'standardize') {
					const address = this.getNodeParameter('address', itemIndex) as string;
					const standardizeOptions = this.getNodeParameter(
						'standardizeOptions',
						itemIndex,
						{},
					) as IDataObject;
					const body: IDataObject = { address };

					if (typeof standardizeOptions.country === 'string' && standardizeOptions.country.trim()) {
						body.country = standardizeOptions.country.trim();
					}
					if (
						typeof standardizeOptions.postalStandard === 'string' &&
						standardizeOptions.postalStandard
					) {
						body.postal_standard = standardizeOptions.postalStandard;
					}
					if (typeof standardizeOptions.inputMode === 'string' && standardizeOptions.inputMode) {
						body.input_mode = standardizeOptions.inputMode;
					}
					if (typeof standardizeOptions.allowOsmStandardization === 'boolean') {
						body.allow_osm_standardization = standardizeOptions.allowOsmStandardization;
					}

					responseData = await mailwomanRequest(this, '/standardize', body);
				} else {
					throw new NodeOperationError(this.getNode(), `Unsupported operation: ${operation}`, {
						itemIndex,
					});
				}

				returnData.push({
					json: responseData,
					pairedItem: { item: itemIndex },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					const errorMessage = error instanceof Error ? error.message : String(error);
					returnData.push({
						json: { error: errorMessage },
						error: error instanceof NodeOperationError || error instanceof NodeApiError
							? error
							: new NodeOperationError(this.getNode(), errorMessage, { itemIndex }),
						pairedItem: { item: itemIndex },
					});
					continue;
				}

				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error.message, { itemIndex });
				}

				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex });
			}
		}

		return [returnData];
	}
}
