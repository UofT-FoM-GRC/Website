// Arithmetic and wording for the stipend calculator. Plain functions, so the page and the tests share them.

export type ProgramId = 'msc' | 'phd'
export type CampusId = 'stGeorge' | 'mississauga' | 'scarborough'
export type HomeId = 'room' | 'studio' | 'oneBedroom' | 'family'
export type CostGroup = 'food' | 'transit' | 'bills' | 'other'
export type ChartGroup = 'rent' | CostGroup
export type SharingStatus = 'hidden' | 'coming-soon' | 'open'
export type ShareQuestion =
	| 'academicYear'
	| 'program'
	| 'campus'
	| 'home'
	| 'allowance'
	| 'otherMoney'
	| 'rent'
	| 'otherCosts'
	| 'result'
	| 'everyCost'
	| 'changed'

export interface CalculatorCost {
	id: string
	label: string
	/** Starting amount each month, in dollars and cents. */
	monthly: number
	group: CostGroup
	hint?: string
	/** Types of home for which this cost starts at $0, such as hydro when living with family. */
	zeroFor: HomeId[]
}

export interface CalculatorHome {
	id: HomeId
	label: string
	rent: Record<CampusId, number>
	comparisonRent: Partial<Record<CampusId, number>>
	note?: string
}

/** Everything the browser needs, built from the site editor's data file at build time. */
export interface CalculatorConfig {
	academicYear: string
	programs: {
		id: ProgramId
		label: string
		yearly: number
		monthly: number
		tuitionDomestic: number
		tuitionInternational: number
	}[]
	/** Yearly UHIP fee for international students. Like tuition, it is named in the hint but not counted. */
	uhip: number
	campuses: { id: CampusId; label: string }[]
	startCampus: CampusId
	homes: CalculatorHome[]
	rentSource: string
	comparisonSource?: string
	costs: CalculatorCost[]
	sharing: { status: SharingStatus; formId?: string; entries: Partial<Record<ShareQuestion, string>> }
}

export const chartGroups: { key: ChartGroup; label: string }[] = [
	{ key: 'rent', label: 'Rent' },
	{ key: 'food', label: 'Food' },
	{ key: 'transit', label: 'Transit' },
	{ key: 'bills', label: 'Bills' },
	{ key: 'other', label: 'Everything else' }
]

export const roundCents = (value: number) => Math.round(value * 100) / 100

/** A yearly amount (such as books at $550 a term, twice a year) becomes a monthly one. */
export const monthlyAmount = (amount: number, per: 'month' | 'year') =>
	roundCents(per === 'year' ? amount / 12 : amount)

/** A stable short name for a cost, used in shared answers: "Hydro (electricity)" becomes "hydro-electricity". */
export const costId = (label: string) =>
	label
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')

/** Reads what a student typed: "1,220", "$1,220.50" and " 1220 " all work; anything unreadable counts as 0. */
export const parseMoney = (text: string | number | null | undefined) => {
	const value = Number.parseFloat(String(text ?? '').replace(/[^0-9.]/g, ''))
	return Number.isFinite(value) ? roundCents(value) : 0
}

/** The number shown in a money box: "2,534.69", "91.67", "65". */
export const formatBox = (value: number) =>
	roundCents(value).toLocaleString('en-CA', {
		minimumFractionDigits: Number.isInteger(roundCents(value)) ? 0 : 2,
		maximumFractionDigits: 2
	})

/** Whole dollars without a sign, for the result: "$1,220". */
export const formatDollars = (value: number) => `$${Math.round(Math.abs(value)).toLocaleString('en-CA')}`

/** Cents only when there are any: "$30,416.28", "$1,220". */
export const formatExact = (value: number) => `$${formatBox(value)}`

export const startingCost = (cost: CalculatorCost, home: HomeId | '') =>
	home && cost.zeroFor.includes(home) ? 0 : cost.monthly

export const startingRent = (config: CalculatorConfig, home: HomeId | '', campus: CampusId) =>
	config.homes.find(({ id }) => id === home)?.rent[campus]

export const startingAllowance = (config: CalculatorConfig, program: ProgramId | '') =>
	config.programs.find(({ id }) => id === program)?.monthly

export interface MonthInput {
	allowance: number
	otherMoney: number
	rent: number
	costs: { group: CostGroup; amount: number }[]
}

export interface MonthSummary {
	income: number
	total: number
	/** Money in minus costs: positive is left over, negative is short. */
	difference: number
	short: boolean
	groups: Record<ChartGroup, number>
}

export const summarizeMonth = ({ allowance, otherMoney, rent, costs }: MonthInput): MonthSummary => {
	const groups: Record<ChartGroup, number> = { rent, food: 0, transit: 0, bills: 0, other: 0 }
	for (const { group, amount } of costs) groups[group] = roundCents(groups[group] + amount)
	const income = roundCents(allowance + otherMoney)
	const total = roundCents(Object.values(groups).reduce((sum, amount) => sum + amount, 0))
	const difference = roundCents(income - total)
	return { income, total, difference, short: Math.round(difference) < 0, groups }
}

/** Bar lengths as shares of the longer bar, so money in and costs are drawn to the same scale. */
export const barWidths = ({ income, total, groups }: MonthSummary) => {
	const scale = Math.max(income, total, 1)
	const width = (amount: number) => Math.round((amount / scale) * 10_000) / 100
	return {
		income: width(income),
		segments: chartGroups.map(({ key }) => ({ key, width: width(groups[key]) }))
	}
}

