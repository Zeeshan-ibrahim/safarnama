# Data and confirmation work

**Updated:** 29 December 2026

This is our internal to-do list. It is **not part of the app**, and travellers should never see it.

## Needed for Milestone 5

- [ ] **Jeep or car?** Confirm which roads need a jeep. Start with Saiful Muluk, Siri Lake and Payee Lake.
- [ ] **Places without a road.** Confirm how people reach Passu Glacier, Ansoo Lake and Dudipatsar.
- [ ] **Mountain passes.** Find out when Babusar and Khunjerab are open, with a source.
- [ ] **Khaplu.** Check its map point. The drive to its palace looks far too long.

## Needed before real users

- [ ] **Choose a live travel time provider.** Google is the leading option. It would also mean using Google's map.
- [ ] **Check mountain drive times.** Ask two or three drivers who know the roads, and enter their answers under "Drives" on the review page. Don't copy Google's times into it: their terms don't allow it.

## Needed to make places useful

None of our 39 places has these yet.

- [ ] **Best months to visit**
- [ ] **How long to spend at each attraction**
- [ ] **Interests**, such as lakes, history or hiking. Agree the list first.
- [ ] **Our own photos** of each place, added on its review page. Set up Cloudinary first: see [the hosting plan](plans/hosting.md#pictures)

## Needed for Milestone 6 (budget)

- [ ] Fuel prices and typical car fuel use
- [ ] Tolls
- [ ] Typical room prices: budget, standard and premium
- [ ] Typical food cost per person per day
- [ ] Jeep, guide and ticket prices

## Needed for Milestone 7 (hotels)

- [ ] Choose where hotel prices, photos and ratings will come from

## How to record an answer

Run `make dev-api` and `make dev-web`. Make yourself an admin with `make reviewer-invite EMAIL=... NAME="..." ROLE=admin`, open the link it prints, then use `/review` in the web app. Approve other people at `/review/team`. It covers map points, open months, visit times, drive times, jeep roads and closed stops.

- **Reviewers can use** what they have seen, what local people tell them, and websites. They must not copy from Google Maps.
- **Back up often** with `make review-backup`. The answers exist only in your local database. It doesn't save the picture files, so keep your originals.
- **New places and drives** can be added there too, and names, types and regions edited. A place that is wrong can be hidden.
- **Prices and interests** can't be entered there yet. Note the answer, its source and the date. The import rules are in [data/README.md](../data/README.md).
