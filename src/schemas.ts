import { z } from 'astro/zod'
import { cmsDateKey, torontoDate } from './utils/blog'
import { costId as calculatorCostId } from './utils/stipendCalculator'

// Blog Tags
export const blogTagSchema = z.enum([
	'employment',
	'career-planning-exploration',
	'continuing-education',
	'health-wellness',
	'housing',
	'scholarships-bursaries-awards',
	'scholarship-award-grant-application-support',
	'international-students',
	'other'
])
export type BlogTag = z.infer<typeof blogTagSchema>

// Blog page topics. Each post sits under one topic heading on the Blog page.
export const blogTopicSchema = z.enum(['funding-awards', 'tools-perks', 'study-careers'])
export type BlogTopic = z.infer<typeof blogTopicSchema>

const emptyStringToUndefined = (value: unknown) => (value === '' ? undefined : value)

const requiredStringSchema = z.string().trim().min(1, 'Value cannot be empty.')

const optionalCmsStringSchema = z.preprocess(emptyStringToUndefined, requiredStringSchema.optional())

const optionalCmsDateSchema = z.preprocess(emptyStringToUndefined, z.coerce.date().optional())

const requireImageDescription =
	<ImageKey extends string, DescriptionKey extends string>(imageKey: ImageKey, descriptionKey: DescriptionKey) =>
	(
		{ [imageKey]: image, [descriptionKey]: description }: Partial<Record<ImageKey | DescriptionKey, unknown>>,
		context: z.RefinementCtx
	) => {
		if (image && !description) {
			context.addIssue({
				code: 'custom',
				path: [descriptionKey],
				message: 'Image description is required when an image is set.'
			})
		}
	}

export const createBlogSchema = (now = new Date()) =>
	z
		.object({
			title: requiredStringSchema,
			description: requiredStringSchema,
			pubDate: z.coerce.date(),
			updatedDate: optionalCmsDateSchema,
			heroImage: optionalCmsStringSchema,
			heroImageAlt: optionalCmsStringSchema,
			tags: z.array(blogTagSchema).min(1).max(3),
			// Optional so older posts still build; posts without a topic appear under "More posts".
			topic: blogTopicSchema.optional(),
			status: z.enum(['current', 'archived']).default('current'),
			expiresOn: optionalCmsDateSchema
		})
		.superRefine((post, context) => {
			requireImageDescription('heroImage', 'heroImageAlt')(post, context)
			if (cmsDateKey(post.pubDate) > torontoDate(now)) {
				context.addIssue({
					code: 'custom',
					path: ['pubDate'],
					message: 'Publication date cannot be in the future.'
				})
			}
			if (post.expiresOn && cmsDateKey(post.expiresOn) < cmsDateKey(post.pubDate)) {
				context.addIssue({ code: 'custom', path: ['expiresOn'], message: 'Expiry must not predate publication.' })
			}
		})

// Blog Schema
export const blogSchema = createBlogSchema()
export type BlogPost = z.infer<typeof blogSchema>

