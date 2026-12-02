import type { Alpine } from 'alpinejs'
import { stipendCalculator } from './scripts/stipendCalculator'

// Registers the site's Alpine components before Alpine starts (the integration's entrypoint option).
export default (Alpine: Alpine) => {
	Alpine.data('stipendCalculator', stipendCalculator)
}
