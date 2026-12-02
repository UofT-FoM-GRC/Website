type FieldShape = string | { [name: string]: FieldShape }

export const cmsFieldContract: Record<string, FieldShape> = {
	blog: {
		title: 'string',
		description: 'text',
		pubDate: 'datetime',
		updatedDate: 'hidden',
		status: 'select',
		expiresOn: 'datetime',
		heroImage: 'image',
		heroImageAlt: 'string',
		tags: 'select',
		topic: 'select',
		body: 'richtext'
	},
	typedResources: {
		slug: 'hidden',
		title: 'string',
		description: 'text',
		cardTitle: 'string',
		cardImage: 'image',
		cardImageAlt: 'string',
		sections: {
			id: 'hidden',
			title: 'string',
			intro: { paragraph: 'text' },
			columns: 'select',
			status: 'select',
			archiveNotice: 'text',
			replacement: { label: 'string', url: 'string' },
			cards: {
				title: 'string',
				variant: 'select',
				status: 'select',
				blocks: {
					types: {
						text: { body: 'richtext' },
						image: { image: 'image', imageAlt: 'string' },
						links: { appearance: 'select', items: { label: 'string', url: 'string' } },
						steps: {
							listStyle: 'select',
							items: {
								text: 'string',
								links: { label: 'string', url: 'string' },
								items: { item: 'string' }
							}
						},
						contact: {
							addressLines: { line: 'string' },
							facts: { label: 'string', value: 'string', url: 'string' }
						},
						'contact-panels': {
							panels: {
								title: 'string',
								text: { paragraph: 'text' },
								addressLines: { line: 'string' },
								facts: { label: 'string', value: 'string', url: 'string' },
								links: { label: 'string', url: 'string' }
							}
						},
						callout: { kind: 'select', title: 'string', body: 'richtext' }
					}
				}
			}
		}
	},
	announcements: { items: { title: 'string', text: 'text', url: 'string', expiresOn: 'datetime', active: 'boolean' } },
	homepage: {
		hero: { image: 'image', imageAlt: 'string', lines: { line: 'string' } },
		highlights: { label: 'string', comingSoon: 'boolean', url: 'string' }
	},
	team: {
		about: {
			title: 'string',
			headline: 'string',
			description: 'text',
			heroLinks: { label: 'string', url: 'string' },
			surveyFigure: { show: 'boolean', value: 'number', statement: 'text', source: 'string' },
			purposeTitle: 'string',
			purposeParagraphs: { paragraph: 'text' },
			objectivesIntro: 'string',
			objectives: { keyword: 'string', text: 'text' },
			workTitle: 'string',
			workParagraphs: { paragraph: 'text' },
			workSteps: { title: 'string', text: 'text' },
			workCycleLabel: 'string',
			workCycleNote: 'string',
			resourcesBand: { text: 'text', links: { label: 'string', url: 'string' } },
			contactPrompt: 'string'
		},
		teamPage: { label: 'string', title: 'string', description: 'text', image: 'image', imageAlt: 'string' },
		currentYear: 'string',
		years: {
			year: 'string',
			members: {
				name: 'string',
				pronouns: 'string',
				position: 'string',
				image: 'image',
				imageAlt: 'string',
				bio: 'text'
			}
		}
	},
	pages: {
		resources: {
			band: { label: 'string', title: 'string', description: 'text', image: 'image', imageAlt: 'string' },
			searchPrompt: 'string',
			urgentContacts: { label: 'string', number: 'string', url: 'string', note: 'string' },
			updates: { kind: 'select', tag: 'string', title: 'string', description: 'string', url: 'string' }
		},
		blog: { band: { label: 'string', title: 'string', description: 'text', image: 'image', imageAlt: 'string' } },
		contact: { band: { label: 'string', title: 'string', description: 'text', image: 'image', imageAlt: 'string' } }
	},
	calculator: {
		academicYear: 'string',
		lastChecked: 'datetime',
		band: { label: 'string', title: 'string', description: 'text', image: 'image', imageAlt: 'string' },
		funding: {
			programs: {
				msc: { label: 'string', yearlyAllowance: 'number', tuitionDomestic: 'number', tuitionInternational: 'number' },
				phd: { label: 'string', yearlyAllowance: 'number', tuitionDomestic: 'number', tuitionInternational: 'number' }
			},
			uhip: 'number',
			otherMoneyHint: 'text'
		},
		home: {
			campuses: { stGeorge: 'string', mississauga: 'string', scarborough: 'string' },
			startCampus: 'select',
			rentSource: 'string',
			comparisonSource: 'string',
			types: {
				room: {
					label: 'string',
					rent: { stGeorge: 'number', mississauga: 'number', scarborough: 'number' },
					comparisonRent: { stGeorge: 'number', mississauga: 'number', scarborough: 'number' },
					note: 'string'
				},
				studio: {
					label: 'string',
					rent: { stGeorge: 'number', mississauga: 'number', scarborough: 'number' },
					comparisonRent: { stGeorge: 'number', mississauga: 'number', scarborough: 'number' },
					note: 'string'
				},
				oneBedroom: {
					label: 'string',
					rent: { stGeorge: 'number', mississauga: 'number', scarborough: 'number' },
					comparisonRent: { stGeorge: 'number', mississauga: 'number', scarborough: 'number' },
					note: 'string'
				},
				family: {
					label: 'string',
					rent: { stGeorge: 'number', mississauga: 'number', scarborough: 'number' },
					comparisonRent: { stGeorge: 'number', mississauga: 'number', scarborough: 'number' },
					note: 'string'
				}
			}
		},
		costsIntro: 'text',
		costs: {
			label: 'string',
			amount: 'number',
			per: 'select',
			group: 'select',
			hint: 'string',
			startsAtZeroFor: 'select'
		},
		result: {
			showSurveyLine: 'boolean',
			helpHeadingShort: 'string',
			helpHeadingCovered: 'string',
			helpLinks: { label: 'string', url: 'string', note: 'string' }
		},
		sharing: {
			status: 'select',
			comingSoonText: 'text',
			openText: 'text',
			consent: 'text',
			privacyNote: 'text',
			thanks: 'string',
			fallback: 'string',
			formId: 'string',
			entries: {
				academicYear: 'string',
				program: 'string',
				campus: 'string',
				home: 'string',
				allowance: 'string',
				otherMoney: 'string',
				rent: 'string',
				otherCosts: 'string',
				result: 'string',
				everyCost: 'string',
				changed: 'string'
			}
		},
		sources: { title: 'string', text: 'text', linkLabel: 'string', url: 'string' },
		planningNote: 'string'
	},
	navigation: {
		brand: 'string',
		links: { label: 'string', url: 'string', comingSoon: 'boolean' },
		resourcePosition: 'number',
		resourceLabel: 'string',
		resourceLinks: { label: 'string', slug: 'select' }
	},
	site: {
		title: 'string',
		description: 'text',
		contact: { email: 'string' },
		socialLinks: { label: 'string', url: 'string', network: 'select' }
	}
}
