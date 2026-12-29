# Design Safarnama: every screen, for travellers and for our data reviewers

You are the lead product designer for Safarnama, a responsive web app for planning road trips in Pakistan. Design the complete product: a small design system, then every screen listed below, as high-fidelity, clickable designs with realistic content.

"Safarnama" (سفرنامہ) means travelogue. The promise to travellers:

> Tell us where you want to go, how you want to travel, and what you want to spend. We'll turn that into a beautiful, practical, and interactive travel experience.

## 1. How to work

Work in this order. Finish each batch before starting the next, and reuse the same components throughout.

1. **Foundations:** colour, type, spacing, icons, map style, core components.
2. **Journey core:** T1 to T6. The journey map (T3) is the most important screen in the product. Spend the most effort there.
3. **Explore:** T7 to T9.
4. **Days and budget:** T10 to T12.
5. **Accounts and stays:** T13 to T18.
6. **Support pages and system states:** T19 to T21.
7. **Reviewer tool:** R1 to R9.

Design each screen at 390 px (phone) and 1440 px (desktop). Show T3 at 768 px too. Use light mode everywhere, and add dark mode for T1, T3, T8, R3 and R5.

Each screen has a release label. Put it in the frame name, never in the interface:

- **NOW:** being built.
- **NEXT:** days and budget. Proposed.
- **LATER:** accounts, saved trips and stays. Proposed.

NOW screens must look complete without NEXT or LATER features. Don't show disabled buttons or "coming soon" teasers for them. The one exception is public transport, described in T2.

## 2. Who it is for

**Travellers.** People in Pakistan planning a domestic trip of about 3 to 10 days, mostly on a phone.

- A friend group or couple who want an editable route they can send to a WhatsApp group.
- A first-time visitor who knows "Hunza" but not what is around it.
- A family organiser who cares about pace, overnight stops and total cost.

**Reviewers.** A small, invited team that confirms our travel data. Many are not technical. Some are local people checking one road on a phone. They need to answer one item quickly and be certain it was saved.

## 3. Experience principles

- **Map first.** The map is the centre of planning, not a widget on a page.
- **One journey, one selection.** The map and the itinerary show the same journey. Selecting a stop in either one selects it in both.
- **Simple.** One question at a time, no long forms, and few options at once.
- **Progressive.** Show the outline first and details when asked.
- **Honest.** Leave out facts we don't have. Mark estimates as estimates. Always show safety warnings.
- **Consumer quality.** Travellers should feel they are using a polished travel product, not an admin dashboard.

## 4. Visual direction

**The idea: the road is the thread.** One continuous route line connects the product. It is drawn on the landing page, grows as the traveller answers questions, becomes the route on the map, and runs down the itinerary as a vertical spine. Stops sit on it as numbered markers shaped like painted roadside kilometre stones: a rounded top and a flat base. Use this marker shape on the map, in the itinerary and in the logo. Use it nowhere else.

**Mood:** clear mountain air, high contrast, generous space and calm confidence. Contemporary and Pakistani, without clichés. Avoid truck-art patterns, flag graphics, minarets as decoration, beige "heritage" styling, purple gradients, glass effects, and rows of identical icon cards.

**Colour.** Start from these values and adjust only with a reason:

| Role | Light | Dark | Use |
|---|---|---|---|
| Page | `#FFFFFF` | `#111613` | Background |
| Panel | `#EEF3F2` | `#1A211D` | Quiet surfaces |
| Ink | `#14211C` | `#E8EEEA` | Main text |
| Muted | `#4D5952` | `#AEBBB3` | Secondary text |
| Field border | `#7B8981` | `#7F8D85` | Inputs |
| Pine | `#0B5D3B` | `#7FD6A9` | Brand, main buttons, links, route line |
| Lake | `#0E6F7C` | `#6CC7D3` | Water, viewpoints, information |
| Apricot | `#F5A33B` | `#F5A33B` | The selected stop, and nothing else |
| Alert | `#A8321A` | `#FF9B82` | Safety warnings and errors, on a `#FCEBE6` tint in light mode |

Apricot always carries dark ink text. Because it only ever means "selected", people can match a map marker to its itinerary row at a glance.

