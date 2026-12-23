// The only periods a report may ask for. The value ends up inside an SQL
// string and a file name, so nothing from the request is used directly.
const PERIODS = { '24h': '1 days', '7d': '7 days', '30d': '30 days', '90d': '90 days', '1y': '1 years' };

function readTimeframe(value) {
    const label = typeof value === 'string' && Object.hasOwn(PERIODS, value) ? value : '30d';
    return { label, period: PERIODS[label] };
}

module.exports = { readTimeframe };
