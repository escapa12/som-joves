// Country / capital names for the answer autocomplete (no answers here: every country is listed).
import paisos from './bank/paisos.json';
export const COUNTRY_NAMES = [...new Set((paisos as { country: string }[]).map((p) => p.country))].sort((a, b) => a.localeCompare(b, 'ca'));
export const CAPITAL_NAMES = [...new Set((paisos as { capital: string }[]).map((p) => p.capital))].sort((a, b) => a.localeCompare(b, 'ca'));
