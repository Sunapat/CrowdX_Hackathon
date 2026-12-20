# Travel GHG estimation

## Activity data

One record describes a group of different survey participants who made the same trip. A journey has 1 to 12 legs. For each leg, record the distance actually travelled (not the straight-line distance), the travel mode, whether the route was travelled once or twice, and for vehicles the occupancy. If the return trip was different, enter separate one-way legs. Do not put the same participant in more than one group, because the server cannot tell when survey groups overlap. No names, phone numbers or location histories are needed.

For a factor given per passenger-km, passenger-km = people × one-way km × trips, and the estimate in kg CO₂e = passenger-km × factor. For a factor given per vehicle-km, divide by the vehicle's occupancy (for a car, the driver counts), because a vehicle-km factor is not a passenger-km factor. For a group, occupancy is one shared load, either measured or an assumption you can document. If occupancy differs a lot between people, use separate groups. Never divide a factor that is already per passenger-km. A zero for walking or a non-electric bike only means no motor emissions during the trip. It leaves out food and lifecycle effects.

## Default factors (not one certified library)

| Mode                       |                    Value | Unit                 | Provenance and boundary                                                                                                                                                                            |
| -------------------------- | -----------------------: | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BTS Green Line             |                  0.03421 | kg CO₂e/passenger-km | BTS FY 2025/26 sustainability performance data, p. 2, 34.21 g/pkm divided by 1,000. Green Line only.                                                                                               |
| MRT (BEM rail)             |                    0.086 | kg CO₂e/passenger-km | BEM 2025 rail business reported 0.000086 tonnes/pkm × 1,000. Corporate rail intensity, not specific line data.                                                                                     |
| Local bus                  |                  0.10151 | kg CO₂e/passenger-km | UK DESNZ 2026 methodology p. 76 average local bus; proxy, not Thailand.                                                                                                                            |
| Diesel bus (Thai scenario) | 2.7406 / 2.85 ≈ 0.961614 | kg CO₂e/vehicle-km   | BEM Impact Report 2023 p. 5, fuel factor and fuel efficiency from scenario assumptions. Divide by actual/assumed occupancy supplied by operator. Historical inputs, not current BMTA measurements. |
| Average car                |                  0.16725 | kg CO₂e/vehicle-km   | UK DESNZ 2025 average car unknown fuel; secondary index, UK proxy. Divide by occupancy.                                                                                                            |
| Walk / non-electric bike   |                        0 | kg CO₂e/passenger-km | Operational convention only.                                                                                                                                                                       |

A leg can use a custom factor if you give its source, year and boundary, in the same unit as the mode you picked. For example, if you know a diesel bus's fuel use, divide a local fuel factor in kg CO₂e per litre by the measured km per litre and enter the result as a custom vehicle-km factor. Prefer current data from the operator or fleet, with a compatible boundary. Custom factors are not checked by anyone. Each record keeps its own copy of the factor, so a later change to the defaults does not quietly change old estimates.

References:

- [BTS Group Sustainability Performance Data FY 2025/26, p. 2](https://www.btsgroup.co.th/storage/sustainability/policies-performances/relevant-policies/bts-sustainability-performance-data-202526.pdf)
- [BEM ESG performance data, 2025 rail intensity](https://sustainability.bemplc.co.th/en/reporting-and-disclosure/esg-performance-data)
- [BEM Impact Report 2023, p. 5, historical Thai diesel bus assumptions](https://investor.bemplc.co.th/storage/content/sustainability-bond/impac-report/20240509-bem-impac-report-en/doc.pdf)
- [UK DESNZ 2026 conversion factors](https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2026), [methodology p. 76](https://assets.publishing.service.gov.uk/media/6a2940543b15d05a7ce3202e/2026-GHG-conversion-factors-methodology-report.pdf)
- [UK DESNZ 2025 conversion factors](https://www.gov.uk/government/publications/greenhouse-gas-reporting-conversion-factors-2025), [Sustainability Reference index for average car](https://sustainabilityreference.com/emission-factors/datasets/desnz-ghg-cf/2025)

## Worked example

Ten participants ride the BTS Green Line 5 km each way: 10 × 5 × 2 × 0.03421 = **3.421 kg CO₂e**. Each participant counts once, however many legs they travel. If the same ten also take a diesel bus 3 km one way, with an occupancy of 20: 10 × 3 × (2.7406 / 2.85) ÷ 20 ≈ **1.4424 kg CO₂e**. The group total is about 4.8634 kg CO₂e, and the group still has 10 participants. The app does not produce an estimate for the whole event on its own.

## Interpretation and limits

These are estimates built from activity data. They are not measured tailpipe emissions, audited Scope 3 accounts or carbon credits. The BTS, BEM and UK figures use different boundaries and years, so do not conclude from this mix that one transport mode is always greener. No upstream fuel or lifecycle adjustment is applied evenly. The app leaves out venue electricity, food, waste, accommodation, construction and travel that was not surveyed. The camera counts say nothing about travel mode, distance, occupancy or carbon. A real deployment needs validated factors, a sound sampling and survey design, corrections, a privacy review and, where required, outside verification. The app makes no claim of PDPA or TGO compliance, or of green-event certification.

## Source review (18 Dec 2026)

- The BTS FY 2025/26 table gives 34.21 g per passenger-km for the Green Line.
- Table 23 of the UK DESNZ 2026 methodology lists 0.10151 kg per passenger-km for an average local bus.
- The BEM 2023 report supplies the historical diesel fuel factor and fuel efficiency used in the bus scenario.
- BEM's ESG performance data gives a 2025 rail intensity of 0.000086 tonnes per passenger-km. See the [ESG register](https://sustainability.bemplc.co.th/en/reporting-and-disclosure/esg-performance-data).
- The car value 0.16725 was cross-checked against the secondary index linked above. I did not download the primary workbook.

Keep these boundaries explicit. No factor was changed just to look more precise. A real inventory needs consistent factors that suit the location, and validated surveys.

The preview and the server save use the same `domain.js` function. Each factor is stored with its record, and a mistaken row is voided without deleting the original. Survey coverage is shown only when the operator confirms that the survey and the verified attendance cover the same people and the ratio is valid. Survey counts are never added to manual or camera counts to make a unique-visitor figure.