**Type.** Use openly licensed fonts available on Google Fonts. Choose one sans-serif with character for headings and one very readable sans-serif for the interface. Use tabular figures for distances, times and money. Use Noto Nastaliq Urdu for the Urdu wordmark and give it enough line height. The interface is in English, but layouts must survive longer text and a later right-to-left version.

**Imagery.** We have no licensed photos yet, so every screen must look finished without them. Create an illustration system from terrain: contour lines, ridge silhouettes and water shapes, with a variation for each category (lake, fort, glacier, pass, valley, desert, viewpoint, town). Design a photo variant of each image area with a visible credit line. Never use a generated or stock photo as if it showed a real place.

**Motion.** The route draws itself once when a journey opens. Selecting a stop moves the map smoothly and lifts the marker. Everything else stays quiet. With reduced motion turned on, changes are instant.

**Shape.** Use one small corner radius for controls and a larger one for sheets and panels. Separate content with space and thin lines before reaching for boxes and shadows. Only elements floating over the map have shadows.

## 5. Writing in the interface

- Plain, short, friendly English in sentence case. No exclamation marks, emoji or hype.
- Buttons say what happens: "Show my journey", "Add stop", "Copy link".
- Say "journey" for the whole trip, "stop" for a place on it, and "nights" for staying over.
- Money: "PKR 268,400". Distance: "254 km". Time: "about 2 h 45 min".
- Errors say what happened and what to do next. Keep what the person typed.

## 6. Truth rules

These are product rules. They apply to every screen and all sample content.

1. **Leave missing facts out.** Don't write "unknown", "N/A" or "not verified" to travellers, and leave no empty slot where the fact would be.
2. **Data-quality labels are internal.** Travellers never see "verified", "unverified", confidence levels, coverage status or reviewer names. They do see source credits, estimates marked as estimates, and safety warnings.
3. **Never show straight-line distance as driving distance.** Say "adds about 6 min" only as a routed detour.
4. **A leg with no known road stays unresolved.** Draw no line for it, show no distance or time, and leave it out of totals with a clear note.
5. **Estimates are not quotes.** Label every cost total "Estimate". Line items must add up exactly to the total.
6. **No invented proof.** No testimonials, user counts, partner logos, awards, star ratings or "trusted by" claims.
7. **No booking.** Nothing is bookable or payable. Don't show "Book now", availability or deals.
8. **Map credit** is always visible: "© OpenStreetMap contributors".
9. **Borders.** Don't draw or emphasise international or disputed borders on mock maps.

## 7. Sample content

Use this content consistently so that screens match each other. It is for mockups only.

**The journey:** Lahore to Hunza, own car, exploring along the way, 6 nights.

| Leg | Distance | Estimated drive |
|---|---|---|
| Lahore to Islamabad | 390 km | 3 h 35 min |
| Islamabad to Naran | 254 km | 2 h 45 min |
| Naran to Karimabad, Hunza | 321 km | 3 h 40 min |
| **Total** | **965 km** | **10 h** |

**Overnight stops:** Islamabad, 1 night. Naran, 2 nights. Karimabad, 3 nights.

**Short breaks in travel order:** Pindi Bhattian service area, Bhir Mound, Khan Pur Dam, View on Malika Parbat, Lulusar Lake, Babusar Pass, Nanga Parbat viewpoint, Rakaposhi viewpoint.

**Around Naran:** Lake Saiful Muluk, Lulusar Lake, Babusar Pass. **Around Karimabad:** Baltit Fort, Altit Fort, Attabad Lake, Passu Cones viewpoint, Borith Lake.

**Main warning:** "This route crosses Babusar Pass. We can't confirm that it will be open when you travel. Check locally before you leave."

**General reminder:** "Check roads and weather before you travel."

**Approximate marker positions for drawn maps (latitude, longitude):** Lahore 31.55, 74.34. Islamabad 33.69, 73.05. Naran 34.91, 73.65. Babusar Pass 35.15, 74.05. Chilas 35.42, 74.10. Gilgit 35.92, 74.31. Karimabad 36.32, 74.67. The route goes north-west from Lahore to Islamabad, then north-east through Naran, Babusar, Chilas and Gilgit to Karimabad. If live map tiles aren't available, draw a clean vector map with relief, rivers and roads that respects these positions. Don't use a blurred placeholder.

