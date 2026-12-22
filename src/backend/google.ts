import { folderId, roleCanEdit, type SheetFile } from '../model/tracker';
import type { Backend, Cell, CellValue, CellWrite, Workbook } from '../model/types';

/**
 * A secret is easily pasted with a line break after it. Google's library trims the id
 * it sends but compares the reply with the untrimmed one, so it would silently drop a
 * successful sign-in and report that the window was closed.
 */
export const cleanClientId = (value: string | undefined) => value?.trim() || undefined;

const clientId = cleanClientId(import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined);
const trackerFolder = folderId(import.meta.env.VITE_TRACKER_FOLDER as string | undefined);
export const googleReady = Boolean(clientId && trackerFolder);

/**
 * Reading file names finds the sheets, and editing spreadsheets saves entries.
 * Neither lets the app delete a Drive file: that needs a broader Drive scope.
 */
const SCOPES = [
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/spreadsheets',
] as const;
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
/**
 * Version 2, because it reports the person's own sharing role. Version 3 only has
 * "canEdit", which can come back false for an owner when the app's Drive permission
 * is read-only, as it is here.
 */
const DRIVE_API = 'https://www.googleapis.com/drive/v2/files';
const FOLDER = 'application/vnd.google-apps.folder';
const SPREADSHEET = 'application/vnd.google-apps.spreadsheet';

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

let script: Promise<void> | null = null;
/** Loaded early, because phones block a sign-in popup that opens after a wait. */
export function prepareGoogle(): Promise<void> {
  script ??= loadScript('https://accounts.google.com/gsi/client').catch((error) => {
    script = null;
    throw error;
  });
  return script;
}

const POPUP_ERRORS: Record<string, string> = {
  popup_failed_to_open: 'Your browser blocked the sign-in window. Allow popups for this site and try again.',
  // Google also reports this after its window shows an error page and is closed.
  popup_closed: "Google's window closed before you were signed in. Try again. If it showed an error, the setup steps in the README may help.",
  unknown: "Google sign-in didn't work. Try again.",
};

export async function signIn(): Promise<void> {
  await prepareGoogle();
  await new Promise<void>((resolve, reject) => {
    google.accounts.oauth2
      .initTokenClient({
        client_id: clientId!,
        scope: SCOPES.join(' '),
        callback: (response) => {
          if (response.error) return reject(new Error(response.error_description || response.error));
          if (!google.accounts.oauth2.hasGrantedAllScopes(response, ...SCOPES)) {
            return reject(new Error('Tick both boxes when you sign in, so the app can find and open your sheets.'));
          }
          token = response.access_token;
          resolve();
        },
        error_callback: (error) => reject(new Error(POPUP_ERRORS[error.type] ?? POPUP_ERRORS.unknown)),
      })
      .requestAccessToken({ prompt: '' });
  });
}

export const isSignedIn = () => token !== null;

export function signOut() {
  if (token) google.accounts.oauth2.revoke(token, () => {});
  token = null;
  allowed.clear();
}

/** Sheets found in the tracker folder. The app opens and edits nothing else. */
const allowed = new Map<string, SheetFile>();

interface DriveFile {
  id: string;
  title: string;
  mimeType: string;
  parents?: { id: string }[];
  userPermission?: { role?: string };
}

async function children(parents: string[], types: string[]): Promise<DriveFile[]> {
  const files: DriveFile[] = [];
  const either = (tests: string[]) => `(${tests.join(' or ')})`;
  let pageToken = '';
  do {
    const query = new URLSearchParams({
      q: `trashed = false and ${either(parents.map((id) => `'${id}' in parents`))} and ${either(types.map((t) => `mimeType = '${t}'`))}`,
      fields: 'nextPageToken,items(id,title,mimeType,parents(id),userPermission(role))',
      maxResults: '1000',
    });
    if (pageToken) query.set('pageToken', pageToken);
    const page = await request<{ items?: DriveFile[]; nextPageToken?: string }>(`${DRIVE_API}?${query}`);
    files.push(...(page.items ?? []));
    pageToken = page.nextPageToken ?? '';
  } while (pageToken);
  return files;
}

/**
 * Lists the sheets in the tracker folder and in each year folder inside it. A viewer
 * of the tracker folder can't edit any of them, whatever a single sheet allows.
 */
export async function listSheets(): Promise<SheetFile[]> {
  const [folder, top] = await Promise.all([
    request<Pick<DriveFile, 'userPermission'>>(`${DRIVE_API}/${trackerFolder}?fields=userPermission(role)`),
    children([trackerFolder!], [FOLDER, SPREADSHEET]),
  ]);
  const folderEditable = roleCanEdit(folder.userPermission?.role);
  const years = new Map(top.filter((f) => f.mimeType === FOLDER).map((f) => [f.id, f.title]));
  const inYears = years.size ? await children([...years.keys()], [SPREADSHEET]) : [];
  const sheets = [...top.filter((f) => f.mimeType === SPREADSHEET), ...inYears].map((file) => ({
    id: file.id,
    name: file.title,
    year: file.parents?.map((parent) => years.get(parent.id)).find(Boolean) ?? '',
    canEdit: folderEditable && roleCanEdit(file.userPermission?.role),
  }));
  allowed.clear();
  for (const sheet of sheets) allowed.set(sheet.id, sheet);
  return sheets;
}

function sheetUrl(id: string): string {
  if (!allowed.has(id)) throw new Error('That sheet is not in your tracker folder, so the app left it alone.');
  return `${SHEETS_API}/${encodeURIComponent(id)}`;
}

const VIEW_ONLY = 'You can view this sheet but not change it. Ask its owner for Editor access.';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  if (!token) throw new SignInNeeded();
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
  } catch {
    throw new Error("Couldn't reach Google. Check your connection, then refresh before trying again.");
  }
  if (response.status === 401) {
    token = null;
    throw new SignInNeeded();
  }
  if (response.status === 403 || response.status === 404) {
    const body = await response.text().catch(() => '');
    throw new Error(
      body.includes('SERVICE_DISABLED') || body.includes('accessNotConfigured')
        ? 'The Google Drive or Sheets API is not turned on for this project. The README says where to turn it on.'
        : init?.method === 'POST'
          ? VIEW_ONLY
          : "This Google account can't open your tracker folder or this sheet. Check that you signed in with the right account.",
    );
  }
  if (response.status === 429) throw new Error('Google is busy. Wait a minute and try again.');
  if (!response.ok) throw new Error(`Google returned an error (${response.status}).`);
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
    return toWorkbook(await request<ApiSpreadsheet>(`${sheetUrl(id)}?${query}`));
  },
  async write(id, writes) {
    if (!allowed.get(id)?.canEdit) throw new Error(VIEW_ONLY);
    // One request, so an entry is saved whole or not at all.
    await request(`${sheetUrl(id)}:batchUpdate`, {
      method: 'POST',
      body: JSON.stringify(toBatchUpdate(writes)),
    });
  },
};
