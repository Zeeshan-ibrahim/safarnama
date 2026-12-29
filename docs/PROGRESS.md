# Safarnama: progress

**Updated:** 29 December 2026

**The goal:** tell us where you want to go, how you want to travel and what you want to spend. We turn that into a beautiful, interactive trip on a map.

## Where we are

**People can now plan their own trip.** They say where they start and where they are going, answer a few questions, and see the journey on a map. They can then add, move and remove stops, choose nights, and share the trip with a link.

| Milestone | What it gives people | Status |
|---|---|---|
| 1. Foundation | The basic app and tools | Done |
| 2. Place data | 39 real places in the north | Done |
| 3. Place search | Search behind the scenes | Done |
| 4. Browse places | Screens to search and view places | Done |
| **5. See your journey** | **Your road trip on a map** | **In progress: 7 of 8 tasks done** |
| 6. Days and budget | A day-by-day plan with costs | Not started |
| 7. Stay and save | Hotels, accounts and saved trips | Accounts and saved trips done early. Hotels are not started |
| Later | Trip photos, sharing and public journeys | Not started |

## What we have done

- **Browse places.** Search destinations by name, region or month, and open a page for each one.
- **Real places.** 10 destinations and 29 attractions around Hunza, Skardu and Naran.
- **Road routes.** The app can work out the real road, distance and time between places. The journey map uses this.
- **Stops along the way.** The app can list fuel, food, rest areas, viewpoints, attractions, towns and places to stay near a route, in travel order.
- **A journey planner.** Give it a start, a destination and any stops, and it returns the route, breaks, fuel, sights, places to stay and warnings.
- **The journey map.** Your route on a map beside an itinerary. Clicking a stop in either one opens it in both.
- **Plan your own trip.** The landing page and four short questions lead to a journey, with overnight stops chosen for you.
- **Shape and share it.** Add a stop and see what it does to the drive first. Move stops, choose nights, undo a change, and send the trip by link or WhatsApp.
- **Add places while browsing.** Each place has an "Add to my journey" button that shows where it fits and what it adds to the drive. Each destination page now has a map linked to its list of attractions.
- **A review page for our team.** Someone can confirm or correct places, drive times and stops, and the app uses their answers. They can also add new places and drives, edit names and types, and hide places. The code is ready to go online: see the [hosting plan](plans/hosting.md).
- **Photos of places.** Our team can upload its own photos, and travellers see them on Explore, the landing page and each place. It needs a Cloudinary account to switch on.
- **Accounts.** People can ask for an account and an admin approves them. Admins look after users and reviewers on the Team page, and one superadmin also looks after admins. Planning and exploring need an account; the landing page and shared journeys are public.
- **My trips.** Every journey someone plans is kept in their account, up to the last 20. They can save the ones they want to keep, then rename, copy, share or delete them.

## What we are doing now: Milestone 5

| Task | Status |
|---|---|
| 1. Work out road routes | Done |
| 2. Find fuel, food, viewpoints and stays along a route | Done |
| 3. Combine the route and stops into one journey | Done |
| 4. Show the journey on a map, linked to an itinerary panel | Done, ready for owner review |
| 5. Ask simple questions to start a trip | Done, ready for owner review |
| 6. Add, remove and reorder stops, and choose nights | Done, ready for owner review |
| 7. Add places to a journey while browsing | Done, ready for owner review |
| 8. Final testing and polish | Next |

**New designs:** we are now building from the supplied screens. The foundations are done: colours, fonts, logo, icons, map style, illustrations and controls.

**Next is task 8:** final testing, an accessibility check, and turning the GitHub checks back on.

The first route we are perfecting is Lahore, Islamabad, Naran, Hunza.

## What comes later

- **Before real users:** live travel times that reflect current conditions. We use fixed times while building.
- **Milestone 6:** number of travellers, budget and a day-by-day plan.
- **Milestone 7:** hotel details.
- **Under consideration:** a mobile app. It is not part of the first version yet.
- **After that:** trip photos, timelines and journeys shared with others.

Milestones 6 and 7 are proposals until they are approved.

## Related

- Data to collect and confirm: [DATA_WORK.md](DATA_WORK.md). This is kept separate from building the app.
- The full vision: [00_Product_Foundation.md](00_Product_Foundation.md)