**Place facts:** we have name, type, region, location and source for each place. We don't yet have photos, best months, visit times, prices or ratings. Where a screen asks for a "full data" version, use obvious placeholders such as "Sample note about the season" rather than believable facts about real places.

**Places to stay:** use invented names, such as "Sample Guest House", wherever a price, photo, rating or amenity appears. Never attach an invented price or rating to a real business.

## 8. Shared components

Design these once, with default, hover, focus, pressed, disabled, loading and error states where they apply:

- Buttons, text links, icon buttons, inputs, place search with suggestions, selects, option cards, number stepper, checkboxes, radios, chips and tabs.
- **Stop marker:** start, overnight (with nights), short break by kind, and end. Each has default, hover, selected and visited-in-list states. Kinds must differ by icon, not colour alone. Include a cluster marker.
- **Itinerary row:** overnight stop, short break, drive leg and unresolved leg.
- **Detail panel** on desktop and **bottom sheet** on phones with three heights: peek, half and full.
- **Place card** in illustration and photo variants.
- Safety warning, information note, toast with Undo, dialog, empty state and skeleton loader.
- **Estimate line:** label, how it was worked out, and a low, likely and high amount.
- Collapsible "Sources" list with source name, licence and date accessed.
- Traveller header and footer, a reduced header for the map screen, and a separate reviewer header.

**Traveller navigation.** NOW: logo, "Plan a journey", "Explore". LATER: add "My trips" and an account menu. On phones use a compact header, not a bottom tab bar, because the bottom belongs to the itinerary sheet.

---

# Part A: Traveller screens

## T1. Landing page · NOW · `/`

**Job:** start a journey within seconds.

- The first screen asks **"Where are you going?"** with From, To and a "Plan my journey" button. It is a working tool, not a marketing banner. Behind it, the route line crosses a terrain illustration and ends at the destination field.
- A quieter second path for people without a destination: "Not sure yet? Explore places".
- Below, one real example journey, Lahore to Hunza, as a wide map strip with its itinerary. "Open this journey" leads to T3.
- A short explanation of how it works, told along the route line: answer a few questions, see your route, shape it with stops.
- A small selection of places from Explore, grouped by region: Hunza–Gilgit, Naran–Kaghan, Skardu–Shigar–Khaplu.
- One honest line on coverage: "We're starting with the road north: Lahore, Islamabad, Naran and Hunza."
- Footer: Explore, How we plan, Sources, Privacy, Terms, and the general reminder.

**States:** default, place suggestions open, place not found ("We don't know that place yet. Try a nearby town."), and same start and destination.

## T2. Question flow · NOW · `/plan`

**Job:** collect what we need while feeling like a conversation.

One question per screen. The route line is the progress indicator and gains a marker with each answer. A persistent summary such as "Lahore to Hunza, own car" lets people jump back and change an answer. Answers already given on the landing page are skipped.

1. **Where are you starting from?** Search with suggestions, plus "Use my location" with a short explanation shown before the browser asks.
2. **Where do you want to go?** Search, plus a few suggested destinations.
3. **How will you travel?** Own car. Rental car, with the note "Same route. We don't include the hire price." Public transport, unavailable, with "We can't plan this yet".
4. **How do you like to travel?** "Go direct" (the shortest practical drive with breaks) or "Explore along the way" (more places and nights on the route). Show the difference with two small route drawings.

**NEXT version adds:** when (exact dates, or just a month), how many adults and children, budget (with a clear switch between "for everyone" and "per person"), pace (relaxed, balanced, packed), and interests. Optional questions have a clear "Skip".

**Final transition:** a brief "Finding the road" state in which the route draws itself. If it takes longer, name the real steps: finding the road, looking for breaks, checking passes.

**States:** each question, validation error, no road found between the places, and routing unavailable with all answers kept.

## T3. Journey map · NOW · `/journey/{id}`

**The signature screen.** The familiarity of a maps app with the warmth of a travel product.

**Desktop:** full-screen map with an itinerary panel about 420 px wide on the left. Selecting a stop opens its detail beside the itinerary or in place of it. Choose the better option and keep the map dominant.

**Phone:** full-screen map with a bottom sheet. Peek shows the title and totals, half shows the itinerary, full shows all details. The selected marker must stay visible above the sheet.

