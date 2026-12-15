# Coffee Corner

A cafe website with three pages: home, menu and booking. Plain HTML, CSS and JavaScript, no build step and no server.

Live: https://mariam899776.github.io/cafe-website/

![The live site](docs/screenshot.jpg)

## The problem

A cafe takes table and room bookings by phone message, and the menu and prices live only in a photo. This site gives it a real menu page and a booking form that sends a complete request instead of a back and forth.

## Pages

- `index.html` the home page: what the cafe is, a short menu teaser and how to find it.
- `menu.html` the full menu of drinks and desserts with prices.
- `book.html` the room and desk booking form.

## Booking

The form asks for name, mobile number, date, start time, number of hours and number of people. It checks the number, the date and the opening hours, then opens WhatsApp with the details already written out, so the cafe confirms the booking by message.

There is no booking database and no server. The number the message goes to is set in `book.js`:

```js
const CONFIG = { whatsapp: '201021314935' };
```

The form enforces the cafe's rules: open 8 AM to midnight, up to 8 people for a room and 4 for a desk.

## Arabic and English

Every page is written in Arabic and English. The EN button in the header switches the language, and the choice is remembered in the browser.

## Run locally

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Files

```
index.html   home page
menu.html    menu page
book.html    booking page
style.css    styles shared by all pages
home.css     styles for the home page
common.js    shared helpers and the language switch
home.js      home page behaviour
menu.js      menu items and their photos
book.js      booking form, validation and the WhatsApp message
```

The photos are stored inside `menu.js` and `home.css` as base64 so the pages load without any extra requests.

## Deploy

Hosted on GitHub Pages from the `main` branch. Pushing to `main` publishes it.

## What it does not do

- No booking is saved anywhere. A request only becomes a WhatsApp message, and nothing is confirmed until the cafe replies.
- No admin page and no online payment. Prices and hours are written into the page files.
- The menu and the booking form do not talk to each other, so a booking does not check the menu.

## Tests

There are no automated tests. The booking form was checked by hand: an empty form, a wrong mobile number, a date in the past, a time outside the opening hours, and a full valid booking, which opens WhatsApp with the message filled in.

## License

MIT

## How this was built

I chose the idea, wrote the requirements and decided what shipped.
An AI assistant wrote a large part of the code with me, including most of the first drafts.
I reviewed every file, ran the app and the tests, and fixed what broke.
When something did not match what I wanted, I changed it or had it redone.
The limits above are things I ran into while testing, not guesses.
