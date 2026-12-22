# litchi-wannabe

A phone-first expense tracker that uses a monthly Google Sheet as its backend. Built with React, TypeScript, Chakra UI and Nivo, and styled after [litchii](https://github.com/inferno080/litchii).

There is no server. The app talks to Google Sheets directly from the browser, and the sheet stays the only copy of the data.

## Set it up

You do this once. The app will be at **https://inferno080.github.io/litchi-wannabe/**.

### 1. Create a Google sign-in

In the [Google Cloud console](https://console.cloud.google.com/):

1. Create a project.
2. Enable the [Google Sheets API](https://console.cloud.google.com/apis/library/sheets.googleapis.com) and the [Google Drive API](https://console.cloud.google.com/apis/library/drive.googleapis.com).
3. Set up the OAuth consent screen under [Google Auth platform](https://console.cloud.google.com/auth/overview), with an *External* audience.
   - Under **Data access**, add the scopes `https://www.googleapis.com/auth/drive.metadata.readonly` and `https://www.googleapis.com/auth/spreadsheets`.
   - Leave the app in testing. Under **Audience**, add everyone who will use it as a test user, including the Google account that owns the tracker folder if you sign in with that one.
4. Under **Clients**, create a client of type *Web application*. Under **Authorized JavaScript origins**, add `https://inferno080.github.io`, with no path after it. Copy the client ID. You don't need the client secret, so don't put it anywhere in this repository.

### 2. Add the GitHub secrets

In this repository, open [Settings > Secrets and variables > Actions](https://github.com/inferno080/litchi-wannabe/settings/secrets/actions) and add two repository secrets:

| Name | Value |
|---|---|
| `GOOGLE_CLIENT_ID` | The client ID, ending in `.apps.googleusercontent.com` |
| `TRACKER_FOLDER` | The link to your tracker folder in Google Drive |

### 3. Turn on GitHub Pages

1. Open [Settings > Pages](https://github.com/inferno080/litchi-wannabe/settings/pages) and set **Source** to **GitHub Actions**.
2. Open [Actions > Test and deploy](https://github.com/inferno080/litchi-wannabe/actions/workflows/pages.yml) and choose **Run workflow** on `main`.

After that, every push to `main` deploys by itself. The app loads the new version the next time it is opened. If someone is signed in at the time, it shows an **Update** button instead, so nothing they are typing is lost. If you change a secret, run the workflow again.

When you sign in, Google warns that it hasn't verified the app, because it is still in testing. Choose **Continue**, then tick both permissions. Sign-in lasts about an hour, then asks again.

### What is still public

The secrets keep these two values out of the code and the build logs, but not out of the finished site. Anyone who opens the site can find them in its JavaScript, as with any site that has no server. That is safe here:

- The client ID only works from the addresses in **Authorized JavaScript origins**, and only for your test users.
- The folder link opens nothing unless the folder is shared with that person. Keep its sharing set to **Restricted**, not "Anyone with the link".

No spreadsheet data is stored in this repository or on the site.

### The tracker folder

The app lists every Google Sheet in the tracker folder and in the folders directly inside it, one per year:

```
Tracker
└── 2026
    ├── November
    └── December
```

A new sheet shows up the next time you sign in or tap **Check for new sheets**.

### Share it with someone

1. Share the tracker folder in Google Drive with their Google account. The role you choose decides what they can do in the app:
   - **Viewer** or **Commenter:** they see every month, chart and entry, marked **View only**, with no way to add or edit.
   - **Editor:** they get the full app.
2. Add the same account as a test user under **Audience** in Google Auth platform.
3. Send them the app's address.

Google enforces the role too, so a viewer can't change a sheet even outside the app. Google's sign-in window still mentions editing spreadsheets, because it asks everyone for the same permissions. If you change someone's role, they see it after they tap **Refresh**.

A sheet that has its own, stricter sharing is view-only for them even if the folder isn't.

### What the app is allowed to do

| | Google's permission | The app |
|---|---|---|
| See file names | Any file in your Drive | Only looks in the tracker folder |
| Read and edit | Any of your Google Sheets | Only opens sheets found in the tracker folder |
| Create sheets | Allowed, because Google has no "edit but not create" permission | Has no code that does this |
| Delete files | Not allowed | Not possible |

### If sign-in fails

Google shows the reason in its own window before that closes:

- **The OAuth client was not found:** `GOOGLE_CLIENT_ID` isn't the client ID from step 1.
- **origin_mismatch:** add `https://inferno080.github.io` to the client's **Authorized JavaScript origins**. Changes can take a few minutes.
- **access_denied:** the account you picked isn't a test user yet.

## What a monthly sheet needs

Create the month's sheet in its year folder as usual, then choose it from the month menu.

- A tab named **Expenses** with headings in the first row. `Date`, `Category` and `Amount` are required. `Spent By`, `Spent For`, `Account`, `CashBack Earned`, `Auto-Split` and `Comments` are used when present.
- Optionally, a tab named **Incomes** with the same kind of headings.
- Optionally, an **Ad Hocs** list to the right of the expenses table: a cell that says `Ad Hocs`, with `Amount` and `Comment` headings in the row below it. The app then shows, adds and edits ad hocs too. Your Carry Over formula has to include the amounts, for example `=100 + SUM(M11:M1000)`. The app never changes that formula.

Columns can be in any order. Categories, people and accounts come from each sheet's own dropdowns, so they can change from month to month. Figures the sheet calculates to the right of the expenses table, such as who owes whom, are shown as they are.

## How it protects the sheet

- It never writes to a cell that holds a formula, or one that a formula fills in. Amounts typed as sums, such as `=6.28+4.28`, are formulas too, so they are read-only in the app.
- It reloads the sheet before every save. New entries go in the first free row, and an edit is refused if the row changed since it was opened.
- It writes cell values only, so dropdowns and formatting stay as they are. The one exception is a new date in a cell with no date format, which gets the format used by the rows above.
- It never deletes or moves rows.

## Work on it locally

```sh
npm install
npm run dev
npm test
```

To sign in locally, add `http://localhost:5173` to the client's **Authorized JavaScript origins**, and put your values in a file named `.env.local`, which Git ignores:

```sh
VITE_GOOGLE_CLIENT_ID=your-client-id.apps.googleusercontent.com
VITE_TRACKER_FOLDER=https://drive.google.com/drive/folders/your-folder
```