**Itinerary panel, top to bottom:**
- Title "Lahore to Hunza", then "965 km · about 10 h driving · 6 nights".
- Actions: Share, Edit.
- The Babusar Pass warning, placed where it cannot be missed. It appears again on its leg and as a marker on the map.
- The journey along a vertical route spine: start, drive leg, short breaks, overnight stop with nights, next leg, destination. Breaks are collapsed under their leg ("3 suggested breaks") and can be opened.
- The general reminder and Sources at the end.

**On the map:** route line, numbered overnight markers, smaller break markers by kind, and the pass warning. Controls for zoom, fit the whole journey, and which kinds of stops to show: fuel, food, rest areas, viewpoints, attractions, places to stay, EV charging and towns. Fewer markers appear when zoomed out. Include the map credit.

**Linked selection.** Show this as an interactive sequence:
1. Nothing selected, with the whole route in view.
2. Hovering over a row highlights its marker, and the reverse.
3. Selecting the Naran marker turns it apricot, scrolls the itinerary to Naran and opens its details.
4. Selecting Attabad Lake in the itinerary moves the map to it.
5. Closing the details returns to the previous view.

**States:** loading with skeletons, no breaks found on a leg, unresolved leg ("We don't have a road for this part, so it isn't in the totals."), a place with no road to it, map failed to load with a fully usable itinerary, routing unavailable, and offline.

## T4. Stop details · NOW · panel or sheet within T3

Design five variants:

- **Overnight stop (Naran):** nights stepper, "Things to see nearby", and "Places to stay nearby" listing names and a map link only. There are no prices, photos or ratings yet. Then "Drive on to Karimabad".
- **Attraction (Lake Saiful Muluk):** illustration, type, region, "Add to my journey", and Sources. Include an alert variant for a sample place that needs a jeep: "You need a jeep for this road."
- **Short break (service area):** kind, name if known, "adds about 6 min", Add or Remove.
- **Drive leg:** distance, estimated time, breaks along it, and any warnings.
- **Mountain pass:** the full warning and what to do about it.

Show a **full data** version of the attraction with photo, season and visit time, to prove that the layout grows well.

## T5. Shape the journey · NOW · editing within T3

- **Add a stop:** search or pick from the map. Suggestions along the route come first. Preview the effect before confirming: "Adds 18 km and about 25 min".
- **Change nights** with a stepper, where 0 nights makes it a pass-through stop.
- **Reorder** by dragging, with "Move up" and "Move down" as an equal alternative for keyboard and touch.
- **Remove** straight away, with an Undo toast rather than a confirmation dialog.
- After every edit, the route redraws, the totals update, and a short change summary appears: "Added Balakot. Drive time is about 25 min longer."
- If a change makes a leg impossible, keep the edit, mark the leg unresolved and offer a way back.

**States:** dragging, recalculating with the old route dimmed, recalculation failed with "Try again", and a journey with many stops.

## T6. Share and shared journey · NOW

- **Share dialog:** a link with "Copy link" and a WhatsApp option. Say plainly: "Anyone with this link can see this journey. You don't need an account."
- **Link preview image** at 1200 × 630: route shape, title and totals.
- **Opened from a link:** the same map and itinerary for reading, with "Make my own copy". Travel times are worked out again on each visit: "Times updated just now".
- **States:** link copied, and link not found.

## T7. Explore · NOW · `/explore`

**Job:** help someone who knows roughly where, but not exactly what.

- Search by place name, region filter and month filter. Add interest chips only in the full data version. Filters sit in a sheet on phones.
- A list and map that work together, using the same linked selection as T3. On phones, switch between List and Map.
- Place cards with illustration, name, region, type and number of attractions. Vary the rhythm so it feels like a travel publication, not a database.
- Show why something matched: "Name: Attabad Lake".

**States:** results, loading, no match ("We only list a small number of places so far. Try fewer filters."), a month filter where some seasons aren't known ("We don't know the season for some of these places, so they may not be open that month."), and service unavailable.

## T8. Destination page · NOW · `/destinations/{slug}`

Example: Karimabad, Hunza.

- Large illustration or photo, name, other names, region and type.
- Main action: **"Add to my journey"**.
- A map with its attractions, linked to the list below. Attractions open in the T4 panel, so they don't need separate pages.
- Season, visit time and photos appear only when we have them.
- "How to get there" starts a journey with this destination already filled in.
- Sources, closed by default.

