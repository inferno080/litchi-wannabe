# litchi-wannabe

A phone-first expense tracker that uses a monthly Google Sheet as its backend. Built with React, TypeScript, Chakra UI and Nivo, and styled after [litchii](https://github.com/inferno080/litchii).

There is no server. The app talks to Google Sheets directly from the browser, and the sheet stays the only copy of the data.

## Run it

```sh
npm install
npm run dev
```

Choose **Try it with sample data** to use the app without a Google account. `npm test` runs the tests and `npm run build` writes a static site to `dist/`.

## Connect it to Google

You do this once, in the [Google Cloud console](https://console.cloud.google.com/).

1. Create a project. Note its **project number**.
2. Enable the **Google Sheets API** and the **Google Picker API**.
3. Set up the OAuth consent screen (**Google Auth platform**) and add the scope `https://www.googleapis.com/auth/drive.file`. While the app is in testing, add everyone who will use it as a test user.
4. Create an **OAuth client ID** of type *Web application*. Under **Authorized JavaScript origins**, add `http://localhost:5173` and the address you host the app on.
5. Create an **API key**. Restrict it to the Picker API, and to these websites: your app's addresses and `https://docs.google.com/*`.
6. Copy `.env.example` to `.env.local`, fill in the three values, and restart `npm run dev`.

These values are visible in the built app. They are not secrets, and the restrictions in steps 4 and 5 are what stop other sites from using them.

The app can only open the sheets you pick in Google's file picker, not the rest of your Drive. Sign-in lasts about an hour, then asks again.

## What a monthly sheet needs

Create the month's sheet as usual, then choose it from the month menu.

- A tab named **Expenses** with headings in the first row. `Date`, `Category` and `Amount` are required. `Spent By`, `Spent For`, `Account`, `CashBack Earned`, `Auto-Split` and `Comments` are used when present.
- Optionally, a tab named **Incomes** with the same kind of headings.

Columns can be in any order. Categories, people and accounts come from each sheet's own dropdowns, so they can change from month to month. Figures the sheet calculates to the right of the expenses table, such as who owes whom, are shown as they are.

## How it protects the sheet

- It never writes to a cell that holds a formula, or one that a formula fills in. Amounts typed as sums, such as `=6.28+4.28`, are formulas too, so they are read-only in the app.
- It reloads the sheet before every save. New entries go in the first free row, and an edit is refused if the row changed since it was opened.
- It writes cell values only, so dropdowns and formatting stay as they are. The one exception is a new date in a cell with no date format, which gets the format used by the rows above.
- It never deletes or moves rows.
