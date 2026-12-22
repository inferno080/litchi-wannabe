import type { Backend, Cell, CellValue, CellWrite, Workbook } from '../model/types';

const config = {
  clientId: import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined,
  apiKey: import.meta.env.VITE_GOOGLE_API_KEY as string | undefined,
  appId: import.meta.env.VITE_GOOGLE_APP_ID as string | undefined,
};
export const googleReady = Boolean(config.clientId && config.apiKey && config.appId);

/** Only the files the person picks, not everything in their Drive. */
const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://sheets.googleapis.com/v4/spreadsheets';

export class SignInNeeded extends Error {}

/** Kept in memory only. Google's tokens last about an hour. */
let token: string | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error("Couldn't reach Google. Check your connection and try again."));
    };
    document.head.append(script);
  });
}

let scripts: Promise<unknown> | null = null;
/** Loaded early, because phones block a sign-in popup that opens after a wait. */
export function prepareGoogle(): Promise<unknown> {
  scripts ??= Promise.all([
    loadScript('https://accounts.google.com/gsi/client'),
    loadScript('https://apis.google.com/js/api.js').then(
      () => new Promise<void>((resolve) => gapi.load('picker', () => resolve())),
    ),
  ]).catch((error) => {
    scripts = null;
    throw error;
  });
  return scripts;
}

export async function signIn(): Promise<void> {
  await prepareGoogle();
  await new Promise<void>((resolve, reject) => {
    google.accounts.oauth2
      .initTokenClient({
        client_id: config.clientId!,
        scope: SCOPE,
        callback: (response) => {
          if (response.error) return reject(new Error(response.error_description || response.error));
          if (!google.accounts.oauth2.hasGrantedAllScopes(response, SCOPE)) {
            return reject(new Error('Tick the Google Drive box when you sign in, so the app can open your sheet.'));
          }
          token = response.access_token;
          resolve();
        },
        error_callback: (error) =>
          reject(
            new Error(
              error.type === 'popup_failed_to_open'
                ? 'Your browser blocked the sign-in window. Allow popups for this site and try again.'
                : 'Sign-in was closed before it finished.',
            ),
          ),
      })
      .requestAccessToken({ prompt: '' });
  });
}

export const isSignedIn = () => token !== null;

export function signOut() {
  if (token) google.accounts.oauth2.revoke(token, () => {});
  token = null;
}

export interface PickedFile {
  id: string;
  name: string;
}

/** Opens Google's file picker. Resolves to [] when the person cancels. */
export async function pickSheets(): Promise<PickedFile[]> {
  await prepareGoogle();
  if (!token) throw new SignInNeeded();
  return new Promise((resolve) => {
    const view = new google.picker.DocsView(google.picker.ViewId.SPREADSHEETS)
      .setMimeTypes('application/vnd.google-apps.spreadsheet')
      .setMode(google.picker.DocsViewMode.LIST);
    new google.picker.PickerBuilder()
      .addView(view)
      .enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
      .setOAuthToken(token!)
      .setDeveloperKey(config.apiKey!)
      .setAppId(config.appId!)
      .setCallback((data) => {
        if (data.action === google.picker.Action.PICKED) {
          resolve((data.docs ?? []).map((doc) => ({ id: doc.id, name: doc.name ?? 'Untitled' })));
        } else if (data.action === google.picker.Action.CANCEL) {
          resolve([]);
        }
      })
      .build()
      .setVisible(true);
  });
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  if (!token) throw new SignInNeeded();
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
  } catch {
    throw new Error("Couldn't reach Google Sheets. Check your connection, then refresh before trying again.");
  }
  if (response.status === 401) {
    token = null;
    throw new SignInNeeded();
  }
  if (response.status === 403 || response.status === 404) {
    throw new Error("The app can't open or change this sheet. Choose it again from Google Drive, and check that you can edit it.");
  }
  if (response.status === 429) throw new Error('Google Sheets is busy. Wait a minute and try again.');
  if (!response.ok) throw new Error(`Google Sheets returned an error (${response.status}).`);
  return response.json() as Promise<T>;
}

interface ApiCell {
  userEnteredValue?: CellValue;
  effectiveValue?: CellValue;
  formattedValue?: string;
  dataValidation?: { condition?: { type?: string; values?: { userEnteredValue?: string }[] } };
  effectiveFormat?: { numberFormat?: Cell['numberFormat'] };
}
interface ApiSpreadsheet {
  spreadsheetId: string;
  properties: { title: string };
  sheets?: {
    properties: { sheetId: number; title: string; gridProperties?: { rowCount?: number } };
    data?: { rowData?: { values?: ApiCell[] }[] }[];
  }[];
}

function toCell(cell: ApiCell): Cell {
  const condition = cell.dataValidation?.condition;
  return {
    entered: cell.userEnteredValue,
    effective: cell.effectiveValue,
    formatted: cell.formattedValue,
    options:
      condition?.type === 'ONE_OF_LIST'
        ? condition.values?.map((v) => v.userEnteredValue ?? '').filter(Boolean)
        : undefined,
    numberFormat: cell.effectiveFormat?.numberFormat,
  };
}

const LOAD_FIELDS =
  'spreadsheetId,properties.title,sheets(properties(sheetId,title,gridProperties.rowCount),' +
  'data.rowData.values(userEnteredValue,effectiveValue,formattedValue,dataValidation.condition,effectiveFormat.numberFormat))';

export function toWorkbook(data: ApiSpreadsheet): Workbook {
  return {
    id: data.spreadsheetId,
    title: data.properties.title,
    tabs: (data.sheets ?? []).map((sheet) => ({
      sheetId: sheet.properties.sheetId,
      title: sheet.properties.title,
      rowCount: sheet.properties.gridProperties?.rowCount ?? 0,
      cells: (sheet.data?.[0]?.rowData ?? []).map((row) => (row.values ?? []).map(toCell)),
    })),
  };
}

export function toBatchUpdate(writes: CellWrite[]) {
  return {
    requests: writes.map((write) => ({
      updateCells: {
        start: { sheetId: write.sheetId, rowIndex: write.row, columnIndex: write.col },
        rows: [
          {
            values: [
              {
                userEnteredValue: Object.keys(write.value).length ? write.value : undefined,
                userEnteredFormat: write.numberFormat && { numberFormat: write.numberFormat },
              },
            ],
          },
        ],
        // The mask keeps dropdowns, colours and every other property as they are.
        fields: write.numberFormat ? 'userEnteredValue,userEnteredFormat.numberFormat' : 'userEnteredValue',
      },
    })),
  };
}

export const googleBackend: Backend = {
  async load(id) {
    const query = new URLSearchParams({ includeGridData: 'true', fields: LOAD_FIELDS });
    return toWorkbook(await request<ApiSpreadsheet>(`${API}/${encodeURIComponent(id)}?${query}`));
  },
  async write(id, writes) {
    // One request, so an entry is saved whole or not at all.
    await request(`${API}/${encodeURIComponent(id)}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify(toBatchUpdate(writes)),
    });
  },
};