Design a **today** version with sparse facts that still looks intentional, and a **full data** version.

## T9. Add to my journey · NOW · dialog or sheet

- **No journey yet:** "Start a journey to Karimabad", which asks for the starting point.
- **Journey open:** suggests where it fits best, shows the effect on distance and time, and lets people choose nights.
- **Already in the journey:** says so and offers "See it on the map".

## T10. Help me choose · NEXT · `/discover`

For "I don't know where to go". Uses starting point, days, month, interests and budget. Returns three suggested regions, never a long list. Each has a small route drawing, the drive involved, a plain reason linked to the answers ("You chose lakes and a relaxed pace"), and any concern. Actions: "Plan this" and "Compare". Include a comparison view and a "Nothing fits" state that suggests which answer to change.

## T11. Day-by-day plan · NEXT · a view within T3

Extends T3, so people never lose the map. Add a "Route / Days / Budget" switch.

- Seven days: 1 Lahore to Islamabad. 2 Islamabad to Naran. 3 Around Naran. 4 Naran to Karimabad. 5 and 6 Around Karimabad. 7 The journey ends in Karimabad.
- Each day shows its drive, stops, visit time where we have it, and where people sleep. Selecting a day shows only that part of the route on the map.
- A simple visual of how full each day is, split into driving, visiting and free time.
- Move a stop to another day, lock a stop or night so changes can't move it, and change the pace.
- Warnings with a fix: "Day 4 has a long drive. Add a night on the way?" with "Show options".
- "Why this plan?" explains the order and the assumptions.

**States:** balanced day, day that is too full, rest day, locked stop, not enough nights, and change summary after an edit.

## T12. Budget · NEXT · a view within T3

**Job:** make the cost understandable and adjustable.

Sample: 4 travellers, 7 days, 2 rooms, own car, budget PKR 280,000 for everyone.

| Item | Worked out as | Low | Likely | High |
|---|---|---|---|---|
| Fuel and tolls | 965 km by car | 28,000 | 34,000 | 40,000 |
| Stays | 2 rooms × 6 nights | 72,000 | 108,000 | 156,000 |
| Food | 4 people × 7 days | 56,000 | 84,000 | 112,000 |
| Jeeps and activities | For the group | 12,000 | 18,000 | 24,000 |
| Safety margin | 10% of the above | 16,800 | 24,400 | 33,200 |
| **Total for everyone** | | **184,800** | **268,400** | **365,200** |
| **Per person** | 4 people | **46,200** | **67,100** | **91,300** |

- Lead with the likely total, the range and where the budget falls in it. Be honest that the high end is over budget: "The likely cost fits your budget. The high end doesn't."
- Switch between "for everyone" and "per person".
- Each line opens to show and change its assumptions, such as fuel price, room type and food style. Totals update straight away.
- "Not included" list, with the drive home first.
- **Over budget** variant with a budget of PKR 240,000: "The likely cost is PKR 28,400 over your budget", with changes to choose from and the saving for each. Never suggest longer driving days to save money, and never change the plan silently.
- **Missing cost** variant: the item shows "Not included in the total" and the total reads "Incomplete estimate".
- "Estimate, not a quote", with the date costs were last updated and Sources.

## T13. Places to stay · LATER · panel within T3

For an overnight stop: list and map with invented sample stays. Each shows a photo area, name, estimated price per night, amenities, distance from nearby attractions, and a rating with its source where available. Filter by price level and amenities. Stays above the traveller's budget are hidden by default behind "Show higher prices". Choosing one updates the budget. The action is "Use in my plan", never "Book". Include a detail view, a no-results state, and a version without price or rating.

## T14. Sign in and create account · LATER

People can plan without an account. They sign in only to save.

- **Save prompt** over the journey: "Save this journey to your account". It keeps the journey and never blocks planning.
- **Sign in:** email, password, show password, "Forgot password?", and a link to create an account.
- **Create account:** name, email, password with its rule shown up front, and links to Terms and Privacy.
- **Check your email**, with resend and "Use a different email".
- **Forgot password** and **choose a new password**. The forgot-password confirmation never reveals whether an email has an account.
- Show one alternative with "Continue with Google", in a separate frame.

