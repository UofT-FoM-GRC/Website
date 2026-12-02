import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { calculatorSchema } from '../src/schemas'
import {
	allowanceHint,
	barWidths,
	changedAnswers,
	formatBox,
	formatDollars,
	monthlyAmount,
	parseMoney,
	prefilledFormUrl,
	rentHint,
	shareAnswers,
	startingCost,
	summarizeMonth,
	yearSentence,
	type CalculatorConfig,
	type CalculatorState
} from '../src/utils/stipendCalculator'

const stored = JSON.parse(readFileSync(new URL('../src/data/stipend-calculator.json', import.meta.url), 'utf8'))
const data = calculatorSchema.parse(stored)
const route = '/resources/stipend-calculator/'

// A fixed set of numbers for the arithmetic tests, so they do not change when the yearly numbers do.
const fixture: CalculatorConfig = {
	academicYear: '2026–27',
	programs: [
		{
			id: 'msc',
			label: 'MSc',
			yearly: 30416.28,
			monthly: monthlyAmount(30416.28, 'year'),
			tuitionDomestic: 9982.39,
			tuitionInternational: 35752.39
		},
		{
			id: 'phd',
			label: 'PhD',
			yearly: 33568.69,
			monthly: monthlyAmount(33568.69, 'year'),
			tuitionDomestic: 8622.39,
			tuitionInternational: 8622.39
		}
	],
	uhip: 948,
	campuses: [
		{ id: 'stGeorge', label: 'St. George' },
		{ id: 'mississauga', label: 'Mississauga' },
		{ id: 'scarborough', label: 'Scarborough' }
	],
	startCampus: 'stGeorge',
	homes: [
		{
			id: 'room',
			label: 'Room in a shared place',
			rent: { stGeorge: 1220, mississauga: 1220, scarborough: 1220 },
			comparisonRent: {}
		},
		{
			id: 'studio',
			label: 'Studio',
			rent: { stGeorge: 1878, mississauga: 1300, scarborough: 1506 },
			comparisonRent: { stGeorge: 1606, mississauga: 1338, scarborough: 1460 }
		},
		{
			id: 'oneBedroom',
			label: '1-bedroom',
			rent: { stGeorge: 2212, mississauga: 1841, scarborough: 1598 },
			comparisonRent: { stGeorge: 2042 }
		},
		{
			id: 'family',
			label: 'With family',
			rent: { stGeorge: 0, mississauga: 0, scarborough: 0 },
			comparisonRent: {},
			note: 'No rent to start with.'
		}
	],
	rentSource: 'Housing Finder',
	comparisonSource: 'CMHC, October 2025',
	costs: [
		['hydro', 65, 'month', 'bills', ['family']],
		['internet', 60, 'month', 'bills', ['family']],
		['phone', 50, 'month', 'bills', []],
		['insurance', 30, 'month', 'bills', ['family']],
		['food', 427, 'month', 'food', []],
		['transit', 128.15, 'month', 'transit', []],
		['clothing', 50, 'month', 'other', []],
		['fun', 200, 'month', 'other', []],
		['books', 1100, 'year', 'other', []],
		['savings', 550, 'year', 'other', []],
		['extra', 0, 'month', 'other', []]
	].map(([id, amount, per, group, zeroFor]) => ({
		id: id as string,
		label: id as string,
		monthly: monthlyAmount(amount as number, per as 'month' | 'year'),
		group: group as 'food' | 'transit' | 'bills' | 'other',
		zeroFor: zeroFor as ('room' | 'studio' | 'oneBedroom' | 'family')[]
	})),
	sharing: { status: 'coming-soon', entries: {} }
}

const fixtureState = (overrides: Partial<CalculatorState> = {}): CalculatorState => {
	const home = overrides.home ?? 'studio'
	return {
		program: 'msc',
		home,
		campus: 'stGeorge',
		allowance: '2,534.69',
		otherMoney: '0',
		rent: '1,878',
		costValues: fixture.costs.map((cost) => formatBox(startingCost(cost, home))),
		...overrides
	}
}

const summaryOf = (state: CalculatorState) =>
	summarizeMonth({
		allowance: parseMoney(state.allowance),
		otherMoney: parseMoney(state.otherMoney),
		rent: parseMoney(state.rent),
		costs: fixture.costs.map(({ group }, index) => ({ group, amount: parseMoney(state.costValues[index]) }))
	})