export const monthSentence = ({ difference, short }: MonthSummary) =>
	short
		? `Each month you are ${formatDollars(difference)} short.`
		: `Each month you have ${formatDollars(difference)} left over.`

export const yearSentence = ({ difference, short }: MonthSummary) =>
	`Over 12 months: ${formatDollars(difference * 12)} ${short ? 'short' : 'left over'}`

/** The hint under the rent box, put together from the data file so no number is typed twice. */
export const rentHint = (config: CalculatorConfig, home: HomeId | '', campus: CampusId) => {
	const type = config.homes.find(({ id }) => id === home)
	if (!type) return 'Pick a type of home to fill in a typical rent.'
	const rent = type.rent[campus]
	if (rent === 0) return type.note ?? 'No rent to start with. Add what you pay, if anything.'
	const campusName = config.campuses.find(({ id }) => id === campus)?.label ?? ''
	const comparison = type.comparisonRent[campus]
	return [
		`Typical rent for this home near ${campusName}: ${formatExact(rent)} (${config.rentSource}).`,
		comparison !== undefined && config.comparisonSource
			? `Tenants already in a lease pay ${formatExact(comparison)} on average (${config.comparisonSource}).`
			: '',
		type.note ?? '',
		'Change it to your real rent.'
	]
		.filter(Boolean)
		.join(' ')
}

export const allowanceHint = (config: CalculatorConfig, program: ProgramId | '') => {
	const chosen = config.programs.find(({ id }) => id === program)
	if (!chosen) return 'Pick your program to fill this in.'
	const fees =
		chosen.tuitionDomestic === chosen.tuitionInternational
			? formatExact(chosen.tuitionDomestic)
			: `${formatExact(chosen.tuitionDomestic)} domestic, ${formatExact(chosen.tuitionInternational)} international`
	return [
		`${config.academicYear} ${chosen.label} living allowance, ${formatExact(chosen.yearly)} a year, divided by 12.`,
		`Your funding letter shows a bigger total because it also includes tuition and fees (${fees}), plus UHIP (${formatExact(config.uhip)}) for international students.`,
		"That part goes straight to U of T, so it isn't counted here.",
		'Change this if your letter shows a different living allowance.'
	].join(' ')
}

export interface CalculatorState {
	program: ProgramId | ''
	home: HomeId | ''
	campus: CampusId
	allowance: string
	otherMoney: string
	rent: string
	costValues: string[]
}

/** Which answers the student changed from the starting numbers, so shared answers can be told apart from defaults. */
export const changedAnswers = (config: CalculatorConfig, state: CalculatorState) => {
	const changed: string[] = []
	if (state.campus !== config.startCampus) changed.push('campus')
	if (parseMoney(state.allowance) !== (startingAllowance(config, state.program) ?? 0)) changed.push('allowance')
	if (parseMoney(state.otherMoney) !== 0) changed.push('other-money')
	if (parseMoney(state.rent) !== (startingRent(config, state.home, state.campus) ?? 0)) changed.push('rent')
	config.costs.forEach((cost, index) => {
		if (parseMoney(state.costValues[index]) !== startingCost(cost, state.home)) changed.push(cost.id)
	})
	return changed
}

export const monthInput = (config: CalculatorConfig, state: CalculatorState): MonthInput => ({
	allowance: parseMoney(state.allowance),
	otherMoney: parseMoney(state.otherMoney),
	rent: parseMoney(state.rent),
	costs: config.costs.map(({ group }, index) => ({ group, amount: parseMoney(state.costValues[index]) }))
})

/** The answers sent to the Google Form, one per question. Numbers are plain, without $ or commas. */
export const shareAnswers = (config: CalculatorConfig, state: CalculatorState): Record<ShareQuestion, string> => {
	const input = monthInput(config, state)
	const summary = summarizeMonth(input)
	const otherCosts = roundCents(input.costs.reduce((sum, { amount }) => sum + amount, 0))
	return {
		academicYear: config.academicYear,
		program: config.programs.find(({ id }) => id === state.program)?.label ?? '',
		campus: config.campuses.find(({ id }) => id === state.campus)?.label ?? '',
		home: config.homes.find(({ id }) => id === state.home)?.label ?? '',
		allowance: String(input.allowance),
		otherMoney: String(input.otherMoney),
		rent: String(input.rent),
		otherCosts: String(otherCosts),
		result: String(summary.difference),
		everyCost: config.costs.map(({ id }, index) => `${id}=${input.costs[index].amount}`).join('; '),
		changed: changedAnswers(config, state).join(', ')
	}
}

const formBase = (formId: string) => `https://docs.google.com/forms/d/e/${encodeURIComponent(formId)}`

export const formParams = (entries: Partial<Record<ShareQuestion, string>>, answers: Record<ShareQuestion, string>) => {
	const params = new URLSearchParams()
	for (const [question, value] of Object.entries(answers) as [ShareQuestion, string][]) {
		const entry = entries[question]
		if (entry) params.append(entry, value)
	}
	return params
}

/** Where the page sends answers in the background: the address the Google Form page itself submits to. */
export const formResponseUrl = (formId: string) => `${formBase(formId)}/formResponse`

/** The fallback: the form itself, with every answer filled in, for the student to submit. */
export const prefilledFormUrl = (
	formId: string,
	entries: Partial<Record<ShareQuestion, string>>,
	answers: Record<ShareQuestion, string>
) => `${formBase(formId)}/viewform?usp=pp_url&${formParams(entries, answers).toString()}`