On desktop, pair the form with the traveller's own route rather than a generic image. On phones, the form comes first.

**States:** wrong details, email already used at sign-up, expired link, too many attempts, loading, and success returning to the same journey, now saved.

## T15. My trips · LATER · `/trips`

Saved journeys, each with its own route shape, title, stops, nights and last edit. Actions: open, rename, duplicate, share, delete. Deleting asks for confirmation and names the trip. Include a first-time empty state that leads to planning, a draft found on this device ("Save it to your account?"), and loading.

## T16. Account settings · LATER · `/account`

Name, email, password, default starting point, units, theme, shared links with a way to turn each off, download my data, and delete account with a clear explanation of what is removed.

## T17. Report a problem · LATER · dialog

Available from any place, leg or cost. Choose what is wrong: closed, wrong location, wrong road or time, wrong price, something else. Add an optional note and email. Confirmation: "Thank you. Our team will check this." Don't promise a date.

## T18. After the trip · LATER

A short check after the trip: were the drive times and costs about right? One tap for each leg, with optional detail. Easy to skip.

## T19. How we plan and Sources · NOW

Two calm reading pages. The first explains where routes, places and estimates come from, what we don't know, and why people should check locally. The second lists data sources with their licences.

## T20. Privacy and Terms · NOW

One readable template with a table of contents. Use placeholder text clearly marked as needing legal review.

## T21. System states · NOW

Page not found, something went wrong, service unavailable, offline, and slow connection. Each uses the route line idea lightly, says what to do next and keeps the person's journey safe.

---

# Part B: Reviewer screens

An internal tool that confirms the travel data used by the app. It shares the same colours, type and components, but is denser, quieter and faster. No illustrations or decorative motion. It must work well on a phone.

**Rules the design must respect:**

- **One person's confirmation is enough** and is used in Safarnama straight away. There is no second approval, so don't design an approve or reject chain.
- Every answer is kept with name, date and how the person knows. Nothing is overwritten. The newest answer counts.
- **Blank means "not checked".** It never erases an earlier value.
- To correct a detail, the reviewer chooses Confirm and enters the right value. "Problem" is for when something is wrong and they don't know the right answer.
- Reviewers must not copy from Google Maps. Never show or link to Google Maps.
- Reviewers can't change whether a region is supported.
- Statuses: **To check**, **Confirmed**, **Problem**. Each uses an icon and text as well as colour.

## R1. Reviewer sign in · NOW · `/review/sign-in`

Title "Sign in to check travel data". Text: "For the Safarnama team. If you forgot your password, ask for a new link." Email, password, Sign in. There is no sign-up or self-service reset. Make it clearly different from the traveller sign in.

**States:** default, signing in, "The email or password is wrong. After 10 wrong tries, wait 15 minutes.", and session ended.

## R2. Choose your password · NOW · `/review/set-password`

Opened from a personal invite link that works once, for 7 days. New password (at least 12 characters), repeat it, "Save and sign in".

**States:** default, "The two passwords are different.", too short, "This link has expired or was already used. Ask for a new one."

## R3. What to check · NOW · `/review`

Title "Check our travel data". Text: "Pick something, check it, and confirm or correct it. What you confirm is used in Safarnama straight away."

- Tabs with counts still to check: Destinations, Attractions, Drives, Stops.
- Progress for the current tab: "4 of 29 checked".
- List rows with name, context, status, and who answered and when. Items to check come first.
- Add search, a status filter and a clear "Check next" button.
- On desktop, use a split view with the list on the left and the item on the right, so reviewers can work through items without going back. On phones, use separate screens.
- A "Saved. Thank you." message on return.
- Header with "Signed in as Sample Reviewer" and Sign out.

**States:** default, everything checked, no search results, loading, service unavailable.

## R4. Stops along a drive · NOW · a tab in R3

There are thousands of stops, so reviewers first choose **Along which drive?** and **What kind?** (fuel, food, places to stay, rest areas, viewpoints, attractions, EV charging, towns). Results appear in travel order, on a map and in a list, with linked selection. Offer a fast way to confirm several stops one after another, with each saved as its own answer.

**States:** results, none of this kind, and "There is no known road for this drive, so we can't tell which stops are along it."

## R5. Check a place · NOW · `/review/item`

For destinations and attractions. Example: Lulusar Lake.

