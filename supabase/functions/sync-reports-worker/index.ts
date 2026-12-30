import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface ServiceAccount {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

interface SyncJob {
  id: string;
  report_id: string;
  destination: string;
  status: string;
  attempt_count: number;
  external_id: string | null;
  external_url: string | null;
  drive_external_url: string | null;
}

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes =
    typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const normalized = pem
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s+/g, '');
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return await crypto.subtle.importKey(
    'pkcs8',
    bytes.buffer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

async function getGoogleAccessToken(sa: ServiceAccount): Promise<string> {
  const tokenUri = sa.token_uri ?? 'https://oauth2.googleapis.com/token';
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: tokenUri,
      iat: now,
      exp: now + 3600,
    })
  );
  const signingInput = `${header}.${claim}`;
  const key = await importPrivateKey(sa.private_key);
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      'RSASSA-PKCS1-v1_5',
      key,
      new TextEncoder().encode(signingInput)
    )
  );
  const assertion = `${signingInput}.${base64UrlEncode(signature)}`;

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google OAuth gagal (${res.status}): ${errText}`);
  }
  const data = (await res.json()) as { access_token: string };
  return data.access_token;
}

interface ReportRow {
  id: string;
  officer_name_snapshot: string;
  team_snapshot: string;
  region_id: string;
  region_name_snapshot: string;
  district_name_snapshot: string;
  subdistrict_name_snapshot: string;
  report_date: string;
  reported_at: string;
  submitted_at: string;
  is_late_entry: boolean;
  weather_condition_id: string | null;
  source_type: string;
  photo_path: string;
  photo_source: string;
  photo_mime_type: string;
  status: string;
}

type SheetValue = string | number | boolean;

const SHEET_HEADERS = [
  'report_id',
  'tanggal_laporan',
  'jam_laporan',
  'waktu_submit',
  'is_late_entry',
  'wilayah',
  'kecamatan',
  'kelurahan',
  'cuaca',
  'sumber_laporan',
  'sumber_foto',
  'pic',
  'regu',
  'link_foto',
  'status',
] as const;

const SOURCE_LABELS: Record<string, string> = {
  field_observation: 'Pemantauan Wilayah',
  subdistrict_coordination: 'Koordinasi Pihak Kelurahan',
};

const PHOTO_SOURCE_LABELS: Record<string, string> = {
  camera: 'Kamera',
  gallery: 'Galeri',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function sanitizeFilePart(value: string): string {
  const cleaned = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return cleaned || 'tanpa-nama';
}

function jakartaTimeParts(iso: string): {
  hour: string;
  minute: string;
  second: string;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Jakarta',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(iso));

  const get = (type: string) =>
    parts.find((part) => part.type === type)?.value ?? '00';

  return {
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
  };
}

interface UploadPhotoParams {
  webAppUrl: string;
  secret: string;
  rootFolderId: string;
  cachedFolderId: string | null;
  folderKey: string;
  folderSegments: string[];
  reportId: string;
  reportDate: string;
  regionName: string;
  districtName: string;
  subdistrictName: string;
  fileName: string;
  bytes: Uint8Array;
  mimeType: string;
}

async function uploadPhotoViaWebApp(
  params: UploadPhotoParams
): Promise<{ id: string; url: string; folderId?: string }> {
  const res = await fetch(params.webAppUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'follow',
    body: JSON.stringify({
      secret: params.secret,
      folderId: params.rootFolderId,
      rootFolderId: params.rootFolderId,
      cachedFolderId: params.cachedFolderId,
      folderKey: params.folderKey,
      folderSegments: params.folderSegments,
      reportId: params.reportId,
      reportDate: params.reportDate,
      regionName: params.regionName,
      districtName: params.districtName,
      subdistrictName: params.subdistrictName,
      fileName: params.fileName,
      mimeType: params.mimeType,
      base64: bytesToBase64(params.bytes),
    }),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(
      `Upload Drive WebApp gagal (${res.status}): ${text.slice(0, 500)}`
    );
  }

  let data: {
    id?: string;
    url?: string;
    folderId?: string;
    error?: string;
  };

  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Respons WebApp bukan JSON: ${text.slice(0, 200)}`);
  }

  if (data.error || !data.id || !data.url) {
    throw new Error(`Upload Drive WebApp error: ${data.error ?? text}`);
  }

  return { id: data.id, url: data.url, folderId: data.folderId };
}

async function sheetsApiRequest(
  accessToken: string,
  url: string,
  init: RequestInit = {}
  // deno-lint-ignore no-explicit-any
): Promise<any> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init.headers ?? {}),
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  const text = await res.text();

  if (!res.ok) {
    throw new Error(`Sheets API gagal (${res.status}): ${text.slice(0, 500)}`);
  }

  return text ? JSON.parse(text) : {};
}

function spreadsheetUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
}

async function ensureSheetTabAndHeader(
  accessToken: string,
  spreadsheetId: string,
  tabName: string
): Promise<void> {
  const metadata = await sheetsApiRequest(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.title`
  );

  const titles: string[] = (metadata.sheets ?? []).map(
    // deno-lint-ignore no-explicit-any
    (sheet: any) => sheet?.properties?.title
  );

  if (!titles.includes(tabName)) {
    await sheetsApiRequest(
      accessToken,
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: [
            {
              addSheet: {
                properties: { title: tabName },
              },
            },
          ],
        }),
      }
    );
  }

  const headerRange = encodeURIComponent(`${tabName}!A1:O1`);
  const headerData = await sheetsApiRequest(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${headerRange}`
  );

  const actualHeader: string[] = (headerData.values?.[0] ?? []).map(
    (value: unknown) => String(value ?? '').trim()
  );

  const isEmpty =
    actualHeader.length === 0 ||
    actualHeader.every((value) => value === '');

  if (isEmpty) {
    await sheetsApiRequest(
      accessToken,
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${headerRange}?valueInputOption=RAW`,
      {
        method: 'PUT',
        body: JSON.stringify({
          range: `${tabName}!A1:O1`,
          majorDimension: 'ROWS',
          values: [[...SHEET_HEADERS]],
        }),
      }
    );
    return;
  }

  const expectedHeader = [...SHEET_HEADERS];
  const matches =
    actualHeader.length === expectedHeader.length &&
    actualHeader.every((value, index) => value === expectedHeader[index]);

  if (!matches) {
    throw new Error(
      `Header tab ${tabName} tidak cocok. ` +
        `Diharapkan: ${expectedHeader.join(', ')}. ` +
        `Aktual: ${actualHeader.join(', ')}. ` +
        'Pastikan SHEETS_TAB_NAME=02_LAPORAN_LOG dan jangan pakai tab lama.'
    );
  }
}

async function findReportRowNumber(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  reportId: string
): Promise<number | null> {
  const range = encodeURIComponent(`${tabName}!A:A`);
  const data = await sheetsApiRequest(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}`
  );

  const values: unknown[][] = data.values ?? [];
  const matches: number[] = [];

  values.forEach((row, index) => {
    if (String(row?.[0] ?? '').trim() === reportId) {
      matches.push(index + 1);
    }
  });

  if (matches.length > 1) {
    throw new Error(
      `report_id ${reportId} ditemukan ${matches.length} kali di ${tabName} ` +
        `pada baris ${matches.join(', ')}. Bersihkan duplikat manual dulu.`
    );
  }

  return matches[0] ?? null;
}

async function upsertRowToSheet(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  reportId: string,
  values: SheetValue[]
): Promise<{ range: string; url: string; action: 'inserted' | 'updated' }> {
  const existingRow = await findReportRowNumber(
    accessToken,
    spreadsheetId,
    tabName,
    reportId
  );

  if (existingRow !== null) {
    const range = `${tabName}!A${existingRow}:O${existingRow}`;
    const encodedRange = encodeURIComponent(range);

    const data = await sheetsApiRequest(
      accessToken,
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodedRange}?valueInputOption=RAW`,
      {
        method: 'PUT',
        body: JSON.stringify({
          range,
          majorDimension: 'ROWS',
          values: [values],
        }),
      }
    );

    return {
      range: data.updatedRange ?? range,
      url: spreadsheetUrl(spreadsheetId),
      action: 'updated',
    };
  }

  const appendRange = encodeURIComponent(`${tabName}!A:O`);
  const data = await sheetsApiRequest(
    accessToken,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${appendRange}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      body: JSON.stringify({
        majorDimension: 'ROWS',
        values: [values],
      }),
    }
  );

  return {
    range: data.updates?.updatedRange ?? `${tabName}!A:O`,
    url: spreadsheetUrl(spreadsheetId),
    action: 'inserted',
  };
}

// deno-lint-ignore no-explicit-any
async function completeSyncJob(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  jobId: string,
  externalId: string,
  externalUrl: string
): Promise<void> {
  const { data, error } = await supabase.rpc('complete_report_sync_job', {
    p_job_id: jobId,
    p_external_id: externalId,
    p_external_url: externalUrl,
  });

  if (error) {
    throw new Error(`Gagal complete job ${jobId}: ${error.message}`);
  }

  if (data !== true) {
    throw new Error(
      `Job ${jobId} tidak bisa di-complete karena statusnya bukan processing.`
    );
  }
}

// deno-lint-ignore no-explicit-any
async function failSyncJob(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  jobId: string,
  message: string
): Promise<void> {
  const { data, error } = await supabase.rpc('fail_report_sync_job', {
    p_job_id: jobId,
    p_error: message,
  });

  if (error) {
    throw new Error(`Gagal fail job ${jobId}: ${error.message}`);
  }

  if (data !== true) {
    throw new Error(
      `Job ${jobId} tidak bisa di-fail karena statusnya bukan processing.`
    );
  }
}

Deno.serve(async (req) => {
  const expectedSecret = Deno.env.get('SYNC_WORKER_SECRET') ?? '';
  const authHeader = req.headers.get('authorization') ?? '';
  const customHeader = req.headers.get('x-worker-secret') ?? '';
  const provided = customHeader || authHeader.replace(/^Bearer\s+/i, '');

  if (!expectedSecret || provided !== expectedSecret) {
    return jsonResponse({ error: 'Unauthorized' }, 401);
  }

  const env = {
    SUPABASE_URL: Deno.env.get('SUPABASE_URL') ?? '',
    SUPABASE_SERVICE_ROLE_KEY:
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    GOOGLE_SERVICE_ACCOUNT_JSON:
      Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON') ?? '',
    DRIVE_ROOT_FOLDER_ID: Deno.env.get('DRIVE_ROOT_FOLDER_ID') ?? '',
    DRIVE_UPLOAD_WEBAPP_URL:
      Deno.env.get('DRIVE_UPLOAD_WEBAPP_URL') ?? '',
    SHEETS_SPREADSHEET_ID: Deno.env.get('SHEETS_SPREADSHEET_ID') ?? '',
  };

  const missingEnv = Object.entries(env)
    .filter(([, value]) => !value)
    .map(([name]) => name);

  if (missingEnv.length > 0) {
    return jsonResponse(
      { error: `Secret belum diset: ${missingEnv.join(', ')}` },
      500
    );
  }

  const tabName = Deno.env.get('SHEETS_TAB_NAME') ?? '02_LAPORAN_LOG';

  const supabase = createClient(
    env.SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    }
  );

  let accessToken: string | null = null;
  let sheetReady = false;

  const getAccessToken = async (): Promise<string> => {
    if (accessToken) return accessToken;

    let serviceAccount: ServiceAccount;

    try {
      serviceAccount = JSON.parse(
        env.GOOGLE_SERVICE_ACCOUNT_JSON
      ) as ServiceAccount;
    } catch {
      throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON bukan JSON valid.');
    }

    if (!serviceAccount.client_email || !serviceAccount.private_key) {
      throw new Error(
        'GOOGLE_SERVICE_ACCOUNT_JSON tidak punya client_email/private_key.'
      );
    }

    accessToken = await getGoogleAccessToken(serviceAccount);
    return accessToken;
  };

  const results: Array<Record<string, unknown>> = [];
  const maxJobs = 20;
  let processed = 0;

  while (processed < maxJobs) {
    const { data: jobs, error: claimError } = await supabase.rpc(
      'claim_report_sync_jobs',
      { p_limit: maxJobs - processed }
    );

    if (claimError) {
      return jsonResponse(
        {
          error: `Gagal claim job: ${claimError.message}`,
          processed,
          results,
        },
        500
      );
    }

    const list = (jobs ?? []) as SyncJob[];
    if (list.length === 0) break;

    for (const job of list) {
      processed += 1;

      try {
        const { data: reportData, error: reportError } = await supabase
          .from('reports')
          .select(
            [
              'id',
              'officer_name_snapshot',
              'team_snapshot',
              'region_id',
              'region_name_snapshot',
              'district_name_snapshot',
              'subdistrict_name_snapshot',
              'report_date',
              'reported_at',
              'submitted_at',
              'is_late_entry',
              'weather_condition_id',
              'source_type',
              'photo_path',
              'photo_source',
              'photo_mime_type',
              'status',
            ].join(', ')
          )
          .eq('id', job.report_id)
          .single();

        if (reportError || !reportData) {
          throw new Error(
            `Laporan ${job.report_id} tidak ditemukan: ${reportError?.message ?? 'data kosong'}`
          );
        }

        const report = reportData as ReportRow;

        if (job.destination === 'google_drive') {
          const { data: blob, error: downloadError } = await supabase.storage
            .from('report-photos')
            .download(report.photo_path);

          if (downloadError || !blob) {
            throw new Error(
              `Gagal unduh foto ${report.photo_path}: ${downloadError?.message ?? 'blob kosong'}`
            );
          }

          const [year, month, day] = report.report_date.split('-');
          const folderSegments = [
            year,
            month,
            day,
            report.region_name_snapshot,
          ];
          const folderKey = folderSegments.join('/');

          const { data: cachedFolder, error: cacheError } = await supabase
            .from('drive_folders')
            .select('drive_folder_id')
            .eq('folder_key', folderKey)
            .maybeSingle();

          if (cacheError) {
            throw new Error(
              `Gagal baca cache drive_folders: ${cacheError.message}`
            );
          }

          const time = jakartaTimeParts(report.reported_at);
          const fileName =
            `${sanitizeFilePart(report.district_name_snapshot)}_` +
            `${sanitizeFilePart(report.subdistrict_name_snapshot)}_` +
            `${time.hour}${time.minute}_${report.id}.jpg`;

          const bytes = new Uint8Array(await blob.arrayBuffer());
          const uploaded = await uploadPhotoViaWebApp({
            webAppUrl: env.DRIVE_UPLOAD_WEBAPP_URL,
            secret: expectedSecret,
            rootFolderId: env.DRIVE_ROOT_FOLDER_ID,
            cachedFolderId: cachedFolder?.drive_folder_id ?? null,
            folderKey,
            folderSegments,
            reportId: report.id,
            reportDate: report.report_date,
            regionName: report.region_name_snapshot,
            districtName: report.district_name_snapshot,
            subdistrictName: report.subdistrict_name_snapshot,
            fileName,
            bytes,
            mimeType: report.photo_mime_type ?? 'image/jpeg',
          });

          if (uploaded.folderId) {
            const { error: folderUpsertError } = await supabase
              .from('drive_folders')
              .upsert(
                {
                  folder_key: folderKey,
                  drive_folder_id: uploaded.folderId,
                },
                { onConflict: 'folder_key' }
              );

            if (folderUpsertError) {
              throw new Error(
                `Foto terupload, tetapi gagal simpan cache drive_folders: ${folderUpsertError.message}`
              );
            }
          }

          await completeSyncJob(
            supabase,
            job.id,
            uploaded.id,
            uploaded.url
          );

          results.push({
            job_id: job.id,
            report_id: job.report_id,
            destination: job.destination,
            status: 'synced',
            url: uploaded.url,
          });
        } else if (job.destination === 'google_sheets') {
          if (!job.drive_external_url) {
            throw new Error(
              'Job Sheets ter-claim tanpa link Drive. Claim RPC atau data job tidak konsisten.'
            );
          }

          let weatherLabel = '';

          if (report.weather_condition_id) {
            const { data: weather, error: weatherError } = await supabase
              .from('weather_conditions')
              .select('code, label_report')
              .eq('id', report.weather_condition_id)
              .maybeSingle();

            if (weatherError || !weather) {
              throw new Error(
                `Kondisi cuaca ${report.weather_condition_id} tidak ditemukan: ${weatherError?.message ?? 'data kosong'}`
              );
            }

            weatherLabel = weather.label_report ?? weather.code ?? '';
          }

          const token = await getAccessToken();

          if (!sheetReady) {
            await ensureSheetTabAndHeader(
              token,
              env.SHEETS_SPREADSHEET_ID,
              tabName
            );
            sheetReady = true;
          }

          const time = jakartaTimeParts(report.reported_at);

          const row: SheetValue[] = [
            report.id,
            report.report_date,
            `${time.hour}:${time.minute}:${time.second}`,
            report.submitted_at,
            Boolean(report.is_late_entry),
            report.region_name_snapshot,
            report.district_name_snapshot,
            report.subdistrict_name_snapshot,
            weatherLabel,
            SOURCE_LABELS[report.source_type] ?? report.source_type,
            PHOTO_SOURCE_LABELS[report.photo_source] ?? report.photo_source,
            report.officer_name_snapshot,
            report.team_snapshot === 'none' ? '' : report.team_snapshot,
            job.drive_external_url,
            report.status,
          ];

          const upserted = await upsertRowToSheet(
            token,
            env.SHEETS_SPREADSHEET_ID,
            tabName,
            report.id,
            row
          );

          await completeSyncJob(
            supabase,
            job.id,
            upserted.range,
            upserted.url
          );

          results.push({
            job_id: job.id,
            report_id: job.report_id,
            destination: job.destination,
            status: 'synced',
            action: upserted.action,
            range: upserted.range,
          });
        } else {
          throw new Error(`Destination job tidak dikenal: ${job.destination}`);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);

        try {
          await failSyncJob(supabase, job.id, message);

          results.push({
            job_id: job.id,
            report_id: job.report_id,
            destination: job.destination,
            status: 'failed',
            error: message,
          });
        } catch (failErr) {
          const failMessage =
            failErr instanceof Error ? failErr.message : String(failErr);

          results.push({
            job_id: job.id,
            report_id: job.report_id,
            destination: job.destination,
            status: 'failed_to_mark_failed',
            error: message,
            fail_error: failMessage,
          });
        }
      }
    }
  }

  return jsonResponse({ processed, results });
});