test('calculator settings accept the stored numbers and block a bad publish', () => {
	expect(calculatorSchema.safeParse(stored).success).toBeTruthy()

	const openWithoutForm = structuredClone(stored)
	openWithoutForm.sharing.status = 'open'
	const openResult = calculatorSchema.safeParse(openWithoutForm)
	expect(openResult.success).toBeFalsy()
	if (!openResult.success) {
		expect(openResult.error.issues.map(({ message }) => message)).toContain(
			'Add the form details, or set Sharing to Coming soon.'
		)
	}

	const questions = [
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
	]
	const openWithForm = structuredClone(stored)
	openWithForm.sharing.status = 'open'
	openWithForm.sharing.formId = '1FAIpQLSdExampleFormId_1234567890'
	openWithForm.sharing.entries = Object.fromEntries(
		questions.map((question, index) => [question, `entry.${100 + index}`])
	)
	expect(calculatorSchema.safeParse(openWithForm).success).toBeTruthy()

	openWithForm.sharing.entries.changed = 'entry.100'
	expect(calculatorSchema.safeParse(openWithForm).success).toBeFalsy()

	const duplicateCost = structuredClone(stored)
	duplicateCost.costs.push({ ...duplicateCost.costs[0] })
	expect(calculatorSchema.safeParse(duplicateCost).success).toBeFalsy()

	const centsRent = structuredClone(stored)
	centsRent.home.types.studio.rent.stGeorge = 1878.5
	expect(calculatorSchema.safeParse(centsRent).success).toBeFalsy()

	const unsafeLink = structuredClone(stored)
	unsafeLink.result.helpLinks[0].url = 'javascript:alert(1)'
	expect(calculatorSchema.safeParse(unsafeLink).success).toBeFalsy()
})

test('calculator arithmetic reads money boxes and adds up the month', () => {
	expect(monthlyAmount(30416.28, 'year')).toBe(2534.69)
	expect(monthlyAmount(33568.69, 'year')).toBe(2797.39)
	expect(monthlyAmount(1100, 'year')).toBe(91.67)
	expect(parseMoney('$1,220.50')).toBe(1220.5)
	expect(parseMoney(' 1,220 ')).toBe(1220)
	expect(parseMoney('')).toBe(0)
	expect(parseMoney('abc')).toBe(0)
	expect(formatBox(2534.69)).toBe('2,534.69')
	expect(formatBox(30.5)).toBe('30.50')
	expect(formatBox(65)).toBe('65')

	// MSc in a studio near St. George.
	const studio = summaryOf(fixtureState())
	expect(studio.total).toBe(3025.65)
	expect(studio.difference).toBe(-490.96)
	expect(studio.short).toBeTruthy()
	expect(formatDollars(studio.difference)).toBe('$491')
	expect(yearSentence(studio)).toBe('Over 12 months: $5,892 short')
	const widths = barWidths(studio)
	expect(widths.segments.reduce((sum, { width }) => sum + width, 0)).toBeCloseTo(100, 1)
	expect(widths.income).toBeLessThan(100)

	// PhD in a room: left over.
	const room = summaryOf(fixtureState({ program: 'phd', home: 'room', allowance: '2,797.39', rent: '1,220' }))
	expect(room.short).toBeFalsy()
	expect(formatDollars(room.difference)).toBe('$430')

	// Living with family, hydro, internet and tenant insurance start at $0.
	const family = fixtureState({ home: 'family', rent: '0' })
	expect(family.costValues.slice(0, 4)).toEqual(['0', '0', '50', '0'])
	expect(formatDollars(summaryOf(family).difference)).toBe('$1,542')
})

test('rent hint names both sources, and shared answers mark what the student changed', () => {
	expect(rentHint(fixture, '', 'stGeorge')).toBe('Pick a type of home to fill in a typical rent.')
	expect(rentHint(fixture, 'studio', 'stGeorge')).toBe(
		'Typical rent for this home near St. George: $1,878 (Housing Finder). Tenants already in a lease pay $1,606 on average (CMHC, October 2025). Change it to your real rent.'
	)
	expect(rentHint(fixture, 'family', 'scarborough')).toBe('No rent to start with.')

	const untouched = fixtureState()
	expect(changedAnswers(fixture, untouched)).toEqual([])
	const edited = fixtureState({ rent: '1,650', campus: 'stGeorge' })
	edited.costValues[4] = '500'
	expect(changedAnswers(fixture, edited)).toEqual(['rent', 'food'])

	const answers = shareAnswers(fixture, edited)
	expect(answers).toMatchObject({
		academicYear: '2026–27',
		program: 'MSc',
		campus: 'St. George',
		home: 'Studio',
		allowance: '2534.69',
		rent: '1650',
		changed: 'rent, food'
	})
	expect(answers.everyCost.startsWith('hydro=65; internet=60; phone=50')).toBeTruthy()

	const url = new URL(prefilledFormUrl('FORM_ID', { program: 'entry.11', rent: 'entry.22' }, answers))
	expect(url.origin + url.pathname).toBe('https://docs.google.com/forms/d/e/FORM_ID/viewform')
	expect(url.searchParams.get('entry.11')).toBe('MSc')
	expect(url.searchParams.get('entry.22')).toBe('1650')
})

test('the allowance hint explains the tuition and UHIP in the funding letter', () => {
	expect(allowanceHint(fixture, '')).toBe('Pick your program to fill this in.')
	const phd = allowanceHint(fixture, 'phd')
	expect(phd).toContain('$33,568.69 a year, divided by 12.')
	expect(phd).toContain('tuition and fees ($8,622.39), plus UHIP ($948) for international students')
	expect(allowanceHint(fixture, 'msc')).toContain('tuition and fees ($9,982.39 domestic, $35,752.39 international)')
})

