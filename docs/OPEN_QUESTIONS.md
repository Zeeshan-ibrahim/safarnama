# Open questions — do not silently assume

## Product
1. ~~Which pilot cluster?~~ Decided 29 December 2026: the first route is Lahore, Islamabad, Naran, Hunza.
2. Exact dates, approximate month/season, or both?
3. Anonymous draft first, login only to save/share?
4. How should total-group vs per-person budget and inclusions be captured?
5. First beachhead: friends/couples, families, or first-time domestic travellers?
6. Minimum source quality and freshness standards for routes, costs, seasonality, and attractions?

## Data/integrations
7. ~~Google Maps vs Mapbox?~~ Decided 29 December 2026: MapLibre with OpenFreeMap, and Valhalla. Accuracy in mountain areas still needs local checks.
8. Which trusted sources/local partners verify destination and road data?
9. How will fuel, stays, tolls, tickets, and activity costs be refreshed?
10. Which LLM provider is approved and what data may be sent?
15. Where do place pictures come from, and where are they stored? Proposed: our team's own photos and freely licensed ones from Wikimedia Commons, each with its photographer, licence and link, kept in file storage that works with both Vercel and AWS. Never Google or a web search.

## Engineering
11. What does the actual repository already implement? Confirm stack, deployment, and CI.
12. Which authentication approach for travellers? (Decided 29 December 2026: accounts in our own database, by invite or by a request that an admin approves.)
13. What privacy, retention, and account-deletion rules?
14. Which analytics and observability tools?

Do not block unrelated foundations on every open question. Use clean interfaces and explicit unsupported states.
