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

async function uploadPhotoViaWebApp(
  webAppUrl: string,
  secret: string,
  folderId: string,
  fileName: string,
  bytes: Uint8Array,
  mimeType: string
): Promise<{ id: string; url: string }> {
  const res = await fetch(webAppUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    redirect: 'follow',
    body: JSON.stringify({
      secret,
      folderId,
      fileName,
      mimeType,
      base64: bytesToBase64(bytes),
    }),
  });

  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Upload Drive WebApp gagal (${res.status}): ${text}`);
  }

  let data: { id?: string; url?: string; error?: string };
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Respons WebApp bukan JSON: ${text.slice(0, 200)}`);
  }

  if (data.error || !data.id || !data.url) {
    throw new Error(`Upload Drive WebApp error: ${data.error ?? text}`);
  }

  return { id: data.id, url: data.url };
}

async function appendRowToSheet(
  accessToken: string,
  spreadsheetId: string,
  tabName: string,
  values: (string | number | boolean)[]
): Promise<{ range: string; url: string }> {
  const range = encodeURIComponent(`${tabName}!A:Q`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [values] }),
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Append Sheets gagal (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { updates?: { updatedRange?: string } };
  return {
    range: data.updates?.updatedRange ?? tabName,
    url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}

Deno.serve(async (req) => {
  const expectedSecret = Deno.env.get('SYNC_WORKER_SECRET') ?? '';
  const authHeader = req.headers.get('authorization') ?? '';
  const customHeader = req.headers.get('x-worker-secret') ?? '';
  const provided = customHeader || authHeader.replace(/^Bearer\s+/i, '');

  if (!expectedSecret || provided !== expectedSecret) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const saRaw = Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON') ?? '';
  const driveFolderId = Deno.env.get('DRIVE_ROOT_FOLDER_ID') ?? '';
  const driveWebAppUrl = Deno.env.get('DRIVE_UPLOAD_WEBAPP_URL') ?? '';
  const spreadsheetId = Deno.env.get('SHEETS_SPREADSHEET_ID') ?? '';
  const tabName = Deno.env.get('SHEETS_TAB_NAME') ?? 'Laporan_Cuaca';

  if (!driveWebAppUrl) {
    return new Response(
      JSON.stringify({ error: 'Secret DRIVE_UPLOAD_WEBAPP_URL belum diset' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const supabase = createClient(supabaseUrl, serviceKey);
  const serviceAccount = JSON.parse(saRaw) as ServiceAccount;
  const accessToken = await getGoogleAccessToken(serviceAccount);

  const { data: jobs, error: jobsError } = await supabase
    .from('report_sync_jobs')
    .select('id, report_id, destination, status, attempt_count, external_id, external_url')
    .in('status', ['pending', 'failed'])
    .lt('attempt_count', 5)
    .order('created_at', { ascending: true })
    .limit(20);

  if (jobsError) {
    return new Response(JSON.stringify({ error: jobsError.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const list = (jobs ?? []) as SyncJob[];
  list.sort((a, b) =>
    a.destination === b.destination
      ? 0
      : a.destination === 'google_drive'
      ? -1
      : 1
  );

  const results: Array<Record<string, unknown>> = [];

  for (const job of list) {
    const nowIso = new Date().toISOString();
    try {
      const { data: report, error: reportError } = await supabase
        .from('reports')
        .select('*')
        .eq('id', job.report_id)
        .single();

      if (reportError || !report) {
        throw new Error(`Laporan ${job.report_id} tidak ditemukan.`);
      }

      if (job.destination === 'google_drive') {
        const { data: blob, error: dlError } = await supabase.storage
          .from('report-photos')
          .download(report.photo_path);

        if (dlError || !blob) {
          throw new Error(`Gagal unduh foto ${report.photo_path}: ${dlError?.message}`);
        }

        const bytes = new Uint8Array(await blob.arrayBuffer());
        const fileName = `${report.report_date}_${report.subdistrict_name_snapshot ?? 'kelurahan'}_${report.id}.jpg`;
        const uploaded = await uploadPhotoViaWebApp(
          driveWebAppUrl,
          expectedSecret,
          driveFolderId,
          fileName,
          bytes,
          report.photo_mime_type ?? 'image/jpeg'
        );

        await supabase
          .from('report_sync_jobs')
          .update({
            status: 'synced',
            external_id: uploaded.id,
            external_url: uploaded.url,
            last_error: null,
            synced_at: nowIso,
            attempt_count: job.attempt_count + 1,
            updated_at: nowIso,
          })
          .eq('id', job.id);

        results.push({
          job_id: job.id,
          destination: job.destination,
          status: 'synced',
          url: uploaded.url,
        });
      } else if (job.destination === 'google_sheets') {
        const { data: driveJob } = await supabase
          .from('report_sync_jobs')
          .select('status, external_url')
          .eq('report_id', job.report_id)
          .eq('destination', 'google_drive')
          .maybeSingle();

        // Tunggu sampai foto berhasil diunggah ke Drive agar kolom Q tidak kosong
        if (driveJob && driveJob.status !== 'synced') {
          results.push({
            job_id: job.id,
            destination: job.destination,
            status: 'skipped_waiting_drive',
          });
          continue;
        }

        const row: (string | number | boolean)[] = [
          report.id,
          report.report_date ?? '',
          report.reported_at ?? '',
          report.submitted_at ?? report.created_at ?? '',
          Boolean(report.is_late_entry),
          report.officer_name_snapshot ?? '',
          report.team_snapshot ?? '',
          report.region_name_snapshot ?? '',
          report.district_name_snapshot ?? '',
          report.subdistrict_name_snapshot ?? '',
          report.weather_condition_code ?? '',
          report.source_type ?? '',
          report.photo_source ?? '',
          report.gps_latitude ?? '',
          report.gps_longitude ?? '',
          report.gps_status ?? '',
          driveJob?.external_url ?? '',
        ];

        const appended = await appendRowToSheet(
          accessToken,
          spreadsheetId,
          tabName,
          row
        );

        await supabase
          .from('report_sync_jobs')
          .update({
            status: 'synced',
            external_id: appended.range,
            external_url: appended.url,
            last_error: null,
            synced_at: nowIso,
            attempt_count: job.attempt_count + 1,
            updated_at: nowIso,
          })
          .eq('id', job.id);

        results.push({
          job_id: job.id,
          destination: job.destination,
          status: 'synced',
          range: appended.range,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await supabase
        .from('report_sync_jobs')
        .update({
          status: 'failed',
          last_error: msg,
          attempt_count: job.attempt_count + 1,
          updated_at: nowIso,
        })
        .eq('id', job.id);

      results.push({
        job_id: job.id,
        destination: job.destination,
        status: 'failed',
        error: msg,
      });
    }
  }

  return new Response(
    JSON.stringify({ processed: results.length, results }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
});
