import type Alpine from 'alpinejs'
import {
	allowanceHint,
	barWidths,
	chartGroups,
	formatBox,
	formatDollars,
	formParams,
	formResponseUrl,
	monthInput,
	monthSentence,
	prefilledFormUrl,
	rentHint,
	shareAnswers,
	startingAllowance,
	startingCost,
	startingRent,
	summarizeMonth,
	yearSentence,
	type CalculatorConfig,
	type CalculatorState,
	type CampusId,
	type HomeId,
	type MonthSummary,
	type ProgramId
} from '../utils/stipendCalculator'

type ShareState = 'idle' | 'sending' | 'sent' | 'failed'

interface StipendCalculator extends CalculatorState {
	config: CalculatorConfig
	agree: boolean
	shareState: ShareState
	/** A money box has focus, so the phone bottom bar steps aside for the keyboard. */
	typing: boolean
	/** The full result is on screen or above it, so the phone bottom bar is not needed. */
	resultInView: boolean
	reset(): void
	pickProgram(program: ProgramId): void
	pickHome(home: HomeId): void
	pickCampus(campus: CampusId): void
	fillRent(): void
	readonly state: CalculatorState
	readonly ready: boolean
	readonly summary: MonthSummary
	readonly monthAmount: string
	readonly monthSentence: string
	readonly yearSentence: string
	readonly barText: string
	readonly bars: ReturnType<typeof barWidths>
	readonly legend: { key: string; label: string; amount: string }[]
	readonly otherCostsTotal: string
	readonly incomeText: string
	readonly costText: string
	readonly allowanceHint: string
	readonly rentHint: string
	readonly canShare: boolean
	readonly fallbackUrl: string
	focusIn(event: FocusEvent): void
	focusOut(): void
	share(): Promise<void>
}

/**
 * The calculator on /resources/stipend-calculator/. The page puts the year's numbers in a JSON block inside the
 * component; nothing is saved in the browser, and nothing leaves the page unless the student shares.
 */
export const stipendCalculator = (): Alpine.AlpineComponent<StipendCalculator> => ({
	config: {} as CalculatorConfig,
	program: '',
	home: '',
	campus: 'stGeorge',
	allowance: '',
	otherMoney: '0',
	rent: '',
	costValues: [],
	agree: false,
	shareState: 'idle',
	typing: false,
	resultInView: false,

	init() {
		const source = this.$el.querySelector('script[data-calculator-config]')
		this.config = JSON.parse(source?.textContent ?? '{}') as CalculatorConfig
		this.reset()

		// On phones the bottom bar steps aside once the full result is on screen or scrolled past.
		const result = this.$refs.result
		if (result && 'IntersectionObserver' in window) {
			const observer = new IntersectionObserver(([entry]) => {
				this.resultInView = entry.isIntersecting || entry.boundingClientRect.top < 0
			})
			observer.observe(result)
		}
	},

	reset() {
		this.program = ''
		this.home = ''
		this.campus = this.config.startCampus
		this.allowance = ''
		this.otherMoney = '0'
		this.rent = ''
		this.costValues = this.config.costs.map((cost) => formatBox(startingCost(cost, '')))
		this.agree = false
		this.shareState = 'idle'
	},

	pickProgram(program: ProgramId) {
		this.program = program
		this.allowance = formatBox(startingAllowance(this.config, program) ?? 0)
	},

	pickHome(home: HomeId) {
		const previous = this.home
		this.home = home
		this.fillRent()
		// Costs that start at $0 for some homes follow the new home, unless the student has typed over them.
		this.config.costs.forEach((cost, index) => {
			if (formatBox(startingCost(cost, previous)) === this.costValues[index]) {
				this.costValues[index] = formatBox(startingCost(cost, home))
			}
		})
	},

	pickCampus(campus: CampusId) {
		this.campus = campus
		this.fillRent()
	},

	fillRent() {
		const rent = startingRent(this.config, this.home, this.campus)
		this.rent = rent === undefined ? '' : formatBox(rent)
	},

	get state() {
		return {
			program: this.program,
			home: this.home,
			campus: this.campus,
			allowance: this.allowance,
			otherMoney: this.otherMoney,
			rent: this.rent,
			costValues: this.costValues
		}
	},

	get ready() {
		return Boolean(this.program && this.home)
	},

	get summary() {
		return summarizeMonth(monthInput(this.config, this.state))
	},

	get monthAmount() {
		return formatDollars(this.summary.difference)
	},

	get monthSentence() {
		return monthSentence(this.summary)
	},

	get yearSentence() {
		return yearSentence(this.summary)
	},

	get barText() {
		return this.ready ? `Each month: ${this.monthAmount} ${this.summary.short ? 'short' : 'left over'}` : ''
	},

	get bars() {
		return barWidths(this.summary)
	},

	get legend() {
		return chartGroups.map(({ key, label }) => ({ key, label, amount: formatDollars(this.summary.groups[key]) }))
	},

	get otherCostsTotal() {
		return formatDollars(this.summary.total - this.summary.groups.rent)
	},

	get incomeText() {
		return formatDollars(this.summary.income)
	},

	get costText() {
		return formatDollars(this.summary.total)
	},

	get allowanceHint() {
		return allowanceHint(this.config, this.program)
	},

	get rentHint() {
		return rentHint(this.config, this.home, this.campus)
	},

	get canShare() {
		return this.config.sharing.status === 'open' && this.ready && this.agree && this.shareState !== 'sending'
	},

	get fallbackUrl() {
		const { formId, entries } = this.config.sharing
		return formId ? prefilledFormUrl(formId, entries, shareAnswers(this.config, this.state)) : '#'
	},

	focusIn(event: FocusEvent) {
		this.typing = event.target instanceof HTMLInputElement && event.target.type === 'text'
	},

	focusOut() {
		this.typing = false
	},

	async share() {
		const { formId, entries } = this.config.sharing
		if (!this.canShare || !formId) return
		this.shareState = 'sending'
		try {
			// The reply cannot be read across sites ("no-cors"), and no cookies go with the request.
			await fetch(formResponseUrl(formId), {
				method: 'POST',
				mode: 'no-cors',
				credentials: 'omit',
				body: formParams(entries, shareAnswers(this.config, this.state))
			})
			this.shareState = 'sent'
		} catch {
			this.shareState = 'failed'
		}
	}
})
