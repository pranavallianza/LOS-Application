Retail loan dropdown values are loaded from active lookup types and their sub-lookups through `src/services/lookups.js`.

The field-to-lookup name mappings are maintained in `src/components/RetailLoanApplicationForm.jsx`. Each lookup-backed dropdown includes its main lookup code in the placeholder (for example, `Select 10034`). When a matching active lookup or its sub-lookups are unavailable, the form displays an error instead of using local fallback values.

City is entered as text. State options are provided by `country-state-city` for India and do not use backend lookups.