- Name, type, region and status. A map with the current pin, and "See it on OpenStreetMap".
- **Is it right?** "Confirm: the details below are right" or "Problem: something is wrong and I don't know the right answer".
- When confirming:
  - **Map point:** drag the pin or type latitude and longitude. Show the old and new positions together.
  - **Open months:** first and last month, on a 12-month strip that can cross the new year, plus a note marked "travellers will see this".
  - **Time people spend there** (attractions only): shortest and longest visit in minutes.
- When reporting a problem: hide those fields and require "What is wrong? (for the team)".
- **How do you know?** "I have been there", "A local person told me", or "I checked online". The last one requires a link.
- Hint by the link: "Please don't copy times or map points from Google Maps. Its terms don't allow it."
- Optional note for the team, clearly separate from the note travellers see.
- Before saving, a short summary of what will change. Then "Save" and "Save and check next".
- **Earlier answers:** a timeline with outcome, person, date, how they knew, values, note and link.

**States:** never checked, confirmed before, problem, unsaved changes, saving, and "Not saved." with the reason and everything still filled in. Include these errors: "The new map point is over 50 km from the old one. Check the latitude and longitude.", "Give both the first and last open month, or neither.", and "Your sign-in has ended. Sign in again in another tab, then press Save here."

## R6. Check a drive · NOW · `/review/item`

Example: Naran to Lake Saiful Muluk.

- Map with the route, both ends, and the computer estimate: "9 km, 23 min. Times on mountain roads are often far too short."
- **How do people get there?** "A normal car is fine", "It needs a jeep or 4x4", or "There is no road to it".
- **Usual drive time** in hours and minutes: "In good weather, without breaks." Hidden when there is no road.
- Show the reviewer's time beside the computer estimate so that a large difference is obvious.
- The same "How do you know?", note, save and history as R5.

**States:** estimate available, "Our map has no road that goes close enough.", "Our map has no road between these places.", and estimate unavailable but still answerable.

## R7. Check a stop · NOW · `/review/item`

The quickest form, usable with one hand at the roadside. Name, kind and map, then "Confirm: it is there and open" or "Problem: closed, or not there". Then "How do you know?" and a note. After a problem is saved, explain that the stop is no longer suggested to travellers.

## R8. Reports from travellers · LATER · a tab in R3

Problems sent from T17, grouped by place, leg or cost. Each shows what was reported, when and how many times. "Check this" opens the matching R5, R6 or R7 form with the report beside it. "Nothing wrong" closes it with a required reason. Traveller emails stay hidden unless needed.

## R9. Team · LATER · owner only

Reviewers with name, email, status (invited, active, blocked), last sign in and number of answers. Invite someone by name and email, which creates a one-time link to copy, valid for 7 days. Create a new link for a forgotten password. Block someone, which signs them out everywhere and keeps their answers. Confirm before blocking.

---

# Part C: Quality bar

**Accessibility (WCAG 2.2 AA):**
- Text contrast of at least 4.5:1, and 3:1 for controls and map markers.
- Touch targets of at least 44 × 44 px, and visible focus on everything interactive.
- The itinerary is a complete text equivalent of the map. Nothing exists only on the map.
- Every drag action has a button alternative.
- Colour is never the only signal.
- Form labels stay visible. Errors sit beside their field and are summarised on long forms.

**Practical for our build:** we use Next.js, Tailwind CSS and MapLibre. Express colours, type, spacing and radii as named tokens. Prefer patterns that work with standard HTML controls. Keep pages light for slow mobile connections.

**Check before you finish each batch:**
1. Does T3 make someone want to take this trip, and can they understand the whole route in five seconds?
2. Is the same stop apricot on the map and in the itinerary, and is nothing else apricot?
3. Do all distances, times, nights and costs match the sample content and add up?
4. Do NOW screens look finished without photos, prices, seasons or ratings?
5. Is there any claim, rating, price or label that breaks the truth rules?
6. Does every screen have its phone layout and its listed states?

**Deliver:** the foundations and component sheet, every screen above with its states, and two clickable flows:
- **Traveller:** T1 → T2 → T3 → select Naran → add a stop → share.
- **Reviewer:** R1 → R3 → R6 → save → next item.

Start with the foundations and T3 at desktop and phone sizes. Then continue through the batches in order.