test('calculator starts blank, fills in from the picks and follows typing', async ({ page }) => {
	const googleRequests: string[] = []
	page.on('request', (request) => {
		if (request.url().includes('docs.google.com')) googleRequests.push(request.url())
	})
	await page.goto(route)

	await expect(page.getByRole('heading', { level: 1 })).toHaveText(data.band.title)
	const result = page.locator('#calculator-result')
	await expect(result.getByText('Pick your program and type of home to see your result.')).toBeVisible()
	await expect(page.locator('[data-month-amount]')).toBeHidden()
	await expect(page.getByLabel('Your rent each month')).toHaveValue('')
	await expect(page.getByRole('radio', { name: data.home.campuses[data.home.startCampus] })).toBeChecked()

	await page.getByText(data.funding.programs.msc.label, { exact: true }).click()
	await expect(page.getByLabel('Living allowance each month')).toHaveValue(
		formatBox(monthlyAmount(data.funding.programs.msc.yearlyAllowance, 'year'))
	)
	await page.getByText(data.home.types.studio.label, { exact: true }).click()
	await expect(page.getByLabel('Your rent each month')).toHaveValue(
		formatBox(data.home.types.studio.rent[data.home.startCampus])
	)
	await expect(page.locator('[data-month-amount]')).toBeVisible()
	await expect(page.locator('[data-month-amount]')).toHaveText(/^\$[\d,]+$/)

	// A rent equal to all the money in leaves only the other costs, so the result must say short.
	await page.getByLabel('Your rent each month').fill('2,534.69')
	await expect(result).toContainText('short')
	await page.getByLabel('Your rent each month').fill('0')
	await page.getByLabel('Other money each month').fill('5,000')
	await expect(result).toContainText('left over')

	await page.getByRole('button', { name: 'Start again with the starting numbers' }).click()
	await expect(page.getByLabel('Your rent each month')).toHaveValue('')
	await expect(page.getByRole('radio', { name: data.funding.programs.msc.label })).not.toBeChecked()

	const share = page.locator('[data-share]')
	if (data.sharing.status === 'coming-soon') {
		await expect(share).toContainText('Soon')
		await expect(share.getByRole('button', { name: 'Share anonymously' })).toBeDisabled()
		await expect(share.getByRole('checkbox')).toHaveCount(0)
	} else if (data.sharing.status === 'hidden') {
		await expect(share).toHaveCount(0)
	}
	expect(googleRequests).toEqual([])
})

test('the survey line and every source come from the site editor', async ({ page }) => {
	const team = JSON.parse(readFileSync(new URL('../src/data/team.json', import.meta.url), 'utf8'))
	await page.goto(route)
	const showSurvey = data.result.showSurveyLine && team.about.surveyFigure.show
	await expect(page.locator('[data-survey-line]')).toHaveCount(showSurvey ? 1 : 0)
	if (showSurvey)
		await expect(page.locator('[data-survey-line]')).toContainText(`${team.about.surveyFigure.value} of 100`)

	const sources = page.locator('section[aria-labelledby="sources-heading"] li')
	await expect(sources).toHaveCount(data.sources.length)
	for (const [index, source] of data.sources.entries()) {
		await expect(sources.nth(index).getByRole('link', { name: source.linkLabel })).toHaveAttribute('href', source.url)
	}
})

test('on phones the page fits the screen and the result bar steps aside for the keyboard', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 })
	await page.goto(route)
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)

	const bar = page.locator('[data-result-bar]')
	await expect(bar).toBeVisible()
	await expect(bar).toContainText('Pick your program and home')
	await expect(page.locator('details[data-costs]')).not.toHaveAttribute('open', '')

	await page.getByText(data.funding.programs.phd.label, { exact: true }).click()
	await page.getByText(data.home.types.room.label, { exact: true }).click()
	await expect(bar).toContainText(/Each month: \$[\d,]+ (short|left over)/)

	await page.getByLabel('Your rent each month').focus()
	await expect(bar).toBeHidden()
	await page.getByLabel('Your rent each month').blur()
	await expect(bar).toBeVisible()

	await page.locator('#calculator-result').scrollIntoViewIfNeeded()
	await expect(bar).toBeHidden()
	// Past the result (help, sharing, sources and footer), the bar stays out of the way.
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
	await expect(bar).toBeHidden()
})

test('wide screens open the costs and keep the result beside the steps', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 900 })
	await page.goto(route)
	await expect(page.locator('details[data-costs]')).toHaveAttribute('open', '')
	await expect(page.locator('[data-result-bar]')).toBeHidden()
	const steps = await page.locator('#step-funding').boundingBox()
	const result = await page.locator('#calculator-result').boundingBox()
	expect(result!.x).toBeGreaterThan(steps!.x + steps!.width)
})

test('the Resources page and the sitemap link to the calculator', async ({ page, request }) => {
	await page.goto('/resources/')
	await expect(
		page.locator('section[aria-labelledby="updates-heading"]').getByRole('link', { name: /Stipend calculator/ })
	).toHaveAttribute('href', route)
	const sitemap = await request.get('/sitemap-0.xml')
	expect(await sitemap.text()).toContain(`https://uoftfomgrc.ca${route}`)
})