const internalOrExternalUrlSchema = z
	.string()
	.trim()
	.regex(/^(?:https?:\/\/|mailto:|tel:|\/(?!\/)|#)/, 'Use an https URL, mailto:, tel:, site-relative URL, or fragment.')

const optionalInternalOrExternalUrlSchema = z.preprocess(emptyStringToUndefined, internalOrExternalUrlSchema.optional())

const linkSchema = z.object({
	label: requiredStringSchema,
	url: internalOrExternalUrlSchema
})

const resourceListItemSchema = z.object({
	text: requiredStringSchema,
	links: z.array(linkSchema).default([]),
	items: z.array(requiredStringSchema).default([])
})

const resourceFactSchema = z.object({
	label: requiredStringSchema,
	value: requiredStringSchema,
	url: optionalInternalOrExternalUrlSchema
})

const resourceGroupSchema = z.object({
	title: requiredStringSchema,
	text: z.array(requiredStringSchema).default([]),
	links: z.array(linkSchema).default([]),
	addressLines: z.array(requiredStringSchema).default([]),
	facts: z.array(resourceFactSchema).default([])
})

const optionalReplacementLinkSchema = z.preprocess((value) => {
	if (!value || typeof value !== 'object') return undefined
	const link = value as { label?: unknown; url?: unknown }
	return link.label || link.url ? value : undefined
}, linkSchema.optional())

const parseOrNever = <Schema extends z.ZodType>(schema: Schema, value: unknown, context: z.RefinementCtx) => {
	const result = schema.safeParse(value)
	if (!result.success) {
		for (const issue of result.error.issues) {
			context.addIssue({ code: 'custom', path: issue.path, message: issue.message })
		}
		return z.NEVER
	}
	return result.data
}

const textBlockSchema = z.object({ type: z.literal('text'), body: requiredStringSchema })
const imageBlockSchema = z
	.object({ type: z.literal('image'), image: requiredStringSchema, imageAlt: requiredStringSchema })
	.superRefine(requireImageDescription('image', 'imageAlt'))
const linksBlockSchema = z.object({
	type: z.literal('links'),
	appearance: z.enum(['link', 'button']).default('link'),
	items: z.array(linkSchema).min(1)
})
const stepsBlockSchema = z.object({
	type: z.literal('steps'),
	listStyle: z.enum(['unordered', 'ordered']).default('unordered'),
	items: z.array(resourceListItemSchema).min(1)
})
const contactBlockSchema = z
	.object({
		type: z.literal('contact'),
		addressLines: z.array(requiredStringSchema).default([]),
		facts: z.array(resourceFactSchema).default([])
	})
	.superRefine((block, context) => {
		if (block.addressLines.length === 0 && block.facts.length === 0) {
			context.addIssue({
				code: 'custom',
				path: ['addressLines'],
				message: 'Contact details need an address line or a labelled value.'
			})
		}
	})
const contactPanelsBlockSchema = z.object({
	type: z.literal('contact-panels'),
	panels: z.array(resourceGroupSchema).min(1)
})
const calloutBlockSchema = z.object({
	type: z.literal('callout'),
	kind: z.enum(['information', 'important', 'warning']),
	title: optionalCmsStringSchema,
	body: requiredStringSchema
})

const resourceBlockSchemas = {
	text: textBlockSchema,
	image: imageBlockSchema,
	links: linksBlockSchema,
	steps: stepsBlockSchema,
	contact: contactBlockSchema,
	'contact-panels': contactPanelsBlockSchema,
	callout: calloutBlockSchema
} as const

export const resourceBlockSchema = z.any().transform((value, context) => {
	const type = value && typeof value === 'object' && 'type' in value ? String(value.type) : ''
	if (!type) {
		context.addIssue({ code: 'custom', path: ['type'], message: 'Block type is required.' })
		return z.NEVER
	}
	if (!(type in resourceBlockSchemas)) {
		context.addIssue({ code: 'custom', path: ['type'], message: `Unknown block type "${type}".` })
		return z.NEVER
	}
	return parseOrNever(resourceBlockSchemas[type as keyof typeof resourceBlockSchemas], value, context)
})

const resourceVisibilitySchema = z.enum(['current', 'archived']).default('current')

export const typedResourceCardSchema = z
	.object({
		title: requiredStringSchema,
		variant: z.enum(['card', 'plain']).default('card'),
		status: resourceVisibilitySchema,
		blocks: z.array(resourceBlockSchema)
	})
	.strict()

export type ResourceBlock = z.infer<(typeof resourceBlockSchemas)[keyof typeof resourceBlockSchemas]>
export type TypedResourceCard = z.infer<typeof typedResourceCardSchema>
export type ResourceCard = TypedResourceCard

export const resourceCardSchema = typedResourceCardSchema

const resourceSectionSchema = z
	.object({
		id: requiredStringSchema.regex(/^[a-z0-9-]+$/),
		title: requiredStringSchema,
		intro: z.array(z.string()).default([]),
		columns: z.union([z.literal(1), z.literal(2), z.literal(3)]).default(1),
		status: resourceVisibilitySchema,
		archiveNotice: optionalCmsStringSchema,
		replacement: optionalReplacementLinkSchema,
		cards: z.array(resourceCardSchema).default([])
	})
	.superRefine((section, context) => {
		if (section.status === 'archived' && !section.archiveNotice) {
			context.addIssue({
				code: 'custom',
				path: ['archiveNotice'],
				message: 'Archived sections require a short notice.'
			})
		}
	})

export const resourceSchema = z
	.object({
		slug: blogTagSchema,
		title: requiredStringSchema,
		description: requiredStringSchema,
		cardTitle: requiredStringSchema,
		cardImage: requiredStringSchema,
		cardImageAlt: requiredStringSchema,
		sections: z.array(resourceSectionSchema)
	})
	.superRefine((resource, context) => {
		const ids = resource.sections.map((section) => section.id)
		if (new Set(ids).size !== ids.length) {
			context.addIssue({
				code: 'custom',
				path: ['sections'],
				message: 'Each resource section must have a unique stable link.'
			})
		}
	})

// The photo band with a small label, a heading and one line of text at the top of the inner pages.
const pageBandSchema = z.object({
	label: requiredStringSchema,
	title: requiredStringSchema,
	description: requiredStringSchema,
	image: requiredStringSchema,
	imageAlt: requiredStringSchema
})

// A small button under the homepage social links, such as the survey results or the Resources page.
const homepageHighlightSchema = z
	.object({
		label: requiredStringSchema,
		// A coming-soon button shows a "Soon" tag and is not a link until its page exists.
		comingSoon: z.boolean().default(true),
		url: optionalInternalOrExternalUrlSchema
	})
	.superRefine((box, context) => {
		if (!box.comingSoon && !box.url) {
			context.addIssue({ code: 'custom', path: ['url'], message: 'Add a link, or turn Coming Soon back on.' })
		}
	})

export const homepageSchema = z.object({
	hero: z.object({
		image: requiredStringSchema,
		imageAlt: requiredStringSchema,
		lines: z.array(requiredStringSchema).min(2).max(5)
	}),
	highlights: z.array(homepageHighlightSchema).max(4).default([])
})

const teamMemberImageSchema = z
	.object({
		name: requiredStringSchema,
		pronouns: optionalCmsStringSchema,
		position: requiredStringSchema,
		image: optionalCmsStringSchema,
		imageAlt: optionalCmsStringSchema,
		bio: optionalCmsStringSchema
	})
	.superRefine(requireImageDescription('image', 'imageAlt'))

export const teamSchema = z
	.object({
		about: z.object({
			title: requiredStringSchema,
			headline: requiredStringSchema,
			description: requiredStringSchema,
			// The first link is a filled button and the second an outlined one.
			heroLinks: z.array(linkSchema).min(1).max(2),
			// The 100-dot survey figure beside the headline; switched off, the headline spans the page.
			surveyFigure: z.object({
				show: z.boolean().default(false),
				value: z.number().int().min(0).max(100),
				statement: requiredStringSchema,
				source: requiredStringSchema
			}),
			purposeTitle: requiredStringSchema,
			purposeParagraphs: z.array(requiredStringSchema).min(1),
			objectivesIntro: requiredStringSchema,
			// One column per objective under a large keyword, as in the GRC motto "inform. listen. advocate."
			objectives: z
				.array(z.object({ keyword: requiredStringSchema, text: requiredStringSchema }))
				.min(1)
				.max(3),
			workTitle: requiredStringSchema,
			workParagraphs: z.array(requiredStringSchema).min(1),
			// The yearly loop has four stops: top, right, bottom and left of the circle.
			workSteps: z.array(z.object({ title: requiredStringSchema, text: requiredStringSchema })).length(4),
			workCycleLabel: requiredStringSchema,
			workCycleNote: requiredStringSchema,
			resourcesBand: z.object({
				text: requiredStringSchema,
				links: z.array(linkSchema).min(1).max(2)
			}),
			contactPrompt: requiredStringSchema
		}),
		teamPage: pageBandSchema,
		currentYear: requiredStringSchema,
		years: z.array(
			z.object({
				year: requiredStringSchema,
				members: z.array(teamMemberImageSchema)
			})
		)
	})
	.superRefine((team, context) => {
		const seenYears = new Set<string>()
		team.years.forEach(({ year }, index) => {
			if (seenYears.has(year)) {
				context.addIssue({
					code: 'custom',
					path: ['years', index, 'year'],
					message: 'Each academic year must appear once.'
				})
			}
			seenYears.add(year)
		})
		if (!team.years.some(({ year }) => year === team.currentYear)) {
			context.addIssue({
				code: 'custom',
				path: ['currentYear'],
				message: 'Current year must match one of the listed academic years.'
			})
		}
	})

export const navigationSchema = z.object({
	brand: requiredStringSchema,
	links: z.array(
		z.object({
			label: requiredStringSchema,
			url: internalOrExternalUrlSchema,
			// A coming-soon link shows its label with a "Soon" tag and no link until the page exists.
			comingSoon: z.boolean().default(false)
		})
	),
	// How many main links come before the Resources menu; omitted puts the menu after every link.
	resourcePosition: z.number().int().min(0).optional(),
	resourceLabel: requiredStringSchema,
	resourceLinks: z
		.array(z.object({ label: requiredStringSchema, slug: blogTagSchema }))
		.length(blogTagSchema.options.length)
		.refine(
			(links) => new Set(links.map((link) => link.slug)).size === links.length,
			'Each resource page must appear once.'
		)
})

export const siteSchema = z.object({
	title: requiredStringSchema,
	description: requiredStringSchema,
	contact: z.object({ email: z.email() }),
	socialLinks: z.array(
		z.object({
			label: requiredStringSchema,
			url: internalOrExternalUrlSchema,
			network: z.enum(['instagram', 'github'])
		})
	)
})

export const pagesSchema = z.object({
	resources: z.object({
		band: pageBandSchema,
		searchPrompt: requiredStringSchema,
		urgentContacts: z
			.array(
				z.object({
					label: requiredStringSchema,
					number: requiredStringSchema,
					url: internalOrExternalUrlSchema,
					note: optionalCmsStringSchema
				})
			)
			.default([]),
		updates: z
			.array(
				z.object({
					kind: z.enum(['new', 'coming-soon']),
					tag: optionalCmsStringSchema,
					title: requiredStringSchema,
					description: optionalCmsStringSchema,
					url: optionalInternalOrExternalUrlSchema
				})
			)
			.default([])
	}),
	blog: z.object({ band: pageBandSchema }),
	contact: z.object({ band: pageBandSchema })
})

// The stipend calculator's yearly numbers. Campuses and types of home are fixed, so a rent is never missing.
export const calculatorCampuses = ['stGeorge', 'mississauga', 'scarborough'] as const
export const calculatorHomes = ['room', 'studio', 'oneBedroom', 'family'] as const
// One Google Form question per item, in the order the form lists them.
export const calculatorShareQuestions = [
	'academicYear',
	'program',
	'campus',
	'home',
	'allowance',
	'otherMoney',
	'rent',
	'otherCosts',
	'result',
	'everyCost',
	'changed'
] as const

const emptyToUndefined = (value: unknown) => (value === '' || value === null ? undefined : value)
const rentAmountSchema = z.number().int('Use whole dollars.').min(0).max(10_000)
const optionalRentAmountSchema = z.preprocess(emptyToUndefined, rentAmountSchema.optional())
const campusRentSchema = z.object({
	stGeorge: rentAmountSchema,
	mississauga: rentAmountSchema,
	scarborough: rentAmountSchema
})
const calculatorHomeSchema = z.object({
	label: requiredStringSchema,
	rent: campusRentSchema,
	// The comparison rent (CMHC) is optional; it has no figure for a room.
	comparisonRent: z
		.object({
			stGeorge: optionalRentAmountSchema,
			mississauga: optionalRentAmountSchema,
			scarborough: optionalRentAmountSchema
		})
		.default({}),
	note: optionalCmsStringSchema
})
const calculatorProgramSchema = z.object({
	label: requiredStringSchema,
	yearlyAllowance: z.number().positive('Enter the yearly living allowance.').max(100_000),
	// Paid to U of T, not to the student. The allowance hint names them so the funding letter's total adds up.
	tuitionDomestic: z.number().min(0).max(100_000),
	tuitionInternational: z.number().min(0).max(100_000)
})
const calculatorCostSchema = z.object({
	label: requiredStringSchema,
	amount: z.number().min(0).max(100_000),
	// A yearly amount is divided by 12 on the page.
	per: z.enum(['month', 'year']).default('month'),
	group: z.enum(['food', 'transit', 'bills', 'other']),
	hint: optionalCmsStringSchema,
	startsAtZeroFor: z.array(z.enum(calculatorHomes)).default([])
})
const shareEntrySchema = z.preprocess(
	emptyToUndefined,
	z
		.string()
		.trim()
		.regex(/^entry\.\d+$/, 'Use the entry number from the pre-filled link, for example entry.123456789.')
		.optional()
)

export const calculatorSchema = z
	.object({
		academicYear: z
			.string()
			.trim()
			.regex(/^\d{4}[–-]\d{2}$/, 'Use a year like 2026–27.'),
		lastChecked: z.preprocess(
			(value) => (value instanceof Date ? value.toISOString().slice(0, 10) : value),
			z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-10-23.')
		),
		band: pageBandSchema,
		funding: z.object({
			programs: z.object({ msc: calculatorProgramSchema, phd: calculatorProgramSchema }),
			uhip: z.number().min(0).max(10_000),
			otherMoneyHint: requiredStringSchema
		}),
		home: z.object({
			campuses: z.object({
				stGeorge: requiredStringSchema,
				mississauga: requiredStringSchema,
				scarborough: requiredStringSchema
			}),
			startCampus: z.enum(calculatorCampuses).default('stGeorge'),
			rentSource: requiredStringSchema,
			comparisonSource: optionalCmsStringSchema,
			types: z.object({
				room: calculatorHomeSchema,
				studio: calculatorHomeSchema,
				oneBedroom: calculatorHomeSchema,
				family: calculatorHomeSchema
			})
		}),
		costsIntro: requiredStringSchema,
		costs: z.array(calculatorCostSchema).min(1),
		result: z.object({
			// The survey line also needs Show Survey Figure on in the About page settings.
			showSurveyLine: z.boolean().default(true),
			helpHeadingShort: requiredStringSchema,
			helpHeadingCovered: requiredStringSchema,
			helpLinks: z
				.array(
					z.object({ label: requiredStringSchema, url: internalOrExternalUrlSchema, note: optionalCmsStringSchema })
				)
				.default([])
		}),
		sharing: z.object({
			// hidden: no share box; coming-soon: box shown with its button switched off; open: sends to the Google Form.
			status: z.enum(['hidden', 'coming-soon', 'open']).default('coming-soon'),
			comingSoonText: requiredStringSchema,
			openText: requiredStringSchema,
			consent: requiredStringSchema,
			privacyNote: requiredStringSchema,
			thanks: requiredStringSchema,
			fallback: requiredStringSchema,
			formId: z.preprocess(
				emptyToUndefined,
				z
					.string()
					.trim()
					.regex(/^[\w-]{20,}$/, 'Paste the long code between /d/e/ and /viewform in the form link.')
					.optional()
			),
			entries: z
				.object({
					academicYear: shareEntrySchema,
					program: shareEntrySchema,
					campus: shareEntrySchema,
					home: shareEntrySchema,
					allowance: shareEntrySchema,
					otherMoney: shareEntrySchema,
					rent: shareEntrySchema,
					otherCosts: shareEntrySchema,
					result: shareEntrySchema,
					everyCost: shareEntrySchema,
					changed: shareEntrySchema
				})
				.default({})
		}),
		sources: z
			.array(
				z.object({
					title: requiredStringSchema,
					text: requiredStringSchema,
					linkLabel: requiredStringSchema,
					url: internalOrExternalUrlSchema
				})
			)
			.default([]),
		planningNote: requiredStringSchema
	})
	.superRefine((calculator, context) => {
		const seenCosts = new Set<string>()
		calculator.costs.forEach(({ label }, index) => {
			const id = calculatorCostId(label)
			if (seenCosts.has(id)) {
				context.addIssue({
					code: 'custom',
					path: ['costs', index, 'label'],
					message: 'Each cost label must be different.'
				})
			}
			seenCosts.add(id)
		})

		const { sharing } = calculator
		if (sharing.status !== 'open') return
		if (!sharing.formId) {
			context.addIssue({
				code: 'custom',
				path: ['sharing', 'formId'],
				message: 'Add the form details, or set Sharing to Coming soon.'
			})
		}
		const seenEntries = new Set<string>()
		for (const question of calculatorShareQuestions) {
			const entry = sharing.entries[question]
			if (!entry) {
				context.addIssue({
					code: 'custom',
					path: ['sharing', 'entries', question],
					message: 'Add the form details, or set Sharing to Coming soon.'
				})
			} else if (seenEntries.has(entry)) {
				context.addIssue({
					code: 'custom',
					path: ['sharing', 'entries', question],
					message: 'Each question needs its own entry number.'
				})
			}
			if (entry) seenEntries.add(entry)
		}
	})

export const createAnnouncementsSchema = () =>
	z
		.object({
			items: z
				.array(
					z.object({
						title: requiredStringSchema,
						text: requiredStringSchema,
						url: optionalInternalOrExternalUrlSchema,
						expiresOn: optionalCmsDateSchema,
						active: z.boolean()
					})
				)
				.default([])
		})
		.superRefine((announcements, context) => {
			announcements.items.forEach((item, index) => {
				if (item.active && !item.expiresOn) {
					context.addIssue({
						code: 'custom',
						path: ['items', index, 'expiresOn'],
						message: 'Active announcements require an expiry date.'
					})
				}
			})
		})

export const announcementsSchema = createAnnouncementsSchema()
